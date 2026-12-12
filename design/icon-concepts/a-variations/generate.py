"""Draw four refinements of Twin Guides and a local comparison page."""

from html import escape
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
BLUE = "#0964F4"
NAVY = "#142F63"
SLATE = "#8292AA"


def arrow(x, y, scale=1, slim=False, color=NAVY, edge="white", edge_width=4, rotation=0):
    shape = (
        "M0 0 29 20 17 23 24 38 17 41 10 26 0 34Z"
        if slim else "M0 0 31 19 18 23 25 38 17 42 10 27 0 35Z"
    )
    return (
        f'<g transform="translate({x} {y}) rotate({rotation}) scale({scale})">'
        f'<path d="{shape}" fill="{color}" stroke="{edge}" '
        f'stroke-width="{edge_width}"/></g>'
    )


def wrap(name, body):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <title>{escape(name)} — Spreadsheet Crosshair / Twin Guides variation</title>
  <style>
    @media (max-width: 24px) {{
      .grid {{ display: none; }}
      .hover {{ stroke-width: 5.5; stroke-dasharray: .1 10; }}
      .frame {{ stroke-width: 6; }}
      .cell {{ stroke-width: 5; }}
    }}
  </style>
  {body}
</svg>
'''


def active(v, compact=False):
    cx, cy = v["selected"]
    hx, hy = v["hover"]
    band = v["band"]
    size = v["cell_size"]
    px, py = v["compact_pointer"] if compact else (hx, hy - 1)
    pointer_scale = v["compact_pointer_scale"] if compact else v["pointer_scale"]
    hover = "" if compact else f'<path class="hover" d="M{hx} 8V120M8 {hy}H120" stroke="{v["hover_color"]}" stroke-width="{v["dot_width"]}" stroke-dasharray=".1 {v["dot_gap"]}"/>'
    body = f'''<defs><clipPath id="inside"><rect x="8" y="8" width="112" height="112" rx="{v['radius'] - 1}"/></clipPath></defs>
  <rect x="7" y="7" width="114" height="114" rx="{v['radius']}" fill="{v['background']}"/>
  <g clip-path="url(#inside)">
    {v.get('grid', '')}
    <path d="M{cx} 8V120M8 {cy}H120" stroke="{v['guide']}" stroke-width="{band}" stroke-linecap="butt"/>
    {hover}
    <rect class="cell" x="{cx - size / 2:g}" y="{cy - size / 2:g}" width="{size}" height="{size}" rx="{v['cell_radius']}" fill="{v['cell_fill']}" stroke="{v['cell_edge']}" stroke-width="{v['cell_width']}"/>
  </g>
  <rect class="frame" x="7" y="7" width="114" height="114" rx="{v['radius']}" stroke="{v['frame']}" stroke-width="{v['frame_width']}"/>
  {arrow(px, py, pointer_scale, v.get('slim', False), edge_width=v['pointer_edge'], rotation=v.get('pointer_rotation', 0))}'''
    return wrap(v["name"] + (" / compact" if compact else ""), body)


def idle(v, compact=False):
    cx, cy = v["selected"]
    hx, hy = v["hover"]
    size = v["cell_size"]
    half = size / 2
    px, py = v["compact_pointer"] if compact else (hx, hy - 1)
    pointer_scale = v["compact_pointer_scale"] if compact else v["pointer_scale"]
    hover = "" if compact else f'<path class="hover" d="M{hx} 12V{hy-6}M12 {hy}H{hx-8}" stroke="{SLATE}" stroke-width="3" stroke-dasharray=".1 6.5"/>'
    body = f'''<rect class="frame" x="7" y="7" width="114" height="114" rx="{v['radius']}" stroke="{SLATE}" stroke-width="{v['frame_width'] + .5}"/>
  <path d="M{cx} 12V{cy-half-5:g}M{cx} {cy+half+5:g}V116M12 {cy}H{cx-half-5:g}M{cx+half+5:g} {cy}H116" stroke="{SLATE}" stroke-width="{6 if v['band'] < 20 else 7}"/>
  {hover}
  <rect class="cell" x="{cx-half:g}" y="{cy-half:g}" width="{size}" height="{size}" rx="{v['cell_radius']}" fill="#F5F8FC" stroke="{SLATE}" stroke-width="4.5"/>
  {arrow(px, py, pointer_scale, v.get('slim', False), '#F5F8FC', SLATE, 4, rotation=v.get('pointer_rotation', 0))}'''
    return wrap(v["name"] + (" / compact" if compact else "") + " / idle", body)


BASE = {
    "selected": (40, 46), "hover": (85, 79), "band": 16,
    "cell_size": 24, "cell_radius": 1, "cell_fill": "white",
    "cell_edge": NAVY, "cell_width": 4, "guide": "#2580FA",
    "background": "#E6F1FF", "frame": BLUE, "frame_width": 5,
    "radius": 23, "hover_color": NAVY, "dot_width": 2.6,
    "dot_gap": 6.4, "pointer_scale": 1, "pointer_edge": 4,
}

variations = [
    {
        **BASE,
        "id": "a1-clean", "number": "A1", "name": "Clean",
        "tag": "Refined pointer + clearer hover guides",
        "description": "Tilted pointer + bolder dots; simplified at 16 / 32 px.",
        "background": "#EAF3FF", "radius": 25, "frame_width": 4.5,
        "slim": True, "pointer_scale": 1.02, "pointer_edge": 4,
        "pointer_rotation": -12, "dot_width": 3.6, "dot_gap": 7.2,
        "compact_pointer": (59, 61), "compact_pointer_scale": 1.20,
    },
    {
        **BASE,
        "id": "a2-spreadsheet", "number": "A2", "name": "Spreadsheet",
        "tag": "Closest to the original A",
        "description": "An aligned cell grid makes the spreadsheet identity clearer.",
        "band": 20, "cell_radius": 0,
        "grid": '<path class="grid" d="M28 10V118M52 10V118M76 10V118M100 10V118M10 10H118M10 34H118M10 58H118M10 82H118M10 106H118" stroke="#C5DAF7" stroke-width="1.6"/>',
        "hover": (88, 82), "pointer_scale": .97,
    },
    {
        **BASE,
        "id": "a3-soft-blue", "number": "A3", "name": "Soft blue",
        "tag": "A lighter, quieter treatment",
        "description": "Softer highlights and rounded corners let the targets lead.",
        "background": "#F4F8FF", "guide": "#9BC7FF", "band": 20,
        "frame": "#3B82EF", "frame_width": 4, "radius": 28,
        "cell_radius": 4, "cell_width": 3.5, "cell_edge": "#205DAA",
        "hover_color": "#446B9A", "dot_width": 2.5, "dot_gap": 7,
        "pointer_scale": 1.02, "pointer_edge": 5, "slim": True,
    },
    {
        **BASE,
        "id": "a4-bold", "number": "A4", "name": "Bold",
        "tag": "Stronger contrast at small sizes",
        "description": "A navy frame and filled active cell give the mark more weight.",
        "background": "#EDF4FF", "frame": NAVY, "frame_width": 6,
        "band": 21, "guide": BLUE, "radius": 23,
        "cell_fill": NAVY, "cell_edge": "white", "cell_width": 3.5,
        "cell_size": 25, "cell_radius": 1.5,
        "dot_width": 3.3, "dot_gap": 7.5, "pointer_scale": 1.03,
        "pointer_edge": 4.5,
    },
]


def img(name, size, alt=""):
    return f'<img src="{name}.svg" width="{size}" height="{size}" alt="{escape(alt)}"/>'


cards = []
for v in variations:
    name = v["id"]
    (ROOT / f"{name}.svg").write_text(active(v), encoding="utf-8")
    (ROOT / f"{name}-idle.svg").write_text(idle(v), encoding="utf-8")
    if "compact_pointer" in v:
        (ROOT / f"{name}-compact.svg").write_text(active(v, compact=True), encoding="utf-8")
        (ROOT / f"{name}-compact-idle.svg").write_text(idle(v, compact=True), encoding="utf-8")
    sizes = ''.join(f'<span>{img(name + ("-compact" if "compact_pointer" in v and size <= 32 else ""), size)}<small>{size}</small></span>' for size in (16, 32, 48))
    idle_name = name + ("-compact" if "compact_pointer" in v else "") + "-idle"
    cards.append(f'''<article>
      <header><span class="letter">{v['number']}</span><div><h2>{v['name']}</h2><p>{v['tag']}</p></div></header>
      <div class="comparison">
        <div class="hero">{img(name, 196, v['name'] + ' variation')}</div>
        <div class="previews">
          <div class="preview-label">ACTUAL PIXEL SIZES</div>
          <div class="toolbar light">{sizes}</div>
          <div class="toolbar dark">{sizes}</div>
        </div>
      </div>
      <div class="idle-row"><span>Idle / no workbook</span><div class="idle light">{img(idle_name, 28)}</div><div class="idle dark">{img(idle_name, 28)}</div></div>
      <p class="description">{v['description']}</p>
    </article>''')

# Keep the first comparison's presentation so the icon changes are easy to judge.
original = (ROOT.parent / "preview.html").read_text(encoding="utf-8")
style = re.search(r"<style>(.*?)</style>", original, re.S).group(1)
style += '''
.letter { width: 49px; flex: 0 0 49px; font-size: 21px; }
main > header { position: relative; }
.intro { max-width: 1030px; }
.baseline { position: absolute; right: 12px; top: -3px; display: flex; align-items: center; gap: 14px; color: #667892; font-size: 14px; }
.baseline span { width: 53px; }
.comparison { margin-top: 16px; }
article { height: 432px; }
.description { font-size: 15.5px; }
'''
page = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Spreadsheet Crosshair — Variations on A</title><style>{style}</style></head>
<body><main><header>
<p class="eyebrow">SPREADSHEET CROSSHAIR · TWIN GUIDES</p>
<h1>Variations on A</h1>
<div class="baseline"><span>Original A</span>{img('../a-twin-guides', 72, 'Original suggestion A')}</div>
</header>
<p class="intro">Solid selected-cell guides + dotted hover guides, in four visual styles.</p>
<div class="cards">{''.join(cards)}</div>
<div class="footer"><span>Editable SVG proposals · Matching idle states</span><span>16 / 32 / 48 px previews · Large marks at 196 px</span></div>
</main></body></html>'''
(ROOT / "preview.html").write_text(page, encoding="utf-8")
print(f"Created {len(variations)} A variations and matching idle states in {ROOT}")
