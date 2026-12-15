<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cilArrowBottom, cilArrowTop } from '@coreui/icons'
import { money as currency } from '@/utils/format'
import EmptyState from '@/components/UI/templates/EmptyState.vue'
import Skeleton from '@/components/UI/templates/Skeleton.vue'

// Comparativo de ventas por tienda: venta al corte, diferencia, crecimiento y veces más frente al mes comparado y al año anterior
const props = defineProps({ ctrl: { type: Object, required: true } })

const money = (n) => currency(n).replace(/\s/g, '')
const short = (n) => (Math.abs(n) >= 1e9 ? `${(n / 1e9).toLocaleString('es-CO', { maximumFractionDigits: 2 })} mil M` : `${Math.round(n / 1e6).toLocaleString('es-CO')}M`)
const pct = (n) => `${n > 0 ? '+' : ''}${Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })}%`
const times = (n) => Number(n).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)
const monthName = (value) => capital(new Date(`${value}-15T12:00:00`).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }))
const monthShort = (value) => capital(new Date(`${value}-15T12:00:00`).toLocaleDateString('es-CO', { month: 'short', year: 'numeric' }).replace('.', ''))

const data = computed(() => props.ctrl.data)
const total = computed(() => data.value.total)
const periods = computed(() => data.value.periods)
const label = (period) => `${monthName(period.month)} al ${period.last_day}`
const subtitle = computed(() => {
  if (!data.value) return 'Ventas con IVA, menos notas crédito.'
  const at = data.value.is_today && data.value.clock ? `hoy a las ${data.value.clock}, y los otros meses hasta la misma hora` : `el ${data.value.cut_day}`
  return `${monthName(data.value.month)} al corte de ${at}. Ventas con IVA, menos notas crédito.`
})
const warnings = computed(() => [periods.value.previous, periods.value.last_year]
  .filter((period) => period && !period.available)
  .map((period) => (period.reason === 'future' ? `${monthName(period.month)} todavía no ha empezado.` : `Las ventas de ${monthName(period.month)} todavía no están sincronizadas.`)))

// Tiendas que venden más que el año anterior, entre las que tenían venta ese mes
const compared = computed(() => data.value.stores.filter((store) => store.growth_year !== null))
const growing = computed(() => compared.value.filter((store) => store.growth_year > 0).length)
const fresh = computed(() => data.value.stores.filter((store) => store.growth_year === null && store.sales > 0).length)

/* ---------------------------------------------------------------- Tabla */

// Por defecto, de la que más crece frente al año anterior a la que menos, como el reporte de siempre
const sort = ref({ key: 'growth_year', dir: -1 })
const columns = computed(() => [
  { key: 'name', title: 'Tienda', text: true },
  periods.value.previous && { key: 'previous', title: 'Venta', sub: monthShort(periods.value.previous.month), kind: 'money' },
  { key: 'last_year', title: 'Venta', sub: monthShort(periods.value.last_year.month), kind: 'money' },
  { key: 'sales', title: 'Venta', sub: monthShort(periods.value.current.month), kind: 'money', main: true },
  periods.value.previous && { key: 'difference_month', title: 'Diferencia', sub: 'mes', kind: 'diff' },
  { key: 'difference_year', title: 'Diferencia', sub: 'año', kind: 'diff' },
  periods.value.previous && { key: 'growth_month', title: 'Crecimiento', sub: 'mes', kind: 'growth' },
  { key: 'growth_year', title: 'Crecimiento', sub: 'año', kind: 'growth' },
  periods.value.previous && { key: 'times_month', title: 'Veces más', sub: 'mensual', kind: 'times' },
  { key: 'times_year', title: 'Veces más', sub: 'anual', kind: 'times' },
].filter(Boolean))
const rows = computed(() => [...data.value.stores].sort((a, b) => {
  const { key, dir } = sort.value
  const [x, y] = [a[key], b[key]]
  // Sin dato para comparar van al final, en cualquier sentido
  if (x === null && y === null) return b.sales - a.sales
  if (x === null) return 1
  if (y === null) return -1
  return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir
}))
const sortBy = (column) => {
  sort.value = sort.value.key === column.key ? { key: column.key, dir: -sort.value.dir } : { key: column.key, dir: column.text ? 1 : -1 }
}
const empty = (column, row, isTotal) => (column.key === 'growth_year' && !isTotal && row.sales > 0 && periods.value.last_year.available ? 'Nueva' : '—')

/* ---------------------------------------------------------------- Gráfica: venta acumulada por día (canvas) */

const SERIES = [
  { key: 'current', color: '#111827', width: 3 },
  { key: 'previous', color: '#0284c7', width: 2.5 },
  { key: 'last_year', color: '#9ca3af', width: 2.5, dash: [6, 5] },
]
const series = computed(() => {
  if (!data.value) return []
  return SERIES.map((s) => ({ ...s, period: periods.value[s.key] }))
    .filter((s) => s.period && s.period.available && Object.keys(s.period.daily).length)
    .map((s) => {
      let sum = 0
      return { ...s, points: Object.entries(s.period.daily).map(([day, amount]) => [Number(day), (sum += amount)]) }
    })
})
const canvas = ref(null)
const hover = ref(null) // { day, left, rows }
let geometry = null

function draw() {
  const node = canvas.value
  if (!node || !series.value.length) return
  const ratio = window.devicePixelRatio || 1
  const W = node.clientWidth
  const H = 260
  node.width = W * ratio
  node.height = H * ratio
  const ctx = node.getContext('2d')
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const style = getComputedStyle(node)
  const [L, R, T, B] = [64, 16, 12, 28]
  const days = Math.max(...series.value.map((s) => s.period.last_day), 2)
  const max = Math.max(...series.value.flatMap((s) => s.points.map((p) => p[1])), 1)
  const step = 10 ** Math.floor(Math.log10(max))
  const top = Math.ceil(max / step) * step
  const x = (day) => L + ((day - 1) / (days - 1)) * (W - L - R)
  const y = (value) => T + (1 - value / top) * (H - T - B)
  geometry = { x, y, L, R, W, days }

  ctx.font = `12px ${style.fontFamily}`
  ctx.fillStyle = style.getPropertyValue('--cui-secondary-color') || '#6b7280'
  ctx.strokeStyle = style.getPropertyValue('--cui-border-color-translucent') || '#eef0f2'
  ctx.lineWidth = 1
  for (let i = 0; i <= 4; i++) {
    const value = (top / 4) * i
    ctx.beginPath(); ctx.moveTo(L, y(value)); ctx.lineTo(W - R, y(value)); ctx.stroke()
    ctx.textAlign = 'right'; ctx.fillText(i ? short(value) : '0', L - 8, y(value) + 4)
  }
  const every = days > 20 ? 5 : days > 10 ? 2 : 1
  ctx.textAlign = 'center'
  for (let day = 1; day <= days; day++) if (day === 1 || day % every === 0 || day === days) ctx.fillText(day, x(day), H - 8)

  // Primero las de comparación, encima el mes que se mira
  ;[...series.value].reverse().forEach((s) => {
    ctx.beginPath()
    ctx.setLineDash(s.dash ?? [])
    ctx.strokeStyle = s.color
    ctx.lineWidth = s.width
    ctx.lineJoin = 'round'
    s.points.forEach(([d, v], i) => (i ? ctx.lineTo(x(d), y(v)) : ctx.moveTo(x(d), y(v))))
    ctx.stroke()
    ctx.setLineDash([])
    const [d, v] = s.points.at(-1)
    ctx.beginPath(); ctx.arc(x(d), y(v), 4.5, 0, Math.PI * 2); ctx.fillStyle = s.color; ctx.fill()
  })
  if (hover.value) {
    ctx.strokeStyle = '#d1d5db'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(x(hover.value.day), T); ctx.lineTo(x(hover.value.day), H - B); ctx.stroke()
    series.value.forEach((s) => {
      const point = s.points.find((p) => p[0] === hover.value.day)
      if (!point) return
      ctx.beginPath(); ctx.arc(x(point[0]), y(point[1]), 5, 0, Math.PI * 2); ctx.fillStyle = s.color; ctx.fill()
    })
  }
}

const onMove = (event) => {
  if (!geometry) return
  const { L, R, W, days, x } = geometry
  const px = event.offsetX
  const day = Math.min(days, Math.max(1, Math.round(1 + ((px - L) / (W - L - R)) * (days - 1))))
  const rows = series.value.map((s) => ({ s, point: s.points.find((p) => p[0] === day) })).filter((r) => r.point)
  hover.value = { day, left: Math.min(W - 190, Math.max(4, x(day) + 12)), rows }
  draw()
}
const onLeave = () => { hover.value = null; draw() }

watch(series, () => nextTick(draw))
onMounted(() => { window.addEventListener('resize', draw); nextTick(draw) })
onBeforeUnmount(() => window.removeEventListener('resize', draw))
</script>

<template>
  <div class="sales-comparison">
    <CCard class="fade-in mb-3">
      <CCardBody class="d-flex flex-wrap align-items-end gap-3">
        <div class="me-auto">
          <h5 class="mb-0 font-montserrat fw-bold">Comparativo de ventas</h5>
          <small class="text-body-secondary">{{ subtitle }}</small>
        </div>
        <div>
          <CFormLabel class="small fw-semibold text-body-secondary mb-1">Mes</CFormLabel>
          <CFormInput v-model="ctrl.month" type="month" :max="ctrl.thisMonth" aria-label="Mes" />
        </div>
        <div>
          <CFormLabel class="small fw-semibold text-body-secondary mb-1">Corte</CFormLabel>
          <CFormInput v-model="ctrl.cut" type="date" :min="`${ctrl.month}-01`" :max="ctrl.lastCut(ctrl.month)" aria-label="Día de corte" />
        </div>
        <div>
          <CFormCheck id="cvUseBase" v-model="ctrl.useBase" class="small fw-semibold text-body-secondary mb-1" label="Comparar también con" />
          <CFormInput v-model="ctrl.base" type="month" :max="ctrl.thisMonth" :disabled="!ctrl.useBase" aria-label="Mes con el que se compara" />
        </div>
      </CCardBody>
    </CCard>

    <CAlert v-if="ctrl.error" color="danger" class="d-flex flex-wrap align-items-center justify-content-between gap-2">
      {{ ctrl.error }}<CButton color="danger" variant="outline" size="sm" @click="ctrl.load()">Reintentar</CButton>
    </CAlert>
    <CAlert v-else-if="ctrl.loading && !data" color="info">Consultando las ventas. La primera vez de un día puede tardar un poco…</CAlert>
    <CAlert v-else-if="data && warnings.length" color="warning">{{ warnings.join(' ') }}</CAlert>

    <CCard v-if="!data && ctrl.loading"><CCardBody><Skeleton variant="table" /></CCardBody></CCard>

    <div v-else-if="data" :class="{ 'cv-loading': ctrl.loading }">
      <CRow class="g-3 mb-3">
        <CCol md="6" xl="3">
          <CCard class="h-100 cv-hero"><CCardBody>
            <div class="small fw-semibold cv-muted">Venta {{ label(periods.current) }}</div>
            <div class="cv-big">{{ money(total.sales) }}</div>
            <div class="small cv-muted">{{ total.invoices.toLocaleString('es-CO') }} facturas<template v-if="total.invoices"> · ticket {{ money(total.sales / total.invoices) }}</template></div>
          </CCardBody></CCard>
        </CCol>
        <CCol v-for="item in [['month', periods.previous, 'previous'], ['year', periods.last_year, 'last_year']].filter(([, period]) => period)" :key="item[0]" md="6" xl="3">
          <CCard class="h-100"><CCardBody>
            <div class="small fw-semibold text-body-secondary">Frente a {{ label(item[1]).toLowerCase() }}</div>
            <div class="cv-value" :class="total[`growth_${item[0]}`] === null ? '' : total[`growth_${item[0]}`] >= 0 ? 'cv-up' : 'cv-down'">
              <template v-if="total[`growth_${item[0]}`] !== null"><CIcon :icon="total[`growth_${item[0]}`] >= 0 ? cilArrowTop : cilArrowBottom" /> {{ pct(total[`growth_${item[0]}`]) }}</template>
              <template v-else>—</template>
            </div>
            <div class="small text-body-secondary cv-number">
              <template v-if="total[`growth_${item[0]}`] !== null">{{ money(total[`difference_${item[0]}`]) }} · {{ times(total[`times_${item[0]}`]) }} veces · antes {{ money(total[item[2]]) }}</template>
              <template v-else>{{ item[1].available ? 'No hubo venta para comparar' : 'Sin datos de ese mes' }}</template>
            </div>
          </CCardBody></CCard>
        </CCol>
        <CCol md="6" xl="3">
          <CCard class="h-100"><CCardBody>
            <div class="small fw-semibold text-body-secondary">Tiendas que crecen frente al año anterior</div>
            <div class="cv-value">{{ compared.length ? `${growing} de ${compared.length}` : '—' }}</div>
            <CProgress :value="compared.length ? (growing / compared.length) * 100 : 0" color="success" height="8" class="my-2" />
            <div class="small text-body-secondary">{{ !periods.last_year.available ? 'Sin datos del año anterior' : fresh ? `${fresh} tiendas nuevas sin venta el año anterior` : 'Todas tenían venta el año anterior' }}</div>
          </CCardBody></CCard>
        </CCol>
      </CRow>

      <CCard class="mb-3">
        <CCardBody>
          <div class="d-flex flex-wrap justify-content-between gap-2 mb-2">
            <div>
              <h6 class="fw-bold mb-0">Venta acumulada día a día</h6>
              <small class="text-body-secondary">Todas las tiendas, del día 1 al corte</small>
            </div>
            <div class="d-flex flex-wrap gap-3 small">
              <span v-for="s in series" :key="s.key" class="d-flex align-items-center gap-2">
                <i class="cv-key" :class="{ 'cv-dash': s.dash }" :style="{ background: s.dash ? undefined : s.color }" />{{ monthShort(s.period.month) }} <strong class="cv-number">{{ money(s.points.at(-1)[1]) }}</strong>
              </span>
            </div>
          </div>
          <EmptyState v-if="!series.length" text="Sin ventas para mostrar." />
          <div v-else class="cv-chart">
            <canvas ref="canvas" role="img" aria-label="Venta acumulada por día de cada mes" @mousemove="onMove" @mouseleave="onLeave" />
            <div v-if="hover" class="cv-tip" :style="{ left: `${hover.left}px` }">
              <strong>Día {{ hover.day }}</strong>
              <div v-for="row in hover.rows" :key="row.s.key" class="d-flex align-items-center gap-2">
                <i class="cv-key" :class="{ 'cv-dash': row.s.dash }" :style="{ background: row.s.dash ? undefined : row.s.color }" />{{ monthShort(row.s.period.month) }}<b class="ms-auto cv-number">{{ money(row.point[1]) }}</b>
              </div>
            </div>
          </div>
        </CCardBody>
      </CCard>

      <CCard>
        <CCardBody class="p-2 p-lg-3">
          <div class="px-1 pb-2"><h6 class="fw-bold mb-0">Por tienda</h6><small class="text-body-secondary">Toca un encabezado para ordenar</small></div>
          <EmptyState v-if="!data.stores.length" text="No hay tiendas para mostrar." />
          <div v-else class="table-responsive">
            <table class="cv-table">
              <thead>
                <tr>
                  <th class="text-start">#</th>
                  <th v-for="column in columns" :key="column.key" :class="{ 'text-start': column.text, 'cv-sorted': sort.key === column.key }">
                    <button type="button" @click="sortBy(column)">
                      {{ column.title }}<small>{{ column.sub }}<template v-if="sort.key === column.key"> {{ sort.dir < 0 ? '↓' : '↑' }}</template></small>
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in [...rows, { ...total, id: 'total', name: 'Total general', isTotal: true }]" :key="row.id" :class="{ 'cv-total': row.isTotal, 'cv-idle': !row.isTotal && !row.sales }">
                  <td class="text-start text-body-secondary">{{ row.isTotal ? '' : index + 1 }}</td>
                  <td v-for="column in columns" :key="column.key" :class="[column.text ? 'cv-name' : '', column.main ? 'fw-bold' : '', row[column.key] !== null && ['diff', 'growth'].includes(column.kind) ? (row[column.key] >= 0 ? 'cv-up' : 'cv-down') : '']">
                    <template v-if="column.text">{{ row.name }}</template>
                    <span v-else-if="row[column.key] === null" :class="empty(column, row, row.isTotal) === 'Nueva' ? 'cv-new' : 'text-body-secondary'">{{ empty(column, row, row.isTotal) }}</span>
                    <template v-else-if="column.kind === 'money' || column.kind === 'diff'">{{ money(row[column.key]) }}</template>
                    <template v-else-if="column.kind === 'times'">{{ times(row[column.key]) }}</template>
                    <template v-else>
                      <span class="fw-bold">{{ pct(row[column.key]) }}</span>
                      <span class="cv-bar" :style="{ width: `${Math.min(100, Math.abs(row[column.key]) / 3)}%` }" />
                    </template>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </CCardBody>
      </CCard>
    </div>
  </div>
</template>

<style scoped>
.cv-number, .cv-table { font-variant-numeric: tabular-nums; }
.cv-loading { opacity: 0.35; pointer-events: none; }
.cv-hero { background: #111827; border-color: #111827; color: #fff; }
.cv-muted { color: #9ca3af; }
.cv-big { font-size: 2rem; font-weight: 700; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
.cv-value { font-size: 1.6rem; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.cv-up { color: #15803d; } .cv-down { color: #b91c1c; }
.cv-key { display: inline-block; width: 14px; height: 3px; border-radius: 2px; }
.cv-dash { background: repeating-linear-gradient(90deg, #9ca3af 0 4px, transparent 4px 6px); }
.cv-chart { position: relative; }
.cv-chart canvas { display: block; width: 100%; height: 260px; }
.cv-tip { position: absolute; top: 6px; width: 180px; padding: 0.5rem 0.65rem; background: var(--cui-body-bg); border: 1px solid var(--cui-border-color); border-radius: 10px; box-shadow: 0 10px 28px rgba(17, 24, 39, 0.14); font-size: 0.8rem; pointer-events: none; }
.cv-table { width: 100%; border-collapse: separate; border-spacing: 0 3px; font-size: 0.82rem; }
.cv-table th { padding: 0; text-align: right; vertical-align: bottom; white-space: nowrap; }
.cv-table th:first-child { padding: 0.35rem 0.5rem; font-size: 0.74rem; color: var(--cui-secondary-color); }
.cv-table th button { width: 100%; padding: 0.35rem 0.5rem; border: 0; border-radius: 8px; background: none; color: var(--cui-secondary-color); font-size: 0.74rem; font-weight: 600; text-align: inherit; }
.cv-table th button:hover, .cv-table th.cv-sorted button { color: var(--cui-body-color); background: var(--cui-tertiary-bg); }
.cv-table th small { display: block; font-weight: 500; }
.cv-table td { position: relative; padding: 0.5rem; text-align: right; white-space: nowrap; background: var(--cui-tertiary-bg); }
.cv-table td:first-child { border-radius: 8px 0 0 8px; width: 1.8rem; }
.cv-table td:last-child { border-radius: 0 8px 8px 0; }
.cv-table td.cv-name { text-align: left; font-weight: 600; min-width: 140px; }
.cv-bar { position: absolute; right: 0.5rem; bottom: 0.2rem; height: 3px; border-radius: 999px; background: currentColor; opacity: 0.45; max-width: calc(100% - 1rem); }
.cv-new { color: #0369a1; font-weight: 600; font-size: 0.76rem; }
.cv-idle td { color: var(--cui-secondary-color); }
.cv-total td { font-weight: 700; background: var(--cui-secondary-bg); }
[data-coreui-theme='dark'] .cv-up { color: #4ade80; } [data-coreui-theme='dark'] .cv-down { color: #f87171; }
</style>
