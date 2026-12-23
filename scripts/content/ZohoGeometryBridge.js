// @ts-check

// Zoho paints its grid on a canvas. Only cell geometry and worksheet metadata
// cross this bridge; no cell contents, document data, or settings are read.
;(() => {
  const prefix = 'spreadsheet-crosshair:zoho-'
  const events = ['scroll', 'scale', 'PlaceCellSelection', 'RemoveCellSelection',
    'PlaceRangeSelection', 'RemoveRangeSelection', 'flip', 'freeze']
  let observed, timer, pending = false, disposed = false
  const changed = () => {
    if (pending || disposed) return
    pending = true
    requestAnimationFrame(() => {
      pending = false
      if (!disposed) document.dispatchEvent(new Event(prefix + 'changed'))
    })
  }
  const watch = grid => {
    if (grid === observed) return
    if (observed?.PubSub?.unsubscribe) for (const name of events) observed.PubSub.unsubscribe(name, changed)
    observed = grid
    if (grid?.PubSub?.subscribe) for (const name of events) grid.PubSub.subscribe(name, changed)
  }
  const current = () => {
    const view = /** @type {any} */ (window).sPlusPlus?.view, id = view?.getActiveGridID?.()
    const grid = view?.getGridComponent?.(id)
    return grid?.getInteracter && typeof id === 'string' ? { view, id, grid } : null
  }
  const index = value => Number.isInteger(value) && value >= 0 && value <= 1048575
  const validRange = range => range && [range.startRow, range.endRow, range.startCol, range.endCol].every(index) &&
    range.startRow <= range.endRow && range.startCol <= range.endCol
  const validRect = rect => rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 && rect.height > 0
  let attempts = 0
  const bootstrap = () => {
    const sdk = current()
    if (sdk?.grid.PubSub?.subscribe) { watch(sdk.grid); changed() }
    else if (++attempts < 120) timer = setTimeout(bootstrap, 500)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrap, { once: true })
  else bootstrap()

  document.addEventListener(prefix + 'geometry-request', event => {
    try {
      const detail = /** @type {CustomEvent} */ (event).detail
      if (typeof detail !== 'string' || detail.length > 1024) return
      const request = JSON.parse(detail)
      if (!Number.isSafeInteger(request.id)) return
      const sdk = current()
      if (!sdk) return
      const { view, id, grid } = sdk
      watch(grid)
      const container = document.getElementById(id), canvas = grid.canvas?.canvas
      if (!container?.matches('.CG_gridContainer') || !(canvas instanceof HTMLCanvasElement) ||
        !container.contains(canvas) || grid.isFlip) return
      const bounds = canvas.getBoundingClientRect()
      const scaleX = bounds.width / grid.rect?.width, scaleY = bounds.height / grid.rect?.height
      if (![scaleX, scaleY].every(value => Number.isFinite(value) && value > 0)) return
      const interacter = grid.getInteracter()
      const nativePanes = grid.panes?.getPanes?.()
      if (!Array.isArray(nativePanes) || nativePanes.length > 16) return
      const panes = nativePanes.flatMap(pane => {
        if (!(pane.container instanceof Element)) return []
        const clip = pane.container.getBoundingClientRect(), have = pane.grid?.iHave
        if (!validRect(clip) || !validRange(have)) return []
        const renderer = pane.grid.grid, rect = pane.rect
        if (!renderer?.translateX || !renderer.translateY || rect?.getFlip?.()) return []
        if (![rect.getScaleX(), rect.getScaleY()].every(value => Number.isFinite(value) && value > 0)) return []
        return [{ have, renderer, rect, clip: { x: clip.x, y: clip.y, width: clip.width, height: clip.height } }]
      })
      if (!panes.length) return
      const left = Math.min(...panes.map(pane => pane.clip.x)), top = Math.min(...panes.map(pane => pane.clip.y))
      const viewport = { x: left, y: top,
        width: Math.max(...panes.map(pane => pane.clip.x + pane.clip.width)) - left,
        height: Math.max(...panes.map(pane => pane.clip.y + pane.clip.height)) - top }
      const metric = (range, pane) => {
        const x = interacter.getColX(range.startCol), y = interacter.getRowY(range.startRow)
        const width = interacter.getColX(range.endCol) + interacter.getColWidth(range.endCol) - x
        const height = interacter.getRowY(range.endRow) + interacter.getRowHeight(range.endRow) - y
        const result = {
          x: bounds.left + pane.renderer.translateX(x) * scaleX,
          y: bounds.top + pane.renderer.translateY(y) * scaleY,
          width: pane.renderer.translateWidth(width) * scaleX,
          height: pane.renderer.translateHeight(height) * scaleY,
          clip: pane.clip,
        }
        return validRect(result) ? result : null
      }
      const selected = []
      const selections = [], selectedKeys = []
      const ranges = interacter.getActiveRanges()
      if (Array.isArray(ranges)) for (const range of ranges.slice(0, 32)) {
        if (!validRange(range)) continue
        const key = [range.startRow, range.endRow, range.startCol, range.endCol].join(':')
        if (!selections.includes(key)) selections.push(key)
        if (range.isRow?.() === true || range.isCol?.() === true || range.isWhole?.() === true) continue
        for (const pane of panes) {
          const rowsVisible = range.startRow <= pane.have.endRow && pane.have.startRow <= range.endRow
          const columnsVisible = range.startCol <= pane.have.endCol && pane.have.startCol <= range.endCol
          if (!rowsVisible && !columnsVisible) continue
          // A column guide still spans the viewport after its selected row
          // scrolls away, and vice versa. Keep the offscreen axis as geometry;
          // the renderer independently clips each guide to its source pane.
          const visible = {
            startRow: rowsVisible ? Math.max(range.startRow, pane.have.startRow) : range.startRow,
            endRow: rowsVisible ? Math.min(range.endRow, pane.have.endRow) : range.endRow,
            startCol: columnsVisible ? Math.max(range.startCol, pane.have.startCol) : range.startCol,
            endCol: columnsVisible ? Math.min(range.endCol, pane.have.endCol) : range.endCol,
          }
          const cell = metric(visible, pane)
          if (cell) { selected.push(cell); selectedKeys.push(key) }
        }
      }
      let hovered
      const point = request.point
      if (point && [point.x, point.y].every(Number.isFinite)) {
        const pane = panes.find(({ clip }) => point.x >= clip.x && point.x < clip.x + clip.width &&
          point.y >= clip.y && point.y < clip.y + clip.height)
        if (pane) {
          const x = (point.x - bounds.left) / scaleX, y = (point.y - bounds.top) / scaleY
          const col = interacter.findCol((x - pane.rect.getX()) / pane.rect.getScaleX() + pane.renderer.getScrollLeft())
          const row = interacter.findRow((y - pane.rect.getY()) / pane.rect.getScaleY() + pane.renderer.getScrollTop())
          const have = pane.have
          if (index(col) && index(row) && col >= have.startCol && col <= have.endCol && row >= have.startRow && row <= have.endRow) {
            const merge = interacter.getMergeInfo(row, col)?.range
            const range = merge ? { startRow: merge[0], startCol: merge[1], endRow: merge[2], endCol: merge[3] }
              : { startRow: row, endRow: row, startCol: col, endCol: col }
            if (validRange(range)) hovered = metric(range, pane)
          }
        }
      }
      const sheetId = view.getSheetID(id)
      if (sheetId == null) return
      const sheetName = view.getActiveSheetName(id)
      const documentId = view.getResourceID?.(id)
      document.dispatchEvent(new CustomEvent(prefix + 'geometry-response', { detail: JSON.stringify({
        id: request.id, gridId: id.slice(0, 128), viewport, selected: selected.slice(0, 128), hovered,
        selections, selectedKeys: selectedKeys.slice(0, 128),
        sheetId: String(sheetId).slice(0, 256), sheetName: typeof sheetName === 'string' ? sheetName.slice(0, 200) : '',
        documentId: typeof documentId === 'string' ? documentId.slice(0, 256) : '',
      }) }))
    } catch { /* An unsupported or still-loading grid keeps the guides hidden. */ }
  })
  window.addEventListener('pagehide', () => { disposed = true; clearTimeout(timer); watch(null) })
})()
