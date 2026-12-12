import { computed, ref } from 'vue'
import dayjs from 'dayjs'
import 'dayjs/locale/es'

// Siigo caído: las consultas de cuentas por pagar traen saved_at (fecha de la última copia guardada) y se bloquean los botones
// que necesitan a Siigo. Es uno solo para toda la pantalla: lo enciende cualquier consulta y lo apaga AccountPayable.vue.
export const savedAt = ref(null)

export const savedAtLabel = computed(() => (savedAt.value ? dayjs(savedAt.value).locale('es').format('D [de] MMMM [a las] h:mm a') : ''))

export const trackCopy = (data) => {
  if (data?.saved_at) savedAt.value = data.saved_at
}
