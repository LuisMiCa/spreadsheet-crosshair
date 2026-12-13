// Model the same channel handshake as FloatingPanel for isolated UI fixtures.
class PanelTestHost {
  constructor(frame) {
    this.port = null
    this.ready = new Promise(resolve => {
      this.receive = event => {
        if (event.source !== frame.contentWindow || event.origin !== location.origin ||
          event.data?.type !== 'spreadsheet-crosshair:panel' || event.data.action !== 'ready' ||
          event.ports.length !== 1) return
        this.port?.close()
        this.port = event.ports[0]
        this.post({ open: true, visible: true })
        event.source.addEventListener('pagehide', () => this.dispose(), { once: true })
        resolve()
      }
      window.addEventListener('message', this.receive)
    })
  }

  post(state) {
    if (!this.port) throw new Error('The panel state channel is not connected')
    this.port.postMessage({ type: 'spreadsheet-crosshair:panel-state', ...state })
  }

  dispose() {
    window.removeEventListener('message', this.receive)
    this.port?.close()
    this.port = null
  }
}
