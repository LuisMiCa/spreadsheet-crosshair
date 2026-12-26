# Developer Hub field map

**Local 1.2.1 candidate.** Resolve restricted editor access before submission. Confirm labels, limits and defaults in the authenticated form. [Mozilla instructions](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/)

## Upload and reviewer-only fields

| Field | Entry |
| --- | --- |
| Distribution | On this site (listed). Desktop Firefox only. The Windows builds were exercised here. Confirm intended OS coverage. |
| Upload Version | `.DEV/amo121-excel/packages/spreadsheet-crosshair-1.2.1-firefox.zip` (unsigned, 272,879 bytes). The signed download will be public. |
| Source code | Select **No** for transformed or unreadable code. If asked to supply source, use `.DEV/amo121-excel/spreadsheet-crosshair-1.2.1-source.zip` in the separate source field. [Build](source-build.md) |
| Notes for Reviewers | Paste [reviewer-notes-en.txt](reviewer-notes-en.txt) and add verified access details only here. 2,790/3,000 characters, leaving 210 before additional line breaks. Keep the combined text within the field limit. If the box is absent, check the version's Edit Version page and contact AMO before finalising if access cannot be supplied. |

Keep sign-in and recovery details private. Reviewer notes and the source submission are for Mozilla. Anyone can read files committed here and the tagged project. Use no personal login, private URL or document key in a project file. The maintainer's identity and support address already appear in the public policy and/or notices.

## Private-window access

Allow Firefox to offer its standard **Run in Private Windows** choice. Users can opt in through Add-ons Manager. Test both permission states on the signed build. Check the listing disclosure and [private test](testing-instructions.md#private-window-check).

The last private window is the lifetime boundary. Only temporary guide preferences are shared among private sheets. Include this behaviour in Notes for Reviewers. The dashboard permission remains a user choice.

## Public fields

Use [summary-en.txt](summary-en.txt) for the short summary. Optional profile text, avatar, display name and author link are public. Keep personal contact details out of the profile unless intended for publication.

| Field | Paste or select |
| --- | --- |
| Author | LuMiCa Tools (proposed AMO display name, separate from the Mozilla account). Check public profile and other listed authors. |
| Language | English (US), en-US if offered. The packaged English catalogue uses en. |
| Name | Spreadsheet Crosshair |
| Summary | Highlight selected and hovered rows and columns. |
| Add-on URL | `spreadsheet-crosshair` if available. Confirm the actual slug before linking. |
| Description | [description-en.txt](description-en.txt) |
| Category | Appearance on desktop. Leave Android categories blank. Tags optional, e.g. spreadsheets if available. |
| Homepage | https://luismica.github.io/spreadsheet-crosshair/ |
| Support site | https://github.com/LuisMiCa/spreadsheet-crosshair/issues |
| Support email | lumica.tools@gmail.com (optional public address, verify before use) |
| Licence | MIT. Keep the bundled component and service notices. |
| Experimental | Leave unchecked if comfortable supporting the desktop release. |
| Requires payment, paid service or hardware | Unchecked for this free extension. No purchase is necessary to use the guides. Providers can restrict document access independently. |
| Data collection | Required none, as packaged. Confirm Firefox's displayed data and site permissions. |
| Privacy policy | Tick the policy option and paste [privacy-policy-en.md](privacy-policy-en.md). Check rendered formatting. If a URL is requested use https://luismica.github.io/spreadsheet-crosshair/privacy/ after synchronising it with any fix. |
| Release notes / Version details | [release-notes-en.txt](release-notes-en.txt) |
| Icon | [icon64.png](icons/icon64.png), or [icon128.png](icons/icon128.png) if the uploader requests a larger source. |
| Screenshots | [Three PNGs and captions in order](screenshots/README.md). Check Edit Listing → Media if missing from the first wizard. |

Public listing lengths measured after trimming. Name 21/50, slug 21/30, summary 48/250 with no URL, combined 69/70. Description 2,454/15,000, privacy 14,649/150,000 and release notes 908/3,000. [Field sources and dashboard checks](mozilla-requirements.md)

## After publication

- Verify the real AMO URL, public author, minimum, host prompts, privacy declaration and signed installation in a fresh release profile. Confirm the signed ID and version. Check reloads, restarts and the next listed update. Firefox handles listed updates when automatic updates are enabled. This manifest omits update_url. Future uploads belong on the existing AMO entry with the same ID and a higher version. [Signing and updates](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)
- Proposed copy once live — “Install Spreadsheet Crosshair from Firefox Add-ons. Allow access to your spreadsheet editor and reload open sheets. Firefox handles updates through Add-ons Manager.” Link the verified listing from README.md, guides/installation.md, CONTRIBUTING.md, the project homepage and GitHub release notes. Check translations and the generated website. Clarify that temporary installs disappear on restart and GitHub ZIPs are unsigned manual test builds. Do not expect a temporary profile to migrate preferences automatically.
- If distributing a signed XPI on GitHub, use Mozilla's actual signed download for that listed version, verify it in a clean standard Firefox profile, and label its separate checksum. Never rename an unsigned ZIP as a signed build. Existing tag workflows publish unsigned builds and need a separate approved step for signed assets. An AMO link alone is sufficient.
