<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import dayjs from 'dayjs'
import SalesComplianceService from '@/services/SalesComplianceService'
import { errorMessage } from '@/utils/format'
import View from '@/components/templates/Production/SalesCompliance/SalesCompliance.vue'

// Cumplimiento de ventas de un día. Solo el día de hoy se actualiza solo; los anteriores ya están cerrados.
const STORAGE = 'sales-compliance-stores'
const today = ref(dayjs().format('YYYY-MM-DD'))
const date = ref(today.value)
const stores = ref(readStores()) // bodegas del filtro; vacío = todas
const data = ref(null)
const loading = ref(true)
const error = ref('')
const nextIn = ref(null) // segundos para la siguiente actualización

let request = 0
let ticker = null

function readStores() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE)) ?? []
  } catch {
    return []
  }
}

// Se actualiza en minutos exactos (4:00, 4:05…). Los segundos que faltan los da el servidor; si falló, se calculan aquí.
const schedule = (seconds = null) => {
  clearInterval(ticker)
  nextIn.value = null
  if (date.value !== today.value) return
  const every = (data.value?.refresh_minutes ?? 5) * 60
  const at = Date.now() + (seconds ?? every - ((Date.now() / 1000) % every) + 1) * 1000
  const tick = () => {
    nextIn.value = Math.max(0, Math.round((at - Date.now()) / 1000))
    if (!nextIn.value) load(true)
  }
  tick()
  ticker = setInterval(tick, 1000)
}

const load = async (silent = false) => {
  clearInterval(ticker)
  // Si la pantalla queda abierta de un día para otro, pasa sola al nuevo día
  const now = dayjs().format('YYYY-MM-DD')
  if (now > today.value) {
    const following = silent && date.value === today.value
    today.value = now
    if (following) {
      date.value = now // el watch vuelve a cargar
      return
    }
  }
  const id = ++request
  if (!silent) loading.value = true
  error.value = ''
  let seconds = null
  try {
    const res = await SalesComplianceService.all({ date: date.value, stores: stores.value })
    if (id !== request) return
    data.value = res.data.compliance
    seconds = data.value.next_in
  } catch (e) {
    if (id !== request) return
    error.value = e?.errors?.date?.[0] ?? errorMessage(e)
  }
  loading.value = false
  schedule(seconds)
}

const move = (days) => {
  const next = dayjs(date.value).add(days, 'day').format('YYYY-MM-DD')
  if (next <= today.value) date.value = next
}

watch(date, (value) => value && load())
let filterTimer = null
watch(stores, (value) => {
  localStorage.setItem(STORAGE, JSON.stringify(value))
  clearTimeout(filterTimer)
  filterTimer = setTimeout(() => load(true), 350)
}, { deep: true })

onMounted(() => load())
onBeforeUnmount(() => {
  request++
  clearInterval(ticker)
  clearTimeout(filterTimer)
})

const ctrl = reactive({ today, date, stores, data, loading, error, nextIn, load, move })
</script>

<template>
  <View :ctrl="ctrl" />
</template>
