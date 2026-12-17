// @ts-check
/// <reference path="./types.js" />
/// <reference path="./SheetGeometry.js" />

/** @implements {ActiveCellLocator} */
class ZohoActiveCellLocator {
  changeEvent = 'spreadsheet-crosshair:zoho-changed'
  _requestId = 0
  _snapshot = null
  _measurement = null

  constructor(value) { this.documentURL = value }

  _read(point) {
    const measurement = SheetGeometry._frame
    if (!point && measurement && this._measurement === measurement) return this._snapshot
    let result = null
    const id = ++this._requestId
    const validRect = rect => rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
      rect.width >= 0 && rect.height >= 0 && Math.abs(rect.x) < 1e7 && Math.abs(rect.y) < 1e7 && rect.width < 1e7 && rect.height < 1e7
    const receive = event => {
      try {
        if (typeof event.detail !== 'string' || event.detail.length > 65536) return
        const data = JSON.parse(event.detail)
        if (data.id !== id || !validRect(data.viewport) || !Array.isArray(data.selected) || data.selected.length > 128 ||
          !data.selected.every(rect => validRect(rect) && validRect(rect.clip)) || !SheetGeometry.validSelectionGroups(data) ||
          (data.hovered && (!validRect(data.hovered) || !validRect(data.hovered.clip))) ||
          typeof data.gridId !== 'string' || !data.gridId || data.gridId.length > 128 ||
          typeof data.sheetId !== 'string' || data.sheetId.length > 256 ||
          typeof data.documentId !== 'string' || data.documentId.length > 256 ||
          typeof data.sheetName !== 'string' || data.sheetName.length > 200) return
        result = data
      } catch { /* Ignore malformed page messages. */ }
    }
    document.addEventListener('spreadsheet-crosshair:zoho-geometry-response', receive)
    try {
      document.dispatchEvent(new CustomEvent('spreadsheet-crosshair:zoho-geometry-request', {
        detail: JSON.stringify({ id, ...(point ? { point } : {}) }),
      }))
    } finally { document.removeEventListener('spreadsheet-crosshair:zoho-geometry-response', receive) }
    if (!point) { this._snapshot = result; this._measurement = measurement }
    return result
  }

  getSheetContainer() {
    const data = this._read()
    const grid = data && document.getElementById(data.gridId)
    return grid?.matches('.CG_gridContainer') && grid.querySelector('canvas') ? grid : null
  }
  _relative(rect) {
    const sheet = this._snapshot && document.getElementById(this._snapshot.gridId)
    if (!sheet || !rect) return
    const origin = SheetGeometry.rect(sheet)
    return { ...rect, x: rect.x - origin.x, y: rect.y - origin.y,
      ...(rect.clip ? { clip: { ...rect.clip, x: rect.clip.x - origin.x, y: rect.clip.y - origin.y } } : {}) }
  }
  getViewport() { return this._relative(this._read()?.viewport) ?? { x: 0, y: 0, width: 0, height: 0 } }
  getHighlightRectList() { return (this._read()?.selected ?? []).map(rect => this._relative(rect)) }
  getSelectionGroups() { return SheetGeometry.selectionGroups(this._read(), rect => this._relative(rect)) }
  getHoverRect(point) { return this._relative(this._read(point)?.hovered) }
  getSheetContainerStyle() {
    const grid = this.getSheetContainer()
    if (!grid) return { display: 'none' }
    const rect = SheetGeometry.rect(grid)
    return { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` }
  }
  getSheetKey() { return ZohoLinks.editorKey(this.documentURL ?? location.href, this._snapshot?.documentId) }
  getTabRoot() { return document.getElementById('SB_SHEET_TAB_UI_CONTAINER') }
  getContext() {
    const bookKey = this.getSheetKey()
    if (!bookKey || !this._snapshot) return null
    return { provider: 'zoho', bookKey,
      bookName: document.title.replace(/\s*[-–—]\s*Zoho Sheet\s*$/i, '').trim() || 'Zoho spreadsheet',
      tabKey: `sheet:${this._snapshot.sheetId}`, tabName: this._snapshot.sheetName || 'Current worksheet' }
  }
}
