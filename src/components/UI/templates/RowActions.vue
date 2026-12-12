<script setup>
import { ref } from 'vue'
import { cilHistory, cilApplications, cilHome, cilList, cilLockLocked, cilMoney, cilSitemap, cilPencil, cilReload, cilSearch, cilTrash } from '@coreui/icons'
import { useAuthStore } from '@/stores/authStore'
import AuditTimeline from './AuditTimeline.vue'

// Acciones de una fila según la configuración y los permisos del usuario
const props = defineProps({ ctrl: { type: Object, required: true }, config: { type: Object, required: true }, row: { type: Object, required: true } })
// Ícono de cada acción extra según su panel
const panelIcons = { permissions: cilLockLocked, submodules: cilList, subcategories: cilSitemap, stores: cilHome, budgets: cilMoney }
const auth = useAuthStore()
const auditOpen = ref(false)
const rowTitle = () => props.row.name ?? props.row.code ?? props.row.consecutive ?? props.row.username ?? ''
const perm = (action) => (props.config.permission ? `${props.config.permission}.${action}` : '')
const title = (t) => `${t} ${props.config.singular}`
// Sin permiso el botón se ve desactivado y avisa con su ayuda
const hint = (allowed, text) => (allowed ? text : 'No tienes permiso para esta acción')
// Regla opcional por registro (config.rowCan): oculta lo que no aplica a esa fila, ej. editar una solicitud ya en gestión
const rowAllows = (action) => props.config.rowCan?.(action, props.row) ?? true
</script>

<template>
  <!-- Botones de acción de Kanri: cuadrados con fondo suave del color de cada acción -->
  <div class="d-inline-flex gap-2 flex-wrap justify-content-center">
    <button v-if="config.show" type="button" class="action-btn show-btn" :disabled="!auth.can(perm('find'))" :title="hint(auth.can(perm('find')), title('Ver'))" :aria-label="title('Ver')" @click="ctrl.goShow(row)"><CIcon :icon="cilSearch" /></button>
    <button
      v-if="ctrl.service?.base"
      type="button"
      class="action-btn timeline-btn"
      :disabled="!auth.can('audits.find')"
      :title="hint(auth.can('audits.find'), 'Auditoría del registro')" aria-label="Auditoría del registro"
      @click="auditOpen = true"
    ><CIcon :icon="cilHistory" /></button>
    <AuditTimeline v-if="auditOpen" :base="ctrl.service.base" :id="row.id" :title="rowTitle()" @close="auditOpen = false" />
    <template v-if="row.deleted_at">
      <button v-if="rowAllows('restore')" type="button" class="action-btn restore-btn" :disabled="!auth.can(perm('restore'))" :title="hint(auth.can(perm('restore')), title('Restaurar'))" :aria-label="title('Restaurar')" @click="ctrl.restore(row)"><CIcon :icon="cilReload" /></button>
    </template>
    <template v-else-if="!config.readonly">
      <template v-for="a in config.extraActions" :key="a.label">
        <button type="button" class="action-btn permisos-btn" :disabled="!auth.can(a.permission)" :title="hint(auth.can(a.permission), a.label)" :aria-label="a.label" @click="ctrl.goPanel(a.panel, row)"><CIcon :icon="a.sub ? cilList : (panelIcons[a.panel] ?? cilApplications)" /></button>
      </template>
      <button v-if="rowAllows('update')" type="button" class="action-btn edit-btn" :disabled="!auth.can(perm('update'))" :title="hint(auth.can(perm('update')), title('Editar'))" :aria-label="title('Editar')" @click="ctrl.goEdit(row)"><CIcon :icon="cilPencil" /></button>
      <button v-if="!config.noDelete && rowAllows('delete')" type="button" class="action-btn delete-btn" :disabled="!auth.can(perm('delete'))" :title="hint(auth.can(perm('delete')), title('Eliminar'))" :aria-label="title('Eliminar')" @click="ctrl.remove(row)"><CIcon :icon="cilTrash" /></button>
    </template>
  </div>
</template>
