const extension = globalThis.browser ?? chrome
document.getElementById('version').textContent = `v${extension.runtime.getManifest().version}`
new PopupSizer(extension, document.getElementById('popup-resize'))

// A workbook can become ready between the toolbar click and popup loading.
// In that case, finish the original click by opening its settings directly.
extension.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
  if (Number.isInteger(tab?.id)) {
    try {
      const response = await extension.runtime.sendMessage({ type: 'panel:open', tabId: tab.id })
      if (response?.opened) { window.close(); return }
    } catch { /* The list can still help if the workbook is not ready. */ }
  }
  new WorkbookList(document.getElementById('workbooks'), { tabId: tab?.id, onOpen: () => window.close() }).show()
}).catch(() => {
  new WorkbookList(document.getElementById('workbooks'), { onOpen: () => window.close() }).show()
})
