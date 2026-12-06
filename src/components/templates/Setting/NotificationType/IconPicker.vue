<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { cilChevronBottom, cilChevronLeft, cilChevronRight, cilSearch } from '@coreui/icons'
import { NOTIFICATION_ICONS, notificationColorStyle, notificationIcon } from '@/utils/notificationAppearance'

// Selector del ícono de la alerta (como Kanri, con íconos de CoreUI): buscador y páginas de íconos
const props = defineProps({ modelValue: String, color: String, invalid: Boolean })
const emit = defineEmits(['update:modelValue'])

const PER_PAGE = 48
const names = Object.keys(NOTIFICATION_ICONS)
const open = ref(false)
const search = ref('')
const page = ref(1)
const root = ref(null)

const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  return names.filter((name) => name.toLowerCase().includes(term))
})
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PER_PAGE)))
const shown = computed(() => filtered.value.slice((page.value - 1) * PER_PAGE, page.value * PER_PAGE))
watch(search, () => (page.value = 1))

const choose = (name) => {
  emit('update:modelValue', name)
  open.value = false
}

// Se cierra al hacer clic fuera o con Escape
const onDocument = (event) => {
  if (event.type === 'keydown' ? event.key === 'Escape' : !root.value?.contains(event.target)) open.value = false
}
watch(open, (value) => {
  const method = value ? 'addEventListener' : 'removeEventListener'
  document[method]('mousedown', onDocument)
  document[method]('keydown', onDocument)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocument)
  document.removeEventListener('keydown', onDocument)
})
</script>

<template>
  <div ref="root" class="position-relative">
    <button type="button" :class="['form-select text-start d-flex align-items-center gap-2', { 'is-invalid': invalid }]" style="background-image: none" :aria-expanded="open" @click="open = !open">
      <span class="notif-tile notif-tile-sm" :style="notificationColorStyle(color)"><CIcon :icon="notificationIcon(modelValue)" size="sm" /></span>
      <span class="flex-grow-1 text-truncate">{{ modelValue || 'Selecciona un ícono...' }}</span>
      <CIcon :icon="cilChevronBottom" size="sm" class="text-body-secondary" />
    </button>
    <div v-if="open" class="notif-icon-menu shadow">
      <div class="list-header-search mb-2 w-100">
        <CIcon :icon="cilSearch" class="list-header-search-icon" />
        <CFormInput v-model="search" size="sm" type="search" placeholder="Buscar (bell, check, user...)" aria-label="Buscar ícono" />
      </div>
      <div class="notif-icon-grid">
        <button v-for="name in shown" :key="name" type="button" class="notif-icon-option" :data-active="modelValue === name" :title="name" :aria-label="name" @click="choose(name)">
          <CIcon :icon="NOTIFICATION_ICONS[name]" />
        </button>
        <div v-if="!shown.length" class="text-body-secondary small p-3 text-center" style="grid-column: 1 / -1">No se encontraron íconos.</div>
      </div>
      <div class="d-flex justify-content-between align-items-center mt-2 small">
        <CButton size="sm" color="secondary" variant="ghost" :disabled="page === 1" aria-label="Anterior" @click="page--"><CIcon :icon="cilChevronLeft" size="sm" /></CButton>
        <span class="text-body-secondary">{{ page }} de {{ totalPages }} · {{ filtered.length }}</span>
        <CButton size="sm" color="secondary" variant="ghost" :disabled="page === totalPages" aria-label="Siguiente" @click="page++"><CIcon :icon="cilChevronRight" size="sm" /></CButton>
      </div>
    </div>
  </div>
</template>
