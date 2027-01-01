;(async () => {
await ExtensionI18n.ready
ExtensionI18n.apply(document)
const languageControl = ExtensionI18n.mountSwitcher(document.getElementById('language-switcher'))
const t = (key, values) => ExtensionI18n.t(key, values)
const extension = globalThis.browser ?? chrome
new ShortcutSettings(document.getElementById('keyboard-shortcuts'))
const scopeNames = { global: 'scope_global', book: 'scope_book', tab: 'scope_tab' }
const colors = [
  ['#0e65eb', 'color_blue'], ['#5c0eec', 'color_purple'], ['#ec0ed6', 'color_magenta'], ['#ec0e2f', 'color_red'],
  ['#ec930e', 'color_orange'], ['#9eec0e', 'color_lime'], ['#0eec24', 'color_green'], ['#0eeccb', 'color_teal'],
]
const cards = new Map()
const percentageFields = ['opacity', 'areaStrength']
let state = CrosshairSettings.defaults()
let context = null
let scope = 'global'
let guide = 'hovered'
const ownerParams = new URLSearchParams(location.hash.slice(1))
const popupMode = ownerParams.get('popup') === '1'
let popupFitReady = Promise.resolve()
if (popupMode) {
  let fitted
  popupFitReady = new Promise(resolve => { fitted = resolve })
  document.documentElement.classList.add('toolbar-panel')
  const drag = document.getElementById('panel-drag')
  drag.removeAttribute('title')
  drag.removeAttribute('data-i18n-title')
  // Give the browser time to measure the preferred body size before fitting
  // a smaller screen area; the first viewport can be a temporary square.
  let popupFitTimer
  const fitPopup = () => {
    clearTimeout(popupFitTimer)
    popupFitTimer = setTimeout(() => {
      // Firefox may clip a native popup without shrinking its reported viewport.
      // Leave space for the native border below the content's screen position.
      const screenHeight = Number.isFinite(window.mozInnerScreenY)
        ? window.screen.availTop + window.screen.availHeight - window.mozInnerScreenY - 12 : 600
      const height = Math.floor(Math.min(600, window.innerHeight, screenHeight))
      if (height >= 200) document.body.style.height = `${height}px`
      fitted()
    }, 150)
  }
  window.addEventListener('resize', fitPopup)
  fitPopup()
}
const owner = {
  tabId: ownerParams.has('tabId') ? Number(ownerParams.get('tabId')) : null,
  frameId: ownerParams.has('frameId') ? Number(ownerParams.get('frameId')) : null,
}
let visible = true
let panelOpen = false
let chooseActiveScope = false
let initialized = false
let privateEditor = false
let privatePopupIdentity = null
let contextRequest = 0
let writeRequest = 0
let pendingWrites = 0
let settingsRevision = 0
let settingsChangedDuringSave = false
let rendering = false
let workbookList = null
let openColorInput = null
let lastError = null
let floatingScrollTop = 0
const rememberFloatingScroll = () => {
  if (popupMode || !panelOpen || !visible || document.getElementById('settings-view').hidden) return
  const scroller = document.getElementById('panel-scroll')
  // A hidden Firefox iframe may lose its layout and report an artificial zero.
  // Keep the last visible position in this panel, without persisting it to disk.
  if (scroller.clientHeight > 0) floatingScrollTop = scroller.scrollTop
}
const popupViewKey = popupMode && Number.isInteger(owner.tabId) ? `crosshairPopupView:${owner.tabId}` : null
let restoredPopupContext = null
let popupViewRevision = 0
let popupRestorePending = false
let popupUserActed = false
const popupContextKey = () => {
  if (!context?.bookKey) return null
  const applied = CrosshairSettings.resolve(state, context).scope
  // The background provides a salted digest. Never store CryptPad keys or
  // private document and worksheet identifiers in the popup view record.
  if (privateEditor) return privatePopupIdentity ? JSON.stringify([owner.frameId, privatePopupIdentity, applied]) : null
  return JSON.stringify([owner.frameId, context.bookKey, context.tabKey ?? null, applied])
}
const rememberPopupView = (userAction = false) => {
  if (userAction === true) popupUserActed = true
  const key = popupContextKey()
  if (!popupViewKey || !extension.storage.session || !key ||
    document.getElementById('settings-view').hidden || popupRestorePending && !popupUserActed) return
  const scroller = document.getElementById('panel-scroll')
  // Firefox can reset scrollTop after a popup's frame loses its layout during
  // teardown. Keep the last visible view instead of saving that artificial zero.
  if (!scroller || scroller.clientHeight <= 0) return
  popupViewRevision++
  // Only transient UI state goes into browser-session memory, never local/sync.
  void extension.storage.session.set({ [popupViewKey]: {
    context: key, guide,
    scrollTop: scroller.scrollTop,
  } }).catch(() => {})
}
const restorePopupView = async () => {
  const key = popupContextKey()
  if (!popupViewKey || !extension.storage.session || !key || restoredPopupContext === key) return
  restoredPopupContext = key
  popupRestorePending = true
  const revision = popupViewRevision
  try {
    const saved = (await extension.storage.session.get(popupViewKey))[popupViewKey]
    if (!saved || saved.context !== key || !['hovered', 'selected'].includes(saved.guide) ||
      !Number.isFinite(saved.scrollTop) || saved.scrollTop < 0) return
    await popupFitReady
    await new Promise(resolve => requestAnimationFrame(resolve))
    // A slow read must not undo a new click/scroll or a worksheet/scope change.
    if (revision !== popupViewRevision || key !== popupContextKey() ||
      !document.getElementById('workbooks-view').hidden) return
    guide = saved.guide
    // Reopening returns to the applied scope, just like the floating panel.
    scope = CrosshairSettings.resolve(state, context).scope
    render(true)
    reportContentHeight()
    document.getElementById('panel-scroll').scrollTop = saved.scrollTop
    updateTabFade()
  } catch { /* Optional UI memory must not prevent editing guide settings. */ }
  finally { if (restoredPopupContext === key) popupRestorePending = false }
}
if (popupMode) {
  for (const type of ['pointerdown', 'wheel', 'keydown']) {
    window.addEventListener(type, () => { popupViewRevision++; popupUserActed = true }, { capture: true, passive: true })
  }
  window.addEventListener('blur', rememberPopupView)
  window.addEventListener('pagehide', rememberPopupView)
}

const closeColorPicker = () => { if (openColorInput) Coloris.close() }
const clearGuidePreviews = () => { for (const card of cards.values()) card.selector.clearPreview() }

const positionColorPicker = () => {
  if (!openColorInput) return
  const picker = document.getElementById('clr-picker')
  picker.classList.remove('picker-contained')
  Coloris.updatePosition()
  const bounds = picker.getBoundingClientRect()
  // Keep the entire picker inside the extension's small, resizable frame.
  if (bounds.top < 52 || bounds.bottom > innerHeight - 12 || bounds.left < 12 || bounds.right > innerWidth - 12) {
    picker.classList.add('picker-contained')
    Coloris.updatePosition()
  }
}

const normalizeColor = value => {
  let hex = value.trim().replace(/^#/, '')
  if (/^[\da-f]{3}$/i.test(hex)) hex = [...hex].map(channel => channel + channel).join('')
  return /^[\da-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null
}

const colorHue = color => {
  const [r, g, b] = color.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255)
  const high = Math.max(r, g, b), delta = high - Math.min(r, g, b)
  // Match the guide renderer's purple fallback for colours with no hue.
  return delta ? ((high === r ? (g - b) / delta : high === g ? (b - r) / delta + 2
    : (r - g) / delta + 4) * 60 + 360) % 360 : 260
}

const hueColor = hue => {
  const x = 1 - Math.abs((hue / 60) % 2 - 1)
  const channels = hue < 60 ? [1, x, 0] : hue < 120 ? [x, 1, 0] : hue < 180 ? [0, 1, x]
    : hue < 240 ? [0, x, 1] : hue < 300 ? [x, 0, 1] : [1, 0, x]
  return '#' + channels.map(channel => Math.round(channel * 255).toString(16).padStart(2, '0')).join('')
}

const showWorkbooks = (active, focus = true) => {
  if (active) { rememberFloatingScroll(); rememberPopupView(true) }
  closeColorPicker()
  clearGuidePreviews()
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
  const request = message.type.startsWith('settings:') ? { context, ...message, ...owner } : message
  const response = await extension.runtime.sendMessage(request)
  if (!response?.ok) throw new Error(response?.error ?? t('connection_error'))
  return response
}

const showError = (error) => {
  lastError = error
  const element = document.getElementById('error')
  element.textContent = ExtensionI18n.error(error)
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
      button.setAttribute('aria-pressed', String(selected))
      button.title = t('scope_view', [t(scopeNames[button.dataset.scope])])
      button.disabled = button.dataset.scope === 'book' ? !supported
        : button.dataset.scope === 'tab' ? !supported || !context?.tabKey : false
    }
    for (const radio of document.querySelectorAll('[data-activate-scope]')) {
      const target = radio.dataset.activateScope
      radio.checked = target === effective.scope
      radio.disabled = document.getElementById(`scope-${target}`).disabled
      radio.setAttribute('aria-label', t('scope_use', [t(scopeNames[target])]))
      radio.parentElement.title = radio.checked ? t('scope_in_use') : t('scope_use', [t(scopeNames[target])])
    }
    document.getElementById('editor').setAttribute('aria-labelledby', `scope-${scope}`)
    document.getElementById('scope-description').textContent = t(`scope_${scope}_description`)
    document.getElementById('private-note').hidden = !privateEditor
    const note = document.getElementById('scope-note')
    const inactive = scope !== effective.scope
    const readOnly = inactive
    note.hidden = !inactive
    note.textContent = inactive ? t('scope_viewing_using', [t(scopeNames[scope]), t(scopeNames[effective.scope])]) : ''
    const options = CrosshairSettings.editor(state, scope, context)
    document.getElementById('guides-hidden').hidden = !options.guidesHidden
    document.getElementById('show-guides').disabled = readOnly
    for (const button of document.querySelectorAll('[data-guide]')) {
      const selected = button.dataset.guide === guide
      button.setAttribute('aria-selected', String(selected))
      button.tabIndex = selected ? 0 : -1
    }
    for (const [mode, card] of cards) {
      const profile = options[mode]
      card.panel.hidden = mode !== guide
      card.element.disabled = readOnly
      const opacity = profile.opacity
      for (const radio of card.element.querySelectorAll('[data-field="colorMode"]')) {
        radio.checked = radio.value === profile.colorMode
      }
      for (const field of [...percentageFields, 'thickness', 'patternSpacing', 'hideWhileDragging', 'simplifySelections']) {
        const input = card.element.querySelector(`[data-field="${field}"]`)
        if (!input) continue
        if (force || document.activeElement !== input || pendingWrites === 0) {
          if (input.type === 'checkbox') input.checked = profile[field]
          else input.value = percentageFields.includes(field) ? Math.round(profile[field] * 100) : profile[field]
        }
      }
      const lines = CrosshairSettings.lineStyles.includes(profile.style)
      const patternedLines = profile.style === 'patterned-lines'
      const neutral = profile.style === 'patterned' || patternedLines
      const hueOnly = profile.colorMode !== 'custom'
      const colorChanged = normalizeColor(card.colorInput.value) !== profile.color
      if (openColorInput === card.colorInput && (mode !== guide || readOnly || profile.mode === 'none' || neutral || hueOnly || colorChanged)) closeColorPicker()
      if (force || document.activeElement !== card.colorInput || colorChanged) card.colorInput.value = profile.color
      card.colorInput.closest('.clr-field').style.color = profile.color
      const filtered = profile.colorMode === 'balance' && !neutral
      card.element.querySelector('.color-mode-field').hidden = neutral
      card.element.querySelector('.custom-color').hidden = neutral
      card.element.querySelector('[data-color-label]').textContent = t(hueOnly ? 'tint_hue' : 'color')
      card.element.querySelector('[data-label="color"]').htmlFor = hueOnly ? card.hueInput.id : card.colorInput.id
      card.element.querySelector('.color-editor').hidden = hueOnly
      card.element.querySelector('.hue-control').hidden = !hueOnly
      const hue = colorHue(profile.color)
      const roundedHue = Math.round(hue) % 360
      card.hueInput.value = roundedHue
      card.hueInput.setAttribute('aria-valuetext', t('hue_degrees', [roundedHue]))
      card.hueInput.style.setProperty('--hue-color', hueColor(hue))
      card.element.querySelector('.hue-preview').style.backgroundColor = hueColor(hue)
      const hueOutput = card.element.querySelector('[data-output="hue"]')
      hueOutput.hidden = !hueOnly
      hueOutput.value = `${roundedHue}°`
      for (const button of card.element.querySelectorAll('.color-presets button')) {
        const name = t(button.dataset.colorName)
        button.setAttribute('aria-label', t('use_color', [name.toLowerCase()]))
        button.title = `${name} (${button.dataset.color})`
        const distance = Math.abs(colorHue(button.dataset.color) - hue)
        const selected = hueOnly ? Math.min(distance, 360 - distance) < 1 : button.dataset.color === profile.color
        button.setAttribute('aria-pressed', String(selected))
      }
      const blendHint = card.element.querySelector('.blend-hint')
      blendHint.hidden = profile.colorMode === 'custom' || neutral
      blendHint.textContent = {
        custom: '',
        balanced: t('blend_hint'),
        balance: t('balance_hint'),
      }[profile.colorMode]
      card.element.querySelector('.thickness-field').hidden = !lines
      card.element.querySelector('.pattern-spacing-field').hidden = !['patterned', 'patterned-lines', 'patterned-borders'].includes(profile.style)
      card.element.querySelector('[data-output="opacity"]').textContent = `${Math.round(opacity * 100)}%`
      card.element.querySelector('.area-strength-field').hidden = lines
      card.element.querySelector('[data-output="areaStrength"]').textContent = `${Math.round(profile.areaStrength * 100)}%`
      card.element.querySelector('[data-opacity-label]').textContent = t(filtered ? 'effect_strength' : 'opacity')
      card.element.querySelector('.range-labels span:first-child').textContent = t(filtered ? 'no_effect' : 'invisible')
      card.element.querySelector('.range-labels span:last-child').textContent = {
        custom: t('opaque'), balanced: t('full_blend'), balance: t('full_effect'),
      }[neutral ? 'custom' : profile.colorMode]
      card.element.querySelector('[data-output="thickness"]').textContent = `${profile.thickness} px`
      card.element.querySelector('[data-output="patternSpacing"]').textContent = `${profile.patternSpacing} px`
      card.element.querySelector('[data-pattern-spacing-label]').textContent = t(profile.style === 'patterned' ? 'pattern_size' : 'pattern_spacing')
      card.element.querySelector('.pattern-spacing-hint').textContent = t(profile.style === 'patterned' ? 'pattern_size_hint' : 'pattern_spacing_hint')
      card.element.querySelector('[data-hint="style"]').textContent = lines
        ? t(patternedLines ? 'style_patterned_lines' : 'style_lines')
        : CrosshairSettings.borderedStyles.includes(profile.style)
          ? t(profile.style === 'patterned-borders' ? 'style_patterned_borders' : 'style_bordered')
          : t(profile.style === 'patterned' ? 'style_checkered' : 'style_highlight')
      const appearance = card.element.querySelector('.appearance')
      // Keep the content height stable when the last guide is switched off.
      appearance.setAttribute('aria-disabled', String(profile.mode === 'none'))
      for (const input of appearance.querySelectorAll('input, select, button')) {
        input.disabled = profile.mode === 'none'
      }
      card.selector.render(profile, readOnly)
    }
  } finally { rendering = false }
}

const sameWorksheet = (a, b) => a?.bookKey === b?.bookKey && a?.tabKey === b?.tabKey

const persist = async (message, apply) => {
  const request = ++writeRequest
  const target = context
  // Private save replies only contain the scopes for the original worksheet.
  const current = () => request === writeRequest && (!privateEditor || sameWorksheet(target, context))
  pendingWrites++
  try {
    apply()
    render()
    showError(null)
    document.getElementById('save-status').textContent = t('saving')
    const response = await send(message)
    if (current()) {
      state = CrosshairSettings.normalize(response.state)
      render()
    }
  } catch (error) {
    showError(error)
    if (current()) {
      try {
        const response = await send({ type: 'settings:get' })
        if (current()) { state = CrosshairSettings.normalize(response.state); render() }
      } catch { /* Keep the error visible. */ }
    }
  } finally {
    pendingWrites--
    if (pendingWrites === 0) {
      if (settingsChangedDuringSave) {
        settingsChangedDuringSave = false
        const revision = settingsRevision
        const writes = writeRequest
        try {
          const response = await send({ type: 'settings:get' })
          // An external change or a new edit can arrive while this read waits.
          if (pendingWrites === 0 && writes === writeRequest && revision === settingsRevision) {
            state = CrosshairSettings.normalize(response.state)
            render()
          }
        } catch (error) { showError(error) }
      }
      if (pendingWrites === 0) document.getElementById('save-status').textContent = t('saved')
    }
    rememberPopupView(true)
  }
}

const updateProfile = (mode, patch) => {
  if (rendering) return
  if (scope !== CrosshairSettings.resolve(state, context).scope) { render(true); return }
  previewHover(true)
  const targetScope = scope
  const targetContext = context && { ...context }
  void persist({ type: 'settings:update', scope: targetScope, context: targetContext, mode, patch },
    () => CrosshairSettings.update(state, targetScope, targetContext, mode, patch))
}

const updateField = (mode, field, value) => updateProfile(mode,
  percentageFields.includes(field) ? { [field]: Number(value) / 100 }
    : { [field]: ['thickness', 'patternSpacing'].includes(field) ? Number(value) : value })

for (const mode of ['hovered', 'selected']) {
  const element = document.getElementById('mode-template').content.firstElementChild.cloneNode(true)
  element.dataset.mode = mode
  const legend = element.querySelector('legend')
  legend.dataset.i18n = `guide_${mode}`
  legend.className = 'visually-hidden'
  element.querySelector('.mode-hint').dataset.i18n = `guide_${mode}_hint`
  const strengthHint = element.querySelector('[data-area-strength-hint]')
  strengthHint.id = `${mode}-area-strength-hint`
  element.querySelector('[data-field="areaStrength"]').setAttribute('aria-describedby', strengthHint.id)
  if (mode === 'hovered') {
    element.querySelector('[data-area-strength-label]').dataset.i18n = 'hover_strength'
    strengthHint.dataset.i18n = 'hover_strength_hint'
    element.querySelector('.selection-drag-field').remove()
    element.querySelector('.multiple-selection-field').remove()
  }
  else {
    const hint = element.querySelector('[data-drag-hint]')
    hint.id = 'selected-selection-drag-hint'
    element.querySelector('[data-field="hideWhileDragging"]').setAttribute('aria-describedby', hint.id)
    const multipleHint = element.querySelector('[data-multiple-hint]')
    multipleHint.id = 'selected-multiple-selection-hint'
    element.querySelector('[data-field="simplifySelections"]').setAttribute('aria-describedby', multipleHint.id)
  }
  ExtensionI18n.apply(element)
  for (const input of element.querySelectorAll('[data-field]')) {
    const field = input.dataset.field
    input.id = `${mode}-${field}${input.type === 'radio' ? '-' + input.value : ''}`
    if (input.type === 'radio') input.name = `${mode}-${field}`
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
  const hueInput = element.querySelector('[data-hue-input]')
  hueInput.id = `${mode}-hue`
  hueInput.addEventListener('input', () => updateField(mode, 'color', hueColor(Number(hueInput.value))))
  colorInput.addEventListener('input', () => {
    const color = normalizeColor(colorInput.value)
    if (color && color !== CrosshairSettings.editor(state, scope, context)[mode].color) updateField(mode, 'color', color)
  })
  colorInput.addEventListener('change', () => {
    colorInput.value = CrosshairSettings.editor(state, scope, context)[mode].color
    colorInput.closest('.clr-field').style.color = colorInput.value
  })
  colorInput.addEventListener('open', () => {
    openColorInput?.previousElementSibling.setAttribute('aria-expanded', 'false')
    openColorInput = colorInput
    colorInput.previousElementSibling.setAttribute('aria-expanded', 'true')
    positionColorPicker()
  })
  colorInput.addEventListener('close', () => {
    openColorInput = null
    colorInput.previousElementSibling.setAttribute('aria-expanded', 'false')
  })
  for (const [color, name] of colors) {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.color = color
    button.style.backgroundColor = color
    button.dataset.colorName = name
    button.addEventListener('click', () => {
      closeColorPicker()
      updateField(mode, 'color', color)
    })
    element.querySelector('.color-presets').appendChild(button)
  }
  const selector = new GuideSelector(element, mode, patch => updateProfile(mode, patch))
  cards.set(mode, { element, panel, colorInput, hueInput, selector })
}

const localizeColorPicker = () => Coloris({
  el: '.color-input', format: 'hex', alpha: false, margin: 8,
  closeButton: true, closeLabel: t('picker_done'), selectInput: true,
  a11y: { open: t('picker_open'), close: t('picker_close'), input: t('hex_color'),
    hueSlider: t('picker_hue'), alphaSlider: t('picker_alpha'), instruction: t('picker_instruction'),
    marker: t('picker_marker'), swatch: t('picker_swatch'), clear: t('picker_clear'), format: t('picker_format') },
})
localizeColorPicker()
document.getElementById('clr-picker').setAttribute('role', 'dialog')
document.getElementById('clr-picker').setAttribute('aria-label', t('color_picker'))
const pickerHexInput = document.getElementById('clr-color-value')
pickerHexInput.maxLength = 7
pickerHexInput.autocomplete = 'off'
pickerHexInput.addEventListener('change', event => {
  const color = normalizeColor(pickerHexInput.value)
  if (color) pickerHexInput.value = color
  else {
    // Reject incomplete/invalid hex before Coloris can turn it into black.
    event.stopImmediatePropagation()
    pickerHexInput.value = openColorInput?.value ?? ''
  }
}, true)
for (const card of cards.values()) {
  const button = card.colorInput.previousElementSibling
  button.setAttribute('aria-controls', 'clr-picker')
  button.setAttribute('aria-expanded', 'false')
}
document.getElementById('panel-scroll').addEventListener('scroll', closeColorPicker)
window.addEventListener('resize', closeColorPicker)

for (const button of document.querySelectorAll('[data-scope]')) {
  button.addEventListener('click', () => {
    if (scope === button.dataset.scope) return
    closeColorPicker()
    clearGuidePreviews()
    scope = button.dataset.scope
    render(true)
    rememberPopupView(true)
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
  button.addEventListener('click', () => { closeColorPicker(); clearGuidePreviews(); guide = button.dataset.guide; render(); rememberPopupView(true) })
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

const activateScope = target => {
  if (document.getElementById(`scope-${target}`).disabled) { render(); return }
  closeColorPicker()
  clearGuidePreviews()
  scope = target
  if (target === CrosshairSettings.resolve(state, context).scope) { render(true); return }
  const targetContext = context && { ...context }
  void persist({ type: 'settings:scope', scope: target, context: targetContext },
    () => CrosshairSettings.activate(state, target, targetContext))
}

for (const radio of document.querySelectorAll('[data-activate-scope]')) {
  // Click also handles an already checked circle when another scope is viewed.
  radio.addEventListener('click', () => activateScope(radio.dataset.activateScope))
  radio.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const radios = [...document.querySelectorAll('[data-activate-scope]')].filter(item => !item.disabled)
    const index = radios.indexOf(radio)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? radios.length - 1
      : (index + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1) + radios.length) % radios.length
    radios[next].focus()
    activateScope(radios[next].dataset.activateScope)
  })
}
document.getElementById('show-guides').addEventListener('click', () => {
  if (scope !== CrosshairSettings.resolve(state, context).scope) return
  const targetScope = scope
  const targetContext = context && { ...context }
  void persist({ type: 'settings:visibility', scope: targetScope, context: targetContext, hidden: false },
    () => CrosshairSettings.visibility(state, targetScope, targetContext, false))
})

document.getElementById('reset-all').addEventListener('click', () => {
  closeColorPicker()
  void persist({ type: 'settings:reset' }, () => { state = CrosshairSettings.defaults(); scope = 'global' })
})

const refreshContext = async () => {
  const request = ++contextRequest
  try {
    const response = Number.isInteger(owner.tabId) && Number.isInteger(owner.frameId)
      ? await send({ type: 'context:get', ...owner }) : { context: null }
    if (request !== contextRequest) return
    const nextContext = response.context ?? null
    const changed = !sameWorksheet(context, nextContext)
    // Saves and reads are serialised in the background. A new private sheet
    // needs its own records even while the old sheet's save reply is pending.
    if (privateEditor && (changed || !pendingWrites)) {
      const writes = writeRequest
      const temporary = await send({ type: 'settings:get', context: nextContext })
      if (request !== contextRequest) return
      if (writes !== writeRequest) {
        if (changed) return refreshContext()
        return
      }
      privatePopupIdentity = temporary.popupIdentity
      state = CrosshairSettings.normalize(temporary.state)
    }
    if (changed) { closeColorPicker(); clearGuidePreviews() }
    context = nextContext
    const reopenScroll = chooseActiveScope ? floatingScrollTop : null
    if (changed || chooseActiveScope) {
      scope = CrosshairSettings.resolve(state, context).scope
      chooseActiveScope = false
    }
    if (!context?.bookKey || (scope === 'tab' && !context.tabKey)) scope = 'global'
    // A previous worksheet's focused control may still have a save in flight.
    render(changed)
    reportContentHeight()
    // Returning to the applied scope can remove its read-only notice or change
    // the card height. Restore after layout so scroll anchoring cannot shift
    // the last view; assigning scrollTop also clamps to shorter content.
    if (reopenScroll !== null) {
      document.getElementById('panel-scroll').scrollTop = reopenScroll
      updateTabFade()
    }
    if (document.hasFocus()) previewHover(true)
    await restorePopupView()
  } catch (error) { showError(error) }
}

extension.storage.onChanged.addListener((changes, area) => {
  if (privateEditor) {
    if (area === 'session' && changes[CrosshairSettings.privateKey] && !pendingWrites) void refreshContext()
    return
  }
  if (area !== 'local' || !changes[CrosshairSettings.key]) return
  settingsRevision++
  if (pendingWrites > 0) { settingsChangedDuringSave = true; return }
  state = CrosshairSettings.normalize(changes[CrosshairSettings.key].newValue)
  render()
})
window.addEventListener('focus', () => { void refreshContext(); previewHover(true) })
window.addEventListener('blur', () => { previewHover(false); clearGuidePreviews() })
window.addEventListener('pagehide', () => previewHover(false))
// Holding a settings control must keep its live preview visible. Mouse-button
// suppression applies to the spreadsheet, not these extension-owned controls.
window.addEventListener('pointerdown', () => previewHover(true), true)
document.body.addEventListener('pointerenter', () => previewHover(true))
document.body.addEventListener('pointerleave', () => { if (!document.hasFocus()) previewHover(false) })

// Only panel layout, interface labels, and refresh signals cross the page boundary. Settings stay
// in extension messages and storage, isolated from the spreadsheet's scripts.
const postHost = (action, detail = {}, transfer = []) => {
  if (popupMode) { if (action === 'close') window.close(); return }
  if (action === 'close') rememberFloatingScroll()
  if (window.parent !== window) window.parent.postMessage({ type: 'spreadsheet-crosshair:panel', action, ...detail }, '*', transfer)
}

const panelHeader = document.querySelector('.app-header')
const panelContent = document.getElementById('panel-content')
const panelFooter = document.querySelector('footer')
const panelScroll = document.getElementById('panel-scroll')
const scopeButtons = document.querySelector('.scopes')
const guideTabs = document.getElementById('guide-tabs')
const modeCards = document.getElementById('mode-cards')
const updateTabFade = () => {
  const tabs = guideTabs.getBoundingClientRect()
  const content = modeCards.getBoundingClientRect()
  // The card border overlaps the tabs by one pixel even before scrolling.
  // Fade only when card content is actually passing underneath the sticky row.
  guideTabs.classList.toggle('content-scrolled', tabs.height > 0 &&
    content.top < tabs.bottom - 2 && content.bottom > tabs.bottom)
}
panelScroll.addEventListener('scroll', updateTabFade, { passive: true })
panelScroll.addEventListener('scroll', rememberPopupView, { passive: true })
panelScroll.addEventListener('scroll', rememberFloatingScroll, { passive: true })
const reportContentHeight = () => {
  // Stack below the visible scope buttons, whose height can change with width,
  // language or touch targets. Keep focused controls clear of both sticky rows.
  for (const [name, element] of [['scope-sticky-height', scopeButtons], ['guide-tabs-height', guideTabs]]) {
    const height = element.getBoundingClientRect().height
    if (height > 0) panelScroll.style.setProperty(`--${name}`, `${height}px`)
  }
  updateTabFade()
  if (!initialized || !visible || popupMode) return
  // Measure the full controls outside the scrollport's height constraint,
  // excluding the colour picker's temporary popup.
  const height = Math.ceil(panelHeader.getBoundingClientRect().height + panelContent.getBoundingClientRect().height + panelFooter.getBoundingClientRect().height)
  if (height > 0) postHost('content-height', { height })
}
const contentObserver = new ResizeObserver(reportContentHeight)
contentObserver.observe(panelHeader)
contentObserver.observe(panelContent)
contentObserver.observe(panelFooter)
contentObserver.observe(scopeButtons)
contentObserver.observe(guideTabs)
document.getElementById('panel-close').addEventListener('click', () => postHost('close'))
document.getElementById('workbooks-show').addEventListener('click', () => showWorkbooks(true))
document.getElementById('workbooks-back').addEventListener('click', () => showWorkbooks(false))
const dragHandle = document.getElementById('panel-drag')
const reportHeader = () => {
  const { x, y, width, height } = dragHandle.getBoundingClientRect()
  postHost('header-bounds', { x, y, width, height })
}
new ResizeObserver(reportHeader).observe(dragHandle)
const receiveHostState = data => {
  if (data?.type !== 'spreadsheet-crosshair:panel-state') return
  const reopening = data.open === true && !panelOpen
  if (!data.open || !data.visible) rememberFloatingScroll()
  if (typeof data.open === 'boolean') panelOpen = data.open
  if (reopening) {
    chooseActiveScope = true
  }
  visible = data.visible === true
  if (data.open === false && !document.getElementById('workbooks-view').hidden) {
    // Closing ends list navigation; temporary tab hiding keeps its current view.
    showWorkbooks(false, false)
    document.getElementById('panel-scroll').scrollTop = 0
  } else workbookList?.show(visible && !document.getElementById('workbooks-view').hidden)
  reportHeader()
  reportContentHeight()
  if (!visible) {
    languageControl.close()
    closeColorPicker()
    clearGuidePreviews()
    previewHover(false)
  }
  // The host also notifies when its worksheet changes. Fetch current metadata
  // from the owning frame; no identifiers or settings cross the page boundary.
  if (initialized && visible) void refreshContext()
}
// The initial iframe document inherits the spreadsheet's origin. Let the host
// send state only after this extension page can receive it. A WPS shared viewer
// can host the panel outside its owning editor, so that editor is not parent.
// Transfer a private state channel through the existing origin-checked handshake;
// context and settings still travel only through extension messaging.
if (!popupMode && window.parent !== window) {
  const channel = new MessageChannel()
  channel.port1.onmessage = event => receiveHostState(event.data)
  window.addEventListener('pagehide', () => channel.port1.close(), { once: true })
  postHost('ready', {}, [channel.port2])
}

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  if (!document.querySelector('.language-menu').hidden) {
    event.preventDefault(); event.stopImmediatePropagation(); languageControl.close(true); return
  }
  event.preventDefault()
  // Capture Escape before Coloris's default handler, which would revert the colour.
  event.stopImmediatePropagation()
  if (openColorInput) closeColorPicker()
  else postHost('close')
}, true)
document.getElementById('version').textContent = `v${extension.runtime.getManifest().version}`
ExtensionI18n.onChange(() => {
  closeColorPicker()
  localizeColorPicker()
  document.getElementById('clr-picker').setAttribute('aria-label', t('color_picker'))
  render(true)
  showError(lastError)
  document.getElementById('save-status').textContent = t(pendingWrites ? 'saving' : 'saved')
  postHost('labels', { panelTitle: t('panel_title'), move: t('panel_move'), resize: t('panel_resize') })
  reportHeader()
  reportContentHeight()
})
postHost('labels', { panelTitle: t('panel_title'), move: t('panel_move'), resize: t('panel_resize') })
render()
send({ type: 'settings:get' }).then(response => {
  privateEditor = response.privateEditor === true
  state = CrosshairSettings.normalize(response.state)
  render()
  initialized = true
  return refreshContext()
}).catch(showError)
})().catch(error => { console.error(error); const target = document.getElementById('error'); if (target) { target.textContent = error.message; target.hidden = false } })
