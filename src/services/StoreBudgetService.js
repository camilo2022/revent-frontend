import http from '@/config/http'
import { call, callBlob, createChildService } from './BaseService'
import { toFormData } from '@/utils/format'

const base = '/stores/budgets'
const child = createChildService(base, 'store_id')

// Presupuesto de ventas de una tienda, uno por mes: se descarga la plantilla, se llena y se carga
export default {
  base,
  all: child.all,
  find: child.find,
  status: (storeId, period) => call(() => http.get(`${base}/status/${storeId}`, { params: { period } })),
  template: (store, period) => callBlob(() => http.get(`${base}/template/${store.id}`, { params: { period }, responseType: 'blob' }), `presupuesto_ventas_${period}_${store.name.toLowerCase().replace(/\s+/g, '_')}.xlsx`),
  // Las ventas del año anterior no están sincronizadas: se sincronizan en segundo plano y la plantilla llega por correo
  sync: (storeId, data) => call(() => http.post(`${base}/sync/${storeId}`, data)),
  // Si ya hay presupuesto de ese mes responde 409; con replace se reemplaza
  store: (storeId, { file, replace = false }) => call(() => http.post(`${base}/store/${storeId}`, toFormData({ file, replace: replace ? 1 : 0 }))),
}
