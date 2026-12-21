;(async () => {
await ExtensionI18n.ready
ExtensionI18n.apply(document)
ExtensionI18n.mountSwitcher(document.getElementById('language-switcher'))
const extension = globalThis.browser ?? chrome
const refreshButton = document.getElementById('refresh-tab')
const refreshError = document.getElementById('refresh-tab-error')
let ownerTabId = null
let refreshing = false
const showIdleState = state => {
  const reconnect = state === 'install' || state === 'update' || state === 'reconnect'
  const loading = state === 'loading'
  const messages = [
    ['h1', reconnect ? 'start_reload_title' : loading ? 'start_loading_title' : 'start_title'],
    ['.description', state === 'install' ? 'start_install_description' : state === 'reconnect' ? 'start_reconnect_description' : reconnect ? 'start_reload_description' : loading ? 'start_loading_description' : 'start_description'],
  ]
  for (const [selector, key] of messages) {
    const element = document.querySelector(selector)
    element.dataset.i18n = key
    element.textContent = ExtensionI18n.t(key)
  }
  document.getElementById('idle-status').dataset.state = reconnect ? state : loading ? 'loading' : 'default'
  document.querySelector('[data-status-icon="info"]').toggleAttribute('hidden', reconnect)
  document.querySelector('[data-status-icon="attention"]').toggleAttribute('hidden', !reconnect)
  const hint = document.querySelector('.hint')
  hint.hidden = !reconnect
  if (reconnect) {
    hint.dataset.i18n = 'start_reload_hint'
    hint.textContent = ExtensionI18n.t('start_reload_hint')
  } else {
    delete hint.dataset.i18n
    hint.textContent = ''
    refreshError.hidden = true
  }
  refreshButton.hidden = !reconnect
  refreshButton.disabled = !reconnect || refreshing || !Number.isInteger(ownerTabId)
}

refreshButton.addEventListener('click', async () => {
  if (refreshButton.hidden || refreshing || !Number.isInteger(ownerTabId)) return
  refreshing = true
  refreshButton.disabled = true
  refreshError.hidden = true
  try {
    // Keep the popup's original tab, including its private-window context,
    // even if another tab or window becomes active while the request runs.
    await extension.tabs.reload(ownerTabId)
    window.close()
  } catch {
    refreshing = false
    refreshButton.disabled = false
    refreshError.hidden = false
  }
})
document.getElementById('version').textContent = `v${extension.runtime.getManifest().version}`
document.getElementById('about-link').addEventListener('click', async event => {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  try {
    await extension.tabs.create({ url: extension.runtime.getURL('pages/about.html') })
    window.close()
  } catch {
    // Keep the popup available so the user can retry if opening the tab fails.
  }
})
// Request the native maximum, then fit a smaller viewport if the browser
// needs room for its toolbar or screen edges. Ignore transient startup sizes.
let popupFitTimer
const fitPopup = () => {
  clearTimeout(popupFitTimer)
  popupFitTimer = setTimeout(() => {
    if (window.innerHeight >= 200) document.body.style.height = `${Math.min(600, Math.floor(window.innerHeight))}px`
  }, 150)
}
window.addEventListener('resize', fitPopup)
fitPopup()

// A workbook can become ready between the toolbar click and popup loading.
// In that case, finish the original click by opening its settings directly.
extension.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
  if (Number.isInteger(tab?.id)) {
    ownerTabId = tab.id
    try {
      const response = await extension.runtime.sendMessage({ type: 'panel:open', tabId: tab.id })
      if (response?.opened) { window.close(); return }
      showIdleState(response?.idleState)
    } catch { /* The list can still help if the workbook is not ready. */ }
  }
  new WorkbookList(document.getElementById('workbooks'), { tabId: tab?.id, onOpen: () => window.close() }).show()
}).catch(() => {
  new WorkbookList(document.getElementById('workbooks'), { onOpen: () => window.close() }).show()
})
})()
