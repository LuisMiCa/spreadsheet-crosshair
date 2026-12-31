# Firefox gallery and public captions

Use the following order. Paste only the caption into the caption field.

1. [01-firefox-live-guides.png](01-firefox-live-guides.png) ? Follow the blue selection across the measurements while patterned lines track the pointer.
2. [02-firefox-selected-settings.png](02-firefox-selected-settings.png) ? Read the test time for sample DEMO-T013 with Selected area strength at 40%.
3. [03-firefox-hovered-settings.png](03-firefox-hovered-settings.png) ? Compare the tolerance in orange with the selected density in blue. Adjust Hovered area strength independently.

## Capture details

The three PNGs show the **Test measurements** worksheet of the sample workbook in ONLYOFFICE DocSpace. Firefox captured a 1440 ? 900 viewport on Windows on 27 December 2026. A fresh signed-out profile loaded the unsigned 1.2.1 Firefox package temporarily. The browser address bar, share link and account details are outside the captures. The maintainer created the sample data with Codex. The measurements and sample IDs are fictitious. All three images show ONLYOFFICE. The public Zoho example is used separately for testing.

The editor used its Light theme and 100% zoom. The extension used its packaged English panel. Marionette selected cells, moved the pointer and adjusted the extension through its settings messages. Firefox omitted the system pointer from its captures. Images 1 and 3 include a Windows arrow added inside K20 to show where the pointer hovered. Firefox captured the guides and settings panel directly.

| Image | Selected guide | Hovered guide |
| --- | --- | --- |
| 1 | G12, blue fill at 25% opacity | K20, patterned lines at 78% opacity and 2 px thickness |
| 2 | I17, blue fill at 34% opacity | Off |
| 3 | G12, blue fill at 25% opacity | K20, orange fill at 32% opacity |

Both area strengths are 40%. The settings panel sits to the right of the Length check column. The screenshots use the current Firefox ZIP identified in the [build guide](../source-build.md).

Retain the existing icon set. Upload [64 px](../icons/icon64.png) first. It is the previous browser-rendered export of [the vector master](../icons/icon.svg). The [32 px](../icons/icon32.png) and [128 px](../icons/icon128.png) copies match the tagged runtime PNGs. The SVG matches the working master. PNG dimensions checked and 64 px visually inspected. See [checksums](capture-manifest.json) and [Mozilla guidance](https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/).
