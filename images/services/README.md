# Service icons

ONLYOFFICE, CryptPad, Zoho Sheet, and WPS Sheets use unmodified spreadsheet favicons,
matching their browser-tab symbols. These files are bundled locally; the
extension never requests icons from the services at runtime.

| File | Source | SHA-256 |
| --- | --- | --- |
| `onlyoffice.ico` | https://raw.githubusercontent.com/ONLYOFFICE/web-apps/master/apps/spreadsheeteditor/main/resources/img/favicon.ico | `286fb8b24972fd097838fb807fdbd2aa69c1688431b2a186aa5bc2abf610f38c` |
| `cryptpad.png` | https://cryptpad.fr/customize/favicon/main-favicon-sheet.png | `26b74f5b7875d8618a5f314e3fd4f2a13a54198ef3b7b8ae61db763869801ba0` |
| `zoho.ico` | https://static.zohocdn.com/sheet/cdn_static/images/favicon.fd1a0ec9def8f9d6d9cb71c842ceb8da.ico | `1b90b346fb888085a0c6261389d9295eac29075f719ad817f6d39c2769d9135a` |
| `wps.png` | https://global-static.wpscdn.com/docs/weboffice-static/js/images/favicon_s.5c7bad88.png | `69a60fe06925aef24ff998322be17867b822e02f5a977ccf6f50260bca99e34f` |

Retrieved 12 December 2026. ICO files retain their original resolution variants;
CryptPad's transparent PNG is unchanged at 512 by 512 pixels; WPS's is 32 by 32. The browser scales
the icons for the 24-pixel launcher and workbook-list slots.

Credits, source links, and applicable licence information are recorded in
`../../THIRD_PARTY_NOTICES.md`. Upstream ONLYOFFICE and CryptPad licence copies
are kept alongside these assets and included in both browser packages.
