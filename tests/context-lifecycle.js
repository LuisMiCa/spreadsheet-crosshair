function installLifecycleMock(seed) {
  const event = () => ({ listeners: new Set(), addListener(fn) { this.listeners.add(fn) },
    removeListener(fn) { this.listeners.delete(fn) }, emit(...args) { for (const fn of [...this.listeners]) fn(...args) } })
  const h = window.lifecycleHarness = {
    connected: seed !== 'missing-at-start', idThrows: false, mode: seed === 'metadata-at-start' ? 'sync-invalid' : '',
    failType: seed === 'metadata-at-start' ? 'onlyoffice:document' : '', messages: [], reads: 0,
    readMode: '', heldReads: [], heldMessages: [], errors: [], measurements: 0, metadataChanges: 0,
    frames: new Map(), nextFrame: 0, tabKey: 'sheet-one',
  }
  window.requestAnimationFrame = fn => { const id = ++h.nextFrame; h.frames.set(id, fn); return id }
  window.cancelAnimationFrame = id => h.frames.delete(id)
  h.flush = () => { const frames = [...h.frames.values()]; h.frames.clear(); for (const fn of frames) fn(performance.now()) }
  window.addEventListener('error', event => { h.errors.push(event.message); event.preventDefault() })
  window.addEventListener('unhandledrejection', event => { h.errors.push(String(event.reason)); event.preventDefault() })
  document.addEventListener('spreadsheet-crosshair:onlyoffice-changed', () => h.metadataChanges++)
  h.invalid = () => new Error('Extension context invalidated.')
  h.api = {
    runtime: {
      get id() { if (h.idThrows) throw h.invalid(); return h.connected ? 'fixture-extension' : undefined },
      get lastError() { return h.lastError },
      getURL: () => new URL('panel-host-frame.html', document.baseURI).href,
      sendMessage(message) {
        h.messages.push(message)
        if (!h.failType || h.failType === message.type) {
          if (h.mode === 'sync-invalid') throw h.invalid()
          if (h.mode === 'async-invalid') return Promise.reject(h.invalid())
          if (h.mode === 'sync-transient') throw new Error('Could not establish connection. Receiving end does not exist.')
          if (h.mode === 'async-transient') return Promise.reject(new Error('Could not establish connection. Receiving end does not exist.'))
          if (h.mode === 'hold') return new Promise(resolve => h.heldMessages.push(resolve))
        }
        return Promise.resolve(message.type === 'frame:identify' ? { ok: true, tabId: 10, frameId: 0 }
          : message.type === 'onlyoffice:document' ? { bookKey: 'onlyoffice:fixture', bookName: 'Fixture' } : { ok: true })
      },
      onMessage: event(),
    },
    storage: {
      onChanged: event(),
      local: { get(_key, callback) {
        h.reads++
        if (h.readMode === 'sync-invalid') throw h.invalid()
        if (h.readMode === 'hold') { h.heldReads.push(callback); return }
        callback({ crosshairSettings: h.settings })
      } },
    },
  }
  Object.assign((window.chrome ??= {}), h.api)
  window.ExcelActiveCellLocator = class {
    getSheetContainer() { h.measurements++; return document.getElementById('sheet') }
    getHighlightRectList() { return [{ x: 100, y: 50, width: 80, height: 25 }] }
    getViewport() { return { x: 20, y: 20, width: 560, height: 220 } }
    getSheetContainerStyle() { return { left: '40px', top: '60px', width: '600px', height: '280px' } }
    getHoverRect() { return { x: 180, y: 100, width: 80, height: 25 } }
  }
  window.SheetContext = {
    createLocator: () => new ExcelActiveCellLocator(),
    read: locator => locator.getSheetContainer() && { bookKey: 'fixture', tabKey: h.tabKey },
    tabRoot: () => document.getElementById('tabs'),
  }
}

;(async () => {
  let assertions = 0
  const assert = (condition, message) => { if (!condition) throw new Error(message); assertions++ }
  const tick = () => new Promise(resolve => setTimeout(resolve, 20))
  const until = async predicate => {
    for (let count = 0; count < 250; count++) { if (predicate()) return; await tick() }
    throw new Error('Timed out waiting for the lifecycle fixture')
  }
  const frames = []
  const create = async (seed = '') => {
    const frame = document.createElement('iframe')
    const base = new URL('./', location.href).href
    const sources = ['Settings', 'content/ExtensionContext', 'content/SheetGeometry', 'content/HoverCellLocator',
      'content/RowHighlighterApp', 'content/HighlightScheduler', 'content/FloatingPanel', 'content/OnlyOfficeActiveCellLocator']
    frame.srcdoc = `<!doctype html><head><base href="${base}"><style>#sheet{position:absolute;left:40px;top:60px;width:600px;height:280px}</style></head>
      <body><div id="sheet"></div><div id="tabs"></div><script>(${installLifecycleMock})(${JSON.stringify(seed)})<\/script>
      ${sources.map(name => `<script src="../scripts/${name}.js"><\/script>`).join('')}
      <script>lifecycleHarness.settings=CrosshairSettings.defaults();if(${JSON.stringify(seed)}==='metadata-at-start')new OnlyOfficeActiveCellLocator();<\/script>
      <script src="../scripts/content/main.js"><\/script><script>lifecycleHarness.started=true;<\/script></body>`
    frame.style.cssText = 'width:700px;height:400px;border:0'
    document.body.append(frame); frames.push(frame)
    await until(() => frame.contentWindow?.lifecycleHarness?.started)
    await tick()
    const win = frame.contentWindow, h = win.lifecycleHarness
    h.flush()
    return { frame, win, h, doc: frame.contentDocument, run: source => win.eval(source) }
  }
  const clean = async (page, label) => {
    await tick(); page.h.flush(); await tick()
    assert(!page.doc.getElementById('rh-app-container'), `${label}: old guide DOM is removed`)
    assert(!page.doc.getElementById('spreadsheet-crosshair-panel'), `${label}: the settings host is removed`)
    assert(!page.h.api.runtime.onMessage.listeners.size && !page.h.api.storage.onChanged.listeners.size,
      `${label}: extension event listeners are detached`)
    assert(!page.h.frames.size, `${label}: scheduled frames are cancelled`)
    const messages = page.h.messages.length, reads = page.h.reads, measurements = page.h.measurements
    page.win.dispatchEvent(new page.win.PointerEvent('pointermove', { clientX: 180, clientY: 160, buttons: 0 }))
    page.win.dispatchEvent(new page.win.Event('resize'))
    page.win.dispatchEvent(new page.win.Event('scroll'))
    page.win.dispatchEvent(new page.win.Event('pageshow'))
    page.doc.getElementById('tabs').appendChild(page.doc.createElement('span'))
    page.doc.body.appendChild(page.doc.createElement('span'))
    await tick(); page.h.flush()
    assert(page.h.messages.length === messages && page.h.reads === reads && page.h.measurements === measurements,
      `${label}: later input, page restoration and mutations do not restart the old script`)
    assert(!page.h.errors.length, `${label}: no uncaught error or unhandled rejection`)
  }
  try {
    for (const mode of ['sync-transient', 'async-transient']) {
      const page = await create()
      page.h.mode = mode; page.h.failType = 'sheet:availability'
      page.h.tabKey = 'sheet-failure'
      page.run('refreshContext(true)')
      await tick(); page.h.flush()
      assert(page.doc.getElementById('rh-app-container') && page.run('extensionContext.active'),
        `${mode}: a temporarily missing service worker does not disable guides`)
      page.h.mode = ''
      const messages = page.h.messages.length
      page.h.tabKey = 'sheet-recovered'
      page.run('refreshContext(true)')
      await tick()
      assert(page.h.messages.length > messages && !page.h.errors.length,
        `${mode}: later messaging recovers normally (${JSON.stringify(page.h.errors)})`)
    }
    for (const mode of ['sync-invalid', 'async-invalid']) {
      const page = await create()
      page.h.mode = mode; page.h.failType = 'sheet:availability'
      page.h.tabKey = 'sheet-invalidated'
      page.run('refreshContext(true)')
      await clean(page, mode)
    }
    for (const mode of ['missing-id', 'throwing-id']) {
      const page = await create()
      await new Promise(resolve => page.h.api.runtime.onMessage.emit({ type: 'panel:toggle' }, {}, resolve))
      assert(page.doc.getElementById('spreadsheet-crosshair-panel'), `${mode}: a real floating panel is open before invalidation`)
      if (mode === 'missing-id') page.h.connected = false
      else page.h.idThrows = true
      page.win.dispatchEvent(new page.win.Event('resize'))
      await clean(page, mode)
      page.h.connected = true; page.h.idThrows = false
      page.win.dispatchEvent(new page.win.Event('pageshow'))
      assert(!page.doc.getElementById('rh-app-container'), `${mode}: an orphan cannot reactivate after a later reload`)
    }
    const mutation = await create()
    mutation.h.connected = false
    mutation.doc.getElementById('sheet').appendChild(mutation.doc.createElement('span'))
    await clean(mutation, 'selection mutation after invalidation')
    const repaint = await create()
    repaint.win.dispatchEvent(new repaint.win.Event('resize'))
    assert(repaint.h.frames.size > 0, 'A repaint can be queued when the extension reloads')
    repaint.h.connected = false
    repaint.h.flush()
    await clean(repaint, 'animation frame after invalidation')
    const storage = await create()
    storage.h.readMode = 'sync-invalid'
    storage.run('loadSettings()')
    await clean(storage, 'synchronous storage failure')
    const lateRead = await create()
    lateRead.h.readMode = 'hold'
    lateRead.run('loadSettings()')
    assert(lateRead.h.heldReads.length === 1, 'A settings read can be in flight during an update')
    lateRead.h.connected = false
    lateRead.win.dispatchEvent(new lateRead.win.Event('resize'))
    lateRead.h.heldReads.shift()({ crosshairSettings: lateRead.h.settings })
    await clean(lateRead, 'late storage callback')
    const identity = await create()
    identity.h.mode = 'hold'; identity.h.failType = 'frame:identify'
    const identifying = identity.run('identifyFrame()').then(() => false, () => true)
    const replies = []
    identity.h.api.runtime.onMessage.emit({ type: 'sheet:context' }, {}, result => replies.push(result))
    assert(identity.h.heldMessages.length === 1, 'A frame identity request can be pending during an update')
    identity.h.connected = false
    identity.win.dispatchEvent(new identity.win.Event('resize'))
    assert(await identifying, 'Invalidation settles pending requests without waiting for the defunct API')
    identity.h.heldMessages.shift()({ ok: true, tabId: 10, frameId: 0 })
    await clean(identity, 'late identity response')
    assert(!replies.length, 'A delayed response never calls an invalidated browser reply callback')
    for (const mode of ['sync-invalid', 'async-invalid']) {
      const page = await create()
      page.h.mode = mode; page.h.failType = 'onlyoffice:document'
      page.run('new OnlyOfficeActiveCellLocator()')
      await clean(page, 'metadata ' + mode)
      const messages = page.h.messages.length
      page.doc.dispatchEvent(new page.win.Event('spreadsheet-crosshair:onlyoffice-document-changed'))
      assert(page.h.messages.length === messages && page.h.metadataChanges === 0,
        `${mode}: DocSpace/CryptPad metadata listeners and callbacks are inert after invalidation`)
    }
    for (const seed of ['missing-at-start', 'metadata-at-start']) {
      const page = await create(seed)
      await clean(page, seed)
    }
    document.getElementById('results').textContent = `PASS: ${assertions} assertions`
    document.title = 'PASS'
  } catch (error) {
    document.getElementById('results').textContent = `FAIL: ${error.message}\n${error.stack}`
    document.title = 'FAIL'
  } finally { for (const frame of frames) frame.remove() }
})()
