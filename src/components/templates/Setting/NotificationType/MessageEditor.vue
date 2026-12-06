<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import {
  cilActionRedo, cilActionUndo, cilAlignCenter, cilAlignLeft, cilAlignRight, cilBold, cilClearAll, cilColorPalette, cilItalic,
  cilJustifyCenter, cilList, cilListNumbered, cilSmile, cilStrikethrough, cilUnderline,
} from '@coreui/icons'

// Editor del mensaje (como el de Kanri): negrita, cursiva, subrayado, tachado, tamaño, color, alineación, listas, emojis,
// mayúsculas/minúsculas y variables como etiquetas (span[data-variable]) que se insertan con clic o arrastrándolas.
// Al hacer clic en una variable con tipo (fecha, número, elemento) se elige su formato.
const props = defineProps({
  modelValue: { type: String, default: '' },
  fieldTypes: { type: Object, default: () => ({}) },
  fieldFormats: { type: Object, default: () => ({}) },
  formats: { type: Object, default: () => ({}) },
  invalid: Boolean,
})
const emit = defineEmits(['update:modelValue', 'focus'])

const FONT_SIZES = ['12px', '14px', '16px', '18px', '20px', '24px', '28px', '32px']
const PALETTE = ['#000000', '#4B5563', '#9CA3AF', '#DC2626', '#EA580C', '#D97706', '#16A34A', '#0D9488', '#2563EB', '#4F46E5', '#9333EA', '#DB2777']
const EMOJIS = ['✅', '⚠️', '❗', '❌', '✔️', '🔔', '📌', '📝', '📅', '⏰', '📦', '🧵', '✂️', '🏭', '🚚', '👍', '😀', '🎉']

const editor = ref(null)
const panel = ref(null) // color | emoji
const block = ref('p')
const length = ref(0)
const chip = shallowRef(null) // variable seleccionada (para su formato)
const chipPosition = ref(null)
let saved = null // última selección dentro del editor
let lastHtml = null

// Las variables no se editan letra por letra: se mueven o borran completas
const prepare = (html) => {
  const doc = new DOMParser().parseFromString(`<div>${html || '<p></p>'}</div>`, 'text/html')
  doc.querySelectorAll('span[data-variable]').forEach((el) => {
    el.setAttribute('contenteditable', 'false')
    el.classList.add('var-chip')
  })
  return doc.body.firstChild.innerHTML
}

// HTML que se guarda: sin los atributos propios del editor
const serialize = () => {
  const clone = editor.value.cloneNode(true)
  clone.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'))
  clone.querySelectorAll('.var-chip-active').forEach((el) => el.classList.remove('var-chip-active'))
  return clone.innerHTML
}

const emitChange = () => {
  lastHtml = serialize()
  length.value = editor.value.textContent.length
  emit('update:modelValue', lastHtml)
}

const render = (html) => {
  editor.value.innerHTML = prepare(html)
  lastHtml = html
  length.value = editor.value.textContent.length
}

watch(() => props.modelValue, (html) => html !== lastHtml && editor.value && render(html))

const insideEditor = (node) => node && editor.value?.contains(node.nodeType === 1 ? node : node.parentNode)

const saveSelection = () => {
  const selection = window.getSelection()
  if (selection.rangeCount && insideEditor(selection.anchorNode)) {
    saved = selection.getRangeAt(0).cloneRange()
    const parent = selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentNode
    const heading = parent.closest?.('h2,h3,p')
    block.value = heading && editor.value.contains(heading) ? heading.tagName.toLowerCase() : 'p'
  }
}

const restoreSelection = () => {
  editor.value.focus()
  if (!saved) return
  const selection = window.getSelection()
  selection.removeAllRanges()
  selection.addRange(saved)
}

const exec = (command, value = null) => {
  restoreSelection()
  document.execCommand(command, false, value)
  saveSelection()
  emitChange()
}

// Tamaño de letra en px (el limpiador del backend solo admite px, pt, em, rem o %)
const setSize = (size) => {
  restoreSelection()
  const selection = window.getSelection()
  if (!selection.rangeCount || selection.isCollapsed || !size) return
  const range = selection.getRangeAt(0)
  const span = document.createElement('span')
  span.style.fontSize = size
  span.appendChild(range.extractContents())
  range.insertNode(span)
  emitChange()
}

// Mayúsculas o minúsculas del texto seleccionado, conservando el formato
const changeCase = (transform) => {
  restoreSelection()
  const selection = window.getSelection()
  if (!selection.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  const walker = document.createTreeWalker(range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentNode, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) if (range.intersectsNode(walker.currentNode) && !walker.currentNode.parentNode.closest('[data-variable]')) nodes.push(walker.currentNode)
  nodes.forEach((node) => {
    const start = node === range.startContainer ? range.startOffset : 0
    const end = node === range.endContainer ? range.endOffset : node.data.length
    node.data = node.data.slice(0, start) + transform(node.data.slice(start, end)) + node.data.slice(end)
  })
  emitChange()
}

const clearFormat = () => {
  exec('removeFormat')
  editor.value.querySelectorAll('span[style]').forEach((el) => !el.dataset.variable && el.replaceWith(...el.childNodes))
  emitChange()
}

const setBlock = (tag) => exec('formatBlock', `<${tag}>`)

// Variable como etiqueta, con el formato por defecto de su tipo
const formatOf = (field) => {
  if (!field.type || field.type === 'text' || field.type === 'number') return null
  const allowed = field.formats ?? null
  const options = (props.formats[field.type] ?? []).filter((o) => !allowed || allowed.includes(o.value))
  return options[0]?.value ?? null
}

const makeChip = ({ key, label, format }) => {
  const span = document.createElement('span')
  span.className = 'var-chip'
  span.dataset.variable = key
  if (format) span.dataset.format = format
  span.setAttribute('contenteditable', 'false')
  span.textContent = label
  return span
}

const insertAt = (range, data) => {
  const node = makeChip(data)
  const space = document.createTextNode(' ')
  range.deleteContents()
  range.insertNode(space)
  range.insertNode(node)
  const after = document.createRange()
  after.setStartAfter(space)
  after.collapse(true)
  const selection = window.getSelection()
  selection.removeAllRanges()
  selection.addRange(after)
  saved = after.cloneRange()
  emitChange()
}

// Desde el panel de variables (clic): va donde quedó el cursor o al final
const insertVariable = (field) => {
  editor.value.focus()
  let range = saved
  if (!range || !insideEditor(range.startContainer)) {
    range = document.createRange()
    const last = editor.value.lastElementChild ?? editor.value
    range.selectNodeContents(last)
    range.collapse(false)
  }
  insertAt(range, { key: field.key, label: field.label, format: formatOf(field) })
}

const onDrop = (event) => {
  const raw = event.dataTransfer?.getData('application/x-revent-variable')
  if (!raw) return
  event.preventDefault()
  const field = JSON.parse(raw)
  let range = document.caretRangeFromPoint?.(event.clientX, event.clientY)
  if (!range && document.caretPositionFromPoint) {
    const position = document.caretPositionFromPoint(event.clientX, event.clientY)
    range = document.createRange()
    range.setStart(position.offsetNode, position.offset)
  }
  if (range && insideEditor(range.startContainer)) insertAt(range, { key: field.key, label: field.label, format: formatOf(field) })
}

// Clic en una variable: se marca y, si su tipo tiene formatos, se muestra el globo para elegirlo
const formatOptions = computed(() => {
  if (!chip.value) return []
  const key = chip.value.dataset.variable
  const type = props.fieldTypes[key]
  const allowed = props.fieldFormats[key]
  const base = (props.formats[type] ?? []).filter((o) => !allowed || allowed.includes(o.value))
  if (!base.length) return []
  return type === 'number' ? [{ value: '', label: 'Sin formato' }, ...base] : base
})

const selectChip = (el) => {
  editor.value.querySelectorAll('.var-chip-active').forEach((other) => other.classList.remove('var-chip-active'))
  chip.value = el
  if (!el) return
  el.classList.add('var-chip-active')
  const rect = el.getBoundingClientRect()
  chipPosition.value = { left: `${rect.left + rect.width / 2}px`, top: `${rect.top - 8}px` }
}

const onClick = (event) => selectChip(event.target.closest?.('span[data-variable]') ?? null)

const setFormat = (value) => {
  if (!chip.value) return
  value ? (chip.value.dataset.format = value) : delete chip.value.dataset.format
  emitChange()
}

const onDocument = (event) => {
  if (!event.target.closest?.('.notif-editor-toolbar')) panel.value = null
  if (!event.target.closest?.('.notif-format-pop') && !event.target.closest?.('span[data-variable]')) selectChip(null)
}
const onScroll = () => chip.value && selectChip(chip.value)

onMounted(() => {
  render(props.modelValue)
  document.execCommand('styleWithCSS', false, true)
  document.execCommand('defaultParagraphSeparator', false, 'p')
  document.addEventListener('selectionchange', saveSelection)
  document.addEventListener('mousedown', onDocument)
  window.addEventListener('scroll', onScroll, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('selectionchange', saveSelection)
  document.removeEventListener('mousedown', onDocument)
  window.removeEventListener('scroll', onScroll, true)
})

defineExpose({ insertVariable })
</script>

<template>
  <div :class="['notif-editor', { 'is-invalid': invalid }]">
    <!-- Barra: los botones no quitan el foco del editor (mousedown.prevent) -->
    <div class="notif-editor-toolbar" @mousedown="(e) => e.target.closest('select,input') || e.preventDefault()">
      <button type="button" title="Deshacer" aria-label="Deshacer" @click="exec('undo')"><CIcon :icon="cilActionUndo" /></button>
      <button type="button" title="Rehacer" aria-label="Rehacer" @click="exec('redo')"><CIcon :icon="cilActionRedo" /></button>
      <span class="notif-editor-divider" />
      <select class="form-select form-select-sm" aria-label="Estilo del párrafo" title="Estilo del párrafo" :value="block" @change="setBlock($event.target.value)">
        <option value="p">Párrafo</option>
        <option value="h2">Título</option>
        <option value="h3">Subtítulo</option>
      </select>
      <select class="form-select form-select-sm" aria-label="Tamaño de letra" title="Tamaño de letra" value="" @change="setSize($event.target.value); $event.target.value = ''">
        <option value="">Tamaño</option>
        <option v-for="size in FONT_SIZES" :key="size" :value="size">{{ size.replace('px', '') }}</option>
      </select>
      <span class="notif-editor-divider" />
      <button type="button" title="Negrita" aria-label="Negrita" @click="exec('bold')"><CIcon :icon="cilBold" /></button>
      <button type="button" title="Cursiva" aria-label="Cursiva" @click="exec('italic')"><CIcon :icon="cilItalic" /></button>
      <button type="button" title="Subrayado" aria-label="Subrayado" @click="exec('underline')"><CIcon :icon="cilUnderline" /></button>
      <button type="button" title="Tachado" aria-label="Tachado" @click="exec('strikeThrough')"><CIcon :icon="cilStrikethrough" /></button>
      <span class="notif-editor-divider" />
      <span class="position-relative">
        <button type="button" title="Color del texto" aria-label="Color del texto" :data-active="panel === 'color'" @click="panel = panel === 'color' ? null : 'color'"><CIcon :icon="cilColorPalette" /></button>
        <div v-if="panel === 'color'" class="notif-editor-pop">
          <div class="notif-editor-palette">
            <button v-for="hex in PALETTE" :key="hex" type="button" :aria-label="hex" :style="{ background: hex }" @click="exec('foreColor', hex); panel = null" />
          </div>
          <div class="d-flex align-items-center justify-content-between mt-2 small gap-2">
            <label class="d-flex align-items-center gap-1 mb-0">Otro <input type="color" @input="exec('foreColor', $event.target.value)" /></label>
            <button type="button" class="btn btn-link btn-sm p-0" @click="clearFormat(); panel = null">Quitar color</button>
          </div>
        </div>
      </span>
      <button type="button" class="notif-editor-text" title="Mayúsculas" aria-label="Mayúsculas" @click="changeCase((t) => t.toUpperCase())">AA</button>
      <button type="button" class="notif-editor-text" title="Minúsculas" aria-label="Minúsculas" @click="changeCase((t) => t.toLowerCase())">aa</button>
      <button type="button" title="Quitar formato" aria-label="Quitar formato" @click="clearFormat"><CIcon :icon="cilClearAll" /></button>
      <span class="notif-editor-divider" />
      <button type="button" title="Alinear a la izquierda" aria-label="Alinear a la izquierda" @click="exec('justifyLeft')"><CIcon :icon="cilAlignLeft" /></button>
      <button type="button" title="Centrar" aria-label="Centrar" @click="exec('justifyCenter')"><CIcon :icon="cilAlignCenter" /></button>
      <button type="button" title="Alinear a la derecha" aria-label="Alinear a la derecha" @click="exec('justifyRight')"><CIcon :icon="cilAlignRight" /></button>
      <button type="button" title="Justificar" aria-label="Justificar" @click="exec('justifyFull')"><CIcon :icon="cilJustifyCenter" /></button>
      <span class="notif-editor-divider" />
      <button type="button" title="Lista con viñetas" aria-label="Lista con viñetas" @click="exec('insertUnorderedList')"><CIcon :icon="cilList" /></button>
      <button type="button" title="Lista numerada" aria-label="Lista numerada" @click="exec('insertOrderedList')"><CIcon :icon="cilListNumbered" /></button>
      <span class="notif-editor-divider" />
      <span class="position-relative">
        <button type="button" title="Emojis" aria-label="Emojis" :data-active="panel === 'emoji'" @click="panel = panel === 'emoji' ? null : 'emoji'"><CIcon :icon="cilSmile" /></button>
        <div v-if="panel === 'emoji'" class="notif-editor-pop notif-editor-pop-end">
          <div class="notif-editor-emojis">
            <button v-for="emoji in EMOJIS" :key="emoji" type="button" @click="exec('insertText', emoji); panel = null">{{ emoji }}</button>
          </div>
        </div>
      </span>
    </div>

    <div
      ref="editor"
      class="notif-editor-body"
      contenteditable="true"
      role="textbox"
      aria-multiline="true"
      aria-label="Mensaje"
      @input="emitChange"
      @focus="emit('focus')"
      @click="onClick"
      @dragover.prevent
      @drop="onDrop"
    />
    <div class="notif-editor-count">{{ length }} caracteres</div>

    <Teleport to="body">
      <div v-if="chip && formatOptions.length" class="notif-format-pop" :style="chipPosition">
        <span>Formato</span>
        <select class="form-select form-select-sm" :aria-label="`Formato de ${chip.textContent}`" :value="chip.dataset.format ?? formatOptions[0].value" @change="setFormat($event.target.value)">
          <option v-for="option in formatOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </div>
    </Teleport>
  </div>
</template>
