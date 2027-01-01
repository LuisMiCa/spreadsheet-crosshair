// @ts-check
/// <reference path="../Settings.js" />
/// <reference path="./SheetContext.js" />
/// <reference path="./RowHighlighterApp.js" />
/// <reference path="./HighlightScheduler.js" />
/// <reference path="./FloatingPanel.js" />

const appContainer = document.createElement('div')
appContainer.id = 'rh-app-container'
// Firefox retires the old script sandbox on disable, but leaves inserted DOM.
// Recognise 1.1.1's untagged guide roots by their own layer structure, rather than
// removing every element that happens to share the original project's root ID.
extensionContext.claimRoot(appContainer, previous => previous.style.display === 'contents' &&
  previous.style.pointerEvents === 'none' &&
  (!previous.childNodes.length ||
    !!previous.querySelector(':scope > div[data-layer="active"], :scope > div[data-layer="hover"]')))
document.body.appendChild(appContainer)
const locator = SheetContext.createLocator()
const wpsLocator = typeof WpsActiveCellLocator !== 'undefined' && locator instanceof WpsActiveCellLocator ? locator : null
const app = new RowHighlighterApp(appContainer, locator)
// The browser-owned content stylesheet disappears on Firefox disable. Default
// to hidden without it, including when the old script sandbox cannot clean up.
appContainer.style.display = 'var(--spreadsheet-crosshair-guides-display, none)'
const isGoogleSheets = location.hostname === 'docs.google.com'
const isExcel = typeof ExcelActiveCellLocator !== 'undefined' && locator instanceof ExcelActiveCellLocator
const scheduler = new HighlightScheduler(app, isGoogleSheets, isGoogleSheets || isExcel, () => extensionContext.available)
// @ts-ignore Browser-supplied private context in a content script.
const privateEditor = chrome.extension?.inIncognitoContext === true
let settingsState = CrosshairSettings.defaults()
let sheetContext = null
let contextKey = ''
let observedTabs = null
let settingsRequest = 0
let previewingHover = false
let pointerInDocument = false
let pointerPoint = null
let settingsPanel = null
let frameIdentity = null
let pageActive = true
/** @type {{ id: number | null, x: number, y: number } | null} */
let selectionPointer = null
const finishSelectionDrag = () => { selectionPointer = null; app.selectionDragging = false }
const identifyFrame = () => {
  if (!frameIdentity) {
    frameIdentity = extensionContext.sendMessage({ type: 'frame:identify' }).then(response => {
      if (!response?.ok || !Number.isInteger(response.tabId) || !Number.isInteger(response.frameId)) {
        throw new Error('Could not identify the spreadsheet frame')
      }
      return response
    }).catch(error => { frameIdentity = null; throw error })
  }
  return frameIdentity
}

const tabObserver = new MutationObserver(() => updateHighlight())
const watchTabs = () => {
  if (!extensionContext.available || !pageActive) return
  const root = SheetContext.tabRoot(locator)
  if (!root || root === observedTabs) return
  observedTabs = root
  tabObserver.disconnect()
  tabObserver.observe(root, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['aria-selected', 'class', 'data-sheet-id', 'data-sheetid'],
  })
  startupObserver.disconnect()
  clearTimeout(startupTimeout)
}

const refreshContext = (force = false) => {
  if (!extensionContext.available || !pageActive) return
  const next = SheetContext.read(locator)
  // The start popup must also refresh when WPS finishes loading a non-grid
  // view. Both that view and an unfinished worksheet lack an editor context.
  const key = wpsLocator?.nonGrid ? 'wps:non-grid' : JSON.stringify(next)
  if (force || contextKey !== key) {
    const changed = contextKey !== key
    if (sheetContext?.bookKey !== next?.bookKey || sheetContext?.tabKey !== next?.tabKey) {
      finishSelectionDrag()
      app.resetSelectionFocus()
      app.hoverPoint = null
      app.lastHoverPoint = null
      previewingHover = false
    }
    const previous = sheetContext
    sheetContext = next
    if (privateEditor && (previous?.bookKey !== next?.bookKey || previous?.tabKey !== next?.tabKey)) {
      // A private read only returns the two records for this specific editor.
      settingsState.books = {}
      settingsState.tabs = {}
      if (next) loadSettings()
    }
    settingsPanel?.setAvailable(!!next)
    contextKey = key
    app.setOptions(CrosshairSettings.resolve(settingsState, sheetContext).options)
    // Embedded extension pages in Firefox do not receive runtime broadcasts.
    // Notify only our panel; it reads metadata through extension messaging.
    if (changed) settingsPanel?.notify()
    if (changed) {
      // Only a readiness signal leaves the frame; no URL or document content.
      // @ts-ignore Extension API.
      extensionContext.sendMessage({ type: 'sheet:availability' }).catch(() => {})
    }
  }
  watchTabs()
}

const updateHighlight = () => {
  refreshContext()
  if (extensionContext.active && pageActive) scheduler.request()
}
if (locator.changeEvent) extensionContext.listen(document, locator.changeEvent, updateHighlight)
const startupObserver = new MutationObserver(updateHighlight)
startupObserver.observe(document.body, { childList: true, subtree: true })
const startupTimeout = window.setTimeout(() => startupObserver.disconnect(), 20000)

const clearHover = () => { app.hoverPoint = null; updateHighlight() }
/** @param {MouseEvent} event */
const startsInGrid = event => {
  const sheet = locator.getSheetContainer()
  // Mouse capture can retarget an event outside the grid. Hit-test its actual
  // coordinates, while still excluding controls and overlays over the cells.
  const target = document.elementFromPoint(event.clientX, event.clientY)
  const scrollbar = target?.closest('[class*="scrollbar" i]')
  if (!sheet || !(target instanceof Element) || !sheet.contains(target) ||
    target.closest('input, textarea, select, button, [contenteditable="true"], ' +
      '[role="dialog"], [role="menu"], [role="scrollbar"], ' +
      '[role="rowheader"], [role="columnheader"], .row-headers-background, ' +
      '.column-headers-background, .ewr-rowhdrcontainer, .ewr-colhdrcontainer')) return false
  // A native-scrollbar layout wrapper can contain the entire cell grid.
  if (scrollbar && !scrollbar.contains(sheet) && !scrollbar.querySelector('canvas, [role="gridcell"], td')) return false
  const origin = SheetGeometry.rect(sheet)
  const viewport = locator.getViewport?.() ?? SheetGeometry.viewport(sheet)
  return event.clientX >= origin.x + viewport.x && event.clientX < origin.x + viewport.x + viewport.width &&
    event.clientY >= origin.y + viewport.y && event.clientY < origin.y + viewport.y + viewport.height
}
/** @param {PointerEvent | MouseEvent} event */
const updateHover = (event) => {
  const pointerType = 'pointerType' in event ? event.pointerType : 'mouse'
  const pointerId = 'pointerId' in event ? event.pointerId : null
  const down = event.type === 'pointerdown' || event.type === 'mousedown'
  const move = event.type === 'pointermove' || event.type === 'mousemove'
  const panelEvent = settingsPanel?.contains(event)
  if (panelEvent) {
    // Settings gestures preview the last hovered cell; they are not sheet
    // selections. Still accept a release here if a drag began in the grid.
    if (event.buttons === 0) {
      const changed = app.pointerButtons !== 0 || app.selectionDragging
      app.pointerButtons = 0
      finishSelectionDrag()
      if (changed) updateHighlight()
    }
    return
  }
  const previousButtons = app.pointerButtons
  const previousDragging = app.selectionDragging
  if (pointerType !== 'touch') app.pointerButtons = event.buttons
  if (!(event.buttons & 1)) finishSelectionDrag()
  else if (down && event.button === 0 && (pointerId !== null || selectionPointer?.id == null)) {
    const gridStart = pointerType !== 'touch' && startsInGrid(event)
    selectionPointer = gridStart
      ? { id: pointerId, x: event.clientX, y: event.clientY } : null
    if (gridStart) app.selectionPoint = { x: event.clientX, y: event.clientY }
  } else if (move && selectionPointer && (pointerId === null || selectionPointer.id === null || selectionPointer.id === pointerId) &&
    Math.hypot(event.clientX - selectionPointer.x, event.clientY - selectionPointer.y) >= 4) {
    app.selectionDragging = true
  }
  const interactionChanged = previousButtons !== app.pointerButtons || previousDragging !== app.selectionDragging
  pointerInDocument = true
  previewingHover = false
  const previous = app.hoverPoint
  pointerPoint = pointerType !== 'touch' && event.buttons === 0
    ? { x: event.clientX, y: event.clientY } : null
  app.hoverPoint = pointerPoint
  if (interactionChanged || app.selectionDragging || app.isHoverEnabled &&
    (previous?.x !== app.hoverPoint?.x || previous?.y !== app.hoverPoint?.y)) updateHighlight()
}
extensionContext.listen(window, 'pointermove', updateHover, { capture: true, passive: true })
extensionContext.listen(window, 'pointerdown', updateHover, true)
extensionContext.listen(window, 'pointerup', updateHover, true)
// Excel can continue a captured range drag through compatibility mouse events.
// Both streams share the same state and renders coalesce into one frame.
if (isExcel) {
  for (const type of ['mousedown', 'mousemove', 'mouseup']) {
    extensionContext.listen(window, type, event => {
      // Do not turn touch-generated compatibility events into mouse hover.
      if (/** @type {any} */ (event).sourceCapabilities?.firesTouchEvents) return
      updateHover(/** @type {MouseEvent} */ (event))
    }, { capture: true, passive: true })
  }
}
const leaveDocument = () => {
  pointerInDocument = false
  pointerPoint = null
  app.hoverPoint = previewingHover ? app.lastHoverPoint : null
  updateHighlight()
}
extensionContext.listen(window, 'pointerout', event => { if (!event.relatedTarget) leaveDocument() })
extensionContext.listen(window, 'pointercancel', () => {
  previewingHover = false
  app.pointerButtons = 0
  finishSelectionDrag()
  clearHover()
})
extensionContext.listen(window, 'blur', () => {
  previewingHover = false
  app.pointerButtons = 0
  finishSelectionDrag()
  leaveDocument()
})
extensionContext.listen(window, 'focus', () => { previewingHover = false })
extensionContext.listen(document, 'visibilitychange', () => {
  if (document.hidden) {
    previewingHover = false; app.hoverPoint = null; app.pointerButtons = 0
    finishSelectionDrag()
    scheduler.stop()
  }
  else updateHighlight()
})
extensionContext.listen(window, 'pagehide', () => {
  pageActive = false
  app.pointerButtons = 0
  finishSelectionDrag()
  settingsPanel?.destroy()
  settingsPanel = null
  scheduler.stop()
  tabObserver.disconnect()
  observedTabs = null
  startupObserver.disconnect()
})
extensionContext.listen(window, 'pageshow', () => { pageActive = true; updateHighlight(); loadSettings() })
extensionContext.listen(window, 'click', updateHighlight)
extensionContext.listen(window, 'keydown', event => {
  if (event.key === 'Escape') finishSelectionDrag()
  if (['Tab', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
    app.activeSelectionKey = null
    app.selectionPoint = null
  }
  // Modifier-only key presses can repeat between pointer moves. Preserve hover
  // so holding Ctrl for multiple selections does not alternate hiding/showing it.
  if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(event.key)) updateHighlight()
  else clearHover()
})
extensionContext.listen(window, 'keyup', updateHighlight)
extensionContext.listen(window, 'hashchange', updateHighlight)
extensionContext.listen(window, 'popstate', updateHighlight)
extensionContext.listen(window, 'resize', updateHighlight)
extensionContext.listen(window, 'scroll', () => { refreshContext(); scheduler.scroll() }, { capture: true, passive: true })

const loadSettings = () => {
  const request = ++settingsRequest
  const apply = state => {
    if (request !== settingsRequest || !extensionContext.available || !pageActive) return
    settingsState = state
    refreshContext(true)
    if (extensionContext.active) scheduler.request()
  }
  if (privateEditor) {
    if (!sheetContext) return
    const { bookKey, tabKey } = sheetContext
    extensionContext.sendMessage({ type: 'settings:get', context: { bookKey, tabKey } }).then(result => {
      if (result?.privateEditor) apply(result.state)
    }).catch(() => {})
    return
  }
  extensionContext.readStorage(CrosshairSettings.key, items => apply(CrosshairSettings.fromStorage(items))).catch(() => {})
}
extensionContext.watch(() => chrome.storage.onChanged, (changes, area) => {
  if (area === 'local' && changes[CrosshairSettings.key]) loadSettings()
})

// Only the matching workbook frame owns a settings panel. Outer Excel frames
// do not create a second panel or supply another workbook's context.
// @ts-ignore Extension API.
extensionContext.watch(() => chrome.runtime.onMessage, (message, _sender, sendResponse) => {
  sendResponse = extensionContext.guard(sendResponse)
  // A toolbar refresh can reach an old Excel frame during navigation. Its
  // window can no longer be measured after pagehide (notably in Firefox).
  if (!pageActive) { sendResponse(null); return }
  if (message.type === 'cryptpad:document-changed') {
    if (locator instanceof OnlyOfficeActiveCellLocator && locator.provider === 'cryptpad') {
      locator.refreshDocument()
      sendResponse({ ok: true })
    }
    return
  }
  if (message.type === 'panel:toggle') {
    refreshContext()
    if (!sheetContext) return
    if (!settingsPanel) settingsPanel = new FloatingPanel({
      url: chrome.runtime.getURL('pages/panel.html'),
      hostWindow: locator.getPanelWindow?.(),
      identify: identifyFrame,
      preview(active) {
        if (!extensionContext.available) return
        pointerInDocument = false
        previewingHover = active && !document.hidden
        app.hoverPoint = previewingHover ? app.lastHoverPoint : null
        scheduler.request()
      },
    })
    settingsPanel.toggle().then(() => sendResponse({ ok: true }),
      error => sendResponse({ ok: false, error: error.message }))
    return true
  }
  if (message.type === 'zoho:document-changed') {
    if (locator instanceof ZohoActiveCellLocator) { updateHighlight(); sendResponse({ ok: true }) }
    return
  }
  if (message.type === 'wps:non-grid') {
    // Only the editor frame can identify the active WPS sheet type.
    if (wpsLocator) {
      refreshContext()
      if (wpsLocator?.nonGrid) sendResponse(true)
    }
    return
  }
  if (message.type === 'wps:document-changed') {
    if (wpsLocator) { updateHighlight(); sendResponse({ ok: true }) }
    return
  }
  if (message.type === 'private:changed') {
    if (!privateEditor) return
    loadSettings()
    if (pointerInDocument && pointerPoint) app.hoverPoint = pointerPoint
    settingsPanel?.notify()
    sendResponse({ ok: true })
    return
  }
  if (message.type === 'guides:shortcut') {
    refreshContext()
    if (!sheetContext || message.context?.bookKey !== sheetContext.bookKey ||
      message.context?.tabKey !== sheetContext.tabKey) return
    if (pointerInDocument && pointerPoint) app.hoverPoint = pointerPoint
    scheduler.request()
    sendResponse({ ok: true })
    return
  }
  if (message.type === 'hover:preview') {
    refreshContext()
    if (!sheetContext || message.context?.bookKey !== sheetContext.bookKey ||
      message.context?.tabKey !== sheetContext.tabKey) return
    previewingHover = message.active === true && !document.hidden
    if (previewingHover) app.hoverPoint = app.lastHoverPoint
    else if (!pointerInDocument) app.hoverPoint = null
    scheduler.request()
    sendResponse({ ok: true })
    return
  }
  if (message.type === 'sheet:title' && window === window.top) {
    sendResponse(document.title.replace(/\s*[-–—]\s*(Google Sheets|Excel(?: Online| for the web)?|Zoho (?:Sheet|WorkDrive)|WPS(?:\s+(?:Office|Sheets|Spreadsheet))?)\s*$/i, '').trim())
    return
  }
  if (message.type !== 'sheet:context') return
  refreshContext()
  if (!sheetContext) return
  identifyFrame().then(identity => sendResponse({ ...sheetContext, frameId: identity.frameId }),
    () => sendResponse(null))
  return true
})

extensionContext.onDispose(() => {
  pageActive = false
  settingsRequest++
  frameIdentity = null
  sheetContext = null
  previewingHover = false
  pointerInDocument = false
  pointerPoint = null
  app.pointerButtons = 0
  app.hoverPoint = app.lastHoverPoint = null
  finishSelectionDrag()
  scheduler.stop()
  tabObserver.disconnect()
  startupObserver.disconnect()
  clearTimeout(startupTimeout)
  observedTabs = null
  appContainer.remove()
  app.layers.clear()
  app.geometryDependencies.clear()
})
extensionContext.onDispose(() => { settingsPanel?.destroy(); settingsPanel = null })
try {
  const hostWindow = locator.getPanelWindow?.() ?? window
  if (hostWindow.document.querySelector('#spreadsheet-crosshair-panel')) {
    identifyFrame().then(owner => {
      if (!extensionContext.available || !pageActive) return
      FloatingPanel.removePrevious(hostWindow, chrome.runtime.getURL('pages/panel.html'), owner, settingsPanel?.host)
    }).catch(() => {})
  }
} catch { /* A viewer may not expose an accessible outer panel document. */ }
loadSettings()
