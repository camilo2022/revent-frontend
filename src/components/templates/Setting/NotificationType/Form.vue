<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { cilBriefcase, cilPeople, cilPlus, cilSave, cilShieldAlt, cilUser, cilX } from '@coreui/icons'
import http from '@/config/http'
import NotificationTypeService from '@/services/NotificationTypeService'
import { useServerErrors } from '@/composables/useServerErrors'
import { useUnsavedChanges } from '@/composables/useUnsavedChanges'
import { confirmAction } from '@/utils/swal'
import { notificationColorStyle, notificationIcon, plainText, sanitizeMessage } from '@/utils/notificationAppearance'
import Button from '@/components/UI/templates/Button.vue'
import ErrorSummary from '@/components/UI/templates/ErrorSummary.vue'
import FormField from '@/components/UI/templates/FormField.vue'
import LoadingForm from '@/components/UI/templates/Skeleton.vue'
import RequiredNote from '@/components/UI/templates/RequiredNote.vue'
import IconPicker from './IconPicker.vue'
import MessageEditor from './MessageEditor.vue'
import RecipientModal from './RecipientModal.vue'

// Crear o configurar una alerta (como la pantalla de Kanri): disparador y condiciones (solo al crear), nombre, título, ícono,
// color, mensaje con variables, destinatarios por rol, área o usuario (y/o quien creó el registro) y la vista previa.
const props = defineProps({ id: [String, Number] })
const emit = defineEmits(['saved', 'cancel'])
const { errors, message: errorMessage, attributes, get, clear, handle } = useServerErrors()

// Modelos de destinatario: los de la API (model_types) con su título e ícono
const MODELS = {
  permission: { title: 'Roles', icon: cilShieldAlt, noun: 'permisos' },
  position: { title: 'Áreas', icon: cilBriefcase, noun: 'cargos' },
  user: { title: 'Usuarios', icon: cilUser },
}

const loading = ref(true)
const saving = ref(false)
const events = ref([])
const modelTypes = ref({})
const formats = ref({})
const record = ref(null) // la alerta al editar
const form = reactive({
  name: '', description: '', event: '', trigger: '', conditions: {}, parameters: {},
  icon: 'cilBell', color: '#3B82F6', title: '', message: '', notify_creator: false,
})
const selected = ref({}) // ids elegidos por modelo: { permission: [], position: [], user: [] }
const catalogs = ref({}) // opciones de cada modelo
const adding = ref(false)
const editorRef = ref(null)
const openTab = ref(0)
const { mark, confirmLeave } = useUnsavedChanges(() => JSON.stringify({ form, selected: selected.value }))

const isCreate = computed(() => !props.id)
const event = computed(() => events.value.find((e) => e.settings.key === form.event))
const trigger = computed(() => (isCreate.value ? event.value?.settings.triggers.find((t) => t.key === form.trigger) : record.value?.trigger))
const parameters = computed(() => trigger.value?.parameters ?? [])
const variables = computed(() => (isCreate.value ? [...(event.value?.settings.variables ?? []), ...(trigger.value?.variables ?? [])] : (record.value?.settings.variables ?? [])))
const allFields = computed(() => variables.value.flatMap((tab) => tab.groups.flatMap((group) => group.fields)))
const fieldTypes = computed(() => Object.fromEntries(allFields.value.map((f) => [f.key, f.type])))
const fieldFormats = computed(() => Object.fromEntries(allFields.value.filter((f) => f.formats).map((f) => [f.key, f.formats])))

const pathOf = (item, path) => path.split('.').reduce((value, key) => value?.[key], item)
const labelOf = (item, option) => (Array.isArray(option) ? option.map((p) => pathOf(item, p)).filter(Boolean).join(' ') : pathOf(item, option))
const listOf = (res) => (Array.isArray(res.data) ? res.data : (Object.values(res.data ?? {}).find(Array.isArray) ?? []))

// Opciones de un modelo: con `group` vienen agrupadas (permisos dentro de cada rol, cargos dentro de cada área)
const loadCatalog = async (key) => {
  const type = modelTypes.value[key]
  const list = listOf((await http.get(type.url, { params: { with_trashed: 0 } })).data)
  if (type.group) {
    return list
      .filter((item) => item[type.group]?.length)
      .map((item) => ({ id: item.id, label: labelOf(item, type.option), children: item[type.group].map((child) => ({ value: child[type.value ?? 'id'], label: child.title ?? child.name })) }))
  }
  return list.map((item) => ({ value: item[type.value ?? 'id'], label: labelOf(item, type.option) || item.username }))
}

const ensureCatalog = async (key) => {
  if (catalogs.value[key] !== undefined) return
  try {
    catalogs.value = { ...catalogs.value, [key]: await loadCatalog(key) }
  } catch (error) {
    catalogs.value = { ...catalogs.value, [key]: [] }
    handle(error)
  }
}
const groupsOf = (key) => {
  const catalog = catalogs.value[key]
  if (catalog === undefined) return null
  return key === 'user' ? [{ id: 'all', label: 'Usuarios', children: catalog }] : catalog
}

onMounted(async () => {
  try {
    if (props.id) {
      const res = (await NotificationTypeService.find(props.id)).data
      record.value = res.notification_type
      modelTypes.value = res.model_types
      formats.value = res.formats
      const s = record.value.settings
      Object.assign(form, { name: record.value.name, description: record.value.description ?? '', event: s.event, trigger: s.trigger, parameters: { ...(s.parameters ?? {}) }, icon: s.icon, color: s.color, title: s.title, message: s.message, notify_creator: !!s.notify_creator })
      // Destinatarios guardados: solo los que siguen en el catálogo (como Kanri)
      const keys = Object.keys(record.value.recipients).filter((key) => record.value.recipients[key].length)
      await Promise.all(keys.map(ensureCatalog))
      selected.value = Object.fromEntries(keys.map((key) => {
        const available = (groupsOf(key) ?? []).flatMap((group) => group.children.map((child) => child.value))
        return [key, record.value.recipients[key].map((item) => item.id).filter((id) => available.includes(id))]
      }))
    } else {
      const res = (await NotificationTypeService.all({ per_page: 1, with_trashed: 0 })).data
      events.value = res.events
      modelTypes.value = res.model_types
      formats.value = res.formats
      form.event = events.value[0]?.settings.key ?? ''
    }
    mark()
  } catch (error) {
    handle(error)
  } finally {
    loading.value = false
  }
})

const onTrigger = () => {
  form.conditions = {}
  form.parameters = Object.fromEntries(parameters.value.map((p) => [p.key, p.default ?? '']))
}

// Variables: clic para insertar o arrastrar al mensaje
const insertVariable = (field) => editorRef.value?.insertVariable(field)
const dragVariable = (e, field) => {
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData('application/x-revent-variable', JSON.stringify({ key: field.key, label: field.label, type: field.type, formats: field.formats }))
}

// Resumen de destinatarios: una fila por rol o área con lo elegido, y los usuarios uno por uno
const summaryRows = computed(() =>
  ['permission', 'position'].flatMap((key) =>
    (groupsOf(key) ?? [])
      .map((group) => {
        const chosen = group.children.filter((child) => (selected.value[key] ?? []).includes(child.value))
        return chosen.length ? { key, id: group.id, label: group.label, chosen, total: group.children.length } : null
      })
      .filter(Boolean),
  ),
)
const users = computed(() => (catalogs.value.user ?? []).filter((option) => (selected.value.user ?? []).includes(option.value)))
const removeRow = (row) => (selected.value = { ...selected.value, [row.key]: selected.value[row.key].filter((id) => !row.chosen.some((child) => child.value === id)) })
const removeUser = (id) => (selected.value = { ...selected.value, user: selected.value.user.filter((value) => value !== id) })
const recipientError = computed(() => Object.entries(errors.value ?? {}).filter(([k]) => k.startsWith('settings.recipients')).flatMap(([, list]) => list)[0] ?? '')

const payload = () => {
  const recipients = Object.entries(selected.value)
    .filter(([, ids]) => ids?.length)
    .map(([key, ids]) => ({ model_type: modelTypes.value[key].model, model_ids: [...new Set(ids)] }))
  const settings = {
    icon: form.icon,
    color: form.color,
    title: form.title,
    message: form.message,
    notify_creator: form.notify_creator,
    recipients,
    ...(parameters.value.length ? { parameters: Object.fromEntries(parameters.value.map((p) => [p.key, Number(form.parameters[p.key] || 0)])) } : {}),
  }
  if (!isCreate.value) return { settings }
  return {
    name: form.name,
    description: form.description || null,
    settings: {
      ...settings,
      event: form.event,
      trigger: form.trigger,
      conditions: Object.entries(form.conditions).filter(([, value]) => value).map(([field, value]) => ({ field, operator: '=', value })),
    },
  }
}

const save = async () => {
  const ok = await confirmAction({
    title: isCreate.value ? '¿Desea crear la alerta?' : '¿Desea guardar la configuración?',
    text: isCreate.value ? 'La alerta nace activa y empieza a enviar avisos.' : `Se guardará la configuración de ${form.name}.`,
    confirmText: isCreate.value ? 'Sí, crear' : 'Sí, guardar',
  })
  if (!ok) return
  saving.value = true
  clear()
  try {
    const res = isCreate.value ? await NotificationTypeService.store(payload()) : await NotificationTypeService.update(props.id, payload())
    mark()
    emit('saved', res.data?.notification_type?.id ?? props.id)
  } catch (error) {
    handle(error)
  } finally {
    saving.value = false
  }
}

const cancel = async () => {
  if (await confirmLeave()) emit('cancel')
}

// Vista previa: las variables se ven con su nombre resaltado
const previewHtml = computed(() => {
  const doc = new DOMParser().parseFromString(`<div>${form.message ?? ''}</div>`, 'text/html')
  doc.querySelectorAll('span[data-variable]').forEach((el) => {
    const sample = doc.createElement('span')
    sample.className = 'notif-sample'
    sample.textContent = el.textContent
    el.replaceWith(sample)
  })
  return sanitizeMessage(doc.body.firstChild.innerHTML, true)
})
const validColor = computed(() => /^#[0-9A-F]{6}$/i.test(form.color || ''))
const onHex = (value) => {
  const digits = value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6)
  form.color = digits ? `#${digits}` : ''
}
const conditionError = computed(() => get('settings.conditions') || Object.entries(errors.value ?? {}).find(([k]) => k.startsWith('settings.conditions.'))?.[1]?.[0] || '')
</script>

<template>
  <LoadingForm v-if="loading" variant="form" />
  <form v-else novalidate @submit.prevent="save">
    <ErrorSummary :message="errorMessage" :errors="errors" :attributes="attributes" />

    <CRow>
      <!-- 1. Datos generales -->
      <CCol lg="5" class="mb-4">
        <CCard class="h-100">
          <CCardHeader class="d-flex align-items-center gap-2">
            <span class="notif-num">1</span><strong>{{ isCreate ? 'Nueva alerta' : 'Configurar alerta' }}</strong>
            <CBadge v-if="!isCreate && record?.event" color="secondary" class="ms-auto">{{ record.event.label }}</CBadge>
          </CCardHeader>
          <CCardBody>
            <template v-if="isCreate">
              <FormField v-if="events.length > 1" label="Evento" required :error="get('settings.event')">
                <CFormSelect v-model="form.event" @change="form.trigger = ''; onTrigger()">
                  <option v-for="e in events" :key="e.settings.key" :value="e.settings.key">{{ e.settings.label }}</option>
                </CFormSelect>
              </FormField>
              <FormField label="Disparador" required :error="get('settings.trigger')" :hint="events.length === 1 ? `Evento: ${events[0].settings.label}` : ''">
                <CFormSelect v-model="form.trigger" @change="onTrigger">
                  <option value="">Seleccione un disparador</option>
                  <option v-for="t in event?.settings.triggers ?? []" :key="t.key" :value="t.key">{{ t.label }}</option>
                </CFormSelect>
              </FormField>
              <FormField v-for="field in trigger?.fields ?? []" :key="field.key" :label="field.label" required :error="conditionError">
                <CFormSelect v-model="form.conditions[field.key]">
                  <option value="">Seleccione una opción</option>
                  <option v-for="option in field.options" :key="option.value ?? option" :value="option.value ?? option">{{ option.label ?? option }}</option>
                </CFormSelect>
              </FormField>
            </template>
            <template v-else>
              <FormField label="Disparador"><CFormInput :model-value="record?.trigger?.label" disabled /></FormField>
            </template>
            <FormField v-for="p in parameters" :key="p.key" :label="p.label" required :error="get(`settings.parameters.${p.key}`)">
              <CFormInput v-model="form.parameters[p.key]" type="number" :min="p.min ?? 1" />
            </FormField>
            <FormField :label="isCreate ? 'Nombre de la alerta' : 'Alerta'" :required="isCreate" :error="get('name')" :hint="isCreate ? 'En mayúsculas, por ejemplo SOLICITUD RECHAZADA.' : ''">
              <CFormInput v-model="form.name" :disabled="!isCreate" maxlength="100" @input="form.name = form.name.toUpperCase()" />
            </FormField>
            <FormField v-if="isCreate" label="Descripción" :error="get('description')">
              <CFormInput v-model="form.description" maxlength="255" @input="form.description = form.description.toUpperCase()" />
            </FormField>
            <FormField label="Título" required :error="get('settings.title')" hint="Empieza con mayúscula y el resto en minúsculas.">
              <CFormInput v-model="form.title" maxlength="120" placeholder="Título de la notificación" />
            </FormField>
            <CRow>
              <CCol sm="6">
                <FormField label="Ícono" required :error="get('settings.icon')">
                  <IconPicker v-model="form.icon" :color="form.color" :invalid="!!get('settings.icon')" />
                </FormField>
              </CCol>
              <CCol sm="6">
                <FormField label="Color" required :error="get('settings.color')">
                  <div class="d-flex gap-2">
                    <input type="color" class="form-control form-control-color" :value="validColor ? form.color : '#000000'" title="Elegir color" aria-label="Elegir color" @input="form.color = $event.target.value.toUpperCase()" />
                    <CFormInput :model-value="form.color" maxlength="7" placeholder="#RRGGBB" aria-label="Código del color" @update:model-value="onHex" />
                  </div>
                </FormField>
              </CCol>
            </CRow>
          </CCardBody>
        </CCard>
      </CCol>

      <!-- 2. Mensaje con sus variables -->
      <CCol lg="7" class="mb-4">
        <CCard class="h-100">
          <CCardHeader class="d-flex align-items-center gap-2"><span class="notif-num">2</span><strong>Mensaje</strong></CCardHeader>
          <CCardBody>
            <MessageEditor
              ref="editorRef"
              v-model="form.message"
              :field-types="fieldTypes"
              :field-formats="fieldFormats"
              :formats="formats"
              :invalid="!!get('settings.message')"
            />
            <div v-if="get('settings.message')" class="invalid-feedback d-block">{{ get('settings.message') }}</div>
            <div class="mt-3">
              <div class="small fw-semibold mb-2">Variables <span class="text-body-secondary fw-normal">(clic para insertar o arrástrela al mensaje)</span></div>
              <div v-if="!variables.length" class="small text-body-secondary">Elija un disparador para ver sus variables.</div>
              <CAccordion v-else :active-item-key="openTab" always-open>
                <CAccordionItem v-for="(tab, index) in variables" :key="tab.label" :item-key="index">
                  <CAccordionHeader>{{ tab.label }}</CAccordionHeader>
                  <CAccordionBody>
                    <div v-for="group in tab.groups" :key="group.title" class="mb-2">
                      <div class="small text-body-secondary mb-1">{{ group.title }}</div>
                      <div class="d-flex flex-wrap gap-2">
                        <button
                          v-for="field in group.fields"
                          :key="field.key"
                          type="button"
                          class="var-chip var-chip-option"
                          title="Clic para insertar o arrástrela al mensaje"
                          draggable="true"
                          @mousedown.prevent
                          @dragstart="dragVariable($event, field)"
                          @click="insertVariable(field)"
                        >{{ field.label }}</button>
                      </div>
                    </div>
                  </CAccordionBody>
                </CAccordionItem>
              </CAccordion>
            </div>
          </CCardBody>
        </CCard>
      </CCol>

      <!-- 3. Destinatarios -->
      <CCol lg="7" class="mb-4">
        <CCard class="h-100">
          <CCardHeader class="d-flex align-items-center gap-2">
            <span class="notif-num">3</span><strong>Destinatarios</strong>
            <CButton size="sm" color="primary" variant="outline" class="ms-auto" @click="adding = true"><CIcon :icon="cilPlus" class="me-1" />Agregar destinatarios</CButton>
          </CCardHeader>
          <CCardBody>
            <CFormSwitch v-model="form.notify_creator" label="Avisar también a quien creó el registro (por ejemplo, el dueño de la solicitud)" class="mb-3" />
            <div v-if="!summaryRows.length && !users.length" :class="['text-center text-body-secondary py-4 border rounded-3', { 'border-danger': recipientError }]">
              <CIcon :icon="cilPeople" size="xl" class="mb-2" />
              <div class="small">No hay destinatarios registrados{{ form.notify_creator ? ': solo le llegará a quien creó el registro' : '' }}</div>
            </div>
            <div v-else class="d-flex flex-column gap-2">
              <div v-for="row in summaryRows" :key="`${row.key}-${row.id}`" class="notif-list-row">
                <span class="notif-tile notif-tile-sm"><CIcon :icon="MODELS[row.key].icon" size="sm" /></span>
                <span class="flex-grow-1" style="min-width: 0">
                  <span class="d-block fw-semibold small text-truncate">{{ row.label }} <span class="text-body-secondary fw-normal">({{ row.chosen.length }}/{{ row.total }} {{ MODELS[row.key].noun }})</span></span>
                  <span class="d-flex flex-wrap gap-1 mt-1"><CBadge v-for="child in row.chosen" :key="child.value" color="light" text-color="dark" class="border">{{ child.label }}</CBadge></span>
                </span>
                <CButton size="sm" color="danger" variant="ghost" :aria-label="`Quitar ${row.label}`" @click="removeRow(row)"><CIcon :icon="cilX" /></CButton>
              </div>
              <div v-for="person in users" :key="person.value" class="notif-list-row">
                <CAvatar color="primary" text-color="white" size="sm">{{ (person.label || '?').charAt(0).toUpperCase() }}</CAvatar>
                <span class="flex-grow-1 small fw-semibold text-truncate">{{ person.label }}</span>
                <CButton size="sm" color="danger" variant="ghost" :aria-label="`Quitar a ${person.label}`" @click="removeUser(person.value)"><CIcon :icon="cilX" /></CButton>
              </div>
            </div>
            <div v-if="recipientError" class="invalid-feedback d-block mt-2">{{ recipientError }}</div>
          </CCardBody>
        </CCard>
      </CCol>

      <!-- Vista previa: el aviso y cómo se ve en la campana -->
      <CCol lg="5" class="mb-4">
        <CCard class="h-100">
          <CCardHeader><strong>Vista previa</strong></CCardHeader>
          <CCardBody>
            <div class="notif-preview-toast mb-3">
              <span class="notif-tile" :style="notificationColorStyle(form.color)"><CIcon :icon="notificationIcon(form.icon)" /></span>
              <div class="flex-grow-1" style="min-width: 0">
                <div class="d-flex justify-content-between gap-2"><span class="fw-bold small text-truncate">{{ form.title || 'Título' }}</span><span class="text-body-secondary" style="font-size: 0.72rem">ahora</span></div>
                <div class="notif-message notif-message-full small" :style="validColor ? { '--notif-color': form.color } : undefined" v-html="previewHtml" />
              </div>
            </div>
            <div class="border rounded-3 overflow-hidden">
              <div class="d-flex justify-content-between px-3 py-2 border-bottom small"><strong>Notificaciones</strong><span class="text-body-secondary">Marcar todas</span></div>
              <div class="notif-menu-item" data-unread="true">
                <span class="notif-tile" :style="notificationColorStyle(form.color)"><CIcon :icon="notificationIcon(form.icon)" /></span>
                <span class="flex-grow-1 text-start" style="min-width: 0">
                  <span class="d-block fw-semibold small text-truncate">{{ form.title || 'Título' }}</span>
                  <span class="notif-message">{{ plainText(previewHtml) }}</span>
                  <span class="d-block text-body-secondary mt-1" style="font-size: 0.72rem">hace 1 min</span>
                </span>
                <span class="notif-dot flex-shrink-0 align-self-center" />
              </div>
            </div>
          </CCardBody>
        </CCard>
      </CCol>
    </CRow>

    <RequiredNote />
    <div class="d-flex gap-2 justify-content-end">
      <CButton color="secondary" variant="outline" @click="cancel">Cancelar</CButton>
      <Button type="submit" :loading="saving" :icon="cilSave" :permission="isCreate ? 'notification_types.store' : 'notification_types.update'">Guardar</Button>
    </div>

    <RecipientModal
      :visible="adding"
      :models="MODELS"
      :selected="selected"
      :groups-of="groupsOf"
      :ensure-catalog="ensureCatalog"
      @confirm="(drafts) => { selected = { ...selected, ...drafts }; adding = false }"
      @close="adding = false"
    />
  </form>
</template>
