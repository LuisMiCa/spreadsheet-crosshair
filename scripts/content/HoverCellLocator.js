// @ts-check
/// <reference path="./types.js" />
/// <reference path="./SheetGeometry.js" />

class HoverCellLocator {
  /** @param {ActiveCellLocator} locator */
  constructor(locator) {
    this.locator = locator
    this.sampleCanvas = document.createElement('canvas')
    this.columnSampleCanvas = document.createElement('canvas')
  }

  /**
   * @param {{ x: number, y: number }} point Viewport coordinates.
   * @param {{ row?: boolean, column?: boolean }} [axes]
   * @returns {Array<HighlightRect>}
   */
  getHighlightRectList(point, axes = {}) {
    const sheet = this.locator.getSheetContainer()
    let target = document.elementFromPoint(point.x, point.y)
    // Settings can cover the saved hover point, and their drag shield spans
    // the viewport. Look past our own host to keep previews tied to the grid.
    if (target?.id === 'spreadsheet-crosshair-panel') {
      const panel = target
      target = document.elementsFromPoint(point.x, point.y).find(element => element !== panel) ?? null
    }

    if (!sheet || !target || !sheet.contains(target)) {
      return []
    }

    const sheetRect = SheetGeometry.rect(sheet)
    const viewport = this.locator.getViewport?.() ?? SheetGeometry.viewport(sheet)

    if (
      point.x < sheetRect.left + viewport.x ||
      sheetRect.left + viewport.x + viewport.width <= point.x ||
      point.y < sheetRect.top + viewport.y ||
      sheetRect.top + viewport.y + viewport.height <= point.y ||
      target.closest(
        'input, textarea, select, button, [contenteditable="true"], ' +
          '[role="dialog"], [role="menu"], [role="rowheader"], ' +
          '[role="columnheader"], .row-headers-background, ' +
          '.column-headers-background'
      )
    ) {
      return []
    }

    // Canvas editors with a native geometry adapter do not need pixel guesses.
    if (this.locator.getHoverRect) {
      const rect = this.locator.getHoverRect(point)
      return rect ? [rect] : []
    }

    const cell = target.closest('[role="gridcell"], td')

    if (cell && sheet.contains(cell)) {
      const rect = SheetGeometry.rect(cell)

      if (rect.width > 0 && rect.height > 0) {
        return [
          {
            x: rect.x - sheetRect.x,
            y: rect.y - sheetRect.y,
            width: rect.width,
            height: rect.height,
            clip: this.locator.getClipRect?.(cell) ?? SheetGeometry.clipRect(cell, sheet),
          },
        ]
      }
    }

    const rowHeader = sheet.querySelector('.row-headers-background')
    const columnHeader = sheet.querySelector('.column-headers-background')
    const rowHeaderRect = rowHeader && SheetGeometry.rect(rowHeader)
    const columnHeaderRect = columnHeader && SheetGeometry.rect(columnHeader)

    if (
      [rowHeaderRect, columnHeaderRect].some(
        (rect) => rect && this._containsPoint(rect, point)
      )
    ) {
      return []
    }

    /** @type {Array<HighlightRect>} */
    const rects = []
    const canvases = Array.from(sheet.querySelectorAll('canvas'))
    const rowHeaderCanvases = canvases.filter(canvas =>
      canvas.closest('.ewr-rowhdrcontainer'))
    const columnHeaderCanvases = canvases.filter(canvas =>
      canvas.closest('.ewr-colhdrcontainer'))
    let needsRow = axes.row !== false
    let needsColumn = axes.column !== false
    for (const canvas of canvases) {
      // Excel retains full header bitmaps inside narrow clipping containers
      // when headings are hidden. Their DOM bounds can overlap the body.
      if (canvas.closest('.ewr-rowhdrcontainer, .ewr-colhdrcontainer')) continue
      const canvasRect = SheetGeometry.rect(canvas)
      if (!this._containsPoint(canvasRect, point)) continue
      const clip = this.locator.getClipRect?.(canvas) ?? SheetGeometry.clipRect(canvas, sheet)
      const x = point.x - sheetRect.x
      const y = point.y - sheetRect.y
      if (
        x < clip.x || clip.x + clip.width <= x ||
        y < clip.y || clip.y + clip.height <= y
      ) continue
      const nativeRect = this.locator.getHoverCanvasRect?.(canvas, point, {
        row: needsRow, column: needsColumn,
      })

      // Prefer native geometry, then rendered separators. Selection outlines
      // include extra border pixels and can span resized or merged cells.
      const row = !needsRow ? undefined
        : nativeRect && nativeRect.height > 0
          ? { start: nativeRect.y, size: nativeRect.height }
          : this._getHeaderCanvasBand(rowHeaderCanvases, canvasRect, point.y, 'y') ??
          this._getCanvasBand(canvas, point.y, 'y', rowHeaderRect ?? undefined)
      const column = !needsColumn ? undefined
        : nativeRect && nativeRect.width > 0
          ? { start: nativeRect.x, size: nativeRect.width }
          : this._getHeaderCanvasBand(columnHeaderCanvases, canvasRect, point.x, 'x') ??
          this._getCanvasBand(canvas, point.x, 'x', columnHeaderRect ?? undefined)

      if (row || column) {
        rects.push({
          x: column ? column.start - sheetRect.x : 0,
          y: row ? row.start - sheetRect.y : 0,
          width: column?.size ?? 0,
          height: row?.size ?? 0,
          clip,
        })
        if (row) needsRow = false
        if (column) needsColumn = false
        if (!needsRow && !needsColumn) break
      }
    }

    return rects
  }

  /**
   * Excel's separate header bitmaps can supply boundaries when worksheet
   * gridlines are hidden. Match the body tile along the sampled
   * axis so frozen panes and scrolled tiles use their own header coordinates.
   * @param {Array<HTMLCanvasElement>} canvases
   * @param {DOMRect} bodyRect
   * @param {number} coordinate
   * @param {'x' | 'y'} axis
   */
  _getHeaderCanvasBand(canvases, bodyRect, coordinate, axis) {
    const origin = axis === 'y' ? 'top' : 'left'
    const size = axis === 'y' ? 'height' : 'width'
    for (const canvas of canvases) {
      const rect = SheetGeometry.rect(canvas)
      if (
        rect[size] <= 0 ||
        Math.abs(rect[origin] - bodyRect[origin]) > 1 ||
        Math.abs(rect[size] - bodyRect[size]) > 1
      ) continue
      // Sample the bitmap's full margin, even if its container clips the
      // visible heading to a two-pixel strip.
      // A frozen pane can contain just one row or column. Its bitmap edges
      // already bound that cell, so a single separator is sufficient here.
      const band = this._getCanvasBand(canvas, coordinate, axis, rect, 1)
      if (band) return band
    }
  }

  /**
   * @param {DOMRect} rect
   * @param {{ x: number, y: number }} point
   */
  _containsPoint(rect, point) {
    return (
      rect.left <= point.x &&
      point.x < rect.right &&
      rect.top <= point.y &&
      point.y < rect.bottom
    )
  }

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {number} coordinate Viewport coordinate along the requested axis.
   * @param {'x' | 'y'} axis
   * @param {DOMRect | undefined} headerRect
   * @param {number} [minimumLines]
   * @returns {{ start: number, size: number } | undefined}
   */
  _getCanvasBand(canvas, coordinate, axis, headerRect, minimumLines = 2) {
    const rect = SheetGeometry.rect(canvas)
    const vertical = axis === 'y'
    const extent = vertical ? canvas.height : canvas.width
    const crossExtent = vertical ? canvas.width : canvas.height
    const size = vertical ? rect.height : rect.width
    const crossSize = vertical ? rect.width : rect.height
    if (!extent || !crossExtent || !size || !crossSize) return

    const scale = extent / size
    const crossScale = crossExtent / crossSize
    const origin = vertical ? rect.top : rect.left
    const crossOrigin = vertical ? rect.left : rect.top
    const headerStart = headerRect
      ? vertical ? headerRect.left : headerRect.top
      : crossOrigin
    const headerSize = headerRect
      ? vertical ? headerRect.width : headerRect.height
      : 0
    const useHeader =
      headerSize > 0 && crossOrigin <= headerStart &&
      headerStart + headerSize <= crossOrigin + crossSize

    // Copy narrow strips into our own canvas. This also supports source
    // canvases that use WebGL, without changing the spreadsheet's context.
    const sampleCanvas = vertical ? this.sampleCanvas : this.columnSampleCanvas

    /**
     * @param {number} sampleStart
     * @param {number} sampleSize
     * @param {number} samples
     */
    const sampleBand = (sampleStart, sampleSize, samples) => {
      if (sampleSize <= 0) return
      const width = vertical ? samples : extent
      const height = vertical ? extent : samples
      if (sampleCanvas.width !== width) sampleCanvas.width = width
      if (sampleCanvas.height !== height) sampleCanvas.height = height
      const context = sampleCanvas.getContext('2d', {
        willReadFrequently: true,
      })
      if (!context) return

      // Grid separators may be translucent over a white sheet background.
      context.fillStyle = '#fff'
      context.fillRect(0, 0, width, height)
      for (let sample = 0; sample < samples; sample++) {
        const offset = Math.min(
          crossExtent - 1,
          Math.floor(sampleStart + (sampleSize * (sample + 0.5)) / samples)
        )
        context.drawImage(
          canvas,
          vertical ? offset : 0,
          vertical ? 0 : offset,
          vertical ? 1 : extent,
          vertical ? extent : 1,
          vertical ? sample : 0,
          vertical ? 0 : sample,
          vertical ? 1 : extent,
          vertical ? extent : 1
        )
      }
      const { data } = context.getImageData(
        0,
        0,
        width,
        height
      )
      /** @type {Array<{ start: number, end: number }>} */
      const lines = []
      for (let position = 0; position < extent; position++) {
        const first = (vertical ? position * samples : position) * 4
        let votes = 0
        for (let sample = 0; sample < samples; sample++) {
          const index =
            (vertical
              ? position * samples + sample
              : sample * extent + position) * 4
          const r = data[index]
          const g = data[index + 1]
          const b = data[index + 2]
          if (
            data[index + 3] >= 128 &&
            Math.max(r, g, b) < 240 &&
            Math.max(r, g, b) - Math.min(r, g, b) < 24 &&
            Math.max(
              Math.abs(r - data[first]),
              Math.abs(g - data[first + 1]),
              Math.abs(b - data[first + 2])
            ) < 16
          ) {
            votes++
          }
        }
        if (votes < Math.ceil(samples * 0.8)) continue
        const previous = lines[lines.length - 1]
        if (previous?.end === position) previous.end++
        else lines.push({ start: position, end: position + 1 })
      }
      // Wide solid fills are not grid lines. Thick frozen-pane separators are.
      const boundaries = lines.filter(
        (line) => line.end - line.start <= 8 * scale
      )
      if (boundaries.length < minimumLines) return
      const lineWidth = Math.min(
        ...boundaries.map((line) => line.end - line.start)
      )
      boundaries.unshift({ start: -lineWidth, end: 0 })
      boundaries.push({ start: extent, end: extent })
      const position = (coordinate - origin) * scale
      for (let index = 1; index < boundaries.length; index++) {
        const start = boundaries[index - 1].end
        const end = Math.min(extent, boundaries[index].start + lineWidth)
        if (start <= position && position < end) {
          return { start: origin + start / scale, size: (end - start) / scale }
        }
      }
    }

    try {
      if (useHeader) {
        // Prefer the blank header margin, avoiding row/column labels and
        // cell formatting. Some renderers leave this part of the canvas empty.
        const band = sampleBand(
          (headerStart - crossOrigin) * crossScale,
          Math.min(8, headerSize / 4) * crossScale,
          5
        )
        if (band) return band
      }

      // Retry the body when the headers are a separate layer or have no
      // separators. Exclude the header strip from these distributed samples.
      const start = useHeader
        ? (headerStart + headerSize - crossOrigin) * crossScale
        : 0
      return sampleBand(start, crossExtent - start, 11)
    } catch {
      // Resizing clears a tainted buffer so it can be reused on a readable
      // canvas after changing spreadsheets.
      sampleCanvas.width = 0
      // Unreadable (for example cross-origin) canvases keep the active
      // highlight; do not fall back to a grid size that can drift.
    }
  }
}
