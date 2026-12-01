// @ts-check
/// <reference path="../Settings.js" />
/// <reference path="./SheetContext.js" />
/// <reference path="./RowHighlighterApp.js" />
/// <reference path="./HighlightScheduler.js" />

const appContainer = document.createElement('div')
appContainer.id = 'rh-app-container'
document.body.appendChild(appContainer)
const locator = location.hostname === 'docs.google.com'
  ? new SheetsActiveCellLocator() : new ExcelActiveCellLocator()
const app = new RowHighlighterApp(appContainer, locator)
const scheduler = new HighlightScheduler(app, location.hostname === 'docs.google.com')
// @ts-ignore Extension API available in both supported browsers.
const storage = chrome.storage
let settingsState = CrosshairSettings.defaults()
let sheetContext = null
let contextKey = ''
let observedTabs = null
let settingsRequest = 0
let previewingHover = false
let pointerInDocument = false

const tabObserver = new MutationObserver(() => updateHighlight())
const watchTabs = () => {
  const root = SheetContext.tabRoot()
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
  const next = SheetContext.read(locator)
  const key = JSON.stringify(next)
  if (force || contextKey !== key) {
    const changed = contextKey !== key
    if (sheetContext?.bookKey !== next?.bookKey || sheetContext?.tabKey !== next?.tabKey) {
      app.hoverPoint = null
      app.lastHoverPoint = null
      previewingHover = false
    }
    sheetContext = next
    contextKey = key
    app.setOptions(CrosshairSettings.resolve(settingsState, sheetContext).options)
    // @ts-ignore Extension pages receive metadata only, never cell values.
    if (changed && chrome.runtime.sendMessage) {
      // @ts-ignore Extension API.
      chrome.runtime.sendMessage({ type: 'context:changed', context: sheetContext }).catch(() => {})
    }
  }
  watchTabs()
}

const updateHighlight = () => { refreshContext(); scheduler.request() }
const startupObserver = new MutationObserver(updateHighlight)
startupObserver.observe(document.body, { childList: true, subtree: true })
const startupTimeout = window.setTimeout(() => startupObserver.disconnect(), 20000)

const clearHover = () => { app.hoverPoint = null; updateHighlight() }
/** @param {PointerEvent} event */
const updateHover = (event) => {
  pointerInDocument = true
  previewingHover = false
  const previous = app.hoverPoint
  app.hoverPoint = event.pointerType !== 'touch' && event.buttons === 0
    ? { x: event.clientX, y: event.clientY } : null
  if (app.isHoverEnabled &&
    (previous?.x !== app.hoverPoint?.x || previous?.y !== app.hoverPoint?.y)) updateHighlight()
}
window.addEventListener('pointermove', updateHover, { capture: true, passive: true })
window.addEventListener('pointerdown', updateHover, true)
window.addEventListener('pointerup', updateHover, true)
const leaveDocument = () => {
  pointerInDocument = false
  app.hoverPoint = previewingHover ? app.lastHoverPoint : null
  updateHighlight()
}
window.addEventListener('pointerout', event => { if (!event.relatedTarget) leaveDocument() })
window.addEventListener('pointercancel', clearHover)
window.addEventListener('blur', leaveDocument)
window.addEventListener('focus', () => { previewingHover = false })
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { previewingHover = false; app.hoverPoint = null; scheduler.stop() }
  else updateHighlight()
})
window.addEventListener('pagehide', () => {
  scheduler.stop()
  tabObserver.disconnect()
  observedTabs = null
  startupObserver.disconnect()
})
window.addEventListener('pageshow', updateHighlight)
window.addEventListener('click', updateHighlight)
window.addEventListener('keydown', clearHover)
window.addEventListener('keyup', updateHighlight)
window.addEventListener('hashchange', updateHighlight)
window.addEventListener('popstate', updateHighlight)
window.addEventListener('resize', updateHighlight)
window.addEventListener('scroll', () => { refreshContext(); scheduler.scroll() }, { capture: true, passive: true })

const loadSettings = () => {
  const request = ++settingsRequest
  storage.local.get(null, items => {
    if (request !== settingsRequest) return
    settingsState = CrosshairSettings.fromStorage(items)
    refreshContext(true)
    scheduler.request()
  })
}
storage.onChanged.addListener((_changes, area) => { if (area === 'local') loadSettings() })
loadSettings()

// Ignore outer Excel frames that do not contain a workbook grid; the matching
// workbook frame supplies the sidebar's book and worksheet identity.
// @ts-ignore Extension API.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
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
    sendResponse(document.title.replace(/\s*[-–]\s*(Google Sheets|Excel(?: Online| for the web)?)\s*$/i, '').trim())
    return
  }
  if (message.type !== 'sheet:context') return
  refreshContext()
  if (sheetContext) sendResponse(sheetContext)
})
