# <img src="docs/assets/icon128.png" width="36" alt=""> Spreadsheet Crosshair

Follow a row across a wide table or a column down a long sheet without losing
your place. One guide tracks your selection and a second follows your pointer.
Neither changes the values or formatting in your spreadsheet.

| Install | Explore |
| --- | --- |
| [**Chrome Web Store**](https://chromewebstore.google.com/detail/spreadsheet-crosshair/gcggdojfkjjdfgmihpbhmgnfhheedljp) for Chrome, Edge and Brave | [Watch the one-minute demo](https://luismica.github.io/spreadsheet-crosshair/#demo) |
| [**Firefox Add-ons**](https://addons.mozilla.org/addon/spreadsheet-crosshair/) for Firefox 140+ | [Visit the project website](https://luismica.github.io/spreadsheet-crosshair/) |
| [**GitHub releases**](https://github.com/LuisMiCa/spreadsheet-crosshair/releases) for manual installation | [Browse the screenshot gallery](https://luismica.github.io/spreadsheet-crosshair/#screenshots) |

[![Spreadsheet Crosshair in Google Sheets with a purple crosshair around G8 and separate lines at the pointer](docs/store-assets/chrome/screenshots/01-overview.png)](docs/store-assets/chrome/screenshots/01-overview.png)

Works with **Google Sheets**, **Microsoft Excel Online**, **ONLYOFFICE DocSpace**,
**CryptPad**, **Zoho Sheet**, and **WPS Sheets**.
[Supported editors and link formats](guides/editors.md)

<a name="browser-compatibility"></a>
<a name="install-from-the-chrome-web-store"></a>

## Get started

1. Install the extension from the store for your browser.
2. Open or reload a spreadsheet. Select a cell, then move your pointer to another row. The filled row follows your selection and patterned lines follow your pointer.
3. Click the coloured extension icon to open settings. Choose **Selected** or **Hovered**, then click a cell in the diagram for a filled highlight or an edge for a line.

<a name="install-from-github"></a>
<a name="firefox-persistent-installation-for-testing"></a>
<a name="enhanced-safe-browsing-warning"></a>

**Other installation options**

- [Manual installation from GitHub](guides/installation.md#install-from-github)
- [Persistent Firefox testing](guides/installation.md#firefox-persistent-installation-for-testing)
- [Chrome Safe Browsing warning](guides/installation.md#enhanced-safe-browsing-warning)

<a name="features"></a>
<a name="settings-panel-and-scopes"></a>

## Customise your guides

| Goal | Setting |
| --- | --- |
| Read the cell under a highlight | Lower **Selected area strength** or **Hovered area strength**. Each starts at 40%. At 0% the centre is clear. [See the controls](guides/settings.md#adjust-the-highlight-inside-a-cell). |
| Keep a different setup for one sheet | Choose **Worksheet** to override the workbook or global settings. [How scopes work](guides/settings.md#global-workbook-and-worksheet-settings). |
| Switch between rows, columns and both | Assign [keyboard shortcuts](guides/settings.md#keyboard-shortcuts) to cycle each guide independently. |
| Return to a workbook | Open **Recent / Open** to switch tabs or reopen up to 10 [recent spreadsheets](guides/settings.md#recent-and-open-spreadsheets). |

- [Full settings guide](guides/settings.md)
- [All five Chrome screenshots](docs/store-assets/chrome/screenshots/README.md)

## Privacy and permissions

The extension processes spreadsheet layout on your device. Settings and recent
workbook links stay in your browser. You can clear the list or turn off
**Remember recent spreadsheets**. The extension sends no data to the developer.

- [How permissions are used](guides/editors.md#privacy-and-permissions)
- [Privacy policy](PRIVACY.md)

## Support and contributions

| Support | Project resources |
| --- | --- |
| [Report an issue](https://github.com/LuisMiCa/spreadsheet-crosshair/issues) | [Contributing](CONTRIBUTING.md) |
| [Email support](mailto:lumica.tools@gmail.com) | [Development, testing and packaging](guides/development.md) |
| [Suggest a translation correction](https://github.com/LuisMiCa/spreadsheet-crosshair/issues/new?template=translation.yml) | [Store materials](docs/store-assets/README.md) |

## How this fork is developed

Most of this fork was developed with AI coding assistants. I describe the
changes I want, test them in spreadsheets and use what I find to guide the
next round of edits.

## Licence and credits

[MIT License](LICENSE). Copyright &copy; 2024 matsu7089; modifications copyright
&copy; 2026 Luis Carvalho. The original licence and attribution are retained.

The bundled colour picker is Coloris by Mohammed Bassit; see
[third-party notices](THIRD_PARTY_NOTICES.md). The extension icons were created
for this fork; their [SVG masters and export instructions](images/source/README.md)
are included. This fork is maintained independently of the original author.

Maintained by **Luis Carvalho**. This is an independent fork of
[Sheets Row Highlighter](https://github.com/matsu7089/sheets-row-highlighter)
by [matsu7089](https://addons.mozilla.org/ja/firefox/user/16565021/).
See [NOTICE](NOTICE) for attribution and a description of the changes.
