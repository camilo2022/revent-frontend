// Aviso del navegador cuando llega una notificación y la pestaña no está a la vista (como Kanri)
export const canNotify = () => typeof window !== 'undefined' && 'Notification' in window

export const requestNotificationPermission = () => {
  if (!canNotify() || Notification.permission !== 'default') return
  Notification.requestPermission()
}

export const showBrowserNotification = ({ id, title, body, onClick }) => {
  if (!canNotify() || Notification.permission !== 'granted') return
  if (!document.hidden && document.hasFocus()) return

  const notification = new Notification(title, { body, tag: `revent-notification-${id}` })

  notification.onclick = () => {
    window.focus()
    notification.close()
    onClick?.()
  }
}
