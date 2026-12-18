"""Run browser fixtures with a temporary local Chromium profile and no dependencies."""

import argparse
import base64
import functools
import http.server
import json
import os
import socket
import struct
import subprocess
import tempfile
import threading
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from render_icons import find_browser

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = {name: name + '.html' for name in (
    'hover', 'onlyoffice', 'zoho', 'wps', 'panel-host', 'panel-context',
    'workbooks', 'toolbar', 'localization', 'website', 'context-lifecycle',
)}
FIXTURES['cryptpad'] = 'onlyoffice.html?provider=cryptpad'


class BrowserConnection:
    def __init__(self, address):
        url = urlsplit(address)
        self.socket = socket.create_connection((url.hostname, url.port), timeout=15)
        self.counter = 0
        nonce = base64.b64encode(os.urandom(16)).decode('ascii')
        request = (f'GET {url.path} HTTP/1.1\r\nHost: {url.hostname}:{url.port}\r\n'
                   'Upgrade: websocket\r\nConnection: Upgrade\r\n'
                   f'Sec-WebSocket-Key: {nonce}\r\nSec-WebSocket-Version: 13\r\n\r\n')
        self.socket.sendall(request.encode('ascii'))
        response = bytearray()
        while not response.endswith(b'\r\n\r\n'):
            response.extend(self.read(1))
        if not response.startswith(b'HTTP/1.1 101'):
            raise RuntimeError('Could not connect to the test browser')

    def read(self, length):
        result = bytearray()
        while len(result) < length:
            chunk = self.socket.recv(length - len(result))
            if not chunk:
                raise RuntimeError('Test browser disconnected')
            result.extend(chunk)
        return bytes(result)

    def send(self, payload, opcode=1):
        length = len(payload)
        header = bytes([128 | opcode, 128 | length]) if length < 126 else (
            bytes([128 | opcode, 254]) + struct.pack('!H', length) if length < 65536 else
            bytes([128 | opcode, 255]) + struct.pack('!Q', length))
        mask = os.urandom(4)
        self.socket.sendall(header + mask + bytes(
            byte ^ mask[index % 4] for index, byte in enumerate(payload)))

    def receive(self):
        result = bytearray()
        while True:
            header = self.read(2)
            length = header[1] & 127
            if length == 126:
                length = struct.unpack('!H', self.read(2))[0]
            elif length == 127:
                length = struct.unpack('!Q', self.read(8))[0]
            mask = self.read(4) if header[1] & 128 else None
            payload = self.read(length)
            if mask:
                payload = bytes(byte ^ mask[index % 4] for index, byte in enumerate(payload))
            opcode = header[0] & 15
            if opcode == 8:
                raise RuntimeError('Test browser closed')
            if opcode == 9:
                self.send(payload, opcode=10)
                continue
            if opcode == 10:
                continue
            if opcode not in (0, 1):
                raise RuntimeError('Unexpected browser protocol frame')
            result.extend(payload)
            if header[0] & 128:
                return json.loads(result)

    def call(self, method, params=None):
        self.counter += 1
        identifier = self.counter
        self.send(json.dumps({'id': identifier, 'method': method, 'params': params or {}}).encode())
        while True:
            response = self.receive()
            if response.get('id') == identifier:
                if response.get('error'):
                    raise RuntimeError(str(response['error']))
                return response.get('result', {})


class FixtureHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            pass


def run(browser, fixtures):
    server = http.server.ThreadingHTTPServer(
        ('127.0.0.1', 0), functools.partial(FixtureHandler, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with tempfile.TemporaryDirectory(prefix='crosshair-checks-', ignore_cleanup_errors=True) as directory:
            profile = Path(directory).resolve()
            process = subprocess.Popen([
                str(browser), '--headless=new', '--no-sandbox', '--disable-gpu', '--in-process-gpu',
                '--no-first-run', '--disable-extensions', '--disable-background-networking',
                '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
                '--disable-backgrounding-occluded-windows', '--window-size=1280,1000',
                '--force-device-scale-factor=1', '--remote-debugging-address=127.0.0.1',
                '--remote-debugging-port=0', '--user-data-dir=' + str(profile), 'about:blank',
            ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            client = None
            try:
                deadline = time.monotonic() + 15
                while True:
                    try:
                        port = (profile / 'DevToolsActivePort').read_text().splitlines()[0]
                        break
                    except (OSError, IndexError):
                        if process.poll() is not None or time.monotonic() >= deadline:
                            raise RuntimeError('Test browser did not start')
                        time.sleep(0.05)
                with urllib.request.urlopen(f'http://127.0.0.1:{port}/json/list', timeout=5) as response:
                    pages = json.load(response)
                page = next(item for item in pages if item['type'] == 'page')
                client = BrowserConnection(page['webSocketDebuggerUrl'])
                client.call('Runtime.enable')
                client.call('Emulation.setFocusEmulationEnabled', {'enabled': True})
                failures = 0
                for name in fixtures:
                    url = f'http://127.0.0.1:{server.server_port}/tests/{FIXTURES[name]}'
                    navigation = client.call('Page.navigate', {'url': url})
                    deadline = time.monotonic() + 40
                    message = ''
                    while time.monotonic() < deadline:
                        frame = client.call('Page.getFrameTree')['frameTree']['frame']
                        if frame.get('loaderId') == navigation.get('loaderId'):
                            expression = (f'location.href.split("#")[0] === {json.dumps(url)} ? '
                                          'document.getElementById("results")?.textContent || "" : ""')
                            result = client.call('Runtime.evaluate', {
                                'expression': expression, 'returnByValue': True})
                            message = result.get('result', {}).get('value', '')
                            if message.startswith(('PASS:', 'FAIL:')):
                                break
                        time.sleep(0.05)
                    print(f'{name}: {message or "FAIL: fixture did not finish"}', flush=True)
                    failures += not message.startswith('PASS:')
                return failures
            finally:
                if client:
                    try:
                        client.call('Browser.close')
                    except (OSError, RuntimeError, ValueError):
                        pass
                    client.socket.close()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.terminate()
                    process.wait(timeout=5)
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fixtures', nargs='*', help='Fixture names; runs all when omitted')
    parser.add_argument('--browser', type=Path, help='Path to Chrome, Chromium, or Edge')
    args = parser.parse_args()
    unknown = set(args.fixtures) - FIXTURES.keys()
    if unknown:
        parser.error('Unknown fixtures: ' + ', '.join(sorted(unknown)))
    raise SystemExit(bool(run(args.browser or find_browser(), args.fixtures or FIXTURES)))
