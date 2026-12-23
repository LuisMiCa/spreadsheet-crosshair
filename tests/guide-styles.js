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
  // The style and zoom cases below use full-strength centers unless specified.
  renderer.options.selected.areaStrength = renderer.options.hovered.areaStrength = 1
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
      for (const style of ['highlight', 'bordered', 'patterned-borders', 'patterned']) {
        renderer.options.selected = { ...renderer.options.selected, mode, style }
        renderer.update()
        expect(intervals('active', 'row'), axes.row ? [[40, 20]] : [], `${mode} ${style} row highlight`)
        expect(intervals('active', 'column'), axes.column ? [[100, 80]] : [], `${mode} ${style} column highlight`)
      }
      for (const style of ['lines', 'patterned-lines']) {
        for (const { thickness, rows, columns } of edges) {
          for (const rowPosition of CrosshairSettings.rowPositions) {
            for (const columnPosition of CrosshairSettings.columnPositions) {
              renderer.options.selected = { ...renderer.options.selected,
                mode, style, rowPosition, columnPosition, thickness }
              renderer.update()
              const label = `${style}/${mode}/${rowPosition}/${columnPosition}/${thickness}px`
              expect(intervals('active', 'row'), axes.row ? rows[rowPosition] : [], `${label} row lines`)
              expect(intervals('active', 'column'), axes.column ? columns[columnPosition] : [], `${label} column lines`)
            }
          }
        }
      }
    }
    renderer.options.selected = { ...renderer.options.selected, mode: 'row', style: 'highlight', colorMode: 'custom', opacity: 0.2, color: '#0eec24' }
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
    for (const [opacity, tint] of [
      [0, 'rgb(101, 38, 217)'], [0.25, 'rgb(101, 38, 217)'], [0.5, 'rgb(101, 38, 217)'],
      [0.75, 'rgb(98, 29, 226)'], [1, 'rgb(90, 0, 255)'],
    ]) {
      renderer.options.hovered.opacity = opacity
      renderer.update()
      assert(hoverLayer.style.mixBlendMode === 'hard-light' && hoverLayer.style.opacity === String(opacity),
        `Blend uses its requested opacity at ${opacity * 100}%`)
      assert(renderer.isHoverEnabled === (opacity > 0) && visible('hover').length === (opacity > 0 ? 2 : 0),
        `Blend visibility follows the opacity at ${opacity * 100}%`)
      assert(visible('hover').every(e => e.style.backgroundColor === tint),
        `Blend preserves lower-strength tints and reaches full saturation at 100% (testing ${opacity * 100}%)`)
    }
    renderer.options.hovered.contrastOutline = true
    renderer.update()
    assert([...container.querySelectorAll('[data-outline="hover"]')].some(e => e.style.display !== 'none'),
      'Blend lines support contrast outlines')
    Object.assign(renderer.options.hovered, { colorMode: 'balance', mode: 'crosshair', style: 'highlight', opacity: 0.5 })
    renderer.update()
    const stages = source => [...container.querySelectorAll(`[data-balance-stage^="${source}-"]`)]
    const channels = element => element.style.backgroundColor.match(/[\d.]+/g).map(Number)
    const negative = stages('hover')[0], subtract = stages('hover')[1]
    const firstColour = negative.style.backgroundColor
    assert(channels(negative)[1] >= 38 && channels(hoverLayer)[2] >= 38,
      'Balance at 50% visibly shifts both light and dark fills')
    assert(Math.abs(channels(negative)[1] - 51) < 0.001 && Math.abs(channels(hoverLayer)[2] - 51) < 0.001,
      'Balance preserves its existing channel shifts at 50% strength')
    assert(negative.style.mixBlendMode === 'lighten' && subtract.style.mixBlendMode === 'difference' &&
      hoverLayer.style.mixBlendMode === 'plus-lighter' && hoverLayer.style.opacity === '1' &&
      negative.style.backgroundColor === subtract.style.backgroundColor && hoverLayer.style.backdropFilter === 'none',
      'Balance clamps subtraction before adding positive channels, without a backdrop filter')
    assert(hoverLayer.style.clipPath.startsWith('path(') && (hoverLayer.style.clipPath.match(/Z/g) || []).length === 2 &&
      stages('hover').every(element => element.style.clipPath === hoverLayer.style.clipPath),
      'Each colour operation covers the row/column union once')
    assert(visible('hover').length === 2 && visible('hover').every(e => e.parentElement === hoverLayer &&
      e.style.backgroundColor === 'transparent' && !e.style.backdropFilter) &&
      negative.nextElementSibling === subtract && subtract.nextElementSibling === hoverLayer,
      'Balance stages share one guide extent and keep their compositing order')
    renderer.options.hovered.opacity = 1
    renderer.update()
    assert(Math.abs(channels(negative)[1] - 204) < 0.001 && Math.abs(channels(hoverLayer)[2] - 204) < 0.001,
      'Balance at 100% doubles its previous maximum channel shifts')
    renderer.options.hovered.opacity = 0.8
    renderer.update()
    assert(negative.style.backgroundColor !== firstColour && stages('hover').length === 2 && !container.querySelector('filter'),
      'Live strength edits reuse the Balance layers without SVG definitions')
    renderer.options.selected.colorMode = 'balance'
    renderer.update()
    assert(stages('active').length === 2 && stages('hover').length === 2 && stages('active')[0] !== negative,
      'Selected and Hovered have independent colour-balance layers')
    renderer.options.hovered.opacity = 0
    renderer.update()
    assert(!renderer.isHoverEnabled && visible('hover').length === 0 && hoverLayer.style.display === 'none' &&
      stages('hover').every(e => e.style.display === 'none'),
      'Zero strength removes the Balance overlay')
    renderer.options.selected.colorMode = 'custom'
    renderer.options.hovered.colorMode = 'custom'
    renderer.options.hovered.opacity = 0.8
    renderer.update()
    assert(hoverLayer.style.backdropFilter === 'none' && hoverLayer.style.clipPath === 'none' &&
      hoverLayer.style.mixBlendMode === 'normal' && hoverLayer.style.backgroundColor === 'transparent' &&
      stages('hover').every(e => e.style.display === 'none'), 'Returning to Overlay clears every Balance operation')
    const beforeHiding = CrosshairSettings.options(renderer.options)
    renderer.setOptions({ ...beforeHiding, guidesHidden: true })
    renderer.update()
    assert(visible('active').length === 0 && visible('hover').length === 0 && !renderer.isHoverEnabled,
      'The master visibility switch hides both Selected and Hovered rendering')
    assert(JSON.stringify(renderer.options.selected) === JSON.stringify(beforeHiding.selected) &&
      JSON.stringify(renderer.options.hovered) === JSON.stringify(beforeHiding.hovered),
      'Hiding guides keeps their direction and appearance intact')
    renderer.setOptions(beforeHiding)
    renderer.update()
    assert(visible('active').length > 0 && visible('hover').length > 0,
      'Showing guides restores both rendered guide types')
    Object.assign(renderer.options.selected, { mode: 'crosshair', style: 'bordered', opacity: 0.2 })
    renderer.options.hovered.mode = 'none'
    renderer.update()
    const borderLayer = container.querySelector('[data-layer="active-border"]')
    const borders = () => [...container.querySelectorAll('[data-border="active"]')].filter(e => e.style.display !== 'none')
    assert(borderLayer.style.opacity === '1' && borderLayer.style.backdropFilter === 'none' &&
      borderLayer.style.mixBlendMode === 'normal', 'Highlight borders stay opaque and independent of fill effects')
    assert(container.querySelector('[data-layer="active"]').nextElementSibling === borderLayer &&
      borderLayer.nextElementSibling === (stages('hover')[0] ?? hoverLayer), 'Selected borders stay below the Hovered guide when created later')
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
    Object.assign(renderer.options.selected, {
      style: 'patterned-borders', colorMode: 'balance', patternSpacing: 12,
    })
    renderer.update()
    assert(borders().length > 0 && borders().every(e => e.style.backgroundImage.includes('repeating-linear-gradient')) &&
      borderLayer.style.opacity === '1', 'Patterned highlight borders stay opaque over every fill effect')
    assert(borders().every(e => parseFloat(e.style.backgroundPositionX) === -parseFloat(e.style.left) &&
      parseFloat(e.style.backgroundPositionY) === -parseFloat(e.style.top)),
      'Separated border segments share the same grid-anchored pattern phase')
    renderer.options.selected.patternSpacing = 18
    renderer.update()
    assert(borders().every(e => e.style.backgroundSize === '18px 18px'), 'Live spacing edits update every existing border segment')
    renderer.options.selected.style = 'bordered'
    renderer.update()
    assert(borders().every(e => e.style.backgroundImage === 'none'), 'Returning to solid borders removes the cached patterns')
    Object.assign(renderer.options.selected, { style: 'patterned-lines', contrastOutline: true })
    renderer.update()
    const activeLayer = container.querySelector('[data-layer="active"]')
    assert(activeLayer.style.backdropFilter === 'none' && activeLayer.style.mixBlendMode === 'normal' &&
      visible('active').every(e => e.style.backgroundImage.includes('repeating-linear-gradient')),
      'Patterned Lines use black-and-white segments independently of the saved fill colour mode')
    assert(![...container.querySelectorAll('[data-outline="active"]')].some(e => e.style.display !== 'none'),
      'Patterned Lines do not retain coloured-line contrast outlines')
    Object.assign(renderer.options.selected, { style: 'patterned', opacity: 0.35, patternSpacing: 12 })
    renderer.update()
    assert(activeLayer.style.backgroundImage.includes('repeating-conic-gradient') && activeLayer.style.opacity === '0.35' &&
      activeLayer.style.backdropFilter === 'none' && activeLayer.style.mixBlendMode === 'normal',
      'Checkered highlights use adjustable-opacity black-and-white squares')
    assert((activeLayer.style.clipPath.match(/Z/g) || []).length === 2 &&
      visible('active').every(e => e.style.backgroundColor === 'transparent' && e.style.backgroundImage === 'none'),
      'One clipped checker covers the row/column union without darker crossings')
    const firstCheckerSize = activeLayer.style.backgroundSize
    renderer.options.selected.patternSpacing = 24
    renderer.update()
    assert(activeLayer.style.backgroundSize !== firstCheckerSize, 'Live size edits resize the checks without new guide layers')
    renderer.options.selected.opacity = 0
    renderer.update()
    assert(activeLayer.style.display === 'none' && visible('active').length === 0, 'Zero opacity removes all checks')
    Object.assign(renderer.options.selected, { style: 'highlight', colorMode: 'custom', opacity: 0.2 })
    renderer.update()
    assert(activeLayer.style.backgroundImage === 'none' && activeLayer.style.clipPath === 'none' &&
      visible('active').every(e => e.style.backgroundImage === 'none'), 'Plain highlights clear every pattern style on reused layers')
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

    const beforeBalanceOutlines = structuredClone(renderer.options)
    const selectionBeforeBalanceOutlines = locator.getHighlightRectList
    const balanceRatio = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio')
    const rim = source => [...container.querySelectorAll(`[data-outline="${source}"]`)]
      .filter(element => element.style.display !== 'none')
    const rectOf = element => ({ x: parseFloat(element.style.left), y: parseFloat(element.style.top),
      width: parseFloat(element.style.width), height: parseFloat(element.style.height) })
    const overlaps = (a, b) => Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) &&
      Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y)
    const clearCores = source => rim(source).every(edge => visible(source).every(core => !overlaps(rectOf(edge), rectOf(core))))
    const balanceProfile = { ...beforeBalanceOutlines.selected, mode: 'crosshair', style: 'lines',
      colorMode: 'balance', contrastOutline: true, opacity: 0.35, thickness: 1, rowPosition: 'above', columnPosition: 'left' }
    try {
      clip = { x: 0, y: 0, width: 600, height: 300 }
      for (const [guide, source, otherGuide] of [['selected', 'active', 'hovered'], ['hovered', 'hover', 'selected']]) {
        renderer.options[otherGuide].mode = 'none'
        renderer.options[guide] = { ...balanceProfile }
        for (const mode of ['row', 'column', 'crosshair']) {
          for (const rowPosition of CrosshairSettings.rowPositions) {
            for (const columnPosition of CrosshairSettings.columnPositions) {
              Object.assign(renderer.options[guide], { mode, rowPosition, columnPosition })
              renderer.update()
              const edgeLayer = container.querySelector(`[data-layer="${source}-border"]`)
              const coreLayer = container.querySelector(`[data-layer="${source}"]`)
              const label = `${guide} Balance ${mode}/${rowPosition}/${columnPosition}`
              assert(rim(source).some(edge => edge.style.backgroundColor === 'rgb(0, 0, 0)') &&
                rim(source).some(edge => edge.style.backgroundColor === 'rgb(255, 255, 255)'), `${label} draws both rim colours`)
              assert(clearCores(source), `${label} never paints an opaque edge over a filtered core`)
              assert(edgeLayer.style.opacity === '1' && edgeLayer.style.backdropFilter === 'none' &&
                edgeLayer.style.mixBlendMode === 'normal' && coreLayer.style.mixBlendMode === 'plus-lighter' && coreLayer.style.backdropFilter === 'none' &&
                coreLayer.nextElementSibling === edgeLayer, `${label} keeps the rim separate from the filter`)
              assert(rim(source).every(edge => {
                const rect = rectOf(edge)
                return rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 600 && rect.y + rect.height <= 300
              }), `${label} stays inside the spreadsheet viewport`)
            }
          }
        }
      }
      renderer.options.hovered.mode = 'none'
      renderer.options.selected = { ...balanceProfile, mode: 'row' }
      renderer.update()
      const rimColour = (x, y) => rim('active').filter(edge => covers(edge, x, y)).at(-1)?.style.backgroundColor
      assert(rimColour(200, 38.5) === 'rgb(0, 0, 0)' && rimColour(200, 39.5) === 'rgb(255, 255, 255)' &&
        rimColour(200, 40.5) === undefined && rimColour(200, 41.5) === 'rgb(255, 255, 255)' &&
        rimColour(200, 42.5) === 'rgb(0, 0, 0)', 'Balance puts a white inner rim and black outer rim on both sides of the clear core')
      for (const strength of [0.01, 0.5, 1]) {
        renderer.options.selected.opacity = strength
        renderer.update()
        assert(rim('active').length > 0 && borderLayer.style.opacity === '1' && clearCores('active'),
          `Balance rims stay opaque without covering the core at ${strength * 100}% strength`)
      }
      for (const ratio of [0.2, 0.5, 1, 2]) {
        Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: ratio })
        renderer.update()
        assert(rim('active').filter(edge => edge.style.backgroundColor === 'rgb(255, 255, 255)').every(edge =>
          parseFloat(edge.style.height) * ratio >= 1 - 0.001) && clearCores('active'),
          `Balance rims retain a screen pixel at ${ratio} pixel ratio without hiding the line`)
      }
      if (balanceRatio) Object.defineProperty(window, 'devicePixelRatio', balanceRatio)
      else delete window.devicePixelRatio
      Object.assign(renderer.options.selected, { mode: 'crosshair', columnPosition: 'right', thickness: 3 })
      clip = { x: 120, y: 50, width: 60, height: 250 }
      renderer.update()
      assert(rim('active').length > 0 && rim('active').every(edge => {
        const rect = rectOf(edge)
        return edge.dataset.axis === 'column' && rect.x >= 120 && rect.x + rect.width <= 180
      }) && clearCores('active'), 'Balance outlines respect frozen-pane clipping and omit a fully clipped row')
      clip = { x: 178, y: 50, width: 2, height: 250 }
      renderer.update()
      assert(rim('active').length === 0 && visible('active').length === 1,
        'Clipping both outer rims does not paint a replacement rim over a partially visible core')

      clip = { x: 0, y: 0, width: 600, height: 300 }
      locator.getHighlightRectList = () => [
        { x: 100, y: 40, width: 80, height: 20, clip },
        { x: 140, y: 55, width: 60, height: 40, clip },
        { x: 100, y: 40, width: 80, height: 20, clip },
      ]
      renderer.options.selected = { ...balanceProfile, rowPosition: 'both', columnPosition: 'both' }
      renderer.options.hovered = { ...balanceProfile }
      renderer.update()
      assert(clearCores('active') && clearCores('hover'),
        'Multiple and repeated selections leave every filtered core clear in both guide sources')
      assert(container.querySelector('[data-layer="active"]').nextElementSibling === borderLayer &&
        borderLayer.nextElementSibling === (stages('hover')[0] ?? hoverLayer), 'Balance selected outlines stay below the Hovered guide')
      renderer.options.hovered.mode = 'none'
      for (const patch of [
        { contrastOutline: false }, { opacity: 0 }, { mode: 'none' }, { style: 'highlight' },
        { style: 'patterned-lines' }, { colorMode: 'custom' }, { colorMode: 'balanced' }, { style: 'bordered' },
      ]) {
        renderer.options.selected = { ...balanceProfile, ...patch }
        renderer.update()
        assert(![...borderLayer.querySelectorAll('[data-outline="active"]')].some(edge => edge.style.display !== 'none'),
          `Changing ${JSON.stringify(patch)} removes the separate Balance rim`)
      }
    } finally {
      if (balanceRatio) Object.defineProperty(window, 'devicePixelRatio', balanceRatio)
      else delete window.devicePixelRatio
      renderer.options = beforeBalanceOutlines
      locator.getHighlightRectList = selectionBeforeBalanceOutlines
      clip = { x: 120, y: 50, width: 60, height: 250 }
      renderer.update()
    }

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
        renderer.options.selected.style = 'patterned-borders'
        renderer.options.selected.patternSpacing = 12
        renderer.update()
        assert(borders().every(e => parseFloat(e.style.backgroundSize) * ratio >= 12 - 0.001),
          'Border segments keep readable spacing at reduced screen pixel ratios')
        renderer.options.selected.style = 'patterned'
        renderer.update()
        assert(parseFloat(activeLayer.style.backgroundSize) / 2 * ratio >= 6 - 0.001,
          'Checker squares retain their readable screen size at reduced zoom')
        renderer.options.selected.style = 'lines'
      }
    } finally {
      if (originalRatio) Object.defineProperty(window, 'devicePixelRatio', originalRatio)
      else delete window.devicePixelRatio
    }

    const layer = name => container.querySelector(`[data-layer="${name}"]`)
    const hits = (name, x, y) => {
      const target = layer(name)
      if (!target) return false
      target.style.pointerEvents = 'auto'
      const hit = document.elementsFromPoint(40 + x, 60 + y).includes(target)
      target.style.pointerEvents = 'none'
      return hit
    }
    const selection = { x: 100, y: 40, width: 80, height: 20 }
    locator.getHighlightRectList = () => [selection]
    Object.assign(renderer.options.selected, {
      mode: 'crosshair', style: 'highlight', colorMode: 'custom', opacity: 0.8, areaStrength: 0,
    })
    for (const mode of ['row', 'column', 'crosshair']) {
      renderer.options.selected.mode = mode
      renderer.update()
      assert(!hits('active', 120, 55) && !hits('active-center', 120, 55) &&
        hits('active', 70, 55) === (mode !== 'column') && hits('active', 120, 80) === (mode !== 'row'),
        `0% leaves the selected range clear in ${mode} mode while keeping its arms`)
    }
    Object.assign(renderer.options.selected, { areaStrength: 0.25, style: 'patterned' })
    renderer.update()
    assert(!hits('active', 120, 55) && hits('active-center', 120, 55) && !hits('active-center', 70, 55) &&
      layer('active').style.opacity === '0.8' && layer('active-center').style.opacity === '0.2' &&
      layer('active').style.backgroundImage === layer('active-center').style.backgroundImage &&
      layer('active').style.backgroundPosition === layer('active-center').style.backgroundPosition,
      'The selected area uses 25% of outside opacity on a shared checker grid')
    Object.assign(renderer.options.selected, { style: 'bordered', colorMode: 'balance' })
    Object.assign(renderer.options.hovered, { style: 'highlight', mode: 'crosshair', colorMode: 'balance', opacity: 0.5 })
    renderer.update()
    assert(stages('active-center').every(stage => stage.style.clipPath === layer('active-center').style.clipPath &&
      stage.style.backdropFilter === 'none') &&
      layer('active-center-border').style.opacity === '0.25' &&
      layer('active-center-border').nextElementSibling === stages('hover')[0],
      'All Balance operations share the center clip and its borders stay below Hovered')
    Object.assign(renderer.options.selected, { areaStrength: 1 })
    renderer.update()
    assert(hits('active', 120, 55) && !hits('active-center', 120, 55) &&
      stages('active-center').every(stage => stage.style.display === 'none') &&
      layer('active-center-border').style.display === 'none',
      '100% restores the original highlight union and hides the separate center layers')
    Object.assign(renderer.options.selected, { style: 'highlight', colorMode: 'balanced', areaStrength: 0 })
    renderer.options.hovered.mode = 'none'
    locator.getHighlightRectList = () => [
      { ...selection, clip: { x: 120, y: 50, width: 480, height: 250 } },
      { x: 240, y: 90, width: 140, height: 45 },
      { x: 240, y: 90, width: 140, height: 45 },
    ]
    renderer.update()
    assert(!hits('active', 150, 55) && !hits('active', 260, 100) &&
      hits('active', 110, 55) && hits('active', 150, 100) && hits('active', 260, 55),
      'Multiple clipped selections clear only actual selected cells, including duplicate rectangles')
    locator.getHighlightRectList = () => [{ ...selection, y: -40 }, { ...selection, x: -100 }]
    renderer.update()
    assert(hits('active', 150, 100) && hits('active', 260, 55),
      'A reduced center preserves the visible axis when its selection scrolls offscreen')
    locator.getHighlightRectList = () => [selection]
    renderer.options.selected.style = 'lines'
    renderer.options.selected.rowPosition = 'above'
    renderer.update()
    assert(layer('active').style.clipPath === 'none' && hits('active', 120, 40),
      'Selected lines retain their full extent when the fill center is set to 0%')

    Object.assign(renderer.options.selected, { mode: 'column', style: 'highlight', areaStrength: 0.25 })
    Object.assign(renderer.options.hovered, {
      style: 'highlight', colorMode: 'custom', opacity: 0.8, areaStrength: 0,
    })
    for (const mode of ['row', 'column', 'crosshair']) {
      renderer.options.hovered.mode = mode
      renderer.update()
      assert(!hits('hover', 280, 100) && !hits('hover-center', 280, 100) &&
        hits('hover', 220, 100) === (mode !== 'column') && hits('hover', 280, 150) === (mode !== 'row'),
        `0% leaves the hovered cell clear in ${mode} mode while keeping its arms`)
    }
    renderer.options.hovered.areaStrength = 0.5
    renderer.update()
    assert(hits('hover-center', 280, 100) && !hits('hover-center', 220, 100) &&
      layer('hover-center').style.opacity === '0.4' && layer('active-center').style.opacity === '0.2',
      'The Hovered center uses its own strength independently of the Selected center')
    renderer.hoverLocator.getHighlightRectList = () => [
      { x: 0, y: 90, width: 0, height: 45, clip: { x: 0, y: 95, width: 600, height: 205 } },
      { x: 260, y: 0, width: 140, height: 0, clip: { x: 270, y: 0, width: 330, height: 300 } },
    ]
    renderer.update()
    assert(hits('hover-center', 280, 100) && !hits('hover-center', 265, 100) &&
      !hits('hover-center', 280, 92) && hits('hover', 265, 100) && hits('hover', 280, 92),
      'A hovered cell resolved from separate row and column tiles uses both pane clips')
    renderer.options.hovered.mode = 'row'
    const lastHover = renderer.lastHoverPoint
    renderer.hoverPoint = { x: 350, y: 170 }
    renderer.hoverLocator.getHighlightRectList = () => [{ x: 260, y: 0, width: 140, height: 0 }]
    renderer.update()
    assert(!hits('hover', 265, 100) && !hits('hover-center', 280, 100) && renderer.lastHoverPoint === lastHover,
      'Geometry for only the disabled axis leaves the last visible hover preview point intact')
    renderer.hoverPoint = null
    renderer.update()
    assert(!hits('hover-center', 280, 100) && hits('active-center', 120, 55),
      'Moving outside the grid removes the Hovered center and preserves Selected')
  } finally { root.remove(); container.remove() }
}
