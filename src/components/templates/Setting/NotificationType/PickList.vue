<script setup>
import { computed, ref } from 'vue'
import { cilChevronBottom, cilChevronRight, cilSearch } from '@coreui/icons'

// Lista para elegir destinatarios (como Kanri): grupos plegables con casilla de "todos" (permisos de cada rol, cargos de
// cada área) o lista plana (usuarios), con buscador
const props = defineProps({ groups: { type: Array, required: true }, ids: { type: Array, required: true }, flat: Boolean })
const emit = defineEmits(['change'])

const search = ref('')
const expanded = ref([])

const visible = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (!term) return props.groups
  return props.groups
    .map((group) => (group.label.toLowerCase().includes(term) ? group : { ...group, children: group.children.filter((child) => child.label.toLowerCase().includes(term)) }))
    .filter((group) => group.children.length)
})

const isOpen = (group) => props.flat || search.value.trim() !== '' || expanded.value.includes(group.id)
const toggleOpen = (id) => (expanded.value = expanded.value.includes(id) ? expanded.value.filter((item) => item !== id) : [...expanded.value, id])
const chosenOf = (group) => group.children.filter((child) => props.ids.includes(child.value))
const allChosen = (group) => group.children.every((child) => props.ids.includes(child.value))

const toggleGroup = (group) => {
  const values = group.children.map((child) => child.value)
  emit('change', allChosen(group) ? props.ids.filter((id) => !values.includes(id)) : [...props.ids, ...values.filter((value) => !props.ids.includes(value))])
}
const toggleItem = (value) => emit('change', props.ids.includes(value) ? props.ids.filter((id) => id !== value) : [...props.ids, value])
</script>

<template>
  <div>
    <div class="list-header-search mb-2 w-100">
      <CIcon :icon="cilSearch" class="list-header-search-icon" />
      <CFormInput v-model="search" type="search" placeholder="Buscar..." aria-label="Buscar" />
    </div>
    <div class="notif-pick-list">
      <template v-if="visible.length">
        <div v-for="group in visible" :key="group.id" class="border-bottom">
          <template v-if="!flat">
            <div class="notif-pick-head" role="button" tabindex="0" :aria-expanded="isOpen(group)" @click="toggleOpen(group.id)" @keydown.enter.prevent="toggleOpen(group.id)">
              <CIcon :icon="isOpen(group) ? cilChevronBottom : cilChevronRight" size="sm" />
              <span class="flex-grow-1 text-truncate">{{ group.label }}</span>
              <CBadge color="secondary" class="me-2">{{ chosenOf(group).length }}/{{ group.children.length }}</CBadge>
              <CFormCheck
                :model-value="allChosen(group)"
                :indeterminate="chosenOf(group).length > 0 && !allChosen(group)"
                :aria-label="`Seleccionar todo ${group.label}`"
                @click.stop
                @change="toggleGroup(group)"
              />
            </div>
          </template>
          <div v-if="isOpen(group)">
            <label v-for="child in group.children" :key="child.value" :class="['notif-pick-item', { 'ps-3': flat }]">
              <span class="flex-grow-1 text-truncate">{{ child.label }}</span>
              <CFormCheck :model-value="ids.includes(child.value)" @change="toggleItem(child.value)" />
            </label>
          </div>
        </div>
      </template>
      <div v-else class="text-body-secondary small p-3 text-center">No se encontraron resultados.</div>
    </div>
  </div>
</template>
