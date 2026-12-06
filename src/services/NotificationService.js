import http from '@/config/http'
import { call } from './BaseService'

// Notificaciones del usuario (la campana): listar, marcar una leída y marcar todas
const base = '/notifications'

export default {
  base,
  all: (params = {}) => call(() => http.get(`${base}/all`, { params })),
  update: (id) => call(() => http.put(`${base}/update/${id}`, {})),
  updateAll: (params = {}) => call(() => http.put(`${base}/update_all`, {}, { params })),
}
