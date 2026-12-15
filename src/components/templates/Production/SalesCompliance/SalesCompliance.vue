<script setup>
import { computed, ref } from 'vue'
import { cilArrowBottom, cilArrowTop, cilChevronLeft, cilChevronRight, cilFilter, cilMoney } from '@coreui/icons'
import { useAuthStore } from '@/stores/authStore'
import { money as currency } from '@/utils/format'
import EmptyState from '@/components/UI/templates/EmptyState.vue'
import Skeleton from '@/components/UI/templates/Skeleton.vue'
import StoreBudgetPanel from '@/components/templates/Production/StoreBudget/StoreBudgetPanel.vue'

// Ranking de cumplimiento del presupuesto de ventas: cortes acumulados, color según la meta de cada hora y ritmo de cada tramo
const props = defineProps({ ctrl: { type: Object, required: true } })
const auth = useAuthStore()

const LEVELS = { 1: 'Cumple la meta', 2: 'Cerca', 3: 'Atención', 4: 'Atrasada', 5: 'Crítica' }
// En la tabla cada espacio cuenta: "$8.910.000" sin separar el signo
const money = (n) => currency(n).replace(/\s/g, '')
const number = (n, digits = 1) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: digits })
const pct = (n) => `${number(n)}%`
const signed = (n) => `${n >= 0 ? '+' : '−'}${money(Math.abs(n))}`
const longDate = (value) => new Date(`${value}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
const hour = (value) => new Date(value.replace(' ', 'T')).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })

const data = computed(() => props.ctrl.data)
const total = computed(() => data.value.total)
// Lo que se debería llevar: hoy, a esta hora; un día cerrado, todo
const expected = computed(() => {
  if (data.value.opens_at) return 0
  return data.value.is_today ? (data.value.cuts.find((cut) => cut.state === 'en curso') ?? data.value.cuts.at(-1)).expected : 100
})
const goal = computed(() => {
  if (!data.value.has_budget) return 'No hay presupuesto cargado para este día'
  const day = `Meta del día: ${money(total.value.budget)}`
  if (data.value.opens_at) return `Empieza a las ${data.value.opens_at}. ${day}`
  return data.value.is_today ? `A esta hora deberían llevar ${pct(expected.value)} (la raya). ${day}` : day
})
const refreshText = computed(() => {
  const left = props.ctrl.nextIn
  if (left === null) return ''
  return left ? `Se actualiza solo en ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Actualizando…'
})

const rangeText = (minimums, level) => {
  if (level === 1) return `${number(minimums[0], 2)}% o más`
  if (level > minimums.length) return `menos de ${number(minimums.at(-1), 2)}%`
  return `${number(minimums[level - 1], 2)}% a ${number(Math.max(minimums[level - 1], minimums[level - 2] - 0.01), 2)}%`
}
const cutHint = (cell, cut) => `Lleva ${pct(cell.percent)} y debería llevar ${pct(cut.expected)}${cell.level ? `: ${LEVELS[cell.level]}` : ''}.${cell.rhythm === null ? '' : ` En este tramo vendió el ${cell.rhythm}% de lo que le tocaba.`}`
const cutNote = (cut) => (cut.state === 'en curso' ? `a esta hora ${pct(cut.expected)}` : `${cut.state === 'pendiente' ? 'falta, ' : ''}meta ${pct(cut.expected)}`)

// Filtro de tiendas
const search = ref('')
const options = computed(() => (data.value?.options ?? []).filter((o) => o.label.toLowerCase().includes(search.value.trim().toLowerCase())))
const filterText = computed(() => {
  const names = (data.value?.options ?? []).filter((o) => props.ctrl.stores.includes(o.id)).map((o) => o.label)
  return !names.length ? 'Todas las tiendas' : names.length === 1 ? names[0] : `${names.length} tiendas`
})

// Orden de las tiendas: el fijo del reporte diario o del mayor al menor porcentaje; se recuerda en este navegador
const ORDER = 'sales-compliance-order'
const order = ref(localStorage.getItem(ORDER) || 'fixed')
const setOrder = (value) => {
  order.value = value
  localStorage.setItem(ORDER, value)
}
// Por porcentaje: primero las que tienen presupuesto y venta, luego las sin presupuesto y de últimas las que no han vendido
const group = (store) => (!store.invoices && !store.total ? 2 : store.budget === null ? 1 : 0)
const stores = computed(() => (order.value === 'percent'
  ? [...data.value.stores].sort((a, b) => group(a) - group(b) || (b.percent ?? 0) - (a.percent ?? 0) || (b.total || 0) - (a.total || 0))
  : data.value.stores))

// Cada tienda puede ver el detalle de su propio presupuesto del mes
const ownStores = computed(() => (auth.can('stores.budgets.all') ? (auth.user?.stores ?? []).filter((s) => s.siigo_warehouse_id) : []))
const budgetStore = ref(null)
</script>

<template>
  <StoreBudgetPanel v-if="budgetStore" :store="budgetStore" back-title="Cumplimiento" @back="budgetStore = null" />

  <div v-else class="sales-compliance">
    <CCard class="fade-in mb-3 sc-toolbar">
      <CCardBody class="d-flex flex-wrap align-items-center gap-3">
        <div class="me-auto">
          <h5 class="mb-0 font-montserrat fw-bold">Cumplimiento de ventas</h5>
          <small class="text-body-secondary sc-date">{{ longDate(ctrl.date) }}. Ventas con IVA, menos notas crédito.</small>
        </div>
        <div v-if="data?.is_today && ctrl.date === ctrl.today" class="small text-end lh-sm">
          <div class="fw-semibold">Ventas hasta las {{ hour(data.updated_at) }}</div>
          <div class="text-body-secondary sc-number">{{ refreshText }}</div>
        </div>
        <template v-for="store in ownStores.slice(0, 3)" :key="store.id">
          <CButton color="primary" variant="outline" @click="budgetStore = store"><CIcon :icon="cilMoney" class="me-1" />Presupuesto {{ ownStores.length > 1 ? store.name : 'de mi tienda' }}</CButton>
        </template>
        <CDropdown auto-close="outside" alignment="end">
          <CDropdownToggle :color="ctrl.stores.length ? 'primary' : 'secondary'" variant="outline"><CIcon :icon="cilFilter" class="me-1" />{{ filterText }}</CDropdownToggle>
          <CDropdownMenu class="p-0"><div class="p-2 sc-filter">
            <CFormInput v-model="search" type="search" size="sm" placeholder="Buscar tienda" aria-label="Buscar tienda" />
            <div class="sc-options my-2">
              <label v-for="option in options" :key="option.id" class="form-check mb-1">
                <input v-model="ctrl.stores" type="checkbox" class="form-check-input" :value="option.id" />
                <span class="form-check-label">{{ option.label }}</span>
              </label>
            </div>
            <CButton color="secondary" variant="outline" size="sm" class="w-100" :disabled="!ctrl.stores.length" @click="ctrl.stores = []">Ver todas</CButton>
          </div></CDropdownMenu>
        </CDropdown>
        <CButtonGroup role="group" aria-label="Orden de las tiendas">
          <CButton color="secondary" :variant="order === 'fixed' ? undefined : 'outline'" @click="setOrder('fixed')">Orden fijo</CButton>
          <CButton color="secondary" :variant="order === 'percent' ? undefined : 'outline'" @click="setOrder('percent')">Mayor %</CButton>
        </CButtonGroup>
        <CInputGroup class="sc-day">
          <CButton color="secondary" variant="outline" title="Día anterior" aria-label="Día anterior" @click="ctrl.move(-1)"><CIcon :icon="cilChevronLeft" /></CButton>
          <CFormInput v-model="ctrl.date" type="date" :max="ctrl.today" aria-label="Día" />
          <CButton color="secondary" variant="outline" title="Día siguiente" aria-label="Día siguiente" :disabled="ctrl.date >= ctrl.today" @click="ctrl.move(1)"><CIcon :icon="cilChevronRight" /></CButton>
        </CInputGroup>
      </CCardBody>
    </CCard>

    <CAlert v-if="ctrl.error" color="danger" class="d-flex flex-wrap align-items-center justify-content-between gap-2">
      {{ ctrl.error }}<CButton color="danger" variant="outline" size="sm" @click="ctrl.load()">Reintentar</CButton>
    </CAlert>
    <CAlert v-else-if="ctrl.loading" color="info">Consultando las ventas en Siigo. La primera vez de cada día puede tardar cerca de un minuto…</CAlert>
    <CAlert v-else-if="!data.has_budget" color="warning">Este día no tiene presupuesto cargado: solo se muestran las ventas.</CAlert>

    <CCard v-if="!data && ctrl.loading"><CCardBody><Skeleton variant="table" /></CCardBody></CCard>

    <div v-else-if="data" :class="{ 'sc-loading': ctrl.loading }">
      <CRow class="g-3 mb-3">
        <CCol xl="5">
          <CCard class="h-100"><CCardBody>
            <div class="small fw-semibold text-body-secondary">Cumplimiento del día</div>
            <div class="d-flex align-items-center gap-2"><span class="sc-hero">{{ total.percent === null ? '—' : pct(total.percent) }}</span><span v-if="total.level" class="sc-chip" :class="`level-${total.level}`">{{ LEVELS[total.level] }}</span></div>
            <div class="sc-meter"><span :class="total.level ? `bar-${total.level}` : ''" :style="{ width: `${Math.min(100, Math.max(0, total.percent ?? 0))}%` }" /><i :style="{ left: `calc(${Math.min(100, expected)}% - 1px)` }" /></div>
            <div class="small text-body-secondary mt-2">{{ goal }}</div>
          </CCardBody></CCard>
        </CCol>
        <CCol md="4" xl>
          <CCard class="h-100"><CCardBody>
            <div class="small fw-semibold text-body-secondary">Venta total</div>
            <div class="sc-value">{{ money(total.total) }}</div>
            <div v-if="data.has_budget" class="small text-body-secondary">{{ data.opens_at ? `Las ventas empiezan a las ${data.opens_at}` : data.is_today ? `A esta hora deberían llevar ${money(total.budget_now)}` : `Presupuesto ${money(total.budget)}` }}</div>
            <div v-if="total.difference !== null" class="fw-bold sc-number" :class="total.difference >= 0 ? 'sc-up' : 'sc-down'">{{ signed(total.difference) }}</div>
          </CCardBody></CCard>
        </CCol>
        <CCol md="4" xl>
          <CCard class="h-100"><CCardBody>
            <div class="small fw-semibold text-body-secondary">Semana pasada{{ data.is_today ? ' a esta hora' : '' }}</div>
            <div class="sc-value">{{ money(data.last_week.total) }}</div>
            <div class="small text-body-secondary">
              <template v-if="data.last_week.difference">
                <strong class="sc-number" :class="data.last_week.difference > 0 ? 'sc-up' : 'sc-down'"><CIcon :icon="data.last_week.difference > 0 ? cilArrowTop : cilArrowBottom" size="sm" /> {{ money(Math.abs(data.last_week.difference)) }}</strong>
                {{ data.last_week.difference > 0 ? 'más' : 'menos' }} que el {{ longDate(data.last_week.date) }}
              </template>
              <template v-else>Igual que el {{ longDate(data.last_week.date) }}</template>
            </div>
          </CCardBody></CCard>
        </CCol>
        <CCol md="4" xl>
          <CCard class="h-100"><CCardBody>
            <div class="small fw-semibold text-body-secondary">Ticket promedio</div>
            <div class="sc-value">{{ total.ticket ? money(total.ticket) : '—' }}</div>
            <div class="small text-body-secondary">{{ number(total.invoices) }} facturas</div>
          </CCardBody></CCard>
        </CCol>
      </CRow>

      <CCard class="mb-3">
        <CCardBody>
          <div class="sc-guide">
            <div>
              <h6 class="fw-bold mb-1">Qué significa cada color</h6>
              <p class="small text-body-secondary mb-2">Porcentaje del presupuesto del día que debe llevar la tienda a cada hora.</p>
              <div class="table-responsive">
                <table class="sc-ranges">
                  <thead><tr><th>Color</th><th v-for="range in data.color_ranges" :key="range.label" :class="{ 'text-body': range.now }">{{ range.label }}: {{ number(range.goal, 2) }}%</th></tr></thead>
                  <tbody>
                    <tr v-for="(name, level) in LEVELS" :key="level">
                      <td :class="`level-${level}`">{{ name }}</td>
                      <td v-for="range in data.color_ranges" :key="range.label" :class="`level-${level}`">{{ rangeText(range.minimums, Number(level)) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div class="small">
              <h6 class="fw-bold mb-1">Qué significa la flecha</h6>
              <p class="text-body-secondary mb-2">El <strong>ritmo</strong> es lo que vendió en ese tramo frente a lo que le tocaba vender en ese tramo.</p>
              <p class="mb-2">De 12 a 2 le toca el 15% del presupuesto. Si vendió 7,5%, su ritmo fue <strong>50%</strong>.</p>
              <p class="mb-2"><span class="sc-trend sc-up"><CIcon :icon="cilArrowTop" size="sm" /> 20</span> el ritmo mejoró 20 puntos frente al tramo anterior.</p>
              <p class="mb-2"><span class="sc-trend sc-down"><CIcon :icon="cilArrowBottom" size="sm" /> 50</span> aflojó 50 puntos, aunque el acumulado haya subido.</p>
              <p class="mb-0">El corte de las 12 se compara con su meta, que es 100%.</p>
            </div>
          </div>
        </CCardBody>
      </CCard>

      <CCard>
        <CCardBody class="p-2 p-lg-3">
          <EmptyState v-if="!data.stores.length" text="No hay tiendas para mostrar." />
          <div v-else class="table-responsive">
            <table class="sc-table">
              <thead>
                <tr>
                  <th class="text-start">#</th><th class="text-start">Tienda</th>
                  <th v-for="(cut, i) in data.cuts" :key="cut.key" class="sc-cut" :class="{ 'opacity-75': cut.state === 'pendiente' }">
                    {{ cut.label }}<span v-if="cut.state === 'en curso'" class="sc-live">En vivo</span><span v-if="i === 0 && data.opens_at" class="sc-live sc-soon">Empieza {{ data.opens_at }}</span>
                    <small>{{ cutNote(cut) }}</small>
                  </th>
                  <th>Presupuesto</th><th>% del día</th><th>Facturas<small>ticket promedio</small></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(store, index) in [...stores, { ...total, id: 'total', isTotal: true }]" :key="store.id" :class="{ 'sc-idle': !store.isTotal && !store.invoices && !store.total, 'sc-total': store.isTotal }">
                  <td class="text-start text-body-secondary">{{ store.isTotal ? '' : index + 1 }}</td>
                  <td class="sc-name">{{ store.name }}</td>
                  <td
                    v-for="(cut, i) in data.cuts"
                    :key="cut.key"
                    class="sc-cut"
                    :class="[store.cuts[i]?.level ? `level-${store.cuts[i].level}` : '', { 'sc-running': store.cuts[i] && cut.state === 'en curso' }]"
                    :title="store.cuts[i] && store.cuts[i].percent !== null ? cutHint(store.cuts[i], cut) : undefined"
                  >
                    <template v-if="store.cuts[i] && store.cuts[i].percent !== null">
                      <div class="d-flex justify-content-between align-items-center gap-2">
                        <strong>{{ pct(store.cuts[i].percent) }}</strong>
                        <span v-if="store.cuts[i].trend !== null" class="sc-trend" :class="store.cuts[i].trend > 0 ? 'sc-up' : store.cuts[i].trend < 0 ? 'sc-down' : ''">
                          <template v-if="store.cuts[i].trend"><CIcon :icon="store.cuts[i].trend > 0 ? cilArrowTop : cilArrowBottom" size="sm" /> {{ number(Math.abs(store.cuts[i].trend)) }}</template><template v-else>Igual</template>
                        </span>
                      </div>
                      <small class="sc-line"><span>{{ store.cuts[i].rhythm === null ? 'Empezando' : `Ritmo ${number(store.cuts[i].rhythm)}%` }}</span><span>{{ money(store.cuts[i].amount) }}</span></small>
                    </template>
                    <template v-else-if="store.cuts[i]">{{ money(store.cuts[i].amount) }}</template>
                  </td>
                  <td>
                    {{ store.budget === null ? 'Sin presupuesto' : money(store.budget) }}
                    <small v-if="data.is_today && !data.opens_at && store.budget !== null">A esta hora {{ money(store.budget_now) }}</small>
                    <small v-if="store.difference !== null" class="fw-bold" :class="store.difference >= 0 ? 'sc-up' : 'sc-down'">{{ signed(store.difference) }}</small>
                  </td>
                  <td class="fw-bold" :class="store.level ? `level-${store.level}` : ''">{{ store.percent === null ? '—' : pct(store.percent) }}</td>
                  <td>{{ store.invoices ? number(store.invoices) : store.total ? '0' : data.opens_at ? '—' : 'Sin ventas' }}<small v-if="store.ticket">{{ money(store.ticket) }}</small></td>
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
.sc-date::first-letter { text-transform: uppercase; }
.sc-number, .sc-table, .sc-ranges { font-variant-numeric: tabular-nums; }
/* El filtro se abre por encima de las tarjetas de abajo */
.sc-toolbar { position: relative; z-index: 5; }
.sc-day { width: 235px; }
.sc-filter { width: 280px; }
.sc-options { max-height: 300px; overflow-y: auto; padding-left: 2px; }
.sc-loading { opacity: 0.35; pointer-events: none; }
.sc-hero { font-size: 2.2rem; font-weight: 700; letter-spacing: -0.03em; line-height: 1.2; }
.sc-value { font-size: 1.45rem; font-weight: 700; letter-spacing: -0.02em; }
.sc-chip { font-size: 0.78rem; font-weight: 700; padding: 0.25rem 0.7rem; border-radius: 999px; }
.sc-meter { position: relative; height: 10px; background: var(--cui-secondary-bg); border-radius: 999px; margin-top: 0.4rem; }
.sc-meter span { display: block; height: 100%; border-radius: 999px; transition: width 0.5s ease; }
.sc-meter i { position: absolute; top: -4px; width: 2px; height: 18px; background: var(--cui-body-color); }
.bar-1 { background: #0284c7; } .bar-2 { background: #16a34a; } .bar-3 { background: #ea580c; } .bar-4 { background: #eab308; } .bar-5 { background: #dc2626; }

/* Colores del reporte de siempre: azul, verde, naranja, amarillo y rojo. El texto va oscuro también en el tema oscuro */
.level-1 { background: #7dd3fc !important; color: #111827 !important; }
.level-2 { background: #86efac !important; color: #111827 !important; }
.level-3 { background: #fdac5f !important; color: #111827 !important; }
.level-4 { background: #fef08a !important; color: #111827 !important; }
.level-5 { background: #fb9a9a !important; color: #111827 !important; }

.sc-guide { display: grid; gap: 1rem 2rem; }
.sc-guide > div { min-width: 0; }
@media (min-width: 1650px) { .sc-guide { grid-template-columns: 2.2fr 1fr; } }
.sc-ranges { width: 100%; border-collapse: separate; border-spacing: 3px; font-size: 0.78rem; }
.sc-ranges th { font-weight: 600; color: var(--cui-secondary-color); padding: 0.2rem 0.5rem; white-space: nowrap; text-align: center; }
.sc-ranges td { padding: 0.3rem 0.5rem; border-radius: 6px; text-align: center; white-space: nowrap; }
.sc-ranges td:first-child, .sc-ranges th:first-child { text-align: left; font-weight: 600; }

.sc-table { width: 100%; border-collapse: separate; border-spacing: 0 3px; font-size: 0.82rem; }
.sc-table th { font-size: 0.74rem; font-weight: 600; color: var(--cui-secondary-color); text-align: right; padding: 0.35rem 0.5rem; white-space: nowrap; vertical-align: bottom; }
.sc-table td { padding: 0.45rem 0.5rem; text-align: right; white-space: nowrap; background: var(--cui-tertiary-bg); }
.sc-table small { display: block; font-size: 0.72rem; }
.sc-table td:first-child { border-radius: 8px 0 0 8px; width: 1.8rem; }
.sc-table td:last-child { border-radius: 0 8px 8px 0; }
.sc-table td.sc-name { text-align: left; font-weight: 600; white-space: normal; min-width: 125px; }
.sc-table small.sc-line { display: flex; justify-content: space-between; gap: 0.5rem; }
.sc-table td.sc-cut { min-width: 96px; border-left: 3px solid var(--cui-card-bg, var(--cui-body-bg)); }
.sc-running { outline: 2px solid var(--cui-body-color); outline-offset: -2px; border-radius: 8px; }
.sc-idle td { color: var(--cui-secondary-color); }
.sc-total td { font-weight: 700; background: var(--cui-secondary-bg); }
.sc-live { margin-left: 0.35rem; padding: 0.05rem 0.4rem; border-radius: 999px; background: var(--cui-body-color); color: var(--cui-body-bg); font-size: 0.64rem; }
.sc-live.sc-soon { background: var(--cui-secondary-bg); color: var(--cui-body-color); }
.sc-trend { display: inline-block; background: #fff; color: #475569; border: 1px solid rgba(17, 24, 39, 0.14); border-radius: 999px; padding: 0.02rem 0.4rem; font-size: 0.72rem; font-weight: 700; }
.sc-up { color: #15803d; } .sc-down { color: #b91c1c; }
/* Con el menú abierto en pantallas medianas no caben ritmo y valor en una línea */
@media (max-width: 1750px) { .sc-table small.sc-line { flex-direction: column; align-items: flex-start; gap: 0; } }
@media (max-width: 1400px) {
  .sc-table { font-size: 0.76rem; }
  .sc-table th { font-size: 0.68rem; padding: 0.35rem 0.3rem; }
  .sc-table td { padding: 0.45rem 0.3rem; }
  .sc-table td.sc-name { min-width: 110px; }
}
[data-coreui-theme='dark'] .sc-up:not(.sc-trend) { color: #4ade80; } [data-coreui-theme='dark'] .sc-down:not(.sc-trend) { color: #f87171; }
</style>
