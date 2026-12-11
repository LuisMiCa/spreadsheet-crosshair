// DocSpace owns the reopening URL and title; the nested editor owns the panel.
// @ts-ignore Extension API.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'sheet:title' && window === window.top) {
    sendResponse(document.title.replace(/\s*[-–—]\s*ONLYOFFICE(?:\s+DocSpace)?\s*$/i, '').trim())
  }
})
