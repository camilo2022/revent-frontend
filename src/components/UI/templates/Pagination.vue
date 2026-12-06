<script setup>
import { computed } from 'vue'
import { cilChevronLeft, cilChevronRight } from '@coreui/icons'

// Pie de tabla: resumen, tamaño de página y páginas. `pagination` viene del controlador.
// showSummary en false cuando la lista ya muestra el resumen arriba (ResourceIndex)
const props = defineProps({ pagination: { type: Object, required: true }, showSummary: { type: Boolean, default: true } })
const emit = defineEmits(['page', 'per-page'])

const pages = computed(() => {
  const { current_page: c, total_pages: t } = props.pagination
  const from = Math.max(1, c - 2)
  const to = Math.min(t, c + 2)
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
})
const summary = computed(() => {
  const { total, count, current_page, per_page } = props.pagination
  if (total == null) return `Página ${current_page}`
  const start = total ? (current_page - 1) * per_page + 1 : 0
  return `Mostrando ${start}-${start + count - (count ? 1 : 0)} de ${total}`
})
</script>

<template>
  <!-- Pie de lista de Kanri: "Ver N registros por página" a la izquierda y la paginación a la derecha -->
  <div class="list-footer">
    <div class="d-flex flex-wrap align-items-center gap-3">
      <label class="d-flex align-items-center gap-2 small text-body-secondary mb-0">
        Ver
        <CFormSelect size="sm" class="per-page-select" :model-value="pagination.per_page" aria-label="Registros por página" @update:model-value="emit('per-page', $event)">
          <option v-for="s in pagination.sizes" :key="s" :value="s">{{ s }}</option>
        </CFormSelect>
        registros por página
      </label>
      <small v-if="showSummary" class="text-body-secondary font-inter">{{ summary }}</small>
    </div>
    <CPagination class="mb-0" size="sm" aria-label="Paginación">
      <CPaginationItem :disabled="pagination.current_page <= 1" aria-label="Anterior" @click="emit('page', pagination.current_page - 1)"><CIcon :icon="cilChevronLeft" size="sm" /></CPaginationItem>
      <CPaginationItem v-for="p in pages" :key="p" :active="p === pagination.current_page" @click="emit('page', p)">{{ p }}</CPaginationItem>
      <CPaginationItem :disabled="pagination.current_page >= pagination.total_pages" aria-label="Siguiente" @click="emit('page', pagination.current_page + 1)"><CIcon :icon="cilChevronRight" size="sm" /></CPaginationItem>
    </CPagination>
  </div>
</template>
