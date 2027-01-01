// @ts-check
/// <reference path="./types.js" />
/// <reference path="./SheetGeometry.js" />

/** @implements {ActiveCellLocator} */
class WpsActiveCellLocator {
  changeEvent = 'spreadsheet-crosshair:wps-changed'
  _requestId = 0
  nonGrid = false
  _snapshot = null
  _measurement = null

  constructor(value) { this.documentURL = value }

  _read(point) {
    const measurement = SheetGeometry._frame
    if (!point && measurement && this._measurement === measurement) return this._snapshot
    let result = null, nonGrid = false
    const id = ++this._requestId
    const validRect = rect => rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
      rect.width >= 0 && rect.height >= 0 && Math.abs(rect.x) < 1e7 && Math.abs(rect.y) < 1e7 && rect.width < 1e7 && rect.height < 1e7
    const receive = event => {
      try {
        if (typeof event.detail !== 'string' || event.detail.length > 65536) return
        const data = JSON.parse(event.detail)
        if (data.id !== id) return
        if (data.nonGrid === true) { nonGrid = true; return }
        if (data.gridId !== 'et_grid' || !validRect(data.viewport) ||
          !Array.isArray(data.selected) || data.selected.length > 128 ||
          !data.selected.every(rect => validRect(rect) && validRect(rect.clip)) || !SheetGeometry.validSelectionGroups(data) ||
          (data.hovered && (!validRect(data.hovered) || !validRect(data.hovered.clip))) ||
          typeof data.sheetId !== 'string' || !data.sheetId || data.sheetId.length > 256 ||
          typeof data.sheetName !== 'string' || data.sheetName.length > 200) return
        result = data
      } catch { /* Ignore malformed page messages. */ }
    }
    document.addEventListener('spreadsheet-crosshair:wps-geometry-response', receive)
    try {
      document.dispatchEvent(new CustomEvent('spreadsheet-crosshair:wps-geometry-request', {
        detail: JSON.stringify({ id, ...(point ? { point } : {}) }),
      }))
    } finally { document.removeEventListener('spreadsheet-crosshair:wps-geometry-response', receive) }
    if (!point) {
      this.nonGrid = nonGrid
      this._snapshot = result
      this._measurement = measurement
    }
    return result
  }

  getSheetContainer() {
    if (!this._read()) return null
    const grid = document.getElementById('et_grid'), canvas = document.getElementById('et_canvas')
    return canvas instanceof HTMLCanvasElement && grid?.contains(canvas) ? grid : null
  }
  _relative(rect) {
    const grid = document.getElementById('et_grid')
    if (!grid || !rect) return
    const origin = SheetGeometry.rect(grid)
    return { ...rect, x: rect.x - origin.x, y: rect.y - origin.y,
      ...(rect.clip ? { clip: { ...rect.clip, x: rect.clip.x - origin.x, y: rect.clip.y - origin.y } } : {}) }
  }
  getViewport() {
    const viewport = this._relative(this._read()?.viewport)
    const grid = document.getElementById('et_grid')
    return viewport && grid ? SheetGeometry.excludeEdges(grid, viewport, {
      right: [document.getElementById('edit-scrollbar-y')],
      bottom: [document.getElementById('edit-scrollbar-x')],
    }) : { x: 0, y: 0, width: 0, height: 0 }
  }
  getHighlightRectList() { return (this._read()?.selected ?? []).map(rect => this._relative(rect)) }
  getSelectionGroups() { return SheetGeometry.selectionGroups(this._read(), rect => this._relative(rect)) }
  getHoverRect(point) { return this._relative(this._read(point)?.hovered) }
  getSheetContainerStyle() {
    const grid = this.getSheetContainer()
    if (!grid) return { display: 'none' }
    const rect = SheetGeometry.rect(grid)
    // WPS puts its grid in a positive stacking context. Geometry alone is not
    // enough: auto-stacked guides would be painted underneath the canvas.
    return { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px`, zIndex: '2' }
  }
  getPanelWindow(view = window) {
    try {
      const key = WpsLinks.document(view.location.href)?.key
      // The public viewer overlays its toolbar on a full-window editor iframe.
      // Host settings in that same-origin wrapper while keeping this grid's
      // extension frame ID for context, settings and hover preview messages.
      if (key && view.top !== view && view.top.location.origin === view.location.origin &&
        WpsLinks.document(view.top.location.href)?.key === key) return view.top
    } catch { /* Cross-origin or unrelated containers keep their local panel. */ }
    return view
  }
  getSheetKey() { return WpsLinks.document(this.documentURL ?? location.href)?.key ?? '' }
  getTabRoot() { return document.querySelector('.sheet-tabs-container') }
  getContext() {
    const bookKey = this.getSheetKey()
    if (!bookKey || !this._snapshot) return null
    return { provider: 'wps', bookKey,
      bookName: document.title.replace(/\s*[-–—]\s*WPS(?:\s+(?:Office|Sheets|Spreadsheet))?\s*$/i, '').trim() || 'WPS spreadsheet',
      tabKey: `sheet:${this._snapshot.sheetId}`, tabName: this._snapshot.sheetName || 'Current worksheet' }
  }
}
