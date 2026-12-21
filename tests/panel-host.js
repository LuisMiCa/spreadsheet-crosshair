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
    await until(() => inside.panelStates.at(-1)?.visible === true)
    assert(inside.panelStates.at(-1).open === true, 'The frame receives the explicit open state')
    const statePort = panel.statePort
    inside.send('ready')
    await tick()
    assert(panel.statePort === statePort, 'A ready message without a state channel cannot replace the current connection')
    inside.send('labels', { panelTitle: 'Definições', move: 'Mover definições', resize: 'Ajustar altura' })
    await tick()
    assert(panel.frame.title === 'Definições' && panel.handle.title === 'Mover definições' && panel.resizeHandle.title === 'Ajustar altura',
      'The extension frame can translate the host accessibility label and drag tooltips')
    inside.send('labels', { panelTitle: 'Invalid', move: 123, resize: 'Invalid' })
    await tick()
    assert(panel.frame.title === 'Definições', 'Invalid host-label messages cannot partially overwrite labels')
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
    inside.send('content-height', { height: 280 })
    await until(() => panel.panel.getBoundingClientRect().height === Math.min(292, innerHeight - 16))
    assert(panel.frame.getBoundingClientRect().height >= Math.min(280, innerHeight - 28),
      'Initial auto-fit includes the controls and panel chrome')
    inside.send('content-height', { height: 420 })
    await until(() => panel.panel.getBoundingClientRect().height === Math.min(432, innerHeight - 16))
    assert(panel.panel.getBoundingClientRect().height === Math.min(432, innerHeight - 16),
      'Revealing more controls continues to fit the panel')
    inside.send('content-height', { height: Infinity })
    await tick()
    assert(panel.panel.getBoundingClientRect().height === Math.min(432, innerHeight - 16),
      'Invalid content measurements cannot resize the panel')
    const beforeResize = panel.panel.getBoundingClientRect()
    const resizeY = beforeResize.bottom - 5
    panel.resizeHandle.dispatchEvent(new PointerEvent('pointerdown', {
      clientX: beforeResize.left + 40, clientY: resizeY, button: 0, buttons: 1,
    }))
    assert(panel.drag?.type === 'resize' && !panel.shield.hidden, 'The bottom edge starts a resize without entering the iframe')
    panel.shield.dispatchEvent(new PointerEvent('pointermove', { clientY: resizeY + 100, buttons: 1 }))
    const taller = panel.panel.getBoundingClientRect()
    assert(Math.abs(taller.height - Math.min(beforeResize.height + 100, innerHeight - beforeResize.top - 8)) < 0.1,
      'Dragging down increases the panel height')
    assert(taller.width === beforeResize.width && taller.top === beforeResize.top,
      'Vertical resizing preserves the panel width and top edge')
    panel.shield.dispatchEvent(new PointerEvent('pointermove', { clientY: -100000, buttons: 1 }))
    assert(panel.panel.getBoundingClientRect().height === Math.min(240, innerHeight - beforeResize.top - 8),
      'Shrinking keeps a usable minimum height')
    panel.shield.dispatchEvent(new PointerEvent('pointermove', { clientY: 100000, buttons: 1 }))
    assert(panel.panel.getBoundingClientRect().bottom <= innerHeight - 8,
      'Growing stops at the viewport edge')
    panel.shield.dispatchEvent(new PointerEvent('pointerup'))
    const savedHeight = panel.panel.getBoundingClientRect().height
    assert(!panel.drag && panel.shield.hidden, 'Finishing a resize restores normal sheet interaction')
    inside.send('content-height', { height: 280 })
    await tick()
    assert(panel.panel.getBoundingClientRect().height === savedHeight, 'Manual resizing stops automatic height changes')
    panel.setAvailable(false)
    assert(panel.host.hidden && !previews.at(-1), 'Removing the workbook hides the panel and ends hover preview')
    await tick()
    assert(inside.panelStates.at(-1).open === true && !inside.panelStates.at(-1).visible,
      'Temporary workbook unavailability hides the panel without closing it')
    panel.setAvailable(true)
    assert(!panel.host.hidden && panel.isOpen, 'The panel returns with its workbook')
    inside.document.getElementById('close').click()
    await until(() => !panel.isOpen)
    assert(panel.host.hidden && !previews.at(-1), 'Close hides the panel and ends preview')
    await until(() => inside.panelStates.at(-1)?.open === false)
    assert(!inside.panelStates.at(-1).visible, 'The close button notifies the frame that the panel is closed')
    await panel.toggle()
    assert(panel.isOpen && panel.panel.getBoundingClientRect().height === savedHeight && document.querySelectorAll('#spreadsheet-crosshair-panel').length === 1,
      'Reopening reuses one iframe and opens the full settings view')
    await panel.toggle()
    assert(!panel.isOpen, 'The toolbar also closes an open panel')
    await until(() => inside.panelStates.at(-1)?.open === false)
    assert(!inside.panelStates.at(-1).visible, 'Closing through the toolbar also notifies the frame')
    await panel.toggle()
    panel.destroy()
    assert(!document.getElementById('spreadsheet-crosshair-panel'), 'Destroying a panel removes its host')
    const remnants = document.createElement('div')
    remnants.hidden = true
    document.body.append(remnants)
    const oldHost = (tabId, frameId, path = 'panel-host-frame.html') => {
      const host = document.createElement('div')
      host.id = 'spreadsheet-crosshair-panel'
      const frame = document.createElement('iframe')
      frame.src = new URL(path, location.href).href + `#tabId=${tabId}&frameId=${frameId}`
      host.attachShadow({ mode: 'open' }).append(frame)
      remnants.append(host)
      return host
    }
    const stale = oldHost(10, 7), current = oldHost(10, 7)
    const otherFrame = oldHost(10, 8), otherTab = oldHost(11, 7), otherPage = oldHost(10, 7, 'panel-host-owner.html')
    const panelURL = new URL('panel-host-frame.html', location.href).href
    FloatingPanel.removePrevious(window, panelURL, { tabId: 10, frameId: 7 }, current)
    assert(!stale.isConnected && current.isConnected, 'Stale-panel cleanup retains the explicitly current host')
    assert(otherFrame.isConnected && otherTab.isConnected && otherPage.isConnected,
      'Cleanup requires matching extension page, browser tab and workbook frame identities')
    FloatingPanel.removePrevious(window, panelURL, { tabId: 10, frameId: NaN })
    assert(current.isConnected, 'An invalid owner identity cannot remove a panel')
    const replacement = new FloatingPanel({ url: panelURL, identify: async () => ({ tabId: 10, frameId: 7 }), preview() {} })
    await replacement.open()
    assert(!current.isConnected && replacement.host.isConnected,
      'Opening replacement settings retires an old matching host instead of stacking another window over it')
    replacement.destroy()
    remnants.remove()
    const toolbar = document.createElement('header')
    toolbar.textContent = 'Shared viewer toolbar'
    toolbar.style.cssText = 'position:fixed;inset:0 0 auto;height:70px;z-index:50;background:white'
    const ownerFrame = document.createElement('iframe')
    ownerFrame.style.cssText = 'position:fixed;inset:0;width:100%;height:240px;border:0;z-index:1'
    ownerFrame.src = 'panel-host-owner.html'
    document.body.append(ownerFrame, toolbar)
    await until(() => !!ownerFrame.contentWindow?.ownerPanel)
    const embeddedPanel = ownerFrame.contentWindow.ownerPanel
    await embeddedPanel.open()
    await until(() => embeddedPanel.statePort && !embeddedPanel.handle.hidden)
    assert(embeddedPanel.host.ownerDocument === document && !ownerFrame.contentDocument.getElementById('spreadsheet-crosshair-panel'),
      'An embedded workbook can host settings in the outer viewer document')
    assert(embeddedPanel.frame.src.endsWith('#tabId=10&frameId=7'), 'A promoted panel keeps the inner workbook frame identity')
    const promoted = embeddedPanel.frame.getBoundingClientRect()
    assert(promoted.top < 70 && document.elementFromPoint(promoted.left + 100, promoted.top + 10) === embeddedPanel.host,
      'Settings remain visible and clickable above the outer viewer toolbar')
    assert(promoted.height > 240 && promoted.bottom <= innerHeight - 8,
      'A promoted panel uses the outer viewport rather than the short workbook iframe')
    embeddedPanel.host.dispatchEvent(new PointerEvent('pointerenter'))
    assert(ownerFrame.contentWindow.panelPreviews.at(-1), 'Promoted settings still preview guides in their owning workbook')
    embeddedPanel.frame.contentDocument.getElementById('close').click()
    await until(() => !embeddedPanel.isOpen)
    assert(embeddedPanel.host.hidden, 'The close message reaches the panel owner across the viewer frame')
    await embeddedPanel.open()
    ownerFrame.contentWindow.dispatchEvent(new Event('pagehide'))
    assert(!document.getElementById('spreadsheet-crosshair-panel') && !ownerFrame.contentWindow.panelPreviews.at(-1),
      'Unloading an embedded workbook removes its promoted settings and preview')
    ownerFrame.remove()
    toolbar.remove()
    document.getElementById('results').textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  }
})()
