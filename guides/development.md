[Spreadsheet Crosshair](../README.md)

# Development and checks

[Browser fixtures](#browser-fixtures) · [Packaging](#packaging-and-publication) · [Website](#project-website)

## Browser fixtures

The extension uses plain JavaScript and bundled local assets; no compilation or
dependency installation is required.

Run all automated browser fixtures with a locally installed Chrome, Chromium, or
Edge. The runner serves the project on loopback and uses a temporary browser
profile:

```sh
python tools/check_browser.py
python tools/check_browser.py toolbar panel-context
```

Use `--browser PATH` to select an executable. The visual pages and live service
checks below remain useful for browser-specific rendering and current service UIs.

### Editor fixtures

Open [tests/onlyoffice.html](../tests/onlyoffice.html) for the ONLYOFFICE adapter
checks: retina scaling, variable cell sizes, independent selection and hover,
merged hover cells, frozen panes, scrolling, hidden headings/columns, zoom,
worksheet changes, stable DocSpace identities, and unsupported-layout handling.
Open `tests/onlyoffice.html?provider=cryptpad` over the local HTTP server to run
the shared adapter checks with CryptPad metadata and popup settings context.
Open [tests/zoho.html](../tests/zoho.html) for the Zoho renderer: variable
dimensions, bitmap DPI, hover, merged cells, native scrolling/zoom, frozen panes,
multiple selections, hidden columns, worksheet scopes, malformed requests, and
unsupported-grid recovery. Cell-data accessors throw if accidentally read.
The workbook and packaging fixtures also cover regional hosts, private aliases,
external-share confirmation, URL sanitization, and metadata-only editor tabs.
The same fixture also covers production-style renamed SDK members and range
coordinates, compiled frozen-pane accessors, and print-preview detection.

### Guide rendering and interaction

Open [tests/hover.html](../tests/hover.html) in a browser to run the existing
spreadsheet fixtures. The page reports its assertion count or the first failure.
It covers hover borders, Excel with gridlines and headings hidden, separate
canvas layers and headers, split render tiles, transparent grid lines, variable
cell sizes, zoom,
scrollbar exclusion, frozen panes, delayed selection paints, scroll settling,
scheduling, and Excel document IDs when Firefox blocks query-string iterators.
Selection-drag checks cover both toggle values, Excel's captured mouse and pointer
events, late selection paints, and release outside the grid.
They also cover scope inheritance, settings format validation, independent guide
styles, thickness, opacity, blend layers, filter updates, and live panel hover previews.
Content-script lifecycle checks cover extension reloads, synchronous and rejected
API calls, delayed callbacks, cleanup of guides and panels, and recovery from
temporary service-worker connection failures.
Frozen-pane selection checks include Excel's repeated overlays for the active
cell in the top, left, corner, and scrolling panes, before and after scrolling.
Line-position checks cover every row/column combination for selected and hovered
guides, including outlines, thickness, and partially clipped edges.
Open [tests/guide-contrast.html](../tests/guide-contrast.html) for a visual comparison
of all three colour modes and all six appearances. The style fixtures also
cover outlined lines over black borders, opaque highlight borders, patterned
Lines, patterned highlight borders, checkered fills, pattern cleanup, and reduced zoom.

### Panel and localization

To check the panel's worksheet switching and floating host, serve the project locally:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/tests/panel-context.html` for the real controls with
simulated extension messages. It checks scope selection, displayed options,
manual scope choices, rapid switching, pending saves, and workbook-frame binding.
CryptPad popup checks cover temporary square startup viewports and fitting a
smaller screen area after requesting the full settings height.
It also checks all diagram edge combinations, intersection and highlight
toggles, temporary pointer and keyboard previews, target hit areas, exclusive
line/highlight switching, and restoring an off selection after reopening.
Open `http://127.0.0.1:8000/tests/panel-host.html` for movement, vertical resizing, close,
page interaction, and message-source checks.
Open `http://127.0.0.1:8000/tests/toolbar.html` for toolbar readiness, navigation,
embedded workbook detection, delayed responses, the explanatory fallback, and
popup sizing from narrow initial viewports.
Open `http://127.0.0.1:8000/tests/workbooks.html` for workbook-link recognition,
deduplication, recent-list limits, private browsing, tab reuse, deletion races,
and the shared popup/panel controls, including Firefox's embedded frame without
direct access to the tabs API.
Open `http://127.0.0.1:8000/tests/localization.html` for all eleven languages,
switching, browser-language overrides, persistence across pages, translated
controls and accessibility labels, colour-picker text, and Reset behavior.

### Translations and package checks

Translation catalogs live in `_locales/<locale>/messages.json`. Keep their keys
and substitution tokens aligned with English; the packaging tests check all
catalogs and include their flag assets. Supported locale names, flags and browser
language matching are defined in `scripts/I18n.js`.

Run the release-package checks with Python 3.10 or later:

    python -m unittest discover -s tests -p "test_*.py"

### Live testing and zoom

Check Google Sheets, Excel Online and ONLYOFFICE in live workbooks as well as in fixtures.
Excel hover detection uses its rendered tiles' row and column geometry, including
when gridlines and headings are hidden. Other canvas detection paths need readable
pixels and detectable separators. If neither source is available for an axis,
that hover axis is omitted while selected-cell highlighting remains available.
Split-tile checks cover the 40 px activity rows in Excel's public Gantt planner,
including cells crossing canvas boundaries, scrolling, zoom, and pixel density.
Line-style checks include reduced browser pixel ratios, cell-edge alignment,
and the one-screen-pixel minimum. Open `tests/guide-zoom.html` to inspect the
painted guides while changing browser zoom; both crosshair lines should remain
visible. This checks browser zoom separately from spreadsheet zoom.

## Packaging and publication

    python tools/build_site.py
    python tools/package.py
    python tools/package.py --browser all

Packages appear in dist/. Each contains only runtime assets, privacy information,
and licence notices. The Firefox build uses its own manifest and extension ID.
Text files use UTF-8 with LF line endings inside the ZIP, so Windows and Linux
checkouts produce identical packages. Binary assets are copied unchanged.
See the [installation guide](installation.md#install-from-github) for GitHub packages and signed Firefox
releases.

## Project website

The GitHub Pages site lives in `docs/`, with a landing page, an extension demo video,
real screenshots, store and GitHub installation instructions, and a public privacy-policy page. Edit
`docs/index.html`, `docs/assets/site.css` and `docs/assets/site.js` for the main
page. Its design follows the TreeX4GD website, with light/dark themes and a
responsive section menu. Fonts are self-hosted under `docs/assets/fonts/` with
their licences. Screenshot provenance is in `docs/assets/screenshots/README.md`;
the approved demo and its capture details are in `docs/assets/videos/README.md`.
The policy page is generated from `PRIVACY.md`; its surrounding layout is
in `tools/site/privacy.html`.

After changing the privacy policy, extension icon or manifest version, run:

```sh
python tools/build_site.py
python tools/build_site.py --check
```

Preview with `python -m http.server 8765 --bind 127.0.0.1 --directory docs`.
Run `python tools/check_browser.py website` for interaction and responsive checks.
To publish, enable **Settings → Pages → Deploy from a branch → main → /docs**
in the GitHub repository.
