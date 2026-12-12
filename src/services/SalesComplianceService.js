import http from '@/config/http'
import { call } from './BaseService'

const base = '/sales_compliance'

// Cumplimiento del presupuesto de ventas por tienda en un día; stores son las bodegas del filtro (vacío = todas)
export default {
  base,
  all: ({ date, stores = [] }) => call(() => http.get(`${base}/all`, { params: { date, stores } })),
}
