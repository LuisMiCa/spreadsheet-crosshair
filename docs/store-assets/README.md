# Browser-store submission materials

This folder holds version-controlled materials for browser-store listings.
Keep assets in a subfolder for their target store. These files are separate from
the website's product screenshots and are excluded from extension ZIPs by the
packager's runtime-file list.

Publisher: **LuMiCa Tools**. Product: **Spreadsheet Crosshair**.

## Release preparation: 1.1.1

Version 1.1.1 revises the short package summaries in all 11 languages and the
English listing description to address the Chrome Web Store's Yellow Argon
keyword-spam rejection. It removes provider-name lists from those descriptions;
compatibility details remain on the linked project website. The controls,
functionality and permissions are unchanged from 1.1.0.

The store icon and five current Chrome screenshots remain suitable for this
release. The [screenshots and crop notes](chrome/screenshots/README.md)
record the five maintainer-provided captures selected on 19 December 2026, their
recommended listing order, and their exact 1280 × 800 pixel crops. They show the
actual 1.1.0 extension with a live Google Sheets workbook, patterned Hovered
guides, Selected customization, sticky controls, the new selection options and
service launchers. Optional promotional tiles remain to be prepared if desired.
The website's controls and demonstration video also show 1.1.0. Its images have
their own dimensions and provenance; use the store-sized screenshots here for
the listing.

Website and store assets are excluded from extension ZIPs. The localized short
summaries are packaged in `_locales/*/messages.json`, so their revision requires
new packages with an incremented version. Use the validated 1.1.1 packages for
resubmission and record the hashes of the exact files uploaded. Retain the
published 1.1.0 packages. Local commits do not publish a GitHub release or submit
either package to a browser store.

## Chrome Web Store

| File | Purpose | Specification |
| --- | --- | --- |
| [chrome/description-en.txt](chrome/description-en.txt) | Paste into the default English listing's Description field | Detailed listing text; the short Summary from package comes from the locale catalog |
| [chrome/icon128.png](chrome/icon128.png) | Upload to the listing's Store icon field | 128 × 128 px RGBA PNG; centered 96 × 96 px artwork with 16 px transparent margins |
| [chrome/icon128.svg](chrome/icon128.svg) | Editable source for the store icon | 128 × 128 px transparent canvas with the existing detailed icon artwork scaled uniformly |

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
