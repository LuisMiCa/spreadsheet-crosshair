// CryptPad's outer page owns the document link and title. Its sandboxed editor
// receives only a channel ID or an opaque fingerprint through extension messaging.
// @ts-ignore Extension API.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'sheet:title' && window === window.top) {
    sendResponse(document.title.replace(/\s*[-–—]\s*CryptPad\s*$/i, '').trim())
  }
})
