# Spreadsheet Crosshair

Row and column guides for **Google Sheets** and **Microsoft Excel Online**, with
optional mouse-hover markers that work alongside selected-cell highlighting.

Maintained by **Luis Carvalho**. This is an independent fork of
[Sheets Row Highlighter](https://github.com/matsu7089/sheets-row-highlighter)
by [matsu7089](https://addons.mozilla.org/ja/firefox/user/16565021/).
See [NOTICE](NOTICE) for attribution and a description of the changes.

This fork is being prepared for its first release. It has no published store
listing yet.

## Features

- Filled highlights for the selected cell's row and/or column.
- Optional one-pixel guides at the hovered row's bottom edge and column's left edge.
- Adjustable highlight color and opacity.
- Auto mode remembers preferences for each spreadsheet document.
- Keyboard commands toggle the row, column, or both highlights.
- Improved clipping around frozen panes, headers, and scrollbars, with rendering
  scheduled around selection and scroll updates.
- Local processing and settings storage. No analytics or data uploads.

## Install locally in Chrome

1. Open chrome://extensions and enable **Developer mode**.
2. Choose **Load unpacked** and select this directory (the one containing manifest.json).
3. Open or reload a Google Sheets or Excel Online document.
4. Open the extension popup to configure the guides.

After changing or updating the extension, reload it on the extensions page and
reload the spreadsheet tab so the new content scripts are loaded.

For Firefox, run `python tools/package.py --browser firefox`, then use **Load
Temporary Add-on** at about:debugging#/runtime/this-firefox to load the ZIP from
dist/. After an update, rebuild the ZIP, remove the temporary add-on, and load
the rebuilt ZIP, then refresh Excel.
Allow site access for `excel.cloud.microsoft` and `officeapps.live.com` if Firefox
asks; Excel can use either domain for its workbook frames.

A separate installation has its own local preferences. Settings from the original
extension do not transfer automatically. Running both extensions on the same page
may cause overlapping highlights; disable the original when trying this fork.

## Controls

| Control | Effect |
| --- | --- |
| Color | Sets the color of selected-cell highlights and hover guides. |
| Opacity | Sets selected-cell fill opacity, from 0.01 to 0.5. Thin hover guides use higher opacity to stay visible. |
| Row / Column | Enables each axis for both selected-cell highlights and hover guides. |
| Mouse over | Adds thin guides under the pointer; off by default. |
| Auto | Saves and applies preferences per spreadsheet document. |
| Reset | Restores defaults and clears all saved document preferences. |

Selected-cell highlights remain visible while the mouse moves. Moving outside the
grid, dragging, or using the keyboard clears only the hover guides. Configure
keyboard shortcuts at chrome://extensions/shortcuts.

## Privacy and permissions

Preferences are stored in chrome.storage.local. Auto mode additionally saves
document identifiers or URLs and last-access timestamps for up to 250 documents.
Turning off Auto keeps existing saved entries; Reset removes them.

Content scripts run only on Google Sheets spreadsheet URLs and Excel Online's
excel.cloud.microsoft and officeapps.live.com/x/ pages, including matching
embedded frames. They inspect spreadsheet layout, including Excel's row and
column size data, and may sample rendered canvas pixels to locate cell boundaries.
No spreadsheet values or
formatting are changed, and no data is transmitted by the extension. The only
API permission requested is storage.

See the [full privacy policy](PRIVACY.md). Credits and a privacy summary are also
available from **About, credits & privacy** in the popup.

## Development and checks

The extension uses plain JavaScript and bundled local assets; no compilation or
dependency installation is required.

Open [tests/hover.html](tests/hover.html) in a browser to run the existing
spreadsheet fixtures. The page reports its assertion count or the first failure.
It covers hover borders, Excel with gridlines and headings hidden, separate
canvas layers and headers, transparent grid lines, variable cell sizes, zoom,
scrollbar exclusion, frozen panes, delayed selection paints, scroll settling,
scheduling, and Excel document IDs when Firefox blocks query-string iterators.

Run the release-package checks with Python 3.10 or later:

    python -m unittest discover -s tests -p "test_*.py"

These checks do not verify current live Google Sheets or Excel Online interfaces.
Excel hover detection uses its rendered tiles' row and column geometry, including
when gridlines and headings are hidden. Other canvas detection paths need readable
pixels and detectable separators. If neither source is available for an axis,
that hover axis is omitted while selected-cell highlighting remains available.

## Packaging and publication

    python tools/package.py
    python tools/package.py --browser all

Packages appear in dist/. Each contains only runtime assets, privacy information,
and licence notices. The Firefox build uses its own manifest and extension ID.
See [PUBLISHING.md](PUBLISHING.md) for release steps, remaining publication tasks,
and a draft store description.

## Licence and credits

[MIT License](LICENSE). Copyright &copy; 2024 matsu7089; modifications copyright
&copy; 2026 Luis Carvalho. The original licence and attribution are retained.

The bundled color picker is Huebee by Metafizzy; see
[third-party notices](THIRD_PARTY_NOTICES.md). The Pointer Guides icon was created
for this fork; its [source artwork and generation prompt](images/source/README.md)
are included. This fork is maintained independently of the original author.
