import http from '@/config/http'
import { call } from './BaseService'

const base = '/sales_comparison'

// Comparativo de ventas por tienda: month al corte (cut) frente al mes base (vacío = solo el año anterior) y al mismo mes del año pasado
export default {
  base,
  all: ({ month, base: compare = null, cut = null }) => call(() => http.get(`${base}/all`, { params: { month, base: compare || undefined, cut: cut || undefined } })),
}
