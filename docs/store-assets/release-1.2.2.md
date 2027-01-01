# Spreadsheet Crosshair 1.2.2

## GitHub release notes

Fixed an issue in private windows where switching worksheets while a save was in progress could show the previous sheet’s guide settings.

Fixed a CryptPad issue in private windows where reopening the settings popup in the same tab reset the selected guide and scroll position.

Fixed the “Spreadsheet not ready yet” message on WPS data tables, dashboards and AirPage tabs. The toolbar now opens the start page on those tabs.

Closing several tabs while their toolbar icons load no longer triggers a missing-tab warning in Chrome.

The Pattern spacing hint now explains how the slider changes the length of the black and white segments along cell borders.

If you're updating from Chrome Web Store 1.2.0, you also get temporary Incognito guide settings. Allow Incognito access to share those settings across Incognito windows until you close the last one. The Excel home page now opens the start page immediately.

Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/spreadsheet-crosshair/gcggdojfkjjdfgmihpbhmgnfhheedljp) or [Firefox Add-ons](https://addons.mozilla.org/addon/spreadsheet-crosshair/). The Chrome ZIP also works in Edge and Brave. The unsigned Firefox ZIP is for temporary installation through about:debugging.

## Pre-commit checks

Both 93-file ZIPs [rebuilt byte for byte](firefox/source-build.md) from the optional
source archive. All 16 Python tests and 12 browser fixtures passed. Firefox's
checkerboard sizing assertion failed once at 260 px and passed on a full rerun.

- **Firefox** — The packaged extension restored the selected guide and scroll
  position after a full private CryptPad popup reload. Closing the tab removed
  the view. Private workbook and worksheet settings survived a second window
  and cleared after the last private window closed.
- **Chrome toolbar** — Closing 18 tabs during icon updates produced 18 missing-tab warnings before the fix and zero with the rebuilt Chrome ZIP. A live tab still received its toolbar state.
- **Chrome** — Incognito settings survived a service worker restart, a reload
  and a second window. The final window cleared the session without changing
  regular settings. The first run timed out during browser shutdown. The repeat
  completed cleanly.
- **WPS** — The maintainer verified AirPage while signed in. Browser fixtures
  covered returning to the worksheet and a grid that was still loading.
- **Firefox lint** — The extracted upload ZIP produced zero errors, two warnings
  and zero notices. The warnings cover Android manifest compatibility for the
  desktop build and the fixed workbook list template. The [previous audit](firefox/audit.md#licensing-and-lint)
  explains both warnings. Check the actual upload results in the Add-ons Developer Hub.

## Store handoff

- **Chrome Web Store** — Update the existing 1.2.0 item with the Chrome ZIP. The 11 listing descriptions have no older release number. Check the live policy link and privacy disclosures against the [policy](../../PRIVACY.md).
- **Firefox Add-ons** — Update the listed 1.2.1 item with the unsigned Firefox ZIP. Use the [version notes](firefox/release-notes-en.txt), [policy](firefox/privacy-policy-en.md) and [reviewer instructions](firefox/listing-fields.md). Keep the working sample links in the private reviewer field.
- **GitHub** — After tagging, check that the draft's two runtime ZIPs match the tested files. Publish only the GitHub release notes above. The Firefox listing provides the signed install.
