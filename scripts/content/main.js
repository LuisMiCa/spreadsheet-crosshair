// @ts-check
/// <reference path="../Settings.js" />
/// <reference path="./SheetContext.js" />
/// <reference path="./RowHighlighterApp.js" />
/// <reference path="./HighlightScheduler.js" />
/// <reference path="./FloatingPanel.js" />

const appContainer = document.createElement('div')
appContainer.id = 'rh-app-container'
document.body.appendChild(appContainer)
const locator = SheetContext.createLocator()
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
let pointerPoint = null
let settingsPanel = null
let frameIdentity = null
let pageActive = true
const identifyFrame = () => {
  if (!frameIdentity) {
    frameIdentity = chrome.runtime.sendMessage({ type: 'frame:identify' }).then(response => {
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
    settingsPanel?.setAvailable(!!next)
    contextKey = key
    app.setOptions(CrosshairSettings.resolve(settingsState, sheetContext).options)
    // Embedded extension pages in Firefox do not receive runtime broadcasts.
    // Notify only our panel; it reads metadata through extension messaging.
    if (changed) settingsPanel?.notify()
    if (changed) {
      // Only a readiness signal leaves the frame; no URL or document content.
      // @ts-ignore Extension API.
      chrome.runtime.sendMessage({ type: 'sheet:availability' }).catch(() => {})
    }
  }
  watchTabs()
}

const updateHighlight = () => { refreshContext(); scheduler.request() }
if (locator.changeEvent) document.addEventListener(locator.changeEvent, updateHighlight)
const startupObserver = new MutationObserver(updateHighlight)
startupObserver.observe(document.body, { childList: true, subtree: true })
const startupTimeout = window.setTimeout(() => startupObserver.disconnect(), 20000)

const clearHover = () => { app.hoverPoint = null; updateHighlight() }
/** @param {PointerEvent} event */
const updateHover = (event) => {
  if (settingsPanel?.contains(event)) return
  pointerInDocument = true
  previewingHover = false
  const previous = app.hoverPoint
  pointerPoint = event.pointerType !== 'touch' && event.buttons === 0
    ? { x: event.clientX, y: event.clientY } : null
  app.hoverPoint = pointerPoint
  if (app.isHoverEnabled &&
    (previous?.x !== app.hoverPoint?.x || previous?.y !== app.hoverPoint?.y)) updateHighlight()
}
window.addEventListener('pointermove', updateHover, { capture: true, passive: true })
window.addEventListener('pointerdown', updateHover, true)
window.addEventListener('pointerup', updateHover, true)
const leaveDocument = () => {
  pointerInDocument = false
  pointerPoint = null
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
  pageActive = false
  settingsPanel?.destroy()
  settingsPanel = null
  scheduler.stop()
  tabObserver.disconnect()
  observedTabs = null
  startupObserver.disconnect()
})
window.addEventListener('pageshow', () => { pageActive = true; updateHighlight() })
window.addEventListener('click', updateHighlight)
window.addEventListener('keydown', clearHover)
window.addEventListener('keyup', updateHighlight)
window.addEventListener('hashchange', updateHighlight)
window.addEventListener('popstate', updateHighlight)
window.addEventListener('resize', updateHighlight)
window.addEventListener('scroll', () => { refreshContext(); scheduler.scroll() }, { capture: true, passive: true })

const loadSettings = () => {
  const request = ++settingsRequest
  storage.local.get(CrosshairSettings.key, items => {
    if (request !== settingsRequest) return
    settingsState = CrosshairSettings.fromStorage(items)
    refreshContext(true)
    scheduler.request()
  })
}
storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes[CrosshairSettings.key]) loadSettings() })
loadSettings()

// Only the matching workbook frame owns a settings panel. Outer Excel frames
// do not create a second panel or supply another workbook's context.
// @ts-ignore Extension API.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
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
  if (message.type === 'wps:document-changed') {
    if (typeof WpsActiveCellLocator !== 'undefined' && locator instanceof WpsActiveCellLocator) { updateHighlight(); sendResponse({ ok: true }) }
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
