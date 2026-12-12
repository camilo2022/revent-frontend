<script setup>
import ResourceScreen from '@/components/UI/templates/ResourceScreen.vue'
import StoreBudgetPanel from '@/components/templates/Production/StoreBudget/StoreBudgetPanel.vue'
import { configuration } from './configuration.vue'

defineProps({ ctrl: { type: Object, required: true } })
</script>

<template>
  <ResourceScreen :ctrl="ctrl" :config="configuration">
    <template #panel="{ row, back }"><StoreBudgetPanel :store="row" @back="back" /></template>
  </ResourceScreen>
</template>
