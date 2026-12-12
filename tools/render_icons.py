"""Render the four SVG masters to extension PNGs with a local Chromium browser."""

import argparse
import base64
import json
import os
import re
import shutil
import struct
import subprocess
import tempfile
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SIZES = (16, 32, 48, 128)


def find_browser():
    candidates = [shutil.which(name) for name in ("chrome", "chromium", "msedge")]
    for variable in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        directory = os.environ.get(variable)
        if directory:
            candidates.extend(str(Path(directory) / relative) for relative in (
                "Google/Chrome/Application/chrome.exe",
                "Microsoft/Edge/Application/msedge.exe",
            ))
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return candidate
    raise SystemExit("Chrome, Chromium, or Edge is required. Pass its path with --browser.")


def render(browser):
    assets = []
    for idle in (False, True):
        state = "-idle" if idle else ""
        for size in SIZES:
            detail = "-compact" if size <= 32 else ""
            source = ROOT / f"images/source/icon{state}{detail}.svg"
            assets.append({
                "name": f"icon{state}{size}.png",
                "size": size,
                "svg": base64.b64encode(source.read_bytes()).decode("ascii"),
            })

    # Each SVG is embedded as a data URL so canvas export works from a local page.
    page = '''<!doctype html><meta charset="utf-8"><pre id="exports">Rendering</pre>
<script>
const assets = ASSETS;
Promise.all(assets.map(asset => new Promise((resolve, reject) => {
  const image = new Image();
  image.onerror = () => reject(new Error('Cannot render ' + asset.name));
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = asset.size;
    canvas.getContext('2d').drawImage(image, 0, 0, asset.size, asset.size);
    resolve({name: asset.name, png: canvas.toDataURL('image/png').split(',')[1]});
  };
  image.src = 'data:image/svg+xml;base64,' + asset.svg;
}))).then(results => {
  document.getElementById('exports').textContent = JSON.stringify(results);
}).catch(error => document.getElementById('exports').textContent = String(error));
</script>'''.replace("ASSETS", json.dumps(assets))

    with tempfile.TemporaryDirectory(prefix="crosshair-icons-") as directory:
        temporary = Path(directory)
        export_page = temporary / "export.html"
        export_page.write_text(page, encoding="utf-8")
        command = [
            str(browser), "--headless=new", "--no-sandbox", "--disable-gpu-sandbox",
            "--in-process-gpu", "--disable-gpu", "--disable-background-networking",
            "--disable-component-update", "--no-first-run", "--no-default-browser-check",
            "--disable-extensions", "--force-device-scale-factor=1",
            "--virtual-time-budget=2000", "--dump-dom",
            f"--user-data-dir={temporary / 'profile'}", export_page.as_uri(),
        ]
        result = subprocess.run(
            command, capture_output=True, text=True, encoding="utf-8", errors="replace",
            timeout=30, check=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )

    match = re.search(r'<pre id="exports">(.*?)</pre>', result.stdout, re.S)
    if not match:
        raise ValueError("The browser did not return rendered icons.")
    outputs = json.loads(unescape(match.group(1)))
    expected = {asset["name"]: asset["size"] for asset in assets}
    if len(outputs) != len(expected) or {item["name"] for item in outputs} != set(expected):
        raise ValueError("The browser returned an incomplete icon set.")

    rendered = {}
    for item in outputs:
        data = base64.b64decode(item["png"], validate=True)
        size = expected[item["name"]]
        if not data.startswith(b"\x89PNG\r\n\x1a\n") or struct.unpack(">II", data[16:24]) != (size, size):
            raise ValueError(f"Invalid PNG export: {item['name']}")
        rendered[item["name"]] = data
    for name, data in rendered.items():
        (ROOT / "images" / name).write_bytes(data)
    print("Rendered 8 active/idle PNGs: compact at 16/32 px, detailed at 48/128 px.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", type=Path, help="Path to Chrome, Chromium, or Edge")
    args = parser.parse_args()
    render(args.browser or find_browser())
