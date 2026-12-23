async function runExcelHoverTests() {
  const root = document.createElement('div')
  root.className = 'ewa-grid-ltr'
  Object.assign(root.style, {
    position: 'absolute', left: '40px', top: '60px', width: '600px',
    height: '300px', overflow: 'hidden', backgroundColor: 'white',
  })
  const body = document.createElement('canvas')
  const bodyBlock = document.createElement('div')
  bodyBlock.id = 'excel-hover-body'
  bodyBlock.className = 'ewr-grdblk'
  bodyBlock.appendChild(body)
  const previousRenderer = window.gridRenderer
  window.gridRenderer = { CanvasRendererFactoryGlobal: { getModelAccessor: model => ({
    getRowOffsets: () => model.RowOffsets.slice(),
    getRowHeights: () => model.RowHeights.slice(),
    getColumnOffsets: () => model.ColumnOffsets.slice(),
    getColumnWidths: () => model.ColumnWidths.slice(),
    getBlockWidth: () => model.BlockWidth,
    getBlockHeight: () => model.BlockHeight,
  }) } }
  const attachModel = (element, widths, heights) => {
    const offsets = sizes => {
      let total = 0
      return sizes.map(size => { const start = total; total += size; return start })
    }
    Object.assign(element.style, {
      position: 'absolute',
      width: `${widths.reduce((a, b) => a + b, 0)}px`,
      height: `${heights.reduce((a, b) => a + b, 0)}px`,
    })
    element.GridViewBlock_fwb = { currentResponse: {
      Information: { Revision: 1 },
      GridBlockModel: {
        ColumnWidths: widths, ColumnOffsets: offsets(widths),
        RowHeights: heights, RowOffsets: offsets(heights),
        BlockWidth: widths.reduce((a, b) => a + b, 0),
        BlockHeight: heights.reduce((a, b) => a + b, 0),
      },
    } }
  }
  const rowHeaders = document.createElement('div')
  const columnHeaders = document.createElement('div')
  rowHeaders.className = 'ewr-rowhdrcontainer'
  columnHeaders.className = 'ewr-colhdrcontainer'
  const rowCanvas = document.createElement('canvas')
  const columnCanvas = document.createElement('canvas')
  rowHeaders.appendChild(rowCanvas)
  columnHeaders.appendChild(columnCanvas)
  const selection = document.createElement('div')
  selection.className = 'ewr-cell-selection-highlight-all'
  Object.assign(selection.style, {
    position: 'absolute', width: '80px', height: '25px', pointerEvents: 'none',
  })
  root.append(bodyBlock, rowHeaders, columnHeaders, selection)
  document.body.appendChild(root)
  const locator = new ExcelActiveCellLocator()
  locator.getSheetContainer = () => root
  const container = document.createElement('div')
  document.body.appendChild(container)
  const renderer = new RowHighlighterApp(container, locator)
  renderer.options.selected.mode = renderer.options.hovered.mode = 'crosshair'
  renderer.options.hovered.columnPosition = 'right'
  let headerWidth = 30
  let headerHeight = 20
  let scrollX = 0
  let scrollY = 0
  const draw = (canvas, width, height, density, axis) => {
    Object.assign(canvas.style, {
      position: 'absolute', width: `${width}px`, height: `${height}px`,
    })
    canvas.width = width * density
    canvas.height = height * density
    const context = canvas.getContext('2d')
    context.scale(density, density)
    context.fillStyle = '#fff'
    context.fillRect(0, 0, width, height)
    if (!axis) return // Worksheet gridlines are switched off.
    context.fillStyle = '#c4c7c5'
    const ends = axis === 'y' ? [20, 45, 80, 125, 185, 260, height]
      : [70, 150, 230, 370, width]
    ends.forEach(end => axis === 'y'
      ? context.fillRect(0, end - 1, width, 1)
      : context.fillRect(end - 1, 0, 1, height))
  }
  const layout = (hidden, density = 1) => {
    // Hidden headings are clipped to two pixels and painted as solid strips.
    // Their pixel buffers no longer contain the row/column separators.
    headerWidth = hidden ? 2 : 30
    headerHeight = hidden ? 2 : 20
    scrollX = scrollY = 0
    Object.assign(rowHeaders.style, {
      position: 'absolute', overflow: 'hidden', left: '0px',
      top: `${headerHeight}px`, width: `${headerWidth}px`,
      height: `${300 - headerHeight}px`,
    })
    Object.assign(columnHeaders.style, {
      position: 'absolute', overflow: 'hidden', left: `${headerWidth}px`,
      top: '0px', width: `${600 - headerWidth}px`, height: `${headerHeight}px`,
    })
    draw(body, 600 - headerWidth, 300 - headerHeight, density)
    draw(rowCanvas, 30, 300 - headerHeight, density, 'y')
    draw(columnCanvas, 600 - headerWidth, 20, density, 'x')
    if (hidden) for (const header of [rowCanvas, columnCanvas]) {
      const context = header.getContext('2d')
      context.fillStyle = '#dad8d6'
      context.fillRect(0, 0, header.width, header.height)
    }
    attachModel(bodyBlock,
      [70, 80, 80, 140, 600 - headerWidth - 370],
      [20, 25, 35, 45, 60, 75, 300 - headerHeight - 260])
    position()
  }
  const position = () => {
    bodyBlock.style.left = `${headerWidth - scrollX}px`
    bodyBlock.style.top = `${headerHeight - scrollY}px`
    body.style.left = body.style.top = '0px'
    rowCanvas.style.left = '0px'
    rowCanvas.style.top = `${-scrollY}px`
    columnCanvas.style.left = `${-scrollX}px`
    columnCanvas.style.top = '0px'
    selection.style.left = `${headerWidth + 70 - scrollX}px`
    selection.style.top = `${headerHeight + 20 - scrollY}px`
  }
  const expect = (
    rowEnd = 125 - scrollY, columnEnd = 370 - scrollX, point = [300, 100]
  ) => {
    const rect = root.getBoundingClientRect()
    const scale = rect.width / 600
    renderer.hoverPoint = {
      x: rect.left + (headerWidth + point[0]) * scale,
      y: rect.top + (headerHeight + point[1]) * scale,
    }
    renderer.update()
    const visible = [...container.querySelectorAll('[data-source]')].filter(e => e.style.display !== 'none')
    for (const [source, axis, start, size] of [
      ['active', 'row', (headerHeight + 20 - scrollY) * scale, 25 * scale],
      ['active', 'column', (headerWidth + 70 - scrollX) * scale, 80 * scale],
      ['hover', 'row', (headerHeight + rowEnd) * scale - 1, 1],
      ['hover', 'column', (headerWidth + columnEnd) * scale - 1, 1],
    ]) {
      const enabled = CrosshairSettings.axes(renderer.options[source === 'active' ? 'selected' : 'hovered'].mode)[axis]
      const expected = enabled && (source === 'active' ||
        (axis === 'row' ? rowEnd !== null : columnEnd !== null))
      const band = visible.find(e => e.dataset.source === source && e.dataset.axis === axis)
      assert(!!band === expected, `Excel ${source} ${axis} works without worksheet gridlines`)
      if (!band) continue
      assert(Math.abs(parseFloat(band.style[axis === 'row' ? 'top' : 'left']) - start) < 0.1,
        `Excel ${source} ${axis} uses the current row/column position`)
      assert(Math.abs(parseFloat(band.style[axis === 'row' ? 'height' : 'width']) - size) < 0.1,
        `Excel ${source} ${axis} preserves cell sizes and one-pixel hover edges`)
    }
  }
  for (const hidden of [false, true]) {
    for (const density of [1, 2]) {
      layout(hidden, density)
      expect()
      root.style.zoom = '0.8'
      expect()
      root.style.zoom = ''
      scrollX = 17
      scrollY = 13
      position()
      expect()
    }
  }
  renderer.options.selected.mode = renderer.options.hovered.mode = 'row'
  expect(undefined, null)
  renderer.options.selected.mode = renderer.options.hovered.mode = 'column'
  expect(null)
  renderer.options.selected.mode = renderer.options.hovered.mode = 'crosshair'

  layout(true)
  const invalidModel = bodyBlock.GridViewBlock_fwb.currentResponse.GridBlockModel
  invalidModel.ColumnOffsets[1] = NaN
  expect(undefined, null)

  const hoverProfile = { ...renderer.options.hovered }
  Object.assign(renderer.options.hovered, { style: 'highlight', mode: 'row', areaStrength: 0 })
  renderer.update()
  const hoverLayer = container.querySelector('[data-layer="hover"]')
  assert(hoverLayer.style.display === 'block' && hoverLayer.style.clipPath === 'none',
    'Excel keeps the hovered row when the column geometry needed for its center is unavailable')
  layout(true)
  renderer.update()
  hoverLayer.style.pointerEvents = 'auto'
  assert(hoverLayer.style.clipPath.startsWith('path(') &&
    !document.elementsFromPoint(342, 162).includes(hoverLayer) &&
    document.elementsFromPoint(140, 162).includes(hoverLayer) &&
    !document.elementsFromPoint(342, 210).includes(hoverLayer),
    'Excel measures both axes of a row-only hover highlight and clears just the hovered cell')
  hoverLayer.style.pointerEvents = 'none'
  renderer.options.hovered = hoverProfile
  attachModel(bodyBlock, [70, 0, 160, 140, 228], [20, 0, 60, 45, 60, 75, 38])
  expect(80, 230, [145, 25])

  // The scrolling canvas can extend behind a frozen pane. Only the visible
  // body tile and its matching header bitmaps may supply that pane's guides.
  layout(true)
  root.style.isolation = 'isolate'
  const base = document.createElement('div')
  base.className = 'ewr-panePosition-base'
  Object.assign(base.style, {
    position: 'absolute', left: '0px', top: '0px', width: '600px', height: '300px',
  })
  base.appendChild(bodyBlock)
  root.appendChild(base)
  const frozen = document.createElement('div')
  frozen.className = 'ewr-panePosition-fixedPane'
  Object.assign(frozen.style, {
    position: 'absolute', overflow: 'hidden', zIndex: '1',
    left: '2px', top: '2px', width: '70px', height: '20px',
  })
  const frozenBody = document.createElement('canvas')
  draw(frozenBody, 70, 20, 1)
  const frozenBlock = document.createElement('div')
  frozenBlock.id = 'excel-hover-frozen'
  frozenBlock.className = 'ewr-grdblk'
  frozenBlock.appendChild(frozenBody)
  attachModel(frozenBlock, [70], [20])
  frozen.appendChild(frozenBlock)
  root.appendChild(frozen)
  const frozenRows = document.createElement('div')
  frozenRows.className = 'ewr-rowhdrcontainer'
  Object.assign(frozenRows.style, {
    position: 'absolute', overflow: 'hidden', left: '0px', top: '2px',
    width: '2px', height: '20px',
  })
  const frozenColumns = document.createElement('div')
  frozenColumns.className = 'ewr-colhdrcontainer'
  Object.assign(frozenColumns.style, {
    position: 'absolute', overflow: 'hidden', left: '2px', top: '0px',
    width: '70px', height: '2px',
  })
  const frozenRowCanvas = document.createElement('canvas')
  const frozenColumnCanvas = document.createElement('canvas')
  draw(frozenRowCanvas, 30, 20, 1, 'y')
  draw(frozenColumnCanvas, 70, 20, 1, 'x')
  frozenRows.appendChild(frozenRowCanvas)
  frozenColumns.appendChild(frozenColumnCanvas)
  root.append(frozenRows, frozenColumns)
  const rowContext = rowCanvas.getContext('2d')
  rowContext.fillStyle = '#fff'
  rowContext.fillRect(0, 0, rowCanvas.width, rowCanvas.height)
  rowContext.fillStyle = '#c4c7c5'
  ;[45, 80, 125, 185, 260, rowCanvas.height].forEach(end =>
    rowContext.fillRect(0, end - 1, rowCanvas.width, 1))
  expect(20, 70, [5, 5])
  frozen.remove()
  frozenRows.remove()
  frozenColumns.remove()
  rowCanvas.remove()
  columnCanvas.remove()
  delete bodyBlock.GridViewBlock_fwb
  expect(null, null)
  container.remove()
  root.remove()
  window.gridRenderer = previousRenderer
}
