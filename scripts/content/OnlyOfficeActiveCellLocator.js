// @ts-check
/// <reference path="./types.js" />
/// <reference path="./SheetGeometry.js" />

/** @implements {ActiveCellLocator} */
class OnlyOfficeActiveCellLocator {
  static changeType = 'spreadsheet-crosshair:onlyoffice-changed'
  changeEvent = OnlyOfficeActiveCellLocator.changeType
  _requestId = 0
  _snapshot = null
  _measurement = null
  _metadata = null
  _metadataReady = false
  _documentId = null
  _metadataRequest = 0

  constructor(provider = 'onlyoffice') {
    this.provider = provider
    extensionContext.listen(document, 'spreadsheet-crosshair:onlyoffice-document-changed', () => this._loadMetadata())
    this._loadMetadata()
  }

  refreshDocument() { this._loadMetadata() }

  _loadMetadata() {
    // The top-level DocSpace file ID survives changes to the editor session key.
    // Read it through extension messaging, including across origin boundaries.
    const request = ++this._metadataRequest
    this._metadataReady = false
    this._metadata = null
    const finished = () => {
      if (request !== this._metadataRequest || !extensionContext.active) return
      this._metadataReady = true
      document.dispatchEvent(new Event(OnlyOfficeActiveCellLocator.changeType))
    }
    // @ts-ignore Extension API.
    extensionContext.sendMessage({ type: `${this.provider}:document` }).then(metadata => {
      if (request !== this._metadataRequest || !extensionContext.active) return
      if (typeof metadata?.bookKey === 'string' && metadata.bookKey.startsWith(`${this.provider}:`)) this._metadata = metadata
      finished()
    }, finished)
  }

  _read(point) {
    const measurement = SheetGeometry._frame
    if (!point && measurement && this._measurement === measurement) return this._snapshot
    let result = null
    const id = ++this._requestId
    const validRect = rect => rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
      rect.width >= 0 && rect.height >= 0 && Math.abs(rect.x) < 1e7 && Math.abs(rect.y) < 1e7 && rect.width < 1e7 && rect.height < 1e7
    const validCell = rect => validRect(rect) && validRect(rect.clip)
    const receive = event => {
      try {
        const detail = event.detail
        if (typeof detail !== 'string' || detail.length > 65536) return
        const data = JSON.parse(detail)
        if (data.id !== id || !validRect(data.viewport) || !Array.isArray(data.selected) ||
          data.selected.length > 128 || !data.selected.every(validCell) || !SheetGeometry.validSelectionGroups(data) ||
          (data.hovered && !validCell(data.hovered)) || typeof data.sheetId !== 'string' || data.sheetId.length > 256 ||
          typeof data.sheetName !== 'string' || data.sheetName.length > 200 ||
          typeof data.documentId !== 'string' || data.documentId.length > 512 ||
          typeof data.documentTitle !== 'string' || data.documentTitle.length > 200) return
        result = data
      } catch { /* Ignore malformed page messages. */ }
    }
    const responseType = 'spreadsheet-crosshair:onlyoffice-geometry-response'
    document.addEventListener(responseType, receive)
    try {
      document.dispatchEvent(new CustomEvent('spreadsheet-crosshair:onlyoffice-geometry-request', {
        detail: JSON.stringify({ id, ...(point ? { point } : {}) }),
      }))
    } finally { document.removeEventListener(responseType, receive) }
    if (!point) {
      if (result && this._documentId !== result.documentId) {
        if (this._documentId !== null) this._loadMetadata()
        this._documentId = result.documentId
      }
      this._snapshot = result
      this._measurement = measurement
    }
    return result
  }

  getSheetContainer() {
    if (!this._read()) return null
    const sheet = document.getElementById('editor_sdk')
    const canvas = document.getElementById('ws-canvas')
    return canvas && sheet?.contains(canvas) ? sheet : null
  }

  _relative(rect) {
    const sheet = document.getElementById('editor_sdk')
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
    const sheet = document.getElementById('editor_sdk')
    if (!sheet) return { display: 'none' }
    const rect = SheetGeometry.rect(sheet)
    return { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` }
  }
  getSheetKey() {
    if (!this._metadataReady) return ''
    if (this.provider === 'cryptpad') return this._metadata?.bookKey ?? ''
    return this._metadata?.bookKey ?? (this._snapshot?.documentId
      ? `onlyoffice:editor:${location.origin}:${this._snapshot.documentId}` : '')
  }
  getTabRoot() { return document.getElementById('statusbar') }
  getContext() {
    const bookKey = this.getSheetKey()
    if (!bookKey || !this._snapshot) return null
    return { provider: this.provider, bookKey,
      ...(this.provider === 'cryptpad' ? { panel: 'popup' } : {}),
      bookName: this.provider === 'cryptpad' ? this._metadata?.bookName || 'CryptPad spreadsheet'
        : this._snapshot.documentTitle || this._metadata?.bookName || 'ONLYOFFICE workbook',
      tabKey: `sheet:${this._snapshot.sheetId}`, tabName: this._snapshot.sheetName || 'Current worksheet' }
  }
}
