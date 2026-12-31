# Developer Hub field map

**Firefox 1.2.1 is listed.** Use this field map when editing the existing listing. [Mozilla instructions](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/)

## Upload and reviewer-only fields

| Field | Entry |
| --- | --- |
| Distribution | On this site (listed). Desktop Firefox only. The Windows builds were exercised here. Confirm intended OS coverage. |
| Upload Version | `.DEV/amo121-excel/packages/spreadsheet-crosshair-1.2.1-firefox.zip` (unsigned, 272,879 bytes). The signed download is available from the public listing. |
| Source code | Select **No** for transformed or unreadable code. If asked to supply source, use `.DEV/amo121-excel/spreadsheet-crosshair-1.2.1-source.zip` in the separate source field. [Build](source-build.md) |
| Notes to Reviewer | Paste the local file `.DEV/amo121-excel/AMO-reviewer-notes-PRIVATE.txt` (2,815/3,000 including CRLF line breaks after trimming). It includes all six share links. [Public template](reviewer-notes-en.txt) uses a placeholder for the Zoho viewer and omits the other five links. Keep all six URLs in the private field. |

Keep sign-in and recovery details private. Reviewer notes and the source submission are for Mozilla. Anyone can read files committed here and the tagged project. Use no personal login, private URL or document key in a project file. The maintainer's identity and support address already appear in the public policy and/or notices.

## Private-window access

Allow Firefox to offer its standard **Run in Private Windows** choice. Users can opt in through Add-ons Manager. Test both permission states on the signed build. Check the listing disclosure and [private test](testing-instructions.md#private-window-check).

The last private window is the lifetime boundary. Only temporary guide preferences are shared among private sheets. Include this behaviour in Notes for Reviewers. The dashboard permission remains a user choice.

## Describe Add-on

The listed submission form observed on 27 December 2026 accepts a 250-character summary and up to three categories. Its description guidance recommends putting the key features in the first 250 characters. Paste the Markdown source into the Description and Privacy Policy fields. Both editors show the markup while editing.

The form ends with **Notes to Reviewer** and **Submit Version**. Before clicking, check that the policy includes the Questions section and the reviewer notes include six links and the private-window test. Treat this as the final submission. The observed form has no media, homepage or release notes fields. Check Edit Listing for the homepage, icon and screenshots, and Edit Version for release notes once the entry exists.

## Public fields

Use [summary-en.txt](summary-en.txt) for the short summary. Optional profile text, avatar, display name and author link are public. Keep personal contact details out of the profile unless intended for publication.

| Field | Paste or select |
| --- | --- |
| Author | LuMiCa Tools (verified on the public AMO record). |
| Language | English (US), en-US if offered. The packaged English catalogue uses en. |
| Name | Spreadsheet Crosshair |
| Summary | Highlight selected and hovered rows and columns. |
| Add-on URL | [Public Firefox listing](https://addons.mozilla.org/addon/spreadsheet-crosshair/) |
| Description | [description-en.txt](description-en.txt) |
| Categories | Choose Appearance. The form allows up to three. |
| Homepage | https://luismica.github.io/spreadsheet-crosshair/ |
| Support website | https://github.com/LuisMiCa/spreadsheet-crosshair/issues |
| Support email | lumica.tools@gmail.com (optional public address, verify before use) |
| Licence | MIT. Keep the bundled component and service notices. |
| Experimental | Leave unchecked if comfortable supporting the desktop release. |
| Requires payment, paid service or hardware | Unchecked for this free extension. No purchase is necessary to use the guides. Providers can restrict document access independently. |
| Data collection | Required none, as packaged. Confirm Firefox's displayed data and site permissions. |
| Privacy policy | Tick the policy option and paste [privacy-policy-en.md](privacy-policy-en.md). Check rendered formatting. If a URL is requested use https://luismica.github.io/spreadsheet-crosshair/privacy/ after synchronising it with any fix. |
| Release notes / Version details | [release-notes-en.txt](release-notes-en.txt) |
| Icon | [icon64.png](icons/icon64.png), or [icon128.png](icons/icon128.png) if the uploader requests a larger source. |
| Screenshots | [Three PNGs and captions in order](screenshots/README.md). Check Edit Listing → Media if missing from the first wizard. |

Public listing lengths measured after trimming. Name 21/50, slug 21/30, summary 48/250 with no URL, combined 69/70 for the alternative short form only. Description 2,691/15,000, privacy 14,289/150,000 and release notes 704/3,000. [Field sources and dashboard checks](mozilla-requirements.md)

## After publication

- The [signed installation](audit.md#listed-firefox-build) survived restart. Check the interactive site permission prompts and the next listed update. Firefox handles listed updates when automatic updates are enabled. This manifest omits update_url. Future uploads belong on the existing AMO entry with the same ID and a higher version. [Signing and updates](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)
- Use the [verified Firefox listing](https://addons.mozilla.org/addon/spreadsheet-crosshair/) in GitHub release notes. The README, homepage and installation guides link to AMO. Check the deployed site and updated privacy text after pushing.
- If distributing a signed XPI on GitHub, use Mozilla's actual signed download for that listed version, verify it in a clean standard Firefox profile, and label its separate checksum. Never rename an unsigned ZIP as a signed build. Existing tag workflows publish unsigned builds and need a separate approved step for signed assets. An AMO link alone is sufficient.
