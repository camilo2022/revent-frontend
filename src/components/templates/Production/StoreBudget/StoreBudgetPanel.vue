<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { cilArrowLeft, cilCloudUpload, cilSearch, cilSend } from '@coreui/icons'
import StoreBudgetService from '@/services/StoreBudgetService'
import { useAuthStore } from '@/stores/authStore'
import { useAlertStore } from '@/stores/alertStore'
import { useSwalStore } from '@/stores/swalStore'
import { useServerErrors } from '@/composables/useServerErrors'
import { errorMessage, firstOf, listOf, money } from '@/utils/format'
import Button from '@/components/UI/templates/Button.vue'
import DownloadButton from '@/components/UI/templates/DownloadButton.vue'
import EmptyState from '@/components/UI/templates/EmptyState.vue'
import ExcelDropzone from '@/components/UI/templates/ExcelDropzone.vue'
import FormField from '@/components/UI/templates/FormField.vue'
import Skeleton from '@/components/UI/templates/Skeleton.vue'

// Presupuesto de ventas de una tienda: los meses cargados, el detalle día por día y, con permiso, la plantilla y la carga
const props = defineProps({ store: { type: Object, required: true }, backTitle: { type: String, default: 'Tiendas' } })
defineEmits(['back'])

const auth = useAuthStore()
const alerts = useAlertStore()
const swal = useSwalStore()
const { errors, get, handle, clear } = useServerErrors()
const canTemplate = computed(() => auth.can('stores.budgets.template'))
const canStore = computed(() => auth.can('stores.budgets.store'))
const canFind = computed(() => auth.can('stores.budgets.find'))

// Meses cargados y detalle del elegido
const budgets = ref([])
const loading = ref(true)
const budget = ref(null)
const loadingBudget = ref(false)
const percent = (value) => `${Number(value).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const dateTime = (value) => (value ? dayjs(value).format('DD/MM/YYYY h:mm A') : '-')
const periodName = (value) => {
  const name = new Date(`${value}-15T12:00:00`).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })
  return name.charAt(0).toUpperCase() + name.slice(1)
}

const show = async (row) => {
  if (!canFind.value) return
  loadingBudget.value = true
  try {
    budget.value = firstOf(await StoreBudgetService.find(row.id))
  } catch (error) {
    alerts.error(errorMessage(error))
  } finally {
    loadingBudget.value = false
  }
}

const load = async () => {
  loading.value = true
  try {
    budgets.value = listOf(await StoreBudgetService.all({ store_id: props.store.id }), 'budgets')
  } catch (error) {
    alerts.error(error?.errors?.store_id?.[0] ?? errorMessage(error))
  } finally {
    loading.value = false
  }
}

// Plantilla: si las ventas del año anterior están sincronizadas se descarga; si no, se piden y llega por correo
const period = ref(dayjs().add(1, 'month').format('YYYY-MM'))
const status = ref(null)
const email = ref('')
const syncing = ref(false)
let timer = null
const running = computed(() => !status.value?.synced && ['en cola', 'consultando'].includes(status.value?.job?.state))

const checkStatus = async () => {
  clearTimeout(timer)
  if (!canTemplate.value || !period.value) {
    status.value = null
    return
  }
  const asked = period.value
  try {
    const result = (await StoreBudgetService.status(props.store.id, asked)).data.status
    if (asked === period.value) status.value = result
  } catch (error) {
    status.value = null
    alerts.error(errorMessage(error))
  }
  if (running.value) timer = setTimeout(checkStatus, 5000)
}
watch(period, checkStatus)

const sync = async () => {
  clear()
  syncing.value = true
  try {
    status.value = (await StoreBudgetService.sync(props.store.id, { period: period.value, email: email.value.trim() })).data.status
    timer = setTimeout(checkStatus, 5000)
  } catch (error) {
    handle(error)
  } finally {
    syncing.value = false
  }
}

// Carga del Excel lleno
const file = ref(null)
const uploading = ref(false)
const fileErrors = computed(() => errors.value.file ?? errors.value.store_id ?? [])

const upload = async (replace = false) => {
  clear()
  uploading.value = true
  try {
    budget.value = firstOf(await StoreBudgetService.store(props.store.id, { file: file.value, replace }))
    file.value = null
    await Promise.all([load(), checkStatus()])
  } catch (error) {
    // Un solo presupuesto por mes: para cambiarlo hay que confirmarlo
    const conflict = error?.error?.error === 'Conflict' ? error.error : null
    if (!conflict) {
      handle(error)
      return
    }
    uploading.value = false
    const ok = await swal.confirm({
      title: `¿Reemplazar el presupuesto de ${periodName(conflict.period).toLowerCase()}?`,
      text: `${props.store.name} ya tiene ${money(conflict.value)} cargados. El archivo trae ${money(conflict.new_value)}.`,
      confirmText: 'Sí, reemplazar',
    })
    if (ok) await upload(true)
  } finally {
    uploading.value = false
  }
}

onMounted(async () => {
  checkStatus()
  await load()
  // Se abre el mes actual o, si no está, el más reciente
  const current = budgets.value.find((b) => b.period === dayjs().format('YYYY-MM')) ?? budgets.value[0]
  if (current) show(current)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div>
    <div class="d-flex align-items-center gap-3 mb-3">
      <CButton class="btn-primary-revolve" size="sm" @click="$emit('back')"><CIcon :icon="cilArrowLeft" /> {{ backTitle }}</CButton>
      <h5 class="mb-0 font-montserrat fw-bold">Presupuesto de ventas: {{ store.name }}</h5>
    </div>

    <CRow v-if="canTemplate || canStore" class="g-3 mb-3">
      <CCol v-if="canTemplate" lg="6">
        <CCard class="h-100 fade-in">
          <CCardHeader><strong>Descargar plantilla</strong></CCardHeader>
          <CCardBody>
            <FormField label="Mes del presupuesto" required :error="get('period')" hint="Trae las ventas del mismo mes del año anterior, día por día.">
              <input v-model="period" type="month" class="form-control" />
            </FormField>
            <template v-if="status?.synced">
              <p class="small text-body-secondary">Las ventas de {{ status.base_period }} están sincronizadas: la plantilla se descarga de una vez.</p>
              <DownloadButton :request="() => StoreBudgetService.template(store, period)" permission="stores.budgets.template" color="primary" success-message="Plantilla descargada.">Descargar plantilla</DownloadButton>
            </template>
            <p v-else-if="status && !status.closed" class="small text-body-secondary mb-0">El mes {{ status.base_period }} todavía no termina: sus ventas no están completas.</p>
            <form v-else-if="status" novalidate @submit.prevent="sync">
              <p class="small text-body-secondary">
                <template v-if="running">Sincronizando las ventas de {{ status.base_period }}{{ status.job.state === 'consultando' ? `: ${status.job.percent}%` : ' (en cola)' }}. Puedes cerrar esta pantalla.</template>
                <template v-else><span v-if="status.job?.state === 'error'" class="text-danger">La última sincronización falló. </span>Las ventas de {{ status.base_period }} no están sincronizadas. Tarda varios minutos: la plantilla te llega por correo.</template>
              </p>
              <CProgress v-if="running" :value="status.job.percent" :height="8" class="mb-3" />
              <FormField label="Correo" required :error="get('email')">
                <input v-model="email" type="email" class="form-control" placeholder="nombre@revent.com.co" autocomplete="email" />
              </FormField>
              <Button type="submit" :loading="syncing" :disabled="!email.trim()" permission="stores.budgets.template" :icon="cilSend">Enviarme la plantilla por correo</Button>
            </form>
          </CCardBody>
        </CCard>
      </CCol>
      <CCol v-if="canStore" lg="6">
        <CCard class="h-100 fade-in">
          <CCardHeader><strong>Cargar presupuesto</strong></CCardHeader>
          <CCardBody>
            <p class="small text-body-secondary">Llena las columnas amarillas de la plantilla y súbela. Cada mes tiene un solo presupuesto: si ya existe, te pediremos confirmar.</p>
            <ExcelDropzone v-model="file" accept=".xlsx" :max-mb="10" :invalid="!!fileErrors.length" @rejected="alerts.warning" />
            <ul v-if="fileErrors.length" class="invalid-feedback d-block mt-2 mb-0 ps-3">
              <li v-for="(message, i) in fileErrors" :key="i">{{ message }}</li>
            </ul>
            <Button class="mt-3" :loading="uploading" :disabled="!file" permission="stores.budgets.store" :icon="cilCloudUpload" @click="upload()">Cargar presupuesto</Button>
          </CCardBody>
        </CCard>
      </CCol>
    </CRow>

    <CRow class="g-3">
      <CCol lg="5">
        <CCard class="fade-in">
          <CCardHeader><strong>Meses cargados</strong></CCardHeader>
          <CCardBody>
            <Skeleton v-if="loading" variant="table" />
            <EmptyState v-else-if="!budgets.length" text="Esta tienda todavía no tiene presupuesto cargado." />
            <div v-else class="table-responsive">
              <CTable hover align="middle" class="text-center mb-0">
                <CTableHead><CTableRow><CTableHeaderCell>Mes</CTableHeaderCell><CTableHeaderCell>Presupuesto</CTableHeaderCell><CTableHeaderCell>Ver</CTableHeaderCell></CTableRow></CTableHead>
                <CTableBody>
                  <CTableRow v-for="row in budgets" :key="row.id" :active="budget?.id === row.id">
                    <CTableDataCell class="fw-semibold">{{ periodName(row.period) }}</CTableDataCell>
                    <CTableDataCell>{{ money(row.value) }}<small class="d-block text-body-secondary">Cargado el {{ dateTime(row.updated_at) }}</small></CTableDataCell>
                    <CTableDataCell><button type="button" class="action-btn show-btn" :disabled="!canFind" :title="canFind ? 'Ver día por día' : 'No tienes permiso para esta acción'" aria-label="Ver día por día" @click="show(row)"><CIcon :icon="cilSearch" /></button></CTableDataCell>
                  </CTableRow>
                </CTableBody>
              </CTable>
            </div>
          </CCardBody>
        </CCard>
      </CCol>
      <CCol lg="7">
        <CCard class="fade-in">
          <CCardHeader class="d-flex justify-content-between align-items-center">
            <strong>{{ budget ? periodName(budget.period) : 'Día por día' }}</strong>
            <span v-if="budget" class="fw-bold">{{ money(budget.value) }}</span>
          </CCardHeader>
          <CCardBody>
            <Skeleton v-if="loadingBudget" variant="table" />
            <EmptyState v-else-if="!budget" text="Elige un mes para ver su presupuesto día por día." />
            <div v-else class="table-responsive budget-days">
              <CTable small hover align="middle" class="table-sticky text-center mb-0">
                <CTableHead><CTableRow><CTableHeaderCell>Fecha</CTableHeaderCell><CTableHeaderCell>Día</CTableHeaderCell><CTableHeaderCell>Porcentaje</CTableHeaderCell><CTableHeaderCell>Presupuesto</CTableHeaderCell></CTableRow></CTableHead>
                <CTableBody>
                  <CTableRow v-for="row in budget.days" :key="row.date">
                    <CTableDataCell>{{ dayjs(row.date).format('DD/MM/YYYY') }}</CTableDataCell>
                    <CTableDataCell class="text-capitalize">{{ row.day }}</CTableDataCell>
                    <CTableDataCell>{{ percent(row.percent) }}</CTableDataCell>
                    <CTableDataCell class="fw-semibold">{{ money(row.value) }}</CTableDataCell>
                  </CTableRow>
                </CTableBody>
              </CTable>
            </div>
          </CCardBody>
        </CCard>
      </CCol>
    </CRow>
  </div>
</template>

<style scoped>
.budget-days { max-height: 520px; overflow-y: auto; }
</style>
