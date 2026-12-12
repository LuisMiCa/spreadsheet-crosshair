"""Prepare A1's focused review and browser-rendered PNG export page."""

import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent

exports = []
for idle in (False, True):
    for size in (16, 32, 48, 128):
        stem = "a1-clean" + ("-compact" if size <= 32 else "") + ("-idle" if idle else "")
        source = (ROOT / (stem + ".svg")).read_bytes()
        exports.append({
            "name": "a1-clean" + ("-idle" if idle else "") + f"{size}.png",
            "size": size,
            "svg": base64.b64encode(source).decode("ascii"),
        })

export_page = '''<!doctype html><meta charset="utf-8"><title>A1 PNG exports</title><pre id="exports">Rendering</pre>
<script>
const assets = ASSETS;
Promise.all(assets.map(asset => new Promise((resolve, reject) => {
  const image = new Image();
  image.onerror = reject;
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = asset.size;
    canvas.getContext('2d').drawImage(image, 0, 0, asset.size, asset.size);
    resolve({name: asset.name, png: canvas.toDataURL('image/png').split(',')[1]});
  };
  image.src = 'data:image/svg+xml;base64,' + asset.svg;
}))).then(results => {
  document.getElementById('exports').textContent = JSON.stringify(results);
}).catch(error => document.getElementById('exports').textContent = 'ERROR: ' + error);
</script>'''.replace("ASSETS", json.dumps(exports))
(ROOT / ".a1-export.html").write_text(export_page, encoding="utf-8")

review = '''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>A1 refined — Spreadsheet Crosshair</title><style>
* { box-sizing: border-box; }
body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #14294A; background: #F2F5FA; -webkit-font-smoothing: antialiased; }
main { width: 1200px; margin: auto; padding: 34px 38px 26px; }
.eyebrow { font-size: 14px; letter-spacing: 2px; font-weight: 650; color: #627592; margin: 0 0 7px; }
h1 { font-size: 38px; letter-spacing: -1px; line-height: 1.15; font-weight: 650; margin: 0 0 10px; }
.intro { font-size: 18px; color: #60738E; margin: 0 0 24px; }
.cards { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
article { border: 1px solid #DDE5EF; border-radius: 20px; background: white; padding: 22px 24px; }
header { display: flex; align-items: baseline; justify-content: space-between; gap: 20px; }
h2 { font-size: 25px; letter-spacing: -.4px; font-weight: 650; margin: 0; }
.badge { font-size: 15px; color: #0964F4; background: #EDF4FF; padding: 5px 10px; border-radius: 8px; white-space: nowrap; }
.hero { height: 282px; display: grid; place-items: center; margin: 8px 0 10px; }
.hero img { width: 256px; height: 256px; }
.changes { height: 52px; margin: 0 0 17px; color: #4B6383; font-size: 17px; line-height: 1.45; }
.label { font-size: 11px; font-weight: 700; color: #6C7D94; letter-spacing: 1.2px; margin: 0 0 10px; }
.actual { height: 157px; border-radius: 12px; background: #F4F7FB; border: 1px solid #E5EBF3; display: flex; align-items: center; justify-content: center; gap: 74px; padding-bottom: 12px; }
.actual span { display: flex; flex-direction: column; align-items: center; position: relative; }
.actual small { color: #667892; position: absolute; bottom: -19px; font-size: 11px; white-space: nowrap; }
.small-previews { height: 157px; display: grid; gap: 9px; grid-template-columns: 1fr 1fr; }
.small-previews .actual { height: 157px; gap: 32px; }
.dark { background: #24334B; border-color: #24334B; }
.dark small { color: #BFCCDE; }
.idle { height: 39px; display: flex; align-items: center; gap: 12px; margin-top: 13px; font-size: 14px; color: #667892; }
.idle span { flex: 1; }
.idle div { width: 49px; height: 37px; border-radius: 7px; display: grid; place-items: center; background: #F4F7FB; }
.idle div.dark { background: #24334B; }
.footer { display: flex; justify-content: space-between; margin-top: 17px; color: #6B7E98; font-size: 13px; }
img { display: block; }
</style></head><body><main>
<p class="eyebrow">SPREADSHEET CROSSHAIR · A1 REFINEMENT</p>
<h1>A1, refined for each size</h1>
<p class="intro">A clearer hover crosshair at larger sizes, with a simpler pointer-led toolbar icon.</p>
<div class="cards">
<article>
<header><h2>Detailed</h2><span class="badge">48 / 128 px</span></header>
<div class="hero"><img src="a1-clean.svg" alt="A1 with rotated pointer and thicker dotted hover guides"></div>
<p class="changes">Pointer rotated 12° counterclockwise.<br>Thicker dots, with the vertical guide visible below.</p>
<p class="label">ACTUAL PIXEL SIZES</p>
<div class="actual"><span><img src="a1-clean48.png" width="48" height="48" alt="48 pixel icon"><small>48 px</small></span><span><img src="a1-clean128.png" width="128" height="128" alt="128 pixel icon"><small>128 px</small></span></div>
<div class="idle"><span>Idle / no workbook</span><div><img src="a1-clean-idle48.png" width="28" height="28" alt="Idle icon"></div><div class="dark"><img src="a1-clean-idle48.png" width="28" height="28" alt="Idle on dark"></div></div>
</article>
<article>
<header><h2>Compact</h2><span class="badge">16 / 32 px</span></header>
<div class="hero"><img src="a1-clean-compact.svg" alt="Compact A1 without dotted hover guides, with a larger pointer nearer the centre"></div>
<p class="changes">Dotted crosshair removed.<br>Pointer moved inward and enlarged by about 18%.</p>
<p class="label">ACTUAL PIXEL SIZES · LIGHT / DARK</p>
<div class="small-previews"><div class="actual"><span><img src="a1-clean16.png" width="16" height="16" alt="16 pixel icon"><small>16 px</small></span><span><img src="a1-clean32.png" width="32" height="32" alt="32 pixel icon"><small>32 px</small></span></div><div class="actual dark"><span><img src="a1-clean16.png" width="16" height="16" alt="16 pixel icon on dark"><small>16 px</small></span><span><img src="a1-clean32.png" width="32" height="32" alt="32 pixel icon on dark"><small>32 px</small></span></div></div>
<div class="idle"><span>Idle / no workbook</span><div><img src="a1-clean-idle32.png" width="28" height="28" alt="Compact idle icon"></div><div class="dark"><img src="a1-clean-idle32.png" width="28" height="28" alt="Compact idle on dark"></div></div>
</article>
</div>
<div class="footer"><span>Editable SVG masters + transparent PNG exports</span><span>Enlarged previews at 256 px</span></div>
</main></body></html>'''
(ROOT / "a1-refined.html").write_text(review, encoding="utf-8")
print("Prepared A1 review and 8 PNG exports.")
