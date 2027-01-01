// Read native WPS layout information without changing selection or cell data.
class WpsSdkGeometry {
  static rect(value) {
    if (!value) return null
    const x = value.left ?? value.x, y = value.top ?? value.y
    const { width, height } = value
    return [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0
      ? { x, y, width, height } : null
  }

  static range(value) {
    return value && ['rowFrom', 'rowTo', 'colFrom', 'colTo'].every(key =>
      Number.isInteger(value[key]) && value[key] >= 0 && value[key] <= 1048575) &&
      value.rowFrom <= value.rowTo && value.colFrom <= value.colTo
      ? { rowFrom: value.rowFrom, rowTo: value.rowTo, colFrom: value.colFrom, colTo: value.colTo } : null
  }

  static snapshot(app, point, root = document) {
    const sheet = app?.getActiveSheet?.()
    // AirPage and other non-grid views can leave the previous canvas mounted.
    // WPS also reports isGridSheet() === false before it knows the sheet type.
    const type = sheet?.getSheetType?.()
    if (type && sheet.isGridSheet?.() === false) return { nonGrid: true }
    if (type === 'xlEtDataBaseSheet' || type === 'xlEtDashBoardSheet' ||
        type === 'xlDbDashBoardSheet' || type === 'xlEtAppSheet' ||
        type === 'xlEtFlexPaperSheet' || type === 'xlEtWorkbenchSheet') return { nonGrid: true }
    const grid = root.getElementById('et_grid'), canvas = root.getElementById('et_canvas')
    if (!grid || !(canvas instanceof HTMLCanvasElement) || !grid.contains(canvas)) return null
    const sheetView = app?.getActiveSheetView?.()
    if (!sheet?.getIsComplete?.() || !sheetView || app.getLayoutRtl?.() || sheetView.isPaginatePreviewOn?.()) return null
    const layout = app.getRender?.()?.getGridLayout?.(), coordination = layout?.getCoordination?.()
    if (!coordination || !Array.isArray(layout._areas_grid) || layout._areas_grid.length > 16) return null
    const bounds = this.rect(canvas.getBoundingClientRect()), native = this.rect(layout.getDpRect?.())
    if (!bounds || !native) return null
    const scaleX = bounds.width / native.width, scaleY = bounds.height / native.height
    const panes = layout._areas_grid.flatMap(area => {
      const screen = this.rect(area?.getScreenArea?.()), logical = this.rect(area?.getGridVisibleAreaRect?.())
      const have = this.range(area?.getGridVisibleAreaInfo?.())
      if (!screen || !logical || !have) return []
      const x = Math.max(0, screen.x), y = Math.max(0, screen.y)
      const width = Math.min(native.width, screen.x + screen.width) - x
      const height = Math.min(native.height, screen.y + screen.height) - y
      if (width <= 0 || height <= 0) return []
      return [{ screen, logical, have, clip: {
        x: bounds.x + x * scaleX, y: bounds.y + y * scaleY, width: width * scaleX, height: height * scaleY,
      } }]
    })
    if (!panes.length) return null
    const left = Math.min(...panes.map(pane => pane.clip.x)), top = Math.min(...panes.map(pane => pane.clip.y))
    const viewport = { x: left, y: top,
      width: Math.max(...panes.map(pane => pane.clip.x + pane.clip.width)) - left,
      height: Math.max(...panes.map(pane => pane.clip.y + pane.clip.height)) - top }
    const metric = (range, pane) => {
      const x = coordination.getColPos(range.colFrom - 1)
      const y = coordination.getRowPos(range.rowFrom) - coordination.getRowHeight(range.rowFrom)
      const width = coordination.getColPos(range.colTo) - x
      const height = coordination.getRowPos(range.rowTo) - y
      const rect = this.rect({
        x: bounds.x + (pane.screen.x + x - pane.logical.x) * scaleX,
        y: bounds.y + (pane.screen.y + y - pane.logical.y) * scaleY,
        width: width * scaleX, height: height * scaleY,
      })
      return rect ? { ...rect, clip: pane.clip } : null
    }
    const selected = []
    const selections = [], selectedKeys = []
    const ranges = layout.getSelections?.()
    if (Array.isArray(ranges)) for (const value of ranges.slice(0, 32)) {
      const range = this.range(value)
      if (!range) continue
      const key = [range.rowFrom, range.rowTo, range.colFrom, range.colTo].join(':')
      if (!selections.includes(key)) selections.push(key)
      // Complete axes must not become ordinary viewport-sized selections.
      if (range.colFrom === 0 && range.colTo === 16383 || range.rowFrom === 0 && range.rowTo === 1048575) continue
      for (const pane of panes) {
        const rowsVisible = range.rowFrom <= pane.have.rowTo && pane.have.rowFrom <= range.rowTo
        const columnsVisible = range.colFrom <= pane.have.colTo && pane.have.colFrom <= range.colTo
        if (!rowsVisible && !columnsVisible) continue
        const visible = this.range({
          rowFrom: rowsVisible ? Math.max(range.rowFrom, pane.have.rowFrom) : pane.have.rowFrom,
          rowTo: rowsVisible ? Math.min(range.rowTo, pane.have.rowTo) : pane.have.rowFrom,
          colFrom: columnsVisible ? Math.max(range.colFrom, pane.have.colFrom) : pane.have.colFrom,
          colTo: columnsVisible ? Math.min(range.colTo, pane.have.colTo) : pane.have.colFrom,
        })
        const rect = visible && metric(visible, pane)
        if (rect) {
          // Keep the visible axis without inventing a guide for its offscreen partner.
          if (!columnsVisible) rect.width = 0
          if (!rowsVisible) rect.height = 0
          selected.push(rect)
          selectedKeys.push(key)
        }
      }
    }
    let hovered
    if (point && [point.x, point.y].every(Number.isFinite)) {
      const pane = panes.find(({ clip }) => point.x >= clip.x && point.x < clip.x + clip.width &&
        point.y >= clip.y && point.y < clip.y + clip.height)
      if (pane) {
        const hit = layout.hittest((point.x - bounds.x) / scaleX, (point.y - bounds.y) / scaleY, false, true)
        const range = hit && this.range({ rowFrom: hit.row, rowTo: hit.row, colFrom: hit.col, colTo: hit.col })
        if (range && hit.row >= pane.have.rowFrom && hit.row <= pane.have.rowTo &&
          hit.col >= pane.have.colFrom && hit.col <= pane.have.colTo) {
          const merges = sheet.getMergeCells?.(hit.row, hit.col)
          const merged = Array.isArray(merges) && merges.length ? this.range(merges[0]) : range
          if (merged) hovered = metric(merged, pane)
        }
      }
    }
    const sheetId = sheet.getStId?.(), sheetName = sheet.getName?.()
    if (!['string', 'number'].includes(typeof sheetId)) return null
    return { gridId: 'et_grid', viewport, selected: selected.slice(0, 128), hovered,
      selections, selectedKeys: selectedKeys.slice(0, 128),
      layoutKey: JSON.stringify(panes.map(pane => [pane.screen, pane.logical, pane.have,
        coordination.getColPos(pane.have.colTo), coordination.getRowPos(pane.have.rowTo)])),
      sheetId: String(sheetId).slice(0, 256), sheetName: typeof sheetName === 'string' ? sheetName.slice(0, 200) : '' }
  }
}
