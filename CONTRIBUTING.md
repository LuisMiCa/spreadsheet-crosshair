# Contributing to Spreadsheet Crosshair

Source code: https://github.com/LuisMiCa/spreadsheet-crosshair

Report bugs, propose features, and suggest translation corrections through
[GitHub Issues](https://github.com/LuisMiCa/spreadsheet-crosshair/issues).

**Email support:** [lumica.tools@gmail.com](mailto:lumica.tools@gmail.com).
Use email if you don't have a GitHub account or prefer not to create one just to
report an issue. You can also send feature suggestions and translation corrections.

Pull requests are welcome. For a larger change, describe the intended behavior
in an issue first so the implementation can be discussed.

## Local setup

Clone this repository and open its directory:

```sh
git clone https://github.com/LuisMiCa/spreadsheet-crosshair.git
cd spreadsheet-crosshair
```

There are no runtime dependencies to install. JavaScript and CSS are shipped
directly. Load the directory using **Load unpacked** in Chrome, Microsoft Edge or
Brave.

For the signed release, use [Firefox Add-ons](https://addons.mozilla.org/addon/spreadsheet-crosshair/).
To test local changes in Firefox, use Python 3.10 or later to build the Firefox ZIP and load it as a
temporary add-on at `about:debugging#/runtime/this-firefox`:

```sh
python tools/package.py --browser firefox
```

Firefox removes temporary add-ons when it restarts. To test across restarts,
follow the [persistent installation instructions](guides/installation.md#firefox-persistent-installation-for-testing)
for Developer Edition or Nightly. The [GitHub installation guide](guides/installation.md#install-from-github)
also explains how to load unsigned release packages.

Reload the extension and the spreadsheet tab after making changes. See the [editor guide](guides/editors.md), [settings guide](guides/settings.md)
and [live testing instructions](guides/development.md#live-testing-and-zoom).

## Checks

```sh
python tools/build_site.py
python -m unittest discover -s tests -p "test_*.py"
python tools/check_browser.py
python tools/package.py --browser all
```

The browser fixtures use an installed Chromium browser and a temporary profile.
Run checks relevant to the change, and describe the validation in the pull request.
The Chrome package also serves Microsoft Edge and Brave. Firefox uses its own
manifest.
Keep the Firefox extension ID stable and the data declaration consistent with
what the extension actually does.

## Translations

Translations were made with AI; corrections from speakers of each language are
appreciated. Use the translation issue form if you prefer not to edit files.
Include the language, existing wording, suggested wording, and where it appears.

Catalogs live in `_locales/<locale>/messages.json`. English is the reference;
Portuguese (Portugal and Brazil), Spanish, French, German, Italian, Japanese,
Simplified and Traditional Chinese, and Hindi are currently available.

- Keep message keys and substitution tokens such as `$1`, `$2`, `{s}` and `{v}`.
- Save UTF-8 text and preserve product names such as Spreadsheet Crosshair.
- Use consistent spreadsheet terms for rows, columns, workbooks and worksheets.
- Keep control labels concise and check the narrow settings window. Help text,
  accessible labels and shortcut descriptions should be translated too.
- For a new locale, also update the picker in `scripts/I18n.js` and the locale
  coverage in the packaging and localization checks.

## Website

The GitHub Pages files are in `docs/`. Control screenshots are direct captures of
the actual extension; see `docs/assets/screenshots/README.md` for their provenance.
The demonstration video and edited custom poster are documented separately in
`docs/assets/videos/README.md`.
The design follows the TreeX4GD website. Keep website resources local, retain
the font licences, and preserve the relative links used by the GitHub project URL.

Edit `PRIVACY.md` for extension privacy text and `tools/site/privacy.html` for the
public policy page's layout and website-hosting disclosure. Run
`python tools/build_site.py` after policy, icon or manifest-version changes, then
`python tools/build_site.py --check`. Run the website browser checks with
`python tools/check_browser.py website`.

## Licence and attribution

Contributions are distributed under this project's MIT License. Retain the
original copyright and credits for matsu7089, the fork's maintainer, and bundled
third-party components. See LICENSE, NOTICE and THIRD_PARTY_NOTICES.md.
