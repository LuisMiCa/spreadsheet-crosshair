"""Build standalone SVG icon proposals and their local comparison page."""

from pathlib import Path
from html import escape

ROOT = Path(__file__).resolve().parent

BLUE = "#0964F4"
NAVY = "#142F63"
PALE = "#E6F1FF"
SLATE = "#8292AA"


def svg(body, name, compact_css=""):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" fill="none" stroke-linejoin="round" stroke-linecap="round">
  <title>{escape(name)} — Spreadsheet Crosshair concept</title>
  <style>@media (max-width: 24px) {{ .grid {{ display: none; }} {compact_css} }}</style>
  {body}
</svg>
'''


def pointer(x=0, y=0, color=NAVY, edge="#FFFFFF", width=4):
    return f'<path transform="translate({x} {y})" d="M0 0 31 19 18 23 25 38 17 42 10 27 0 35Z" fill="{color}" stroke="{edge}" stroke-width="{width}"/>'


def tile(content, color=PALE, border=BLUE):
    return f'''<defs><clipPath id="tile"><rect x="9" y="9" width="110" height="110" rx="21"/></clipPath></defs>
  <rect x="7" y="7" width="114" height="114" rx="23" fill="{color}"/>
  <g clip-path="url(#tile)">{content}</g>
  <rect x="7" y="7" width="114" height="114" rx="23" stroke="{border}" stroke-width="5"/>'''


concepts = [
    {
        "id": "a-twin-guides", "letter": "A", "name": "Twin guides",
        "tag": "Closest to your sketch",
        "description": "Solid selection + dotted hover, with two distinct targets.",
        "body": tile(f'''
    <path class="grid" d="M12 30H116M12 104H116M62 12V116M106 12V116" stroke="#CBDEF8" stroke-width="1.5"/>
    <path d="M40 10V118M10 48H118" stroke="#2580FA" stroke-width="16" stroke-linecap="butt"/>
    <path class="hover" d="M86 10V118M10 80H118" stroke="{NAVY}" stroke-width="2.5" stroke-dasharray="2.5 4"/>
    <rect x="28" y="36" width="24" height="24" fill="#FFFFFF" stroke="{NAVY}" stroke-width="4"/>
    ''') + pointer(85, 78),
        "compact": ".hover { stroke-width: 3.5; stroke-dasharray: none; opacity: .8; }",
        "idle": f'''<rect x="7" y="7" width="114" height="114" rx="23" stroke="{SLATE}" stroke-width="6"/>
  <path d="M40 12V31M40 65V116M12 48H23M57 48H116" stroke="{SLATE}" stroke-width="6"/>
  <path d="M86 12V72M12 80H77" stroke="{SLATE}" stroke-width="3" stroke-dasharray="3 5"/>
  <rect x="28" y="36" width="24" height="24" fill="#F5F8FC" stroke="{SLATE}" stroke-width="5"/>
  {pointer(85, 78, "#F5F8FC", SLATE, 4)}''',
    },
    {
        "id": "b-cell-focus", "letter": "B", "name": "Cell focus",
        "tag": "Simplest toolbar mark",
        "description": "One clear intersection and a larger, cleaner pointer.",
        "body": tile(f'''
    <path class="grid" d="M12 30H116M12 88H116M30 12V116M88 12V116" stroke="#C8DCF8" stroke-width="1.5"/>
    <path d="M53 10V118M10 53H118" stroke="#2580FA" stroke-width="19" stroke-linecap="butt"/>
    <rect x="39" y="39" width="28" height="28" rx="3" fill="#FFFFFF" stroke="{NAVY}" stroke-width="4.5"/>
    ''') + f'<g transform="translate(60 62) scale(1.25)">{pointer()}</g>',
        "compact": "",
        "idle": f'''<rect x="7" y="7" width="114" height="114" rx="23" stroke="{SLATE}" stroke-width="6"/>
  <path d="M53 12V33M12 53H33M73 53H116M53 73V116" stroke="{SLATE}" stroke-width="7"/>
  <rect x="39" y="39" width="28" height="28" rx="3" fill="#F5F8FC" stroke="{SLATE}" stroke-width="5"/>
  <g transform="translate(60 62) scale(1.25)">{pointer(color="#F5F8FC", edge=SLATE)}</g>''',
    },
    {
        "id": "c-open-grid", "letter": "C", "name": "Open grid",
        "tag": "Light and geometric",
        "description": "An open spreadsheet grid gives the guides more room.",
        "body": f'''<rect x="10" y="10" width="108" height="108" rx="13" fill="#EAF3FF"/>
  <path d="M10 36H118M10 68H118M10 100H118M36 10V118M68 10V118M100 10V118" stroke="#BDD5F7" stroke-width="2"/>
  <path d="M37 10V118M10 45H118" stroke="{BLUE}" stroke-width="15" stroke-linecap="butt"/>
  <path class="hover" d="M85 10V118M10 85H118" stroke="{NAVY}" stroke-width="2.5" stroke-dasharray="3 4"/>
  <path d="M10 25V10H25M103 10H118V25M10 103V118H25" stroke="{NAVY}" stroke-width="5"/>
  <rect x="25" y="33" width="24" height="24" rx="2" fill="#FFFFFF" stroke="{NAVY}" stroke-width="4"/>
  {pointer(84, 82)}''',
        "compact": ".hover { display: none; }",
        "idle": f'''<path d="M10 36H118M10 68H118M10 100H74M36 10V118M68 10V118M100 10V70" stroke="{SLATE}" stroke-width="3"/>
  <path d="M10 25V10H25M103 10H118V25M10 103V118H25" stroke="{SLATE}" stroke-width="6"/>
  <rect x="25" y="33" width="24" height="24" rx="2" fill="#F5F8FC" stroke="{SLATE}" stroke-width="5"/>
  {pointer(84, 82, "#F5F8FC", SLATE)}''',
    },
    {
        "id": "d-blue-badge", "letter": "D", "name": "Blue badge",
        "tag": "Boldest silhouette",
        "description": "A solid blue tile with bright guides and a white cursor.",
        "body": tile(f'''
    <path class="grid" d="M12 29H116M12 100H116M64 12V116M102 12V116" stroke="#FFFFFF" stroke-opacity=".16" stroke-width="1.5"/>
    <path d="M41 10V118M10 48H118" stroke="#88BCFF" stroke-width="17" stroke-linecap="butt"/>
    <path class="hover" d="M86 10V118M10 81H118" stroke="#FFFFFF" stroke-opacity=".85" stroke-width="2.5" stroke-dasharray="2.5 4"/>
    <rect x="28" y="35" width="26" height="26" rx="2" fill="{NAVY}" stroke="#FFFFFF" stroke-width="4"/>
    ''', BLUE, BLUE) + pointer(84, 78, "#FFFFFF", NAVY, 3.5),
        "compact": ".hover { display: none; }",
        "idle": f'''<rect x="7" y="7" width="114" height="114" rx="23" stroke="{SLATE}" stroke-width="6"/>
  <path d="M41 12V29M41 67V116M12 48H22M60 48H116" stroke="{SLATE}" stroke-width="7"/>
  <rect x="28" y="35" width="26" height="26" rx="2" fill="#F5F8FC" stroke="{SLATE}" stroke-width="5"/>
  {pointer(84, 78, "#F5F8FC", SLATE)}''',
    },
]


def image(name, size, class_name=""):
    return f'<img class="{class_name}" src="{name}.svg" width="{size}" height="{size}" alt=""/>'


cards = []
for concept in concepts:
    name = concept["id"]
    (ROOT / f"{name}.svg").write_text(svg(concept["body"], concept["name"], concept["compact"]), encoding="utf-8")
    (ROOT / f"{name}-idle.svg").write_text(svg(concept["idle"], concept["name"] + " — idle"), encoding="utf-8")
    sizes = ''.join(f'<span>{image(name, size)}<small>{size}</small></span>' for size in (16, 32, 48))
    cards.append(f'''<article>
      <header><span class="letter">{concept['letter']}</span><div><h2>{concept['name']}</h2><p>{concept['tag']}</p></div></header>
      <div class="comparison">
        <div class="hero">{image(name, 184)}</div>
        <div class="previews">
          <div class="preview-label">ACTUAL PIXEL SIZES</div>
          <div class="toolbar light">{sizes}</div>
          <div class="toolbar dark">{sizes}</div>
        </div>
      </div>
      <div class="idle-row"><span>Idle / no workbook</span><div class="idle light">{image(name + '-idle', 28)}</div><div class="idle dark">{image(name + '-idle', 28)}</div></div>
      <p class="description">{concept['description']}</p>
    </article>''')

HTML = '''<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Spreadsheet Crosshair — Icon concepts</title>
<style>
* { box-sizing: border-box; }
body { margin: 0; color: #14294A; background: #F2F5FA; font-family: "Segoe UI", Arial, sans-serif; -webkit-font-smoothing: antialiased; }
main { width: 1280px; padding: 38px 40px 30px; margin: auto; }
.eyebrow { font-size: 15px; letter-spacing: 2px; font-weight: 650; color: #586D8C; margin: 0 0 7px; }
h1 { margin: 0; font-size: 41px; font-weight: 650; letter-spacing: -1px; }
.intro { margin: 8px 0 27px; font-size: 19px; color: #61728B; }
.cards { display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; }
article { height: 424px; background: #FFFFFF; border: 1px solid #DDE5EF; border-radius: 20px; padding: 24px 26px 19px; }
article header { display: flex; align-items: center; gap: 15px; }
.letter { width: 44px; height: 44px; display: grid; place-items: center; background: #EEF4FF; border-radius: 12px; color: #0964F4; font-weight: 650; font-size: 23px; }
h2 { font-size: 25px; line-height: 1.15; font-weight: 650; margin: 0; letter-spacing: -.3px; }
article header p { font-size: 16px; color: #667892; margin: 5px 0 0; }
.comparison { display: flex; gap: 24px; align-items: center; margin: 16px 0 9px; }
.hero { flex: 0 0 218px; height: 210px; display: grid; place-items: center; }
.previews { flex: 1; align-self: stretch; padding-top: 4px; }
.preview-label { color: #6C7D94; font-size: 11px; letter-spacing: 1.25px; font-weight: 700; margin-bottom: 10px; white-space: nowrap; }
.toolbar { width: 100%; height: 80px; border-radius: 10px; display: flex; align-items: center; justify-content: space-evenly; padding: 8px 8px 15px; }
.toolbar span { height: 55px; min-width: 50px; display: flex; align-items: center; justify-content: center; position: relative; }
.toolbar small { position: absolute; bottom: -7px; left: 0; right: 0; text-align: center; color: #6A7B91; font-size: 10px; }
.light { background: #F4F7FB; border: 1px solid #E5EBF3; }
.dark { background: #24334B; border: 1px solid #24334B; }
.toolbar.dark { margin-top: 8px; }
.dark small { color: #BBC7D9; }
.idle-row { display: flex; align-items: center; gap: 9px; height: 43px; padding-left: 10px; }
.idle-row > span { flex: 1; font-size: 15px; color: #667892; }
.idle { width: 53px; height: 40px; border-radius: 8px; display: grid; place-items: center; }
.description { border-top: 1px solid #E9EDF4; margin: 14px 0 0; padding-top: 13px; font-size: 16px; line-height: 1.35; color: #455E7D; }
.footer { margin: 17px 0 0; font-size: 14px; color: #6D7D93; display: flex; justify-content: space-between; }
img { display: block; }
@media (max-width: 900px) { main { transform-origin: top left; } }
</style></head><body><main>
<p class="eyebrow">SPREADSHEET CROSSHAIR · ICON STUDIES</p>
<h1>Four icon directions</h1>
<p class="intro">Your sketch, refined into crisp geometry — with light, dark and idle previews.</p>
<div class="cards">''' + ''.join(cards) + '''</div>
<div class="footer"><span>Editable SVG proposals · Blue / navy / pale blue</span><span>16 / 32 / 48 px previews · Large marks at 184 px</span></div>
</main></body></html>'''

(ROOT / "preview.html").write_text(HTML, encoding="utf-8")
print(f"Created {len(concepts)} concepts and idle companions in {ROOT}")
