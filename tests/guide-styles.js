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
      for (const style of ['highlight', 'bordered']) {
        renderer.options.selected = { ...renderer.options.selected, mode, style }
        renderer.update()
        expect(intervals('active', 'row'), axes.row ? [[40, 20]] : [], `${mode} ${style} row highlight`)
        expect(intervals('active', 'column'), axes.column ? [[100, 80]] : [], `${mode} ${style} column highlight`)
      }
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
    renderer.options.hovered.colorMode = 'balanced'
    renderer.options.hovered.color = '#5c0eec'
    const hoverLayer = container.querySelector('[data-layer="hover"]')
    for (const opacity of [0, 0.25, 0.5, 0.75, 1]) {
      renderer.options.hovered.opacity = opacity
      renderer.update()
      assert(hoverLayer.style.mixBlendMode === 'hard-light' && hoverLayer.style.opacity === String(opacity),
        `Balanced tint uses its requested opacity at ${opacity * 100}%`)
      assert(renderer.isHoverEnabled === (opacity > 0) && visible('hover').length === (opacity > 0 ? 2 : 0),
        `Balanced tint visibility follows the opacity at ${opacity * 100}%`)
      assert(visible('hover').every(e => e.style.backgroundColor === 'rgb(101, 38, 217)'),
        'Balanced tint uses the stronger saturated hue without blending with an inverse')
    }
    renderer.options.hovered.contrastOutline = true
    renderer.update()
    assert([...container.querySelectorAll('[data-outline="hover"]')].some(e => e.style.display !== 'none'),
      'Balanced tint lines support contrast outlines')
    Object.assign(renderer.options.hovered, { colorMode: 'balance', mode: 'crosshair', style: 'highlight', opacity: 0.5 })
    renderer.update()
    const matrix = container.querySelector('feColorMatrix')
    const firstValues = matrix.getAttribute('values')
    const shifts = firstValues.split(/\s+/).map(Number)
    assert(shifts[9] <= -0.15 && shifts[14] >= 0.15,
      'Balanced Colour at 50% visibly shifts both light and dark fills')
    assert(hoverLayer.style.opacity === '1' && hoverLayer.style.backdropFilter.includes('#' + matrix.parentElement.id),
      'Balanced Colour uses the guide strength in a local SVG backdrop filter')
    assert(hoverLayer.style.clipPath.startsWith('path(') && (hoverLayer.style.clipPath.match(/Z/g) || []).length === 2,
      'One clipped filter covers the union of the row and column')
    assert(visible('hover').length === 2 && visible('hover').every(e => e.parentElement === hoverLayer &&
      e.style.backgroundColor === 'transparent' && !e.style.backdropFilter),
      'Balanced Colour is applied on the parent once, including at the crosshair intersection')
    renderer.options.hovered.opacity = 0.8
    renderer.update()
    assert(matrix.getAttribute('values') !== firstValues && container.querySelectorAll('feColorMatrix').length === 1,
      'Live strength edits update the existing filter without creating new definitions')
    renderer.options.selected.colorMode = 'balance'
    renderer.update()
    const definitions = [...container.querySelectorAll('filter')]
    assert(definitions.length === 2 && definitions[0].id !== definitions[1].id,
      'Selected and Hovered have independent colour-balance filters')
    renderer.options.hovered.opacity = 0
    renderer.update()
    assert(!renderer.isHoverEnabled && visible('hover').length === 0 && hoverLayer.style.display === 'none',
      'Zero strength removes the Balanced Colour overlay')
    renderer.options.selected.colorMode = 'custom'
    renderer.options.hovered.colorMode = 'custom'
    renderer.options.hovered.opacity = 0.8
    renderer.update()
    assert(hoverLayer.style.backdropFilter === 'none' && hoverLayer.style.clipPath === 'none' &&
      hoverLayer.style.mixBlendMode === 'normal', 'Returning to Custom colour clears filter and blend styles')
    Object.assign(renderer.options.selected, { mode: 'crosshair', style: 'bordered', opacity: 0.2 })
    renderer.options.hovered.mode = 'none'
    renderer.update()
    const borderLayer = container.querySelector('[data-layer="active-border"]')
    const borders = () => [...container.querySelectorAll('[data-border="active"]')].filter(e => e.style.display !== 'none')
    assert(borderLayer.style.opacity === '1' && borderLayer.style.backdropFilter === 'none' &&
      borderLayer.style.mixBlendMode === 'normal', 'Highlight borders stay opaque and independent of fill effects')
    assert(container.querySelector('[data-layer="active"]').nextElementSibling === borderLayer &&
      borderLayer.nextElementSibling === hoverLayer, 'Selected borders stay below the Hovered guide when created later')
    assert(borders().some(e => e.style.backgroundColor === 'rgb(0, 0, 0)') &&
      borders().some(e => e.style.backgroundColor === 'rgb(255, 255, 255)'), 'Highlight borders include both black and white')
    const covers = (element, x, y) => x >= parseFloat(element.style.left) && y >= parseFloat(element.style.top) &&
      x < parseFloat(element.style.left) + parseFloat(element.style.width) &&
      y < parseFloat(element.style.top) + parseFloat(element.style.height)
    assert(!borders().some(e => covers(e, 140, 40) || covers(e, 100, 50)),
      'Crosshair borders do not draw internal edges through the row/column intersection')
    for (const colorMode of CrosshairSettings.colorModes) {
      renderer.options.selected.colorMode = colorMode
      renderer.update()
      assert(borders().length > 0 && borderLayer.style.opacity === '1' &&
        borderLayer.style.clipPath.startsWith('path('), `${colorMode} supports opaque borders clipped to the highlight union`)
    }
    renderer.options.selected.colorMode = 'custom'
    renderer.options.selected.opacity = 0
    renderer.update()
    assert(borders().length === 0 && borderLayer.style.display === 'none', 'Zero opacity also hides highlight borders')
    renderer.options.selected.opacity = 0.2
    renderer.options.selected.style = 'highlight'
    renderer.update()
    assert(borders().length === 0, 'Switching to plain Highlight removes the black-and-white borders')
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
    renderer.options.selected.contrastOutline = true
    renderer.update()
    const outlines = () => [...container.querySelectorAll('[data-outline="active"]')]
      .filter(e => e.style.display !== 'none')
    assert(outlines().length === 1 && outlines()[0].dataset.axis === 'column',
      'A clipped row core cannot leave an outline at the frozen-pane boundary')
    assert(outlines()[0].style.left === '176px' && outlines()[0].style.width === '5px',
      'Contrast outlines add a one-pixel edge without moving the coloured core')
    assert(outlines()[0].style.backgroundColor === 'rgb(0, 0, 0)', 'Light guide colours receive dark contrast outlines')
    renderer.options.selected.color = '#5c0eec'
    renderer.update()
    assert(outlines()[0].style.backgroundColor === 'rgb(255, 255, 255)', 'Dark guide colours receive light contrast outlines')
    clip = { x: 120, y: 50, width: 60, height: 250 }
    renderer.update()
    assert(outlines()[0].style.left === '176px' && outlines()[0].style.width === '4px',
      'Contrast outlines stop at the pane edge instead of spilling across it')
    renderer.options.selected.style = 'highlight'
    renderer.update()
    assert(outlines().length === 0, 'Filled highlights do not receive contrast outlines')
    renderer.options.selected.style = 'lines'
    renderer.options.selected.contrastOutline = false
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
        renderer.options.selected.style = 'bordered'
        renderer.update()
        assert(borders().filter(e => e.style.backgroundColor === 'rgb(255, 255, 255)').every(e =>
          parseFloat(e.style[e.dataset.axis === 'row' ? 'height' : 'width']) * ratio >= 2 - 0.001),
          `Highlight border strokes remain visible at ${ratio} screen pixel ratio`)
        expect(intervals('active', 'row'), [[40, 20]], 'Bordered row highlights keep their cell height at reduced browser zoom')
        expect(intervals('active', 'column'), [[100, 80]], 'Bordered column highlights keep their cell width at reduced browser zoom')
        assert((borderLayer.style.clipPath.match(/Z/g) || []).length === 2,
          'Highlight borders remain clipped to both guide bands at reduced browser zoom')
        renderer.options.selected.style = 'lines'
      }
    } finally {
      if (originalRatio) Object.defineProperty(window, 'devicePixelRatio', originalRatio)
      else delete window.devicePixelRatio
    }
  } finally { root.remove(); container.remove() }
}
