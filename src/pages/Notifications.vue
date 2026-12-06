<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { cilCheckAlt } from '@coreui/icons'
import NotificationService from '@/services/NotificationService'
import { useAlertStore } from '@/stores/alertStore'
import { errorMessage } from '@/utils/format'
import { notificationColorStyle, notificationIcon, sanitizeMessage, timeAgo } from '@/utils/notificationAppearance'
import EmptyState from '@/components/UI/templates/EmptyState.vue'
import Pagination from '@/components/UI/templates/Pagination.vue'
import Skeleton from '@/components/UI/templates/Skeleton.vue'

// Todas mis notificaciones: las mismas de la campana, por páginas, con filtro de sin leer
const router = useRouter()
const alerts = useAlertStore()
const items = ref([])
const loading = ref(true)
const unread = ref(0)
const onlyUnread = ref(false)
const pagination = reactive({ sizes: [10, 25, 50, 100], per_page: 10, total: 0, count: 0, current_page: 1, total_pages: 1 })

const load = async () => {
  loading.value = true
  try {
    const res = await NotificationService.all({ page: pagination.current_page, per_page: pagination.per_page, ...(onlyUnread.value ? { unread: 1 } : {}) })
    items.value = res.data.notifications
    Object.assign(pagination, res.data.meta.pagination)
    unread.value = res.data.meta.unread
  } catch (error) {
    items.value = []
    alerts.error(errorMessage(error))
  } finally {
    loading.value = false
  }
}

const setPage = (page) => {
  pagination.current_page = page
  load()
}
const onPerPage = (value) => {
  pagination.per_page = Number(value)
  setPage(1)
}
const onFilter = (value) => {
  onlyUnread.value = value
  setPage(1)
}

const open = async (item) => {
  try {
    if (!item.read_at) {
      await NotificationService.update(item.id)
      item.read_at = new Date().toISOString()
      unread.value = Math.max(0, unread.value - 1)
    }
    if (item.path) router.push(item.path)
  } catch (error) {
    alerts.error(errorMessage(error))
  }
}

const markAll = async () => {
  try {
    await NotificationService.updateAll()
    load()
  } catch (error) {
    alerts.error(errorMessage(error))
  }
}

onMounted(load)
</script>

<template>
  <CCard class="fade-in">
    <CCardHeader class="d-flex justify-content-between align-items-center">
      <strong>Notificaciones</strong>
      <CButton size="sm" color="primary" variant="outline" :disabled="unread === 0" @click="markAll"><CIcon :icon="cilCheckAlt" class="me-1" />Marcar todas como leídas</CButton>
    </CCardHeader>
    <CCardBody>
      <div class="list-summary">
        <div class="list-summary-tools">
          <CFormSwitch :model-value="onlyUnread" label="Solo sin leer" @update:model-value="onFilter" />
        </div>
        <small class="text-body-secondary">{{ unread }} sin leer</small>
      </div>

      <Skeleton v-if="loading" variant="table" />
      <EmptyState v-else-if="!items.length" :text="onlyUnread ? 'No tienes notificaciones sin leer.' : 'No tienes notificaciones.'" />
      <div v-else class="border rounded-3 overflow-hidden fade-in">
        <button v-for="item in items" :key="item.id" type="button" class="notif-menu-item" :data-unread="!item.read_at" @click="open(item)">
          <span class="notif-tile" :style="notificationColorStyle(item.notification_type?.settings?.color)"><CIcon :icon="notificationIcon(item.notification_type?.settings?.icon)" /></span>
          <span class="flex-grow-1 text-start" style="min-width: 0">
            <span class="d-flex justify-content-between gap-2">
              <span class="fw-semibold">{{ item.title }}</span>
              <small class="text-body-secondary text-nowrap" :title="item.created_at">{{ timeAgo(item.created_at) }}</small>
            </span>
            <span class="notif-message notif-message-full" v-html="sanitizeMessage(item.message)" />
          </span>
          <span v-if="!item.read_at" class="notif-dot flex-shrink-0 align-self-center" />
        </button>
      </div>

      <Pagination v-if="!loading && items.length" :pagination="pagination" @page="setPage" @per-page="onPerPage" />
    </CCardBody>
  </CCard>
</template>
