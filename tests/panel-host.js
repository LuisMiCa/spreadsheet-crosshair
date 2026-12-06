;(async () => {
  let assertions = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message); assertions++ }
  const tick = () => new Promise(resolve => setTimeout(resolve, 20))
  const until = async predicate => {
    for (let count = 0; count < 250; count++) { if (predicate()) return; await tick() }
    throw new Error('Timed out waiting for the panel host')
  }
  try {
    const previews = []
    const originalWidth = document.documentElement.scrollWidth
    const panel = window.testPanel = new FloatingPanel({
      url: new URL('panel-host-frame.html', location.href).href,
      identify: async () => ({ tabId: 10, frameId: 7 }),
      preview: active => previews.push(active),
    })
    assert(!panel.isOpen && !document.getElementById('spreadsheet-crosshair-panel'), 'The panel is created only when requested')
    await panel.toggle()
    await until(() => panel.frame.contentDocument?.getElementById('close'))
    assert(panel.isOpen && !panel.host.hidden, 'The toolbar opens the floating panel')
    assert(panel.frame.src.endsWith('#tabId=10&frameId=7'), 'The iframe belongs to the correct browser tab and workbook frame')
    assert(document.documentElement.scrollWidth === originalWidth, 'Opening the panel does not resize or overflow the sheet')
    assert(document.elementFromPoint(10, 10) === document.getElementById('cell'), 'The rest of the sheet remains clickable')
    const inside = panel.frame.contentWindow
    let pageKeys = 0
    document.addEventListener('keydown', () => pageKeys++)
    inside.document.getElementById('field').dispatchEvent(new inside.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    assert(pageKeys === 0, 'Settings keyboard events do not reach the spreadsheet')
    window.postMessage({ type: 'spreadsheet-crosshair:panel', action: 'close' }, '*')
    await tick()
    assert(panel.isOpen, 'Page messages cannot close or move the extension panel')
    await until(() => !panel.handle.hidden)
    const handleWidth = panel.handle.style.width
    inside.send('header-bounds', { x: 0, y: 0, width: Infinity, height: 20 })
    await tick()
    assert(panel.handle.style.width === handleWidth && !panel.drag, 'Malformed header bounds are ignored')
    const initial = panel.frame.getBoundingClientRect()
    panel.handle.dispatchEvent(new PointerEvent('pointerdown', {
      clientX: initial.left + 20, clientY: initial.top + 20, button: 0, buttons: 1,
    }))
    await until(() => !!panel.drag)
    inside.document.getElementById('field').focus()
    window.dispatchEvent(new Event('blur'))
    await tick()
    assert(panel.drag !== null, 'Focusing the panel iframe does not cancel a drag')
    panel.shield.dispatchEvent(new PointerEvent('pointermove', {
      clientX: initial.left + 20 - 120, clientY: initial.top + 20 + 30, buttons: 1,
    }))
    const moved = panel.frame.getBoundingClientRect()
    assert(Math.abs(moved.left - (initial.left - 120)) < 0.1 && Math.abs(moved.top - (initial.top + 30)) < 0.1,
      'Dragging moves the panel by the pointer delta')
    panel.shield.dispatchEvent(new PointerEvent('pointermove', { clientX: -100000, clientY: -100000, buttons: 1 }))
    const clamped = panel.frame.getBoundingClientRect()
    assert(clamped.left >= 8 && clamped.top >= 8, 'Dragging keeps the panel within the page')
    panel.shield.dispatchEvent(new PointerEvent('pointerup'))
    assert(!panel.drag && panel.shield.hidden, 'Releasing the pointer restores normal sheet interaction')
    const rightEdge = panel.frame.getBoundingClientRect().right
    inside.document.getElementById('collapse').click()
    await until(() => panel.isCollapsed)
    assert(panel.frame.getBoundingClientRect().width <= 200 && panel.frame.getBoundingClientRect().height <= 46,
      'Collapse produces a small floating control')
    assert(Math.abs(panel.frame.getBoundingClientRect().right - rightEdge) < 0.1, 'Collapse preserves the panel anchor')
    inside.document.getElementById('expand').click()
    await until(() => !panel.isCollapsed)
    assert(Math.abs(panel.frame.getBoundingClientRect().width - initial.width) < 0.1, 'Expand restores the settings width')
    panel.setAvailable(false)
    assert(panel.host.hidden && !previews.at(-1), 'Removing the workbook hides the panel and ends hover preview')
    panel.setAvailable(true)
    assert(!panel.host.hidden && panel.isOpen, 'The panel returns with its workbook')
    inside.document.getElementById('close').click()
    await until(() => !panel.isOpen)
    assert(panel.host.hidden && !previews.at(-1), 'Close hides the panel and ends preview')
    await panel.toggle()
    assert(panel.isOpen && !panel.isCollapsed && document.querySelectorAll('#spreadsheet-crosshair-panel').length === 1,
      'Reopening reuses one iframe and opens the full settings view')
    await panel.toggle()
    assert(!panel.isOpen, 'The toolbar also closes an open panel')
    await panel.toggle()
    document.getElementById('results').textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
