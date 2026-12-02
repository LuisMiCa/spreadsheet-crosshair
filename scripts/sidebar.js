const extension = globalThis.browser ?? chrome
const scopeNames = { global: 'Global', book: 'This Book', tab: 'This Tab' }
const colors = ['#0e65eb', '#5c0eec', '#ec0ed6', '#ec0e2f', '#ec930e', '#9eec0e', '#0eec24', '#0eeccb']
const cards = new Map()
let state = CrosshairSettings.defaults()
let context = null
let scope = 'global'
let activeTabId = null
let contextRequest = 0
let writeRequest = 0
let pendingWrites = 0
let rendering = false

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
  if (!Number.isInteger(activeTabId) || !context?.bookKey) return
  // Preview is temporary and never changes the saved pointer or settings.
  send({ type: 'preview:hover', tabId: activeTabId, context, active }).catch(() => {})
}

const render = (force = false) => {
  rendering = true
  try {
    const effective = CrosshairSettings.resolve(state, context)
    const supported = !!context?.bookKey
    document.getElementById('book-name').textContent = context?.bookName || 'Open a spreadsheet'
    document.getElementById('tab-name').textContent = context?.tabName || 'Google Sheets or Excel Online'
    document.getElementById('active-scope').textContent = scopeNames[effective.scope]
    for (const button of document.querySelectorAll('[data-scope]')) {
      const selected = button.dataset.scope === scope
      button.setAttribute('aria-selected', String(selected))
      button.tabIndex = selected ? 0 : -1
      button.disabled = button.dataset.scope === 'book' ? !supported
        : button.dataset.scope === 'tab' ? !context?.tabKey : false
    }
    document.getElementById('editor').setAttribute('aria-labelledby', `scope-${scope}`)
    document.getElementById('override-control').hidden = scope === 'global'
    const record = CrosshairSettings.record(state, scope, context)
    document.getElementById('override-enabled').checked = record?.enabled === true
    document.getElementById('override-label').textContent = scope === 'book'
      ? 'Use custom settings for this book' : 'Use custom settings for this worksheet'
    document.getElementById('scope-description').textContent = {
      global: 'Defaults for every book and worksheet without custom settings.',
      book: 'Applies to this book, except worksheets with their own settings.',
      tab: 'Applies only to this worksheet, overriding This Book and Global.',
    }[scope]
    const note = document.getElementById('scope-note')
    const inherited = scope !== 'global' && !record?.enabled
    note.textContent = inherited
      ? `Using ${scope === 'tab' && CrosshairSettings.record(state, 'book', context)?.enabled ? 'This Book' : 'Global'}. Enable custom settings to edit.`
      : supported && scope !== effective.scope
        ? `This worksheet currently uses ${scopeNames[effective.scope]}. Changes here apply where these settings are used.` : ''
    note.hidden = !note.textContent
    const options = CrosshairSettings.editor(state, scope, context)
    for (const [mode, card] of cards) {
      const profile = options[mode]
      card.element.disabled = inherited
      for (const radio of card.element.querySelectorAll('[data-field="mode"]')) {
        radio.checked = radio.value === profile.mode
      }
      for (const field of ['style', 'rowPosition', 'columnPosition', 'colorMode', 'opacity', 'thickness']) {
        const input = card.element.querySelector(`[data-field="${field}"]`)
        if (force || document.activeElement !== input || pendingWrites === 0) {
          input.value = field === 'opacity' ? Math.round(profile.opacity * 100) : profile[field]
        }
      }
      if (force || document.activeElement !== card.colorInput || pendingWrites === 0) card.picker.setColor(profile.color)
      if (inherited || profile.mode === 'none' || profile.colorMode !== 'custom') card.picker.close()
      card.element.querySelector('.custom-color').hidden = profile.colorMode !== 'custom'
      card.element.querySelector('.invert-hint').hidden = profile.colorMode !== 'invert'
      card.element.querySelector('.thickness-field').hidden = profile.style === 'highlight'
      const axes = CrosshairSettings.axes(profile.mode)
      card.element.querySelector('.row-position-field').hidden = profile.style !== 'lines' || !axes.row
      card.element.querySelector('.column-position-field').hidden = profile.style !== 'lines' || !axes.column
      card.element.querySelector('[data-output="opacity"]').textContent = `${Math.round(profile.opacity * 100)}%`
      card.element.querySelector('[data-output="thickness"]').textContent = `${profile.thickness} px`
      card.element.querySelector('[data-hint="style"]').textContent = profile.style === 'lines'
        ? 'Choose Both to outline the row or column.'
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
    : { [field]: field === 'thickness' ? Number(value) : value }
  const targetScope = scope
  const targetContext = context && { ...context }
  void persist({ type: 'settings:update', scope: targetScope, context: targetContext, mode, patch },
    () => CrosshairSettings.update(state, targetScope, targetContext, mode, patch))
}

for (const [mode, title, hint] of [
  ['selected', 'Selected', 'Guides that follow your selected cells.'],
  ['hovered', 'Hovered', 'Hover a cell, then adjust its guides here.'],
]) {
  const element = document.getElementById('mode-template').content.firstElementChild.cloneNode(true)
  element.dataset.mode = mode
  element.querySelector('legend').textContent = title
  element.querySelector('.mode-hint').textContent = hint
  element.querySelector('[role="radiogroup"]').setAttribute('aria-label', `${title} guide direction`)
  for (const input of element.querySelectorAll('[data-field]')) {
    const field = input.dataset.field
    input.id = `${mode}-${field}${input.type === 'radio' ? '-' + input.value : ''}`
    if (input.type === 'radio') input.name = `${mode}-mode`
    else element.querySelector(`[data-label="${field}"]`)?.setAttribute('for', input.id)
    if (field !== 'color') input.addEventListener('input', () => updateField(mode, field, input.value))
  }
  document.getElementById('mode-cards').appendChild(element)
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
  cards.set(mode, { element, colorInput, picker })
}

for (const button of document.querySelectorAll('[data-scope]')) {
  button.addEventListener('click', () => { scope = button.dataset.scope; render() })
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
    const [tab] = await extension.tabs.query({ active: true, currentWindow: true })
    const response = tab ? await send({ type: 'context:get', tabId: tab.id }) : { context: null }
    if (request !== contextRequest) return
    const nextTabId = tab?.id ?? null
    const nextContext = response.context ?? null
    const changed = activeTabId !== nextTabId || context?.bookKey !== nextContext?.bookKey ||
      context?.tabKey !== nextContext?.tabKey
    activeTabId = nextTabId
    context = nextContext
    if (context && tab?.title) context.bookName = tab.title.replace(/\s*[-–]\s*(Google Sheets|Excel(?: Online| for the web)?)\s*$/i, '').trim()
    if (changed) {
      scope = CrosshairSettings.resolve(state, context).scope
      for (const card of cards.values()) card.picker.close()
    }
    if (!context?.bookKey || (scope === 'tab' && !context.tabKey)) scope = 'global'
    // A previous worksheet's focused control may still have a save in flight.
    render(changed)
    if (document.hasFocus()) previewHover(true)
  } catch (error) { showError(error) }
}

extension.tabs.onActivated.addListener(refreshContext)
extension.tabs.onUpdated.addListener((tabId, change) => {
  if (tabId === activeTabId && (change.status === 'complete' || change.url)) void refreshContext()
})
extension.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'context:changed' && sender.tab?.id === activeTabId) {
    void refreshContext()
  }
})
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
document.getElementById('version').textContent = `v${extension.runtime.getManifest().version}`
render()
send({ type: 'settings:get' }).then(response => {
  state = CrosshairSettings.normalize(response.state)
  render()
  return refreshContext()
}).catch(showError)
