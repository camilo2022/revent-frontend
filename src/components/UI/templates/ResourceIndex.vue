<script setup>
import { cilApps, cilList, cilPlus, cilSearch } from '@coreui/icons'
import { useAuthStore } from '@/stores/authStore'
import Button from './Button.vue'
import CellValue from './CellValue.vue'
import EmptyState from './EmptyState.vue'
import Pagination from './Pagination.vue'
import RowActions from './RowActions.vue'
import Skeleton from './Skeleton.vue'

// Lista genérica: búsqueda, filtros, orden, modo tabla/tarjetas, esqueleto, vacío y paginación
const props = defineProps({ ctrl: { type: Object, required: true }, config: { type: Object, required: true } })
const auth = useAuthStore()
const showCreate = () => !props.config.readonly
// Vacío: distinto si es por búsqueda/filtro o porque aún no hay registros
const filtered = () => !!props.ctrl.pagination.search || Object.entries(props.ctrl.filters).some(([k, v]) => k !== 'with_trashed' && (v === true || (v !== '' && v !== false && v != null)))
const emptyText = () => (filtered() ? 'No hay resultados con esta búsqueda o filtro.' : 'Sin registros: todavía no hay información.')
// En pantallas pequeñas solo se ven la primera columna (nombre/código), el estado y las acciones
const KEEP = ['name', 'code', 'consecutive', 'username', 'status']
// Resumen "Mostrando X–Y de Z" arriba de la tabla, como en Kanri
const summary = () => {
  const { total, count, current_page, per_page } = props.ctrl.pagination
  if (total == null) return `Página ${current_page}`
  if (!total) return 'Sin registros'
  const start = (current_page - 1) * per_page + 1
  return `Mostrando ${start}–${start + count - (count ? 1 : 0)} de ${total}`
}
const colClass = (col, i) => {
  if (col.hide) return `d-none d-${col.hide}-table-cell`
  if (i === 0 || col.type === 'status' || KEEP.includes(col.key) || props.config.columns.length <= 3) return ''
  return 'd-none d-md-table-cell'
}
</script>

<template>
  <CCard class="fade-in">
    <CCardHeader class="d-flex justify-content-between align-items-center">
      <strong>{{ config.title }}</strong>
      <slot name="header-actions">
        <Button v-if="showCreate()" :permission="`${config.permission}.store`" :color="null" class="btn-primary-dark list-header-action" :icon="cilPlus" :title="`Nuevo ${config.singular}`" :aria-label="`Nuevo ${config.singular}`" @click="ctrl.goCreate()" />
      </slot>
    </CCardHeader>
    <CCardBody>
      <!-- Barra de herramientas: buscador, filtros y modo de vista a la izquierda; resumen a la derecha -->
      <div class="list-summary">
        <div class="list-summary-tools">
          <div v-if="!config.noSearch" class="list-header-search">
            <CIcon :icon="cilSearch" class="list-header-search-icon" />
            <CFormInput
              type="search"
              :model-value="ctrl.pagination.search"
              placeholder="Buscar..."
              aria-label="Buscar"
              @update:model-value="ctrl.onSearch"
            />
          </div>
          <slot name="filters" />
          <CFormSwitch v-for="f in config.filters" :key="f.key" v-model="ctrl.filters[f.key]" :label="f.label" @change="ctrl.refresh()" />
        </div>
        <div class="d-flex align-items-center gap-3">
          <small v-if="!ctrl.loading" class="text-body-secondary list-summary-legend">{{ summary() }}</small>
          <CButtonGroup size="sm" role="group" aria-label="Modo de vista">
          <CButton :color="ctrl.pagination.mode === 'table' ? 'primary' : 'secondary'" variant="outline" title="Tabla" aria-label="Ver como tabla" @click="ctrl.setMode('table')"><CIcon :icon="cilList" /></CButton>
          <CButton :color="ctrl.pagination.mode === 'grid' ? 'primary' : 'secondary'" variant="outline" title="Tarjetas" aria-label="Ver como tarjetas" @click="ctrl.setMode('grid')"><CIcon :icon="cilApps" /></CButton>
          </CButtonGroup>
        </div>
      </div>

      <Skeleton v-if="ctrl.loading" :variant="ctrl.pagination.mode === 'grid' ? 'cards' : 'table'" />
      <!-- Sin registros solo se informa; para crear está el botón de arriba a la derecha -->
      <EmptyState v-else-if="!ctrl.items.length" :text="emptyText()">
        <Button v-if="filtered()" color="secondary" variant="outline" @click="ctrl.onSearch('')">Limpiar búsqueda</Button>
      </EmptyState>

      <!-- Modo tabla: encabezado fijo al desplazar -->
      <div v-else-if="ctrl.pagination.mode === 'table'" class="table-responsive table-sticky-wrap fade-in">
      <CTable hover align="middle" class="table-sticky text-center mb-0">
        <CTableHead>
          <CTableRow>
            <CTableHeaderCell
              v-for="(col, i) in config.columns"
              :key="col.key"
              :class="colClass(col, i)"
              :aria-sort="col.sortable && ctrl.pagination.column === col.key ? (ctrl.pagination.dir === 'asc' ? 'ascending' : 'descending') : undefined"
            >
              <button v-if="col.sortable" type="button" class="btn btn-link p-0 text-reset text-decoration-none sort-btn" @click="ctrl.sortBy(col.key)">
                {{ col.label }}<span v-if="ctrl.pagination.column === col.key"> {{ ctrl.pagination.dir === 'asc' ? '▲' : '▼' }}</span>
              </button>
              <template v-else>{{ col.label }}</template>
            </CTableHeaderCell>
            <CTableHeaderCell v-if="config.withTrashed">Estado</CTableHeaderCell>
            <CTableHeaderCell>Acciones</CTableHeaderCell>
          </CTableRow>
        </CTableHead>
        <CTableBody>
          <CTableRow v-for="(row, index) in ctrl.items" :key="row.id" class="list-row-fade" :style="{ animationDelay: `${Math.min(index, 15) * 25}ms` }">
            <CTableDataCell v-for="(col, i) in config.columns" :key="col.key" :class="colClass(col, i)">
              <slot :name="`cell-${col.key}`" :row="row"><CellValue :row="row" :col="col" /></slot>
            </CTableDataCell>
            <CTableDataCell v-if="config.withTrashed"><CBadge :color="row.deleted_at ? 'secondary' : 'success'">{{ row.deleted_at ? 'Inactivo' : 'Activo' }}</CBadge></CTableDataCell>
            <CTableDataCell class="text-nowrap"><RowActions :ctrl="ctrl" :config="config" :row="row" /></CTableDataCell>
          </CTableRow>
        </CTableBody>
      </CTable>
      </div>

      <!-- Modo tarjetas -->
      <CRow v-else class="fade-in">
        <CCol v-for="row in ctrl.items" :key="row.id" md="6" xl="4" class="mb-3">
          <CCard class="h-100 border">
            <CCardBody class="d-flex flex-column">
              <h6 class="mb-2">
                <CellValue :row="row" :col="config.columns[0]" />
                <CBadge v-if="config.withTrashed" :color="row.deleted_at ? 'secondary' : 'success'" class="ms-1">{{ row.deleted_at ? 'Inactivo' : 'Activo' }}</CBadge>
              </h6>
              <dl class="small mb-3">
                <div v-for="col in config.columns.slice(1)" :key="col.key" class="d-flex gap-2">
                  <dt class="text-body-secondary fw-normal">{{ col.label }}:</dt>
                  <dd class="mb-0 text-truncate"><CellValue :row="row" :col="col" /></dd>
                </div>
              </dl>
              <div class="mt-auto text-end"><RowActions :ctrl="ctrl" :config="config" :row="row" /></div>
            </CCardBody>
          </CCard>
        </CCol>
      </CRow>

      <Pagination v-if="!ctrl.loading && ctrl.items.length" :pagination="ctrl.pagination" :show-summary="false" @page="ctrl.setPage" @per-page="ctrl.onPerPage" />
    </CCardBody>
  </CCard>
</template>
