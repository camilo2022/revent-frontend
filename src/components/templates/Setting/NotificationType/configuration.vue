<script>
// Alertas de notificación (como los «Eventos» de Kanri): cada una pertenece a un evento y a un disparador (Form.vue)
const conditionText = (r) => {
  const conditions = r.settings?.conditions ?? []
  if (!conditions.length) return 'Siempre'
  return conditions
    .map((c) => {
      const field = (r.trigger?.fields ?? []).find((f) => f.key === c.field)
      const option = (field?.options ?? []).find((o) => (o.value ?? o) === c.value)
      return `${field?.label ?? c.field} ${c.operator === '!=' ? '≠' : '='} ${option?.label ?? option ?? c.value}`
    })
    .join(' y ')
}

export const configuration = {
  title: 'Notificaciones', singular: 'alerta', permission: 'notification_types', listKey: 'notification_types', withTrashed: true,
  customForm: true,
  sort: { column: 'id', dir: 'asc' },
  columns: [
    { key: 'icon', label: 'Ícono', type: 'notification' },
    { key: 'name', label: 'Alerta', sortable: true },
    { key: 'event', label: 'Evento', value: (r) => r.event?.label ?? '-' },
    { key: 'trigger', label: 'Disparador', value: (r) => r.trigger?.label ?? '-' },
    { key: 'conditions', label: 'Condición', value: conditionText },
    { key: 'title', label: 'Título', value: (r) => r.settings?.title ?? '-' },
  ],
  fields: [],
}

export default {}
</script>
