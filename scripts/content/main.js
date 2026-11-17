// @ts-check
/// <reference path="./SheetsActiveCellLocator.js" />
/// <reference path="./ExcelActiveCellLocator.js" />
/// <reference path="./RowHighlighterApp.js" />
/// <reference path="./HighlightScheduler.js" />

const appContainer = document.createElement('div')
appContainer.id = 'rh-app-container'
document.body.appendChild(appContainer)

const locator =
  location.host === 'docs.google.com'
    ? new SheetsActiveCellLocator()
    : new ExcelActiveCellLocator()

const app = new RowHighlighterApp(appContainer, locator)
const scheduler = new HighlightScheduler(app, location.host === 'docs.google.com')
const updateHighlight = () => scheduler.request()

const clearHover = () => {
  app.hoverPoint = null
  updateHighlight()
}

/** @param {PointerEvent} event */
const updateHover = (event) => {
  const previous = app.hoverPoint
  app.hoverPoint =
    event.pointerType !== 'touch' && event.buttons === 0
      ? { x: event.clientX, y: event.clientY }
      : null

  if (
    app.isHoverEnabled &&
    (app.isRowEnabled || app.isColEnabled) &&
    (previous?.x !== app.hoverPoint?.x || previous?.y !== app.hoverPoint?.y)
  ) updateHighlight()
}

window.addEventListener('pointermove', updateHover, {
  capture: true,
  passive: true,
})
window.addEventListener('pointerdown', updateHover, true)
window.addEventListener('pointerup', updateHover, true)
window.addEventListener('pointerout', (event) => {
  if (!event.relatedTarget) clearHover()
})
window.addEventListener('pointercancel', clearHover)
window.addEventListener('blur', clearHover)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    app.hoverPoint = null
    scheduler.stop()
  } else updateHighlight()
})
window.addEventListener('pagehide', () => scheduler.stop())
window.addEventListener('pageshow', updateHighlight)

window.addEventListener('click', updateHighlight)
window.addEventListener('keydown', clearHover)
window.addEventListener('keyup', updateHighlight)
window.addEventListener('resize', updateHighlight)
window.addEventListener('scroll', () => scheduler.scroll(), {
  capture: true, passive: true,
})

// @ts-ignore chrome.xxxの参照エラーを無視
const storage = chrome.storage
const sheetKey = locator.getSheetKey()

const loadSettings = () => {
  storage.local.get(
    ['color', 'opacity', 'row', 'column', 'hover', 'auto', 'sheetSettingsMap'],
    (/** @type {any} */ items) => {
      const { color, opacity, row, column, hover } =
        (items.auto && items.sheetSettingsMap?.[sheetKey]) || items

      app.backgroundColor = color ?? app.backgroundColor
      app.opacity = opacity ?? app.opacity
      app.isRowEnabled = row ?? app.isRowEnabled
      app.isColEnabled = column ?? app.isColEnabled
      app.isHoverEnabled = hover ?? items.hover ?? false
      updateHighlight()
    }
  )
}
loadSettings()

storage.local.get(['sheetSettingsMap'], ({ sheetSettingsMap }) => {
  if (sheetSettingsMap?.[sheetKey]) {
    sheetSettingsMap[sheetKey].lastAccess = Date.now()
    storage.local.set({ sheetSettingsMap })
  }

  // 設定変更時に再読み込み
  storage.onChanged.addListener(loadSettings)
})

// popupからのgetSheetKey応答処理
// @ts-ignore chrome.xxxの参照エラーを無視
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== 'getSheetKey') {
    return
  }

  sendResponse(sheetKey)
})
