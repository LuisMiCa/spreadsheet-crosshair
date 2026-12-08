function runGuideStyleTests() {
  const root = document.createElement('div')
  Object.assign(root.style, {
    position: 'absolute', left: '40px', top: '60px', width: '600px', height: '300px', background: 'white',
  })
  const cell = document.createElement('div')
  cell.setAttribute('role', 'gridcell')
  Object.assign(cell.style, { position: 'absolute', left: '260px', top: '90px', width: '140px', height: '45px' })
  root.appendChild(cell)
  const container = document.createElement('div')
  document.body.append(root, container)
  let clip = { x: 0, y: 0, width: 600, height: 300 }
  const locator = {
    getSheetContainer: () => root,
    getSheetKey: () => 'style-test',
    getHighlightRectList: () => [{ x: 100, y: 40, width: 80, height: 20, clip }],
    getClipRect: () => clip,
    getSheetContainerStyle: () => ({ left: '40px', top: '60px', width: '600px', height: '300px', zIndex: '1' }),
  }
  const renderer = new RowHighlighterApp(container, locator)
  const visible = source => [...container.querySelectorAll(`[data-source="${source}"]`)]
    .filter(element => element.style.display !== 'none')
  const intervals = (source, axis) => visible(source).filter(e => e.dataset.axis === axis).map(e => [
    parseFloat(e.style[axis === 'row' ? 'top' : 'left']),
    parseFloat(e.style[axis === 'row' ? 'height' : 'width']),
  ])
  const expect = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected),
    `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  try {
    const edges = [
      { thickness: 1,
        rows: { above: [[40, 1]], below: [[59, 1]], both: [[40, 1], [59, 1]] },
        columns: { left: [[100, 1]], right: [[179, 1]], both: [[100, 1], [179, 1]] } },
      { thickness: 3,
        rows: { above: [[40, 3]], below: [[57, 3]], both: [[40, 3], [57, 3]] },
        columns: { left: [[100, 3]], right: [[177, 3]], both: [[100, 3], [177, 3]] } },
    ]
    for (const mode of CrosshairSettings.modes) {
      renderer.options.hovered.mode = 'none'
      const axes = CrosshairSettings.axes(mode)
      renderer.options.selected = { ...renderer.options.selected, mode, style: 'highlight' }
      renderer.update()
      expect(intervals('active', 'row'), axes.row ? [[40, 20]] : [], `${mode} row highlight`)
      expect(intervals('active', 'column'), axes.column ? [[100, 80]] : [], `${mode} column highlight`)
      for (const { thickness, rows, columns } of edges) {
        for (const rowPosition of CrosshairSettings.rowPositions) {
          for (const columnPosition of CrosshairSettings.columnPositions) {
            renderer.options.selected = { ...renderer.options.selected,
              mode, style: 'lines', rowPosition, columnPosition, thickness }
            renderer.update()
            const label = `${mode}/${rowPosition}/${columnPosition}/${thickness}px`
            expect(intervals('active', 'row'), axes.row ? rows[rowPosition] : [], `${label} row lines`)
            expect(intervals('active', 'column'), axes.column ? columns[columnPosition] : [], `${label} column lines`)
          }
        }
      }
    }
    renderer.options.selected = { ...renderer.options.selected, mode: 'row', style: 'highlight', opacity: 0.2, color: '#0eec24' }
    renderer.options.hovered = { ...renderer.options.hovered, mode: 'crosshair', style: 'lines', thickness: 3, opacity: 0.8, color: '#ec0e2f' }
    renderer.hoverPoint = { x: 320, y: 170 }
    const hoverRows = { above: [[90, 3]], below: [[132, 3]], both: [[90, 3], [132, 3]] }
    const hoverColumns = { left: [[260, 3]], right: [[397, 3]], both: [[260, 3], [397, 3]] }
    for (const rowPosition of CrosshairSettings.rowPositions) {
      for (const columnPosition of CrosshairSettings.columnPositions) {
        Object.assign(renderer.options.hovered, { rowPosition, columnPosition })
        renderer.update()
        expect(intervals('hover', 'row'), hoverRows[rowPosition], `Hovered ${rowPosition}/${columnPosition} rows`)
        expect(intervals('hover', 'column'), hoverColumns[columnPosition], `Hovered ${rowPosition}/${columnPosition} columns`)
      }
    }
    renderer.options.hovered.mode = 'column'
    renderer.update()
    expect(intervals('active', 'row'), [[40, 20]], 'Selected fill remains independent')
    expect(intervals('active', 'column'), [], 'Selected columns remain disabled')
    expect(intervals('hover', 'row'), [], 'Hovered rows remain disabled')
    expect(intervals('hover', 'column'), [[260, 3], [397, 3]], 'Hovered box uses both column edges')
    assert(visible('active')[0].style.backgroundColor === 'rgb(14, 236, 36)', 'Selected colour remains independent')
    assert(visible('hover')[0].style.backgroundColor === 'rgb(236, 14, 47)', 'Hovered colour remains independent')
    assert(container.querySelector('[data-layer="active"]').style.opacity === '0.2', 'Selected opacity applies to the complete guide')
    assert(container.querySelector('[data-layer="hover"]').style.opacity === '0.8', 'Hovered opacity remains independent')
    renderer.options.hovered.colorMode = 'invert'
    renderer.update()
    assert(container.querySelector('[data-layer="hover"]').style.mixBlendMode === 'difference', 'Invert uses the underlying spreadsheet colours')
    assert(visible('hover').every(e => e.style.backgroundColor === 'rgb(255, 255, 255)'), 'Invert uses a white difference layer')
    assert(container.querySelector('[data-layer="hover"]').style.opacity === '0.8', 'Invert still respects opacity')
    renderer.options.selected = { ...renderer.options.selected,
      mode: 'crosshair', style: 'lines', rowPosition: 'both', columnPosition: 'both', thickness: 3 }
    renderer.options.hovered.mode = 'none'
    clip = { x: 120, y: 50, width: 480, height: 250 }
    renderer.update()
    expect(intervals('active', 'row'), [[57, 3]], 'Offscreen top borders do not move onto pane edges')
    expect(intervals('active', 'column'), [[177, 3]], 'Offscreen left borders do not move onto pane edges')
    renderer.options.selected.rowPosition = 'above'
    renderer.options.selected.columnPosition = 'right'
    renderer.update()
    expect(intervals('active', 'row'), [], 'Clipped Above lines stay hidden with independent Right lines')
    expect(intervals('active', 'column'), [[177, 3]], 'Right column lines survive while the Above row line is clipped')
    renderer.options.selected.opacity = 0
    renderer.update()
    assert(visible('active').length === 0, 'Fully transparent guides are not drawn')

    const originalRatio = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio')
    try {
      clip = { x: 0, y: 0, width: 600, height: 300 }
      for (const ratio of [0.2, 0.3, 0.5, 0.8, 1, 2]) {
        Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: ratio })
        for (const thickness of [1, 2, 10]) {
          for (const rowPosition of CrosshairSettings.rowPositions) {
            for (const columnPosition of CrosshairSettings.columnPositions) {
              Object.assign(renderer.options.selected, {
                opacity: 0.7, thickness, rowPosition, columnPosition,
              })
              renderer.update()
              for (const [axis, position, first, last] of [
                ['row', rowPosition, 40, 60], ['column', columnPosition, 100, 180],
              ]) {
                const bands = intervals('active', axis)
                const label = `${ratio} pixel ratio / ${thickness}px / ${axis} ${position}`
                assert(bands.length >= 1 && bands.length <= (position === 'both' ? 2 : 1),
                  `${label} keeps every requested edge, merging touching bands`)
                assert(bands.every(([, size]) => size * ratio >= 1 - 0.001),
                  `${label} remains at least one screen pixel thick`)
                if (position === 'above' || position === 'left' || position === 'both') {
                  assert(bands[0][0] === first, `${label} stays anchored to the leading cell edge`)
                }
                if (position === 'below' || position === 'right' || position === 'both') {
                  const [start, size] = bands[bands.length - 1]
                  assert(Math.abs(start + size - last) < 0.001,
                    `${label} stays anchored to the trailing cell edge`)
                }
              }
            }
          }
        }
        renderer.options.selected.style = 'highlight'
        renderer.update()
        expect(intervals('active', 'row'), [[40, 20]], 'Browser zoom keeps row highlights at cell height')
        expect(intervals('active', 'column'), [[100, 80]], 'Browser zoom keeps column highlights at cell width')
        renderer.options.selected.style = 'lines'
      }
    } finally {
      if (originalRatio) Object.defineProperty(window, 'devicePixelRatio', originalRatio)
      else delete window.devicePixelRatio
    }
  } finally { root.remove(); container.remove() }
}
