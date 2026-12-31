# Reproducing the unsigned Firefox package

The shipped first-party scripts and styles are directly readable. The packager selects files and normalises text. There is no transpilation, minification or generated executable bundle. On the [source question](https://extensionworkshop.com/documentation/publish/source-code-submission/), choose No for obscured or generated code. Keep the upstream release links in reviewer notes. If AMO asks for a separate source file, use the matching archive below.

- Optional reviewer source — `.DEV/amo121-excel/spreadsheet-crosshair-1.2.1-source.zip`, 98 entries, SHA-256 `5ebb0d1105aae0568b7f9d06d8197f1ecaf1f8c29b964a10b70a4674d333d8a5`.
- Version 1.2.1 from commit b03b451, based on v1.2.0. The optional source contains all package inputs, both manifests, declarations, the packager, README.md and SOURCE_INFO.json. The v1.2.1 tag includes the same runtime files and later documentation changes.
- Extract into a fresh directory. From its root on Windows x64, run the following with Python 3.10+ and the standard library. Tested with Python 3.13.14. Linux and macOS can use python3. No installation of JavaScript dependencies or network access is needed.

```sh
python tools/package.py --browser firefox --tag v1.2.1
```

The build from the extracted archive reproduced all 93 files and the unsigned ZIP byte for byte. SHA-256 bdc6a2286c2fa585e7626c3337c5221538adc0b5c73b5db5cbe5527c0534c770. If compression differs, compare every decompressed path and byte. The tag argument checks the manifest version locally. No Git checkout or network is needed.


The same extracted tree also reproduced the local Chrome candidate (.DEV/amo121-excel/packages/spreadsheet-crosshair-1.2.1-chrome.zip, SHA-256 080007b851919573669f83fd2a1f71e4483d316affdf1f54b23d13abc62c8a59). Chrome uses manifest.json and the MV3 service worker. For the Chrome check run the same command with the browser argument chrome. The Chromium ZIP belongs to its own store. Supply the Firefox ZIP in AMO.
