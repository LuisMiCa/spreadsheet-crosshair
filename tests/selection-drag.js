async function runSelectionDragTests() {
  const saved = structuredClone(settings[CrosshairSettings.key])
  const width = selected.style.width, height = selected.style.height
  const showing = source => app.layers.get(source)?.element.style.display !== 'none'
  const start = () => pointer(150, 150, 'pointerdown', { buttons: 1 })
  const drag = () => pointer(240, 210, 'pointermove', { buttons: 1 })
  try {
    updateTestSettings(state => {
      state.books = {}; state.tabs = {}
      Object.assign(state.global.selected, { mode: 'crosshair', style: 'bordered', colorMode: 'custom', hideWhileDragging: true })
      Object.assign(state.global.hovered, { mode: 'crosshair', style: 'lines', colorMode: 'custom' })
    })
    pointer(320, 170)
    await flush()
    assert(showing('active') && showing('active-border') && showing('hover'), 'The fixture starts with both guides and Selected borders visible')

    start()
    pointer(151, 151, 'pointermove', { buttons: 1 })
    await flush()
    assert(showing('active') && !showing('hover'), 'A click or tiny pointer movement preserves Selected guides and hides Hovered guides')
    pointer(151, 151, 'pointerup')
    await flush()
    assert(showing('active') && !app.selectionDragging, 'A normal click does not start range-drag suppression')

    start()
    selected.style.width = '200px'; selected.style.height = '80px'
    drag()
    await flush()
    assert(!showing('active') && !showing('active-border') && !showing('hover'), 'Dragging clears the Selected fill and its opaque borders, along with Hovered guides')
    selected.style.width = '300px'; selected.style.height = '100px'
    sheet.dispatchEvent(new Event('scroll'))
    await flush()
    assert(!showing('active') && app.selectionDragging, 'Range growth and autoscroll do not bring Selected guides back during the drag')
    pointer(15, 15, 'pointerup')
    await flush()
    expectHighlights([[40, 100]], [[100, 300]])
    assert(showing('active') && showing('active-border') && !app.selectionDragging, 'Release outside the grid restores guides for the completed range')

    selected.style.width = width; selected.style.height = height
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', shiftKey: true }))
    await flush()
    activeOnly()
    assert(showing('active'), 'Keyboard selection remains immediate')

    updateTestSettings(state => { state.global.selected.style = 'patterned' })
    start(); drag()
    await flush()
    assert(!showing('active'), 'Checkered highlights also disappear during selection drags')
    pointer(240, 210, 'pointercancel')
    await flush()
    assert(showing('active') && !showing('hover') && !app.selectionDragging, 'Pointer cancellation restores Selected guides and clears Hovered guides')

    updateTestSettings(state => { state.global.selected.style = 'highlight'; state.global.selected.hideWhileDragging = false })
    pointer(320, 170)
    await flush()
    start(); drag()
    await flush()
    assert(showing('active') && !showing('hover'), 'Turning the Selected setting off keeps live highlights without enabling Hovered guides during a drag')
    const context = SheetContext.read(locator)
    for (const type of ['hover:preview', 'guides:shortcut']) {
      runtimeListeners.forEach(listener => listener({ type, active: true, context }, {}, () => {}))
      await flush()
      assert(!showing('hover'), `${type} cannot override Hovered suppression while a button is held`)
    }
    pointer(240, 210, 'pointerup')

    updateTestSettings(state => { state.global.selected.hideWhileDragging = true })
    for (const [buttons, button] of [[2, 2], [4, 1]]) {
      pointer(150, 150, 'pointerdown', { buttons, button })
      pointer(240, 210, 'pointermove', { buttons, button })
      await flush()
      assert(showing('active') && !showing('hover'), 'Secondary and middle buttons always hide Hovered guides without starting range suppression')
      pointer(240, 210, 'pointerup')
    }

    start(); drag()
    pointer(240, 210, 'pointermove', { buttons: 3 })
    pointer(240, 210, 'pointermove', { buttons: 2 })
    await flush()
    assert(showing('active') && !showing('hover'), 'Releasing the selection button restores Selected guides while another held button still suppresses Hovered guides')
    pointer(240, 210, 'pointerup')

    start(); drag()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flush()
    assert(showing('active') && !showing('hover'), 'Escape cancels drag suppression without showing Hovered guides while the button remains down')
    pointer(240, 210, 'pointerup')

    start(); drag()
    runtimeListeners.forEach(listener => listener({ type: 'hover:preview', active: true, context }, {}, () => {}))
    window.dispatchEvent(new Event('blur'))
    await flush()
    assert(showing('active') && !showing('hover'), 'Losing window focus cannot leave Selected guides stuck hidden')
    pointer(320, 170)
    await flush()
    assert(showing('hover'), 'Hover tracking resumes after returning with no button held')

    start(); drag()
    window.dispatchEvent(new PointerEvent('pointerout', { relatedTarget: null, buttons: 1, pointerType: 'mouse' }))
    pointer(320, 170, 'pointermove', { buttons: 0 })
    await flush()
    assert(showing('active') && showing('hover') && !app.selectionDragging, 'Returning after a release outside the document recovers from a missed pointerup')

    for (const [x, y] of [[15, 15], [45, 150], [150, 65]]) {
      pointer(x, y, 'pointerdown', { buttons: 1 })
      drag()
      await flush()
      assert(showing('active') && !app.selectionDragging, 'Drags starting outside the grid or over headers do not hide Selected guides')
      pointer(240, 210, 'pointerup')
    }
    const control = document.createElement('button')
    Object.assign(control.style, { position: 'absolute', left: '300px', top: '170px', width: '80px', height: '30px' })
    control.textContent = 'Grid control'
    sheet.appendChild(control)
    pointer(370, 245, 'pointerdown', { buttons: 1 })
    drag()
    await flush()
    assert(showing('active') && !app.selectionDragging, 'Dragging a control over the sheet does not trigger range suppression')
    pointer(240, 210, 'pointerup')
    control.remove()

    // Excel's mouse handlers and capture targets must obey the same setting as
    // pointer events, including range paints that arrive after the input event.
    const mouse = (x, y, type, options = {}, target = document.elementFromPoint(x, y)) =>
      (target ?? document.body).dispatchEvent(new MouseEvent(type, {
        bubbles: true, clientX: x, clientY: y, ...options,
      }))
    for (const hideWhileDragging of [true, false]) {
      updateTestSettings(state => { state.global.selected.hideWhileDragging = hideWhileDragging })
      selected.style.width = width; selected.style.height = height
      mouse(150, 150, 'mousedown', { buttons: 1 })
      selected.style.width = '200px'; selected.style.height = '80px'
      mouse(240, 210, 'mousemove', { buttons: 1 })
      await flush()
      assert(app.selectionDragging && showing('active') === !hideWhileDragging && !showing('hover'),
        'Mouse-only Excel drags respect the Selected setting and always suppress Hovered guides')
      selected.style.width = '300px'; selected.style.height = '100px'
      await Promise.resolve()
      if (hideWhileDragging) assert(!showing('active'), 'A delayed Excel range paint stays hidden during a drag')
      else expectHighlights([[40, 100]], [[100, 300]])
      mouse(15, 15, 'mouseup')
      await flush()
      expectHighlights([[40, 100]], [[100, 300]])
      assert(!app.selectionDragging, 'Mouse release outside the Excel grid restores the completed selection')
    }
    updateTestSettings(state => { state.global.selected.hideWhileDragging = true })
    mouse(150, 150, 'mousedown', { buttons: 1 }, document.body)
    mouse(240, 210, 'mousemove', { buttons: 1 }, document.body)
    await flush()
    assert(app.selectionDragging && !showing('active'), 'Captured mouse events use the grid under their coordinates, not the capture target')
    mouse(15, 15, 'mouseup', {}, document.body)
    await flush()

    for (const hideWhileDragging of [true, false]) {
      updateTestSettings(state => { state.global.selected.hideWhileDragging = hideWhileDragging })
      selected.style.width = width; selected.style.height = height
      pointer(150, 150, 'pointerdown', { buttons: 1, pointerId: 7 })
      mouse(150, 150, 'mousedown', { buttons: 1 })
      await flush()
      assert(showing('active') && !app.selectionDragging, 'Mixed pointer/mouse events preserve an ordinary Excel click')
      mouse(240, 210, 'mousemove', { buttons: 1 }, document.body)
      selected.style.width = '200px'; selected.style.height = '80px'
      await flush()
      assert(app.selectionDragging && showing('active') === !hideWhileDragging,
        'An Excel press followed by captured mouse moves respects either toggle value')
      if (!hideWhileDragging) expectHighlights([[40, 80]], [[100, 200]])
      pointer(270, 230, 'pointermove', { buttons: 1, pointerId: 7 })
      selected.style.width = '250px'; selected.style.height = '90px'
      await flush()
      if (!hideWhileDragging) expectHighlights([[40, 90]], [[100, 250]])
      else assert(!showing('active'), 'Returning to pointer events cannot reveal guides during an Excel drag')
      pointer(15, 15, 'pointerup', { pointerId: 7 })
      mouse(15, 15, 'mouseup')
      await flush()
      expectHighlights([[40, 90]], [[100, 250]])
    }
    updateTestSettings(state => { state.global.selected.hideWhileDragging = true })
    sheet.classList.add('native-scrollbar-layout')
    try {
      start(); drag()
      await flush()
      assert(app.selectionDragging && !showing('active'), 'A scrollbar layout class does not exclude the grid from selection tracking')
      pointer(240, 210, 'pointerup')
    } finally { sheet.classList.remove('native-scrollbar-layout') }
    const scrollbar = document.createElement('div')
    scrollbar.className = 'scrollbar-thumb'
    Object.assign(scrollbar.style, { position: 'absolute', left: '300px', top: '170px', width: '20px', height: '30px' })
    sheet.appendChild(scrollbar)
    try {
      mouse(350, 245, 'mousedown', { buttons: 1 })
      mouse(240, 210, 'mousemove', { buttons: 1 })
      await flush()
      assert(!app.selectionDragging && showing('active'), 'Dragging a custom Excel scrollbar does not hide Selected guides')
      mouse(240, 210, 'mouseup')
    } finally { scrollbar.remove() }
  } finally {
    selected.style.width = width; selected.style.height = height
    pointer(15, 15, 'pointerup')
    chrome.storage.local.set({ [CrosshairSettings.key]: saved })
    await flush()
  }
}
