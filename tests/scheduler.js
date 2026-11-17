async function runSchedulerTests() {
  const root = document.createElement('div')
  const selection = document.createElement('div')
  const cursor = document.createElement('div')
  root.append(selection, cursor)
  document.body.appendChild(root)
  const state = {
    locator: { getSheetContainer: () => root },
    geometryDependencies: new Set([selection]),
    isHoverEnabled: false,
    hoverPoint: null,
    updates: 0,
    top: '',
    update() {
      this.updates++
      this.top = selection.style.top
    },
  }
  const google = new HighlightScheduler(state, true)
  google.request()
  google.request()
  await flush()
  assert(state.updates === 1, 'Requests coalesce into one frame')

  // Reproduce the actual ordering: scroll fires, then Sheets moves the
  // selection in a later RAF. It must be corrected before another RAF.
  google.scroll()
  window.requestAnimationFrame(() => { selection.style.top = '40px' })
  await flush()
  assert(state.top === '40px', 'Late Sheets paints update the same frame')
  for (const top of ['20px', '70px', '-30px', '5px']) {
    selection.style.top = top
    await Promise.resolve()
    assert(state.top === top, 'Dragging up/down follows selection mutations')
  }
  const beforeCursor = state.updates
  cursor.style.opacity = '0.5'
  await Promise.resolve()
  assert(state.updates === beforeCursor, 'Unrelated cursor paints are ignored')

  frameCallbacks.splice(0).forEach((callback) => callback(performance.now() + 200))
  assert(frameCallbacks.length === 0, 'Scrolling settles without an idle loop')
  google.request()
  google.stop()
  const stopped = state.updates
  await flush()
  selection.style.top = '90px'
  await Promise.resolve()
  assert(state.updates === stopped, 'Stopped work cannot restart itself')

  const excel = new HighlightScheduler(state, false)
  excel.scroll()
  await flush()
  const excelUpdates = state.updates
  selection.style.top = '100px'
  await Promise.resolve()
  assert(state.updates === excelUpdates, 'Excel retains its event-based updates')
  assert(frameCallbacks.length === 0, 'Excel scrolling does not poll')
  excel.stop()
  root.remove()

  // The same render uses one layout snapshot. The next render reads anew.
  const originalRect = selected.getBoundingClientRect.bind(selected)
  let reads = 0
  selected.getBoundingClientRect = () => { reads++; return originalRect() }
  SheetGeometry.measure(() => {
    SheetGeometry.rect(selected)
    SheetGeometry.rect(selected)
    SheetGeometry.rect(selected)
  })
  assert(reads === 1, 'Layout reads are shared within one render')
  SheetGeometry.measure(() => SheetGeometry.rect(selected))
  assert(reads === 2, 'Layout snapshots do not persist across renders')
  delete selected.getBoundingClientRect

  const originalBand = app.hoverLocator._getCanvasBand
  const axes = []
  app.hoverLocator._getCanvasBand = function (source, point, axis, header) {
    axes.push(axis)
    return originalBand.call(this, source, point, axis, header)
  }
  app.isHoverEnabled = true
  app.hoverPoint = { x: 100, y: 230 }
  app.isRowEnabled = true
  app.isColEnabled = false
  app.update()
  assert(axes.join(',') === 'y', 'Row-only hover skips column pixel reads')
  axes.length = 0
  app.isRowEnabled = false
  app.isColEnabled = true
  app.update()
  assert(axes.join(',') === 'x', 'Column-only hover skips row pixel reads')
  axes.length = 0
  app.isColEnabled = false
  app.update()
  assert(axes.length === 0, 'Disabled highlights do not read canvas pixels')
  app.hoverLocator._getCanvasBand = originalBand

  let mutations = 0
  const observer = new MutationObserver((records) => { mutations += records.length })
  observer.observe(appContainer, { subtree: true, attributes: true })
  app.update()
  await Promise.resolve()
  assert(mutations === 0, 'Unchanged overlays do not rewrite DOM styles')
  observer.disconnect()
}
