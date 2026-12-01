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
    for (const mode of CrosshairSettings.modes) {
      for (const style of CrosshairSettings.styles) {
        for (const thickness of [1, 3]) {
          renderer.options.selected = { ...renderer.options.selected, mode, style, thickness }
          renderer.options.hovered.mode = 'none'
          renderer.update()
          const axes = CrosshairSettings.axes(mode)
          const ranges = (start, size) => style === 'highlight' ? [[start, size]]
            : style === 'line-above' ? [[start, thickness]]
            : style === 'line-below' ? [[start + size - thickness, thickness]]
            : [[start, thickness], [start + size - thickness, thickness]]
          expect(intervals('active', 'row'), axes.row ? ranges(40, 20) : [], `Selected ${mode}/${style} row`)
          expect(intervals('active', 'column'), axes.column ? ranges(100, 80) : [], `Selected ${mode}/${style} column`)
        }
      }
    }
    renderer.options.selected = { ...renderer.options.selected, mode: 'row', style: 'highlight', opacity: 0.2, color: '#0eec24' }
    renderer.options.hovered = { ...renderer.options.hovered, mode: 'column', style: 'box', thickness: 3, opacity: 0.8, color: '#ec0e2f' }
    renderer.hoverPoint = { x: 320, y: 170 }
    renderer.update()
    expect(intervals('active', 'row'), [[40, 20]], 'Selected fill remains independent')
    expect(intervals('active', 'column'), [], 'Selected columns remain disabled')
    expect(intervals('hover', 'row'), [], 'Hovered rows remain disabled')
    expect(intervals('hover', 'column'), [[260, 3], [397, 3]], 'Hovered box uses both column edges')
    assert(visible('active')[0].style.backgroundColor === 'rgb(14, 236, 36)', 'Selected colour remains independent')
    assert(visible('hover')[0].style.backgroundColor === 'rgb(236, 14, 47)', 'Hovered colour remains independent')
    assert(container.querySelector('[data-layer="active"]').style.opacity === '0.2', 'Selected transparency applies to the complete guide')
    assert(container.querySelector('[data-layer="hover"]').style.opacity === '0.8', 'Hovered transparency remains independent')
    renderer.options.hovered.colorMode = 'invert'
    renderer.update()
    assert(container.querySelector('[data-layer="hover"]').style.mixBlendMode === 'difference', 'Invert uses the underlying spreadsheet colours')
    assert(visible('hover').every(e => e.style.backgroundColor === 'rgb(255, 255, 255)'), 'Invert uses a white difference layer')
    assert(container.querySelector('[data-layer="hover"]').style.opacity === '0.8', 'Invert still respects transparency')
    renderer.options.selected = { ...renderer.options.selected, mode: 'crosshair', style: 'box', thickness: 3 }
    renderer.options.hovered.mode = 'none'
    clip = { x: 120, y: 50, width: 480, height: 250 }
    renderer.update()
    expect(intervals('active', 'row'), [[57, 3]], 'Offscreen top borders do not move onto pane edges')
    expect(intervals('active', 'column'), [[177, 3]], 'Offscreen left borders do not move onto pane edges')
    renderer.options.selected.opacity = 0
    renderer.update()
    assert(visible('active').length === 0, 'Fully transparent guides are not drawn')
  } finally { root.remove(); container.remove() }
}
