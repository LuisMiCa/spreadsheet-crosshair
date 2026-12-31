[Spreadsheet Crosshair](../README.md)

# Installation

[Chrome Web Store](#install-from-the-chrome-web-store) · [Firefox Add-ons](#install-from-firefox-add-ons) · [GitHub downloads](#install-from-github) · [Build from source](#building-from-source)

## Browser compatibility

Supported desktop browsers are **Chrome**, **Microsoft Edge**, **Brave**, and
**Firefox**. Brave has been manually tested alongside Chrome and Edge. Other
Chromium-based desktop browsers have not been verified.

Store installations update automatically. GitHub downloads update manually.

## Install from the Chrome Web Store

Open the [Spreadsheet Crosshair listing](https://chromewebstore.google.com/detail/spreadsheet-crosshair/gcggdojfkjjdfgmihpbhmgnfhheedljp)
in Chrome, Microsoft Edge or Brave on desktop.

1. Select the store's install button: **Add to Chrome**, **Get** or **Add to Brave**,
   depending on the browser. Edge may ask you to allow extensions from other stores.
2. Review the requested permissions and confirm installation.
3. Open or reload a supported spreadsheet, then click the extension icon to open
   its settings. You can pin the icon using the browser's Extensions menu.

Store installations receive automatic updates. For browser-specific instructions,
see [Microsoft Edge help](https://support.microsoft.com/en-us/edge/add-turn-off-or-remove-extensions-in-microsoft-edge)
and [Brave help](https://support.brave.app/hc/en-us/articles/360017909112-How-can-I-add-extensions-to-Brave).

### Enhanced Safe Browsing warning

With Chrome's Enhanced protection enabled, you may see **"This extension is not
trusted by Enhanced Safe Browsing"** during installation or on the extensions page.
This trust status is separate from store approval. Google says new developers
generally take a few months to become trusted. The warning alone is not a malware
verdict. Review the extension's permissions and source when deciding whether to
install it. See
[Google's explanation](https://support.google.com/chrome/answer/2664769?hl=en#zippy=%2Cinstall-with-enhanced-protection).

## Install from Firefox Add-ons

1. Open [Spreadsheet Crosshair on Firefox Add-ons](https://addons.mozilla.org/addon/spreadsheet-crosshair/) in desktop Firefox 140 or later.
2. Click **Add to Firefox**, review the requested permissions and confirm the installation.
3. Open or reload a supported spreadsheet. Click the extension icon in the Firefox
   toolbar to adjust the guides. If needed, grant access to the editor and reload the sheet.

The signed extension stays installed across restarts. Firefox handles updates
when automatic updates are enabled. To use the guides in private windows, enable
**Run in Private Windows** in the extension's settings in Add-ons Manager.

## Install from GitHub

Open [GitHub Releases](https://github.com/LuisMiCa/spreadsheet-crosshair/releases)
and expand **Assets** for the version you want to try. Download the package
ending in **`-chrome.zip`** for Chrome, Microsoft Edge or Brave, or
**`-firefox.zip`** for Firefox. These packages are ready to load; Python is only
needed when building from source. GitHub's automatic **Source code (zip)** download is the repository
archive and contains the Chrome manifest, so Firefox users should use the
Firefox release asset.

### Chrome, Microsoft Edge and Brave

1. Extract the `-chrome.zip` package into a folder you intend to keep.
2. Open `chrome://extensions` in Chrome, `edge://extensions` in Edge, or
   `brave://extensions` in Brave.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select the extracted folder containing
   `manifest.json`.
5. Open or reload a supported spreadsheet, then click the extension icon to
   open its settings. You can pin the icon using the browser's Extensions menu.

The unpacked extension stays installed across browser restarts. Keep its folder
in place: the browser loads the files from that location. To update, extract the
new package into the same folder, click **Reload** on the extensions page, and
reload your spreadsheet tabs. GitHub installations currently update manually.

### Private windows in Firefox and Chrome

To use the guides in a private window, open **Add-ons and themes**, select
**Spreadsheet Crosshair** and set **Run in Private Windows** to **Allow**.
Reload any sheets already open there. In Chrome, open `chrome://extensions`,
choose **Details** for Spreadsheet Crosshair and turn on **Allow in incognito**.
[Private guide settings](settings.md#private-windows) last until the last private
window in that browser profile closes.

### Firefox: temporary installation

The `-firefox.zip` package is unsigned and can be loaded for
testing in ordinary Firefox:

1. Download the `-firefox.zip` package and leave it zipped.
2. Open `about:debugging#/runtime/this-firefox`.
3. Choose **Load Temporary Add-on** and select the ZIP.
4. Open or reload a supported spreadsheet and click the extension icon.
5. Allow access to the matching spreadsheet sites when Firefox asks. Excel can
   use both `excel.cloud.microsoft` and `officeapps.live.com` for editor frames.

**Firefox removes temporary add-ons when it restarts.** Repeat steps 2–3 after
each restart. Using **Load Temporary Add-on** has this behavior in Developer
Edition and Nightly too. For everyday use, install the signed extension from
[Firefox Add-ons](https://addons.mozilla.org/addon/spreadsheet-crosshair/).

### Firefox: persistent installation for testing

Advanced testers can keep an unsigned build installed in **Firefox Developer
Edition** or **Firefox Nightly**. Use a separate testing profile because the
following preference disables add-on signature enforcement for that profile.
Ordinary Firefox Release does not support this bypass.

1. Open Developer Edition or Nightly with your testing profile.
2. Open `about:config`, find `xpinstall.signatures.required`, and set it to `false`.
3. Make a copy of the `-firefox.zip` package and change the copy's extension to
   `.xpi`, for example `spreadsheet-crosshair-VERSION-firefox-unsigned.xpi`.
   An XPI is a ZIP with a different filename extension; renaming it does not sign it.
4. Open `about:addons`, use the gear menu, and choose **Install Add-on From File**.
5. Select the unsigned XPI and accept the installation prompts, then reload your
   spreadsheet tabs. This installation stays installed after a browser restart.

Use **Install Add-on From File** for this method. Loading the same build through
`about:debugging` still creates a temporary installation. The Firefox package
already includes the fixed add-on ID needed for persistent testing.

### Firefox: signed release

The Firefox ZIP on GitHub is an unsigned test build. For the signed release,
install from [Firefox Add-ons](https://addons.mozilla.org/addon/spreadsheet-crosshair/). If you previously used a
temporary copy, remove it in `about:debugging` before installing the listed version.

### Building from source

Chrome, Edge and Brave can load a checkout of this repository directly using
**Load unpacked**. For Firefox, use Python 3.10 or later to build the Firefox-specific
package:

```sh
python tools/package.py --browser firefox
```

Load the resulting `dist/*-firefox.zip` using the relevant Firefox instructions
above. Reload the extension and the spreadsheet tab after making changes. If
Firefox holds a loaded ZIP open, remove the temporary add-on and close Firefox
before rebuilding that same ZIP, then reopen Firefox and load the rebuilt file.

See Mozilla's instructions for [temporary installation](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/),
[persistent development testing](https://extensionworkshop.com/documentation/develop/testing-persistent-and-restart-features/)
and [signing for self-distribution](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/).

A separate installation has its own local preferences. Settings from the original
extension do not transfer automatically. Running both extensions on the same page
may cause overlapping highlights; disable the original when trying this fork.
