# Browser-store submission materials

This folder holds version-controlled materials for browser-store listings.
Keep assets in a subfolder for their target store. These files are separate from
the website's product screenshots and are excluded from extension ZIPs by the
packager's runtime-file list.

Publisher: **LuMiCa Tools**. Product: **Spreadsheet Crosshair**.

## Chrome publication: 1.1.1

Version **1.1.1** was published in the
[Chrome Web Store](https://chromewebstore.google.com/detail/spreadsheet-crosshair/gcggdojfkjjdfgmihpbhmgnfhheedljp)
on **21 December 2026**, under **LuMiCa Tools**. The listing's description and
five 1280 × 800 screenshots matched the prepared assets in the
[1.1.1 tag](https://github.com/LuisMiCa/spreadsheet-crosshair/tree/v1.1.1/docs/store-assets/chrome).

- Item ID: `gcggdojfkjjdfgmihpbhmgnfhheedljp`.
- Source: tag `v1.1.1`, commit `63222ebbfc8082f28ed62d33ba184bfb882893a2`.
- Uploaded Chrome ZIP SHA-256: `c677b255a01253c07d0e726b078ce2d4c8fab466b50362aca6dcac30d70ef59a`.

Chrome's Enhanced Safe Browsing trust status is separate from store approval.
The [installation guide](../../README.md#enhanced-safe-browsing-warning) explains
the warning that users may see for a new publisher. Store approval does not grant
that trust status immediately.

Version 1.1.1 revises the short package summaries in all 11 languages and the
English listing description to address the Chrome Web Store's Yellow Argon
keyword-spam rejection. It removes provider-name lists from those descriptions;
compatibility details remain on the linked project website. The controls,
functionality and permissions are unchanged from 1.1.0.

Website and store assets are excluded from extension ZIPs. The localized short
summaries are packaged in `_locales/*/messages.json`, so their revision requires
new packages with an incremented version. The validated 1.1.1 Chrome package was
used for the approved listing. Keep published release files and tags unchanged,
and record the hashes of future uploads. Local commits do not publish a GitHub
release or submit either package to a browser store.

## Published version 1.2.2

[Chrome Web Store](https://chromewebstore.google.com/detail/spreadsheet-crosshair/gcggdojfkjjdfgmihpbhmgnfhheedljp) updated from 1.2.0 and
[Firefox Add-ons](https://addons.mozilla.org/addon/spreadsheet-crosshair/) updated from 1.2.1.
The [release record](release-1.2.2.md) covers both stores, the
[GitHub release](https://github.com/LuisMiCa/spreadsheet-crosshair/releases/tag/v1.2.2) and the website.

The [English Chrome description](chrome/description-en.txt) and
[English Firefox summary](firefox/summary-en.txt) match the published listings.
Chrome kept the five 1.2.0 screenshots. Firefox kept the three
[1.2.1 screenshots](firefox/screenshots/README.md).

## Chrome Web Store assets for 1.2.0

| File | Purpose | Specification |
| --- | --- | --- |
| [chrome/description-en.txt](chrome/description-en.txt) and [localized descriptions](chrome/) | Paste each description into the matching Chrome Web Store language | One `description-<locale>.txt` per interface language. The short summary comes from the package’s locale catalog. |
| [chrome/icon128.png](chrome/icon128.png) | Upload to the listing's Store icon field | 128 × 128 px RGBA PNG; centered 96 × 96 px artwork with 16 px transparent margins |
| [chrome/icon128.svg](chrome/icon128.svg) | Editable source for the store icon | 128 × 128 px transparent canvas with the existing detailed icon artwork scaled uniformly |
| [Chrome screenshots](chrome/screenshots/README.md) | Upload in numeric filename order | Five 1280 × 800 px RGB PNGs showing the 1.2.0 extension |
| [chrome/small-promo-tile.png](chrome/small-promo-tile.png) | Upload to the Small promo tile field | 440 × 280 px RGB PNG |
| [chrome/small-promo-tile.svg](chrome/small-promo-tile.svg) | Editable source for the Cobalt tile | Blue Selected highlight, clear center cell, and patterned Hovered guide |

The icon retains the design, colours and outline from
[`images/source/icon.svg`](../../images/source/icon.svg). Its original artwork
occupies a 120 × 120 px raster bounding box at coordinates 4–123. The store SVG
maps that region into a 96 × 96 px area at coordinates 16–111. The PNG is rendered
directly from this vector source rather than resampling the runtime PNG.

The hover crosshair uses alternating black and white, square-ended segments to
match the extension's Patterned Lines appearance.
The arms have a shared white center, and their black end segments meet the frame.

Export the store SVG at **128 × 128 px**, with a transparent background, when
regenerating its PNG. If the main icon changes, update the store SVG from the
same artwork and regenerate the PNG. The runtime icons and website icon have
their own exports; `tools/render_icons.py` does not regenerate this store asset.

See Google's [store icon guidance](https://developer.chrome.com/docs/webstore/images#icons).
Future store-sized screenshots and promotional tiles belong in this subfolder;
check their current dimensions and content requirements before adding them.
