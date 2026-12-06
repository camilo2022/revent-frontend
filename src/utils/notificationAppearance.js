import {
  cilAlarm, cilBan, cilBasket, cilBell, cilBellExclamation, cilBolt, cilBriefcase, cilBuilding, cilBullhorn, cilCalendar,
  cilCalendarCheck, cilCart, cilChartPie, cilChatBubble, cilCheck, cilCheckAlt, cilCheckCircle, cilClipboard, cilClock,
  cilColorPalette, cilCommentSquare, cilDescription, cilDollar, cilEnvelopeClosed, cilEnvelopeOpen, cilFile, cilFire, cilFlagAlt,
  cilHeart, cilHistory, cilHome, cilImage, cilInbox, cilIndustry, cilInfo, cilLayers, cilLightbulb, cilListRich, cilLocationPin,
  cilLockLocked, cilLoop, cilMoney, cilNoteAdd, cilNotes, cilPaperPlane, cilPencil, cilPeople, cilPin, cilPlus, cilReload,
  cilSearch, cilSend, cilSettings, cilShieldAlt, cilSpeech, cilStar, cilStorage, cilSwapHorizontal, cilSync, cilTag, cilTags,
  cilTask, cilThumbDown, cilThumbUp, cilTransfer, cilTrash, cilTruck, cilUser, cilUserFollow, cilWarning, cilX, cilXCircle,
} from '@coreui/icons'

// Íconos de CoreUI que se pueden elegir para una alerta (el backend guarda el nombre, por ejemplo cilBell)
export const NOTIFICATION_ICONS = {
  cilBell, cilBellExclamation, cilBullhorn, cilNotes, cilNoteAdd, cilDescription, cilFile, cilClipboard, cilTask, cilListRich,
  cilCheck, cilCheckAlt, cilCheckCircle, cilThumbUp, cilThumbDown, cilBan, cilX, cilXCircle, cilWarning, cilInfo, cilClock,
  cilAlarm, cilCalendar, cilCalendarCheck, cilHistory, cilSwapHorizontal, cilSync, cilReload, cilLoop, cilTransfer, cilPaperPlane,
  cilSend, cilEnvelopeClosed, cilEnvelopeOpen, cilInbox, cilChatBubble, cilCommentSquare, cilSpeech, cilUser, cilUserFollow,
  cilPeople, cilBriefcase, cilBuilding, cilHome, cilCart, cilBasket, cilTruck, cilStorage, cilTag, cilTags, cilStar, cilHeart,
  cilFlagAlt, cilPin, cilLocationPin, cilLightbulb, cilBolt, cilFire, cilShieldAlt, cilLockLocked, cilPencil, cilSearch, cilPlus,
  cilTrash, cilMoney, cilDollar, cilChartPie, cilSettings, cilIndustry, cilLayers, cilColorPalette, cilImage,
}

const DEFAULT_COLOR = '#3B82F6'

export const notificationIcon = (name) => NOTIFICATION_ICONS[name] ?? cilBell

// El color de la alerta pinta el ícono y su fondo suave (variable --notif-color)
export const notificationColorStyle = (color) => ({ '--notif-color': /^#[0-9A-Fa-f]{6}$/.test(color ?? '') ? color : DEFAULT_COLOR })

// Etiquetas y estilos que produce el editor de mensajes; el resto se quita antes de mostrar
const ALLOWED_TAGS = ['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI', 'SPAN', 'H2', 'H3']
const ALLOWED_STYLES = ['font-size', 'color', 'text-align']

const cleanNode = (node, keepClass) => {
  ;[...node.childNodes].forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) return
    if (child.nodeType !== Node.ELEMENT_NODE) return child.remove()
    cleanNode(child, keepClass)
    if (!ALLOWED_TAGS.includes(child.tagName)) {
      child.replaceWith(...child.childNodes)
      return
    }
    ;[...child.attributes].forEach((attr) => {
      if (attr.name === 'style') {
        const style = attr.value
          .split(';')
          .map((d) => d.split(':').map((s) => s.trim()))
          .filter(([p, v]) => ALLOWED_STYLES.includes((p ?? '').toLowerCase()) && v && !/url|expression|\(/i.test(v))
          .map(([p, v]) => `${p}: ${v}`)
          .join('; ')
        style ? child.setAttribute('style', style) : child.removeAttribute('style')
      } else if (!(keepClass && attr.name === 'class')) {
        child.removeAttribute(attr.name)
      }
    })
  })
}

// HTML del mensaje sin nada que no venga del editor (el backend ya lo limpió; esto es una segunda barrera)
export const sanitizeMessage = (html, keepClass = false) => {
  const doc = new DOMParser().parseFromString(`<div>${html ?? ''}</div>`, 'text/html')
  const root = doc.body.firstChild
  cleanNode(root, keepClass)
  return root.innerHTML
}

export const plainText = (html) => new DOMParser().parseFromString(html ?? '', 'text/html').body.textContent ?? ''

// "hace 5 min", "hace 2 h", "hace 3 días"
export const timeAgo = (value) => {
  if (!value) return ''
  const minutes = Math.max(1, Math.round((Date.now() - new Date(String(value).replace(' ', 'T')).getTime()) / 60000))
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.round(hours / 24)
  return `hace ${days} ${days === 1 ? 'día' : 'días'}`
}
