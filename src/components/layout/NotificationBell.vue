<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { cilBell, cilBellExclamation, cilCheckAlt, cilVolumeHigh, cilVolumeOff } from '@coreui/icons'
import NotificationService from '@/services/NotificationService'
import { useUiStore } from '@/stores/uiStore'
import { requestNotificationPermission, showBrowserNotification } from '@/utils/browserNotification'
import { notificationColorStyle, notificationIcon, plainText, sanitizeMessage, timeAgo } from '@/utils/notificationAppearance'
import { playNotificationSound } from '@/utils/notificationSound'

// Campana del encabezado (como Kanri): número sin leer, lista con desplazamiento infinito, marcar una o todas como leídas
// y sonido al llegar una nueva. Sin servidor de difusión (Reverb) se consulta cada minuto y al volver a la pestaña.
const PER_PAGE = 10
const POLL_MS = 60000

const router = useRouter()
const ui = useUiStore()
const items = ref([])
const pagination = ref(null)
const unread = ref(0)
const loading = ref(true)
const loadingMore = ref(false)
const visible = ref(false)
let timer = null

const hasMore = computed(() => pagination.value && pagination.value.current_page < pagination.value.total_pages)

const fetchPage = async (page) => (await NotificationService.all({ page, per_page: PER_PAGE })).data

const loadFirstPage = async () => {
  try {
    const data = await fetchPage(1)
    items.value = data.notifications
    pagination.value = data.meta.pagination
    unread.value = data.meta.unread
  } catch {
    // la campana no interrumpe la pantalla si falla
  } finally {
    loading.value = false
  }
}

// Trae la primera página sin perder las ya cargadas; si llegó algo nuevo sin leer, suena y avisa
const refreshFirstPage = async () => {
  try {
    const data = await fetchPage(1)
    const known = new Set(items.value.map((item) => item.id))
    const fresh = data.notifications.filter((item) => !known.has(item.id) && !item.read_at)
    const ids = new Set(data.notifications.map((item) => item.id))
    items.value = [...data.notifications, ...items.value.filter((item) => !ids.has(item.id))]
    pagination.value ??= data.meta.pagination
    if (fresh.length && data.meta.unread > unread.value) {
      if (ui.notificationSound) playNotificationSound()
      showBrowserNotification({ id: fresh[0].id, title: fresh[0].title, body: plainText(fresh[0].message), onClick: () => open(fresh[0]) })
    }
    unread.value = data.meta.unread
  } catch {
    // se intenta de nuevo en la siguiente consulta
  }
}

const loadMore = async () => {
  if (loadingMore.value || !hasMore.value) return
  loadingMore.value = true
  try {
    const data = await fetchPage(pagination.value.current_page + 1)
    const ids = new Set(items.value.map((item) => item.id))
    items.value = [...items.value, ...data.notifications.filter((item) => !ids.has(item.id))]
    pagination.value = data.meta.pagination
    unread.value = data.meta.unread
  } catch {
    // se puede volver a intentar al desplazar
  } finally {
    loadingMore.value = false
  }
}

const onScroll = (event) => {
  const el = event.currentTarget
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 60) loadMore()
}

const markAsRead = async (item) => {
  if (item.read_at) return
  await NotificationService.update(item.id)
  item.read_at = new Date().toISOString()
  unread.value = Math.max(0, unread.value - 1)
}

const markAllAsRead = async () => {
  await NotificationService.updateAll({ per_page: PER_PAGE })
  const now = new Date().toISOString()
  items.value.forEach((item) => (item.read_at ??= now))
  unread.value = 0
}

// Al abrir una notificación queda leída y lleva a su pantalla
const open = async (item) => {
  try {
    await markAsRead(item)
  } catch {
    // aunque no se marque, se navega
  }
  visible.value = false
  if (item.path) router.push(item.path)
}

const seeAll = () => {
  visible.value = false
  router.push('/notifications')
}

const onVisibility = () => !document.hidden && refreshFirstPage()

onMounted(() => {
  loadFirstPage()
  timer = setInterval(refreshFirstPage, POLL_MS)
  document.addEventListener('visibilitychange', onVisibility)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisibility)
})
</script>

<template>
  <CDropdown variant="nav-item" placement="bottom-end" :auto-close="'outside'" :visible="visible" @show="visible = true" @hide="visible = false">
    <CDropdownToggle :caret="false" class="position-relative" aria-label="Notificaciones" title="Notificaciones" @click="requestNotificationPermission">
      <span :class="['d-inline-flex', { 'notif-bell-ring': unread > 0 }]"><CIcon :icon="unread > 0 ? cilBellExclamation : cilBell" size="lg" /></span>
      <span v-if="unread > 0" class="notif-badge">{{ unread > 9 ? '9+' : unread }}</span>
    </CDropdownToggle>
    <CDropdownMenu class="p-0 overflow-hidden notif-menu">
      <div class="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
        <strong>Notificaciones</strong>
        <div class="d-flex align-items-center gap-1">
          <CButton size="sm" color="secondary" variant="ghost" :title="ui.notificationSound ? 'Silenciar el sonido' : 'Activar el sonido'" :aria-label="ui.notificationSound ? 'Silenciar el sonido' : 'Activar el sonido'" @click="ui.notificationSound = !ui.notificationSound">
            <CIcon :icon="ui.notificationSound ? cilVolumeHigh : cilVolumeOff" />
          </CButton>
          <CButton size="sm" color="primary" variant="ghost" :disabled="unread === 0" @click="markAllAsRead"><CIcon :icon="cilCheckAlt" class="me-1" />Marcar todas</CButton>
        </div>
      </div>
      <div class="notif-menu-list" @scroll="onScroll">
        <template v-if="loading">
          <div v-for="n in 3" :key="n" class="d-flex gap-3 px-3 py-3 placeholder-glow">
            <span class="placeholder rounded-3 flex-shrink-0" style="width: 40px; height: 40px" />
            <span class="flex-grow-1"><span class="placeholder col-6 d-block mb-2" /><span class="placeholder col-12 d-block" /></span>
          </div>
        </template>
        <div v-else-if="!items.length" class="text-center text-body-secondary px-3 py-5 small">No tienes notificaciones</div>
        <button v-for="item in items" :key="item.id" type="button" class="notif-menu-item" :data-unread="!item.read_at" @click="open(item)">
          <span class="notif-tile" :style="notificationColorStyle(item.notification_type?.settings?.color)"><CIcon :icon="notificationIcon(item.notification_type?.settings?.icon)" /></span>
          <span class="flex-grow-1 text-start" style="min-width: 0">
            <span class="d-block fw-semibold small">{{ item.title }}</span>
            <span class="notif-message" v-html="sanitizeMessage(item.message)" />
            <span class="d-block text-body-secondary mt-1" style="font-size: 0.72rem">{{ timeAgo(item.created_at) }}</span>
          </span>
          <span v-if="!item.read_at" class="notif-dot flex-shrink-0 align-self-center" />
        </button>
        <div v-if="loadingMore" class="d-flex justify-content-center align-items-center gap-2 py-3 small"><CSpinner size="sm" /> Cargando más notificaciones</div>
        <div v-else-if="!loading && items.length && !hasMore" class="text-center text-body-secondary py-2 small">No hay más notificaciones</div>
      </div>
      <div class="border-top text-center py-2">
        <CButton size="sm" color="primary" variant="ghost" @click="seeAll">Ver todas</CButton>
      </div>
    </CDropdownMenu>
  </CDropdown>
</template>
