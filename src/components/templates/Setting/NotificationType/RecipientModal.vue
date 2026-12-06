<script setup>
import { computed, ref, watch } from 'vue'
import { cilCheckAlt } from '@coreui/icons'
import PickList from './PickList.vue'

// Agregar destinatarios (como Kanri): se elige el modelo (roles, áreas o usuarios) y sus registros; se confirma con Agregar
const props = defineProps({
  visible: Boolean,
  models: { type: Object, required: true },
  selected: { type: Object, required: true },
  groupsOf: { type: Function, required: true },
  ensureCatalog: { type: Function, required: true },
})
const emit = defineEmits(['confirm', 'close'])

const key = ref(Object.keys(props.models)[0])
const drafts = ref({})
const draft = computed(() => drafts.value[key.value] ?? props.selected[key.value] ?? [])
const groups = computed(() => props.groupsOf(key.value))

watch(() => [props.visible, key.value], () => props.visible && props.ensureCatalog(key.value), { immediate: true })

const close = () => {
  drafts.value = {}
  emit('close')
}
const confirm = () => {
  emit('confirm', drafts.value)
  drafts.value = {}
}
</script>

<template>
  <CModal teleport :visible="visible" alignment="center" backdrop="static" @close="close">
    <CModalHeader><CModalTitle>Agregar destinatarios</CModalTitle></CModalHeader>
    <CModalBody>
      <CButtonGroup class="w-100 mb-3" role="group" aria-label="Tipo de destinatario">
        <CButton v-for="(model, modelKey) in models" :key="modelKey" :color="key === modelKey ? 'primary' : 'secondary'" variant="outline" @click="key = modelKey">
          <CIcon :icon="model.icon" class="me-1" />{{ model.title }}
        </CButton>
      </CButtonGroup>
      <div v-if="groups === null" class="d-flex align-items-center gap-2 justify-content-center py-4 small"><CSpinner size="sm" /> Cargando...</div>
      <PickList v-else :key="key" :groups="groups" :ids="draft" :flat="key === 'user'" @change="(ids) => (drafts = { ...drafts, [key]: ids })" />
    </CModalBody>
    <CModalFooter>
      <div class="me-auto small text-body-secondary">{{ draft.length }} {{ draft.length === 1 ? 'seleccionado' : 'seleccionados' }}</div>
      <CButton color="secondary" variant="outline" @click="close">Cancelar</CButton>
      <CButton color="primary" @click="confirm"><CIcon :icon="cilCheckAlt" class="me-1" />Agregar</CButton>
    </CModalFooter>
  </CModal>
</template>
