<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import dayjs from 'dayjs'
import SalesComparisonService from '@/services/SalesComparisonService'
import { errorMessage } from '@/utils/format'
import View from '@/components/templates/Production/SalesComparison/SalesComparison.vue'

// Comparativo de ventas: el mes al corte frente a otro mes (por defecto el anterior) y al mismo mes del año pasado
const today = dayjs().format('YYYY-MM-DD')
const thisMonth = dayjs().format('YYYY-MM')
const month = ref(thisMonth)
const cut = ref(today)
const useBase = ref(true)
const base = ref(dayjs().subtract(1, 'month').format('YYYY-MM'))
const data = ref(null)
const loading = ref(true)
const error = ref('')

let request = 0

// El corte va dentro del mes: el mes en curso hasta hoy, uno pasado hasta su último día
const lastCut = (value) => (value === thisMonth ? today : dayjs(`${value}-01`).endOf('month').format('YYYY-MM-DD'))

const load = async () => {
  if (!month.value || !cut.value || (useBase.value && !base.value)) return
  const id = ++request
  loading.value = true
  error.value = ''
  try {
    const res = await SalesComparisonService.all({ month: month.value, cut: cut.value, base: useBase.value ? base.value : null })
    if (id !== request) return
    data.value = res.data.comparison
  } catch (e) {
    if (id !== request) return
    error.value = Object.values(e?.errors ?? {})[0]?.[0] ?? errorMessage(e)
  }
  loading.value = false
}

watch(month, (value) => {
  if (!value) return
  cut.value = lastCut(value) // el watch de cut vuelve a cargar
  base.value = dayjs(`${value}-01`).subtract(1, 'month').format('YYYY-MM')
})
watch([cut, base, useBase], () => load())

onMounted(() => load())
onBeforeUnmount(() => { request++ })

const ctrl = reactive({ today, thisMonth, month, cut, useBase, base, data, loading, error, load, lastCut })
</script>

<template>
  <View :ctrl="ctrl" />
</template>
