function runExcelTileTests() {
  // Excel splits tall render blocks into 1024 px canvases. The public Gantt
  // planner has a 1142 px block with 40 px activity rows, including a row
  // crossing the split. Geometry belongs to the whole block, not one bitmap.
  const widths = [21, 125, 93, 93, 93, 93, 125, ...Array(23).fill(22)]
  const heights = [80, 28, 53, 21, ...Array(24).fill(40)]
  const offsets = sizes => {
    let total = 0
    return sizes.map(size => { const start = total; total += size; return start })
  }
  const rowOffsets = offsets(heights)
  const columnOffsets = offsets(widths)
  const blockWidth = 1149
  const blockHeight = 1142
  const root = document.createElement('div')
  root.className = 'ewa-grid-ltr'
  Object.assign(root.style, {
    position: 'absolute', left: '40px', top: '60px', width: '600px',
    height: '450px', overflow: 'hidden', background: 'white',
  })
  const block = document.createElement('div')
  block.id = 'excel-split-tile'
  block.className = 'ewr-grdblk'
  Object.assign(block.style, {
    position: 'absolute', width: `${blockWidth}px`, height: `${blockHeight}px`,
  })
  block.GridViewBlock_fwb = { currentResponse: {
    Information: {}, GridBlockModel: {},
  } }
  const previousRenderer = window.gridRenderer
  window.gridRenderer = { CanvasRendererFactoryGlobal: { getModelAccessor: () => ({
    getRowOffsets: () => rowOffsets, getRowHeights: () => heights,
    getColumnOffsets: () => columnOffsets, getColumnWidths: () => widths,
    getBlockWidth: () => blockWidth, getBlockHeight: () => blockHeight,
  }) } }
  const rowHeader = document.createElement('div')
  const columnHeader = document.createElement('div')
  rowHeader.className = 'ewr-rowhdrcontainer'
  columnHeader.className = 'ewr-colhdrcontainer'
  for (const header of [rowHeader, columnHeader]) {
    Object.assign(header.style, {
      position: 'absolute', left: '0px', top: '0px', background: '#eee',
    })
  }
  const selection = document.createElement('div')
  selection.className = 'ewr-cell-selection-highlight-all'
  Object.assign(selection.style, { position: 'absolute', pointerEvents: 'none' })
  root.append(block, rowHeader, columnHeader, selection)
  const container = document.createElement('div')
  document.body.append(root, container)
  const locator = new ExcelActiveCellLocator()
  locator.getSheetContainer = () => root
  const renderer = new RowHighlighterApp(container, locator)
  const defaults = CrosshairSettings.defaults().global
  renderer.options.selected = {
    ...defaults.selected, mode: 'crosshair',
  }
  renderer.options.hovered = defaults.hovered
  try {
    for (const hidden of [false, true]) for (const density of [1, 2]) {
      block.replaceChildren()
      for (let y = 0; y < blockHeight; y += 1024) {
        for (let x = 0; x < blockWidth; x += 1024) {
          const canvas = document.createElement('canvas')
          const width = Math.min(1024, blockWidth - x)
          const height = Math.min(1024, blockHeight - y)
          Object.assign(canvas.style, {
            position: 'absolute', left: `${x}px`, top: `${y}px`,
            width: `${width}px`, height: `${height}px`,
          })
          canvas.width = width * density
          canvas.height = height * density
          // Blank body and headings: cell boundaries must come from the
          // model even when gridlines and headings supply no separators.
          block.appendChild(canvas)
        }
      }
      const headerWidth = hidden ? 2 : 30
      const headerHeight = hidden ? 2 : 20
      Object.assign(rowHeader.style, { width: `${headerWidth}px`, height: '450px' })
      Object.assign(columnHeader.style, { width: '600px', height: `${headerHeight}px` })
      for (const zoom of [1, 0.8]) {
        root.style.zoom = `${zoom}`
        // Include both halves of a row/column crossing a bitmap boundary,
        // and a cell wholly in the second bitmap on each axis.
        for (const [row, column, dy, dx, scrollY, scrollX] of [
          [10, 1, 20, 60, 342, 0],
          [25, 24, 1, 1, 782, 700],
          [25, 24, 20, 15, 782, 700],
          [27, 29, 20, 10, 902, 850],
        ]) {
          const top = headerHeight + rowOffsets[row] - scrollY
          const left = headerWidth + columnOffsets[column] - scrollX
          block.style.top = `${headerHeight - scrollY}px`
          block.style.left = `${headerWidth - scrollX}px`
          Object.assign(selection.style, {
            top: `${top}px`, left: `${left}px`,
            width: `${widths[column]}px`, height: `${heights[row]}px`,
          })
          const bounds = root.getBoundingClientRect()
          const selectedBounds = selection.getBoundingClientRect()
          renderer.hoverPoint = {
            x: selectedBounds.left + dx * selectedBounds.width / widths[column],
            y: selectedBounds.top + dy * selectedBounds.height / heights[row],
          }
          renderer.update()
          const bands = [...container.querySelectorAll('[data-source]')]
            .filter(e => e.style.display !== 'none')
          for (const [axis, start, size] of [
            ['row', selectedBounds.top - bounds.top, selectedBounds.height],
            ['column', selectedBounds.left - bounds.left, selectedBounds.width],
          ]) {
            const active = bands.find(e => e.dataset.source === 'active' && e.dataset.axis === axis)
            const hover = bands.find(e => e.dataset.source === 'hover' && e.dataset.axis === axis)
            const position = axis === 'row' ? 'top' : 'left'
            const length = axis === 'row' ? 'height' : 'width'
            assert(!!active && !!hover, `Excel split tile keeps selected and hovered ${axis} guides`)
            assert(Math.abs(parseFloat(active.style[position]) - start) < 0.02 &&
              Math.abs(parseFloat(active.style[length]) - size) < 0.02,
            `Excel split tile preserves selected ${axis} dimensions`)
            const edge = axis === 'row' ? start + size - 1 : start
            assert(Math.abs(parseFloat(hover.style[position]) - edge) < 0.02,
              `Excel split tile aligns hovered ${axis} to the selected cell edge`)
            assert(Math.abs(parseFloat(hover.style[length]) - 1) < 0.02,
              `Excel split tile preserves one-pixel ${axis} line thickness`)
          }
        }
      }
    }
  } finally {
    root.remove()
    container.remove()
    window.gridRenderer = previousRenderer
  }
}
