<script setup>
import { cilInbox } from '@coreui/icons'

defineProps({ text: { type: String, default: 'No hay registros para mostrar.' } })
</script>

<template>
  <div class="empty-state text-center text-body-secondary py-5">
    <!-- Ícono de CoreUI en un círculo suave (en vez de la ilustración) -->
    <span class="empty-state-icon mb-3"><CIcon :icon="cilInbox" size="3xl" /></span>
    <div class="fw-semibold font-inter">{{ text }}</div>
    <slot />
  </div>
</template>
