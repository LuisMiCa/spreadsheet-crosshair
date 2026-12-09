const extension = globalThis.browser ?? chrome
const scopeNames = { global: 'Global', book: 'This Workbook', tab: 'This Worksheet' }
const colors = ['#0e65eb', '#5c0eec', '#ec0ed6', '#ec0e2f', '#ec930e', '#9eec0e', '#0eec24', '#0eeccb']
const cards = new Map()
let state = CrosshairSettings.defaults()
let context = null
let scope = 'global'
let guide = 'hovered'
const ownerParams = new URLSearchParams(location.hash.slice(1))
const owner = {
  tabId: ownerParams.has('tabId') ? Number(ownerParams.get('tabId')) : null,
  frameId: ownerParams.has('frameId') ? Number(ownerParams.get('frameId')) : null,
}
let visible = true
let initialized = false
let scopeAttention = null
let contextRequest = 0
let writeRequest = 0
let pendingWrites = 0
let rendering = false
let workbookList = null

const showWorkbooks = (active, focus = true) => {
  for (const card of cards.values()) card.picker.close()
  document.getElementById('settings-view').hidden = active
  document.getElementById('workbooks-view').hidden = !active
  document.getElementById('workbooks-show').hidden = active
  if (active && !workbookList) workbookList = new WorkbookList(document.getElementById('workbooks'), {
    tabId: owner.tabId, onOpen: () => showWorkbooks(false),
  })
  workbookList?.show(active && visible)
  if (focus) document.getElementById(active ? 'workbooks-title' : 'workbooks-show').focus()
  reportContentHeight()
}

const send = async (message) => {
  const response = await extension.runtime.sendMessage(message)
  if (!response?.ok) throw new Error(response?.error ?? 'Could not connect to the extension. Reload it and try again.')
  return response
}

const showError = (error) => {
  const element = document.getElementById('error')
  element.textContent = error?.message ?? ''
  element.hidden = !error
}

const previewHover = (active) => {
  if (!Number.isInteger(owner.tabId) || !Number.isInteger(owner.frameId) || !context?.bookKey) return
  // Preview is temporary and never changes the saved pointer or settings.
  send({ type: 'preview:hover', ...owner, context, active: active && visible }).catch(() => {})
}

const render = (force = false) => {
  rendering = true
  try {
    const effective = CrosshairSettings.resolve(state, context)
    const supported = !!context?.bookKey
    for (const button of document.querySelectorAll('[data-scope]')) {
      const selected = button.dataset.scope === scope
      button.setAttribute('aria-selected', String(selected))
      button.tabIndex = selected ? 0 : -1
      const active = button.dataset.scope === effective.scope
      button.dataset.active = String(active)
      button.querySelector('.scope-active').hidden = !active
      button.title = active ? 'In use for this worksheet' : `Edit ${scopeNames[button.dataset.scope]} settings`
      button.disabled = button.dataset.scope === 'book' ? !supported
        : button.dataset.scope === 'tab' ? !context?.tabKey : false
    }
    document.getElementById('editor').setAttribute('aria-labelledby', `scope-${scope}`)
    document.getElementById('override-control').hidden = scope === 'global'
    const record = CrosshairSettings.record(state, scope, context)
    document.getElementById('override-enabled').checked = record?.enabled === true
    document.getElementById('override-label').textContent = scope === 'book'
      ? 'Use custom settings for this workbook' : 'Use custom settings for this worksheet'
    document.getElementById('scope-description').textContent = {
      global: 'Defaults for every workbook and worksheet without custom settings.',
      book: 'Applies to this workbook, except worksheets with their own settings.',
      tab: 'Applies only to this worksheet, overriding This Workbook and Global.',
    }[scope]
    const note = document.getElementById('scope-note')
    const inherited = scope !== 'global' && !record?.enabled
    note.textContent = inherited
      ? `Using ${scope === 'tab' && CrosshairSettings.record(state, 'book', context)?.enabled ? 'This Workbook' : 'Global'}. Enable custom settings to edit.`
      : supported && scope !== effective.scope
        ? `This worksheet currently uses ${scopeNames[effective.scope]}. Changes here apply where these settings are used.` : ''
    note.hidden = !note.textContent
    const options = CrosshairSettings.editor(state, scope, context)
    for (const button of document.querySelectorAll('[data-guide]')) {
      const selected = button.dataset.guide === guide
      button.setAttribute('aria-selected', String(selected))
      button.tabIndex = selected ? 0 : -1
    }
    for (const [mode, card] of cards) {
      const profile = options[mode]
      card.panel.hidden = mode !== guide
      card.element.disabled = inherited
      for (const radio of card.element.querySelectorAll('[data-field="mode"]')) {
        radio.checked = radio.value === profile.mode
      }
      const opacity = profile.opacity
      for (const field of ['style', 'rowPosition', 'columnPosition', 'colorMode', 'opacity', 'thickness', 'contrastOutline', 'patternSpacing']) {
        const input = card.element.querySelector(`[data-field="${field}"]`)
        if (force || document.activeElement !== input || pendingWrites === 0) {
          if (input.type === 'checkbox') input.checked = profile[field]
          else input.value = field === 'opacity' ? Math.round(opacity * 100) : profile[field]
        }
      }
      if (force || document.activeElement !== card.colorInput || pendingWrites === 0) card.picker.setColor(profile.color)
      const lines = CrosshairSettings.lineStyles.includes(profile.style)
      const patternedLines = profile.style === 'patterned-lines'
      const neutral = profile.style === 'patterned' || patternedLines
      if (mode !== guide || inherited || profile.mode === 'none' || neutral) card.picker.close()
      const filtered = profile.colorMode === 'balance' && !neutral
      card.element.querySelector('.color-mode-field').hidden = neutral
      card.element.querySelector('.custom-color').hidden = neutral
      card.element.querySelector('[data-label="color"]').textContent = profile.colorMode === 'custom' ? 'Colour' : 'Tint hue'
      const blendHint = card.element.querySelector('.blend-hint')
      blendHint.hidden = profile.colorMode === 'custom' || neutral
      blendHint.textContent = {
        custom: '',
        balanced: 'Uses a vivid version of the chosen hue. Lower opacity for a subtler tint.',
        balance: 'Shifts the underlying red, green, and blue channels using the chosen hue.',
      }[profile.colorMode]
      card.element.querySelector('.thickness-field').hidden = !lines
      card.element.querySelector('.outline-field').hidden = profile.style !== 'lines' || filtered
      card.element.querySelector('.pattern-spacing-field').hidden = !['patterned', 'patterned-lines', 'patterned-borders'].includes(profile.style)
      const axes = CrosshairSettings.axes(profile.mode)
      card.element.querySelector('.row-position-field').hidden = !lines || !axes.row
      card.element.querySelector('.column-position-field').hidden = !lines || !axes.column
      card.element.querySelector('[data-output="opacity"]').textContent = `${Math.round(opacity * 100)}%`
      card.element.querySelector('[data-opacity-label]').textContent = filtered ? 'Effect strength' : 'Opacity'
      card.element.querySelector('.range-labels span:first-child').textContent = filtered ? 'No effect' : 'Invisible'
      card.element.querySelector('.range-labels span:last-child').textContent = {
        custom: 'Opaque', balanced: 'Full blend', balance: 'Full effect',
      }[neutral ? 'custom' : profile.colorMode]
      card.element.querySelector('[data-output="thickness"]').textContent = `${profile.thickness} px`
      card.element.querySelector('[data-output="patternSpacing"]').textContent = `${profile.patternSpacing} px`
      card.element.querySelector('[data-pattern-spacing-label]').textContent = profile.style === 'patterned' ? 'Pattern size' : 'Pattern spacing'
      card.element.querySelector('.pattern-spacing-hint').textContent = profile.style === 'patterned'
        ? 'Increase size for larger checks.' : 'Wider spacing leaves more room for text.'
      card.element.querySelector('[data-hint="style"]').textContent = lines
        ? patternedLines ? 'Static black-and-white segments. Choose Both to outline the row or column.'
          : 'Choose Both to outline the row or column.'
        : CrosshairSettings.borderedStyles.includes(profile.style)
          ? `Fill the chosen row and/or column with ${profile.style === 'patterned-borders' ? 'patterned' : 'thin'} black-and-white borders. Borders stay opaque; 0% hides the whole guide.`
          : profile.style === 'patterned'
            ? 'Black-and-white checks. Adjust opacity and pattern size to keep text readable.'
            : 'Fill the chosen row and/or column.'
      const appearance = card.element.querySelector('.appearance')
      appearance.hidden = profile.mode === 'none'
      for (const input of appearance.querySelectorAll('input, select, button')) {
        input.disabled = profile.mode === 'none'
      }
    }
  } finally { rendering = false }
}

const persist = async (message, apply) => {
  const request = ++writeRequest
  pendingWrites++
  try {
    apply()
    render()
    showError(null)
    document.getElementById('save-status').textContent = 'Saving…'
    const response = await send(message)
    if (request === writeRequest) {
      state = CrosshairSettings.normalize(response.state)
      render()
    }
  } catch (error) {
    showError(error)
    if (request === writeRequest) {
      try { state = (await send({ type: 'settings:get' })).state; render() } catch { /* Keep the error visible. */ }
    }
  } finally {
    pendingWrites--
    if (pendingWrites === 0) document.getElementById('save-status').textContent = 'Changes apply immediately.'
  }
}

const updateField = (mode, field, value) => {
  if (rendering) return
  previewHover(true)
  const patch = field === 'opacity' ? { opacity: Number(value) / 100 }
    : { [field]: ['thickness', 'patternSpacing'].includes(field) ? Number(value) : value }
  const targetScope = scope
  const targetContext = context && { ...context }
  void persist({ type: 'settings:update', scope: targetScope, context: targetContext, mode, patch },
    () => CrosshairSettings.update(state, targetScope, targetContext, mode, patch))
}

for (const [mode, title, hint] of [
  ['hovered', 'Hovered', 'Hover a cell, then adjust its guides here.'],
  ['selected', 'Selected', 'Guides that follow your selected cells.'],
]) {
  const element = document.getElementById('mode-template').content.firstElementChild.cloneNode(true)
  element.dataset.mode = mode
  const legend = element.querySelector('legend')
  legend.textContent = title
  legend.className = 'visually-hidden'
  element.querySelector('.mode-hint').textContent = hint
  element.querySelector('[role="radiogroup"]').setAttribute('aria-label', `${title} guide direction`)
  for (const input of element.querySelectorAll('[data-field]')) {
    const field = input.dataset.field
    input.id = `${mode}-${field}${input.type === 'radio' ? '-' + input.value : ''}`
    if (input.type === 'radio') input.name = `${mode}-mode`
    else element.querySelector(`[data-label="${field}"]`)?.setAttribute('for', input.id)
    if (field !== 'color') input.addEventListener('input', () => updateField(mode, field,
      input.type === 'checkbox' ? input.checked : input.value))
  }
  const panel = document.createElement('section')
  panel.id = `guide-panel-${mode}`
  panel.setAttribute('role', 'tabpanel')
  panel.setAttribute('aria-labelledby', `guide-tab-${mode}`)
  panel.appendChild(element)
  document.getElementById('mode-cards').appendChild(panel)
  const colorInput = element.querySelector('[data-field="color"]')
  const picker = new Huebee(colorInput, { notation: 'hex', customColors: colors, hues: 6, shades: 3 })
  picker.on('change', color => updateField(mode, 'color', color))
  for (const color of colors) {
    const button = document.createElement('button')
    button.type = 'button'
    button.style.backgroundColor = color
    button.setAttribute('aria-label', `Use ${color}`)
    button.title = color
    button.addEventListener('click', () => picker.setColor(color))
    element.querySelector('.color-presets').appendChild(button)
  }
  cards.set(mode, { element, panel, colorInput, picker })
}

const emphasizeScope = () => {
  scopeAttention?.cancel()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const note = document.getElementById('scope-note')
  const message = note.hidden ? document.getElementById('scope-description') : note
  scopeAttention = message.animate([
    { backgroundColor: '#ffe6a3', boxShadow: '0 0 0 3px #f4c76955' },
    { backgroundColor: getComputedStyle(message).backgroundColor, boxShadow: '0 0 0 0px #f4c76900' },
  ], { duration: 1000, easing: 'ease-out' })
}

for (const button of document.querySelectorAll('[data-scope]')) {
  button.addEventListener('click', () => {
    if (scope === button.dataset.scope) return
    scope = button.dataset.scope
    for (const card of cards.values()) card.picker.close()
    render()
    emphasizeScope()
  })
  button.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const buttons = [...document.querySelectorAll('[data-scope]')].filter(item => !item.disabled)
    const index = buttons.indexOf(button)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
    buttons[next].click()
    buttons[next].focus()
  })
}
for (const button of document.querySelectorAll('[data-guide]')) {
  button.addEventListener('click', () => { guide = button.dataset.guide; render() })
  button.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const buttons = [...document.querySelectorAll('[data-guide]')]
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : (buttons.indexOf(button) + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
    buttons[next].click()
    buttons[next].focus()
  })
}

document.getElementById('override-enabled').addEventListener('change', (event) => {
  const targetScope = scope
  const targetContext = context && { ...context }
  const enabled = event.target.checked
  void persist({ type: 'settings:override', scope: targetScope, context: targetContext, enabled },
    () => CrosshairSettings.override(state, targetScope, targetContext, enabled))
})
document.getElementById('reset-all').addEventListener('click', () => {
  void persist({ type: 'settings:reset' }, () => { state = CrosshairSettings.defaults(); scope = 'global' })
})

const refreshContext = async () => {
  const request = ++contextRequest
  try {
    const response = Number.isInteger(owner.tabId) && Number.isInteger(owner.frameId)
      ? await send({ type: 'context:get', ...owner }) : { context: null }
    if (request !== contextRequest) return
    const nextContext = response.context ?? null
    const changed = context?.bookKey !== nextContext?.bookKey ||
      context?.tabKey !== nextContext?.tabKey
    context = nextContext
    if (changed) {
      scope = CrosshairSettings.resolve(state, context).scope
      for (const card of cards.values()) card.picker.close()
    }
    if (!context?.bookKey || (scope === 'tab' && !context.tabKey)) scope = 'global'
    // A previous worksheet's focused control may still have a save in flight.
    render(changed)
    reportContentHeight()
    if (document.hasFocus()) previewHover(true)
  } catch (error) { showError(error) }
}

extension.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[CrosshairSettings.key] && pendingWrites === 0) {
    state = CrosshairSettings.normalize(changes[CrosshairSettings.key].newValue)
    render()
  }
})
window.addEventListener('focus', () => { void refreshContext(); previewHover(true) })
window.addEventListener('blur', () => previewHover(false))
window.addEventListener('pagehide', () => previewHover(false))
document.body.addEventListener('pointerenter', () => previewHover(true))
document.body.addEventListener('pointerleave', () => { if (!document.hasFocus()) previewHover(false) })

// Only panel state and refresh signals cross the page boundary. Settings stay
// in extension messages and storage, isolated from the spreadsheet's scripts.
const postHost = (action, detail = {}) => {
  if (window.parent !== window) window.parent.postMessage({ type: 'spreadsheet-crosshair:panel', action, ...detail }, '*')
}

const panelHeader = document.querySelector('.app-header')
const panelContent = document.getElementById('panel-content')
const reportContentHeight = () => {
  if (!initialized || !visible) return
  // Measure the full controls outside the scrollport's height constraint,
  // excluding the colour picker's temporary popup.
  const height = Math.ceil(panelHeader.getBoundingClientRect().height + panelContent.getBoundingClientRect().height)
  if (height > 0) postHost('content-height', { height })
}
const contentObserver = new ResizeObserver(reportContentHeight)
contentObserver.observe(panelHeader)
contentObserver.observe(panelContent)
document.getElementById('panel-close').addEventListener('click', () => postHost('close'))
document.getElementById('workbooks-show').addEventListener('click', () => showWorkbooks(true))
document.getElementById('workbooks-back').addEventListener('click', () => showWorkbooks(false))
const dragHandle = document.getElementById('panel-drag')
const reportHeader = () => {
  const { x, y, width, height } = dragHandle.getBoundingClientRect()
  postHost('header-bounds', { x, y, width, height })
}
new ResizeObserver(reportHeader).observe(dragHandle)
window.addEventListener('message', event => {
  if (event.source !== window.parent || event.data?.type !== 'spreadsheet-crosshair:panel-state') return
  visible = event.data.visible === true
  if (event.data.open === false && !document.getElementById('workbooks-view').hidden) {
    // Closing ends list navigation; temporary tab hiding keeps its current view.
    showWorkbooks(false, false)
    document.getElementById('panel-scroll').scrollTop = 0
  } else workbookList?.show(visible && !document.getElementById('workbooks-view').hidden)
  reportHeader()
  reportContentHeight()
  if (!visible) {
    for (const card of cards.values()) card.picker.close()
    previewHover(false)
  }
  // The host also notifies when its worksheet changes. Fetch current metadata
  // from the owning frame; no identifiers or settings cross the page boundary.
  if (initialized && visible) void refreshContext()
})
// The initial iframe document inherits the spreadsheet's origin. Let the host
// send state only after this extension page can receive it.
postHost('ready')

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  event.preventDefault()
  const open = [...cards.values()].filter(card => card.picker.isOpen)
  if (open.length) open.forEach(card => card.picker.close())
  else postHost('close')
})
document.getElementById('version').textContent = `v${extension.runtime.getManifest().version}`
render()
send({ type: 'settings:get' }).then(response => {
  state = CrosshairSettings.normalize(response.state)
  render()
  initialized = true
  return refreshContext()
}).catch(showError)
