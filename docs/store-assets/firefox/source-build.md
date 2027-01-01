# Reproducing the unsigned Firefox package

The shipped first-party scripts and styles are directly readable. The packager selects files and normalises text. There is no transpilation, minification or generated executable bundle. On the [source question](https://extensionworkshop.com/documentation/publish/source-code-submission/), choose No for obscured or generated code. Keep the upstream release links in reviewer notes. If AMO asks for a separate source file, use the matching archive below.

## 1.2.2 release candidate

Extract `.DEV/release-122/spreadsheet-crosshair-1.2.2-source.zip` (98 files) into an empty directory.
From the extracted root run these commands with Python 3.10+ and its standard library.

~~~sh
python tools/package.py --browser firefox --tag v1.2.2
python tools/package.py --browser chrome --tag v1.2.2
~~~

Both builds reproduced the following 93-file runtime ZIPs byte for byte on Windows.
The tag argument checks the manifest version locally. No Git checkout or network
is needed. If compression differs, compare the uncompressed paths and bytes.

| File | SHA-256 |
| --- | --- |
| `spreadsheet-crosshair-1.2.2-firefox.zip` | `ed95e91a585d139b407fa47888da3a797a26ac2857afa23308e3db24e252b4f2` |
| `spreadsheet-crosshair-1.2.2-chrome.zip` | `7243a7d67c89cefbb7e6462df137b09c382376c0d4c511aa456987d749d77c6e` |
| `spreadsheet-crosshair-1.2.2-source.zip` | `124b5672aebdfc10b646e0fb0818c7a20e59ed338f0fe3ab5b7b2b2eeb86edb0` |

The unsigned Firefox ZIP goes to Mozilla. Chrome uses the Chrome ZIP. The optional
source archive is for the separate source field only. The [1.2.1 record](audit.md)
covers the previous release.
