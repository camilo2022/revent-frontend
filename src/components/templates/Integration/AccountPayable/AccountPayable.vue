<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import AccountPayableService from '@/services/integration/AccountPayableService'
import { useAlertStore } from '@/stores/alertStore'
import { useAuthStore } from '@/stores/authStore'
import { errorMessage } from '@/utils/format'
import ProviderDetail from './ProviderDetail.vue'
import ProvidersTab from './ProvidersTab.vue'
import { savedAt, savedAtLabel, trackCopy } from './siigoCopy'
import WeeklyPaymentsTab from './WeeklyPaymentsTab.vue'

// Cuentas por pagar (Siigo): proveedores con saldo, detalle por proveedor (documentos, pagos, recibo de pago,
// anticipo y cruce contable) y pagos de todos los proveedores por semana. Cada acción tiene su propio permiso.
const auth = useAuthStore()
const alerts = useAlertStore()

const settings = ref({ type_receipt: null, bank_accounts: [], type_documents: [] })
const providers = ref([])
const loading = ref(false)
const syncing = ref(false)
const error = ref('')
const tab = ref('providers')
const current = ref(null)

const canProviders = computed(() => auth.can('integration.accounts_payable.providers'))
const canWeekly = computed(() => auth.can('integration.accounts_payable.payments_weekly'))

const loadSettings = async () => {
  if (!auth.can('integration.accounts_payable.settings')) return
  try {
    const { data } = await AccountPayableService.settings()
    settings.value = data.settings
    trackCopy(data)
  } catch (e) {
    alerts.error(errorMessage(e))
  }
}

// silent: refresca en segundo plano sin mostrar la carga (después de un pago)
const loadProviders = async ({ silent = false, sync = false } = {}) => {
  if (!canProviders.value) return
  if (!silent) loading.value = true
  if (sync) syncing.value = true
  error.value = ''
  try {
    const res = sync ? await AccountPayableService.providersSync() : await AccountPayableService.providers()
    providers.value = res.data?.providers ?? []
    trackCopy(res.data)
    if (current.value) current.value = providers.value.find((p) => String(p.AccountID) === String(current.value.AccountID)) ?? current.value
  } catch (e) {
    if (!silent) error.value = errorMessage(e)
  } finally {
    loading.value = false
    syncing.value = false
  }
}

// Siigo caído: cada minuto (o con el botón) se revisa si ya volvió; al volver se consulta de nuevo lo que está en pantalla
const retrying = ref(false)
const reload = ref(0)
let timer = null

const retry = async () => {
  clearTimeout(timer)
  retrying.value = true
  try {
    const { data } = canProviders.value ? await AccountPayableService.providers() : await AccountPayableService.settings()
    if (data.saved_at) return
    savedAt.value = null
    if (data.providers) providers.value = data.providers
    if (current.value) current.value = providers.value.find((p) => String(p.AccountID) === String(current.value.AccountID)) ?? current.value
    reload.value++
  } catch {
    // sigue sin responder: queda la copia en pantalla
  } finally {
    retrying.value = false
    schedule()
  }
}
const schedule = () => {
  clearTimeout(timer)
  if (savedAt.value) timer = setTimeout(retry, 60000)
}
watch(savedAt, schedule)
onUnmounted(() => {
  clearTimeout(timer)
  savedAt.value = null
})

onMounted(() => {
  loadSettings()
  loadProviders()
})
</script>

<template>
  <CCard class="fade-in">
    <CCardHeader><strong>Cuentas por pagar</strong></CCardHeader>
    <CCardBody>
      <CAlert v-if="savedAt" color="danger" class="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <strong>Siigo no responde.</strong> Estás viendo la información guardada el <strong>{{ savedAtLabel }}</strong> y no se pueden crear pagos, anticipos ni cruces hasta que Siigo vuelva.
        </div>
        <CButton color="danger" variant="outline" size="sm" :disabled="retrying" @click="retry"><CSpinner v-if="retrying" size="sm" class="me-1" />Reintentar</CButton>
      </CAlert>

      <ProviderDetail v-if="current" :key="`${current.AccountID}-${reload}`" :provider="current" :settings="settings" @back="current = null" @changed="loadProviders({ silent: true })" />

      <template v-else>
        <p class="text-body-secondary">Selecciona un proveedor para gestionar sus documentos y pagos, o consulta los pagos realizados por semana.</p>
        <p v-if="!canProviders && !canWeekly" class="text-body-secondary mb-0">No tienes permisos para consultar cuentas por pagar.</p>
        <template v-else>
          <CNav variant="tabs" class="mb-3">
            <CNavItem v-if="canProviders"><CNavLink href="#" :active="tab === 'providers'" @click="tab = 'providers'">Proveedores</CNavLink></CNavItem>
            <CNavItem v-if="canWeekly"><CNavLink href="#" :active="tab === 'weekly' || !canProviders" @click="tab = 'weekly'">Pagos</CNavLink></CNavItem>
          </CNav>
          <ProvidersTab
            v-if="canProviders && tab === 'providers'"
            :providers="providers"
            :loading="loading"
            :error="error"
            :syncing="syncing"
            @select="current = $event"
            @sync="loadProviders({ sync: true })"
            @retry="loadProviders()"
          />
          <WeeklyPaymentsTab v-else-if="canWeekly" :reload="reload" />
        </template>
      </template>
    </CCardBody>
  </CCard>
</template>
