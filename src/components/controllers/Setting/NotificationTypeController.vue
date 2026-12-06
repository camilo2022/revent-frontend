<script setup>
import View from '@/components/templates/Setting/NotificationType/NotificationType.vue'
import { configuration } from '@/components/templates/Setting/NotificationType/configuration.vue'
import Model from '@/models/NotificationType'
import Service from '@/services/NotificationTypeService'
import { useResourceController } from '@/composables/useResourceController'

const ctrl = useResourceController({ service: Service, Model, configuration })
</script>

<template>
  <View :ctrl="ctrl" />
</template>
