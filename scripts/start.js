const extension = globalThis.browser ?? chrome
document.getElementById('version').textContent = `v${extension.runtime.getManifest().version}`

// A workbook can become ready between the toolbar click and popup loading.
// In that case, finish the original click by opening its settings directly.
extension.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
  if (!Number.isInteger(tab?.id)) return
  const response = await extension.runtime.sendMessage({ type: 'panel:open', tabId: tab.id })
  if (response?.opened) window.close()
}).catch(() => {})
