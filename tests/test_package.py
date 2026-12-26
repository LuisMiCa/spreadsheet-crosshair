"""Check shipped archives, manifest separation, and release reproducibility."""

import hashlib
import importlib.util
import json
import re
import tempfile
import unittest
from unittest.mock import patch
from fnmatch import fnmatchcase
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("package", ROOT / "tools/package.py")
package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package)


class PackageTests(unittest.TestCase):
    def test_locale_validation_rejects_lost_accents_and_mojibake(self):
        valid = {'example': {'message': 'Células e cálculo. Já abriu a folha? https://example.com/doc?ref=1'}}
        package.validate_locale_text(valid, 'fixture.json')
        for damaged in ['c?lulas', 'defini??es', 'c\ufffdlulas', 'c\u00c3\u00a9lulas']:
            with self.subTest(message=damaged), self.assertRaisesRegex(ValueError, 'extensionDescription'):
                package.validate_locale_text({'extensionDescription': {'message': damaged}}, 'fixture.json')

    def test_locales_have_matching_messages_and_substitutions(self):
        locales = ROOT / '_locales'
        supported = {'en', 'pt_PT', 'pt_BR', 'es', 'fr', 'de', 'it', 'ja', 'zh_CN', 'zh_TW', 'hi'}
        self.assertEqual({path.name for path in locales.iterdir() if (path / 'messages.json').exists()}, supported)
        english = json.loads((locales / 'en/messages.json').read_text(encoding='utf-8'))
        for locale in sorted(supported):
            messages = json.loads((locales / locale / 'messages.json').read_text(encoding='utf-8'))
            with self.subTest(locale=locale):
                self.assertEqual(set(english), set(messages))
                package.validate_locale_text(messages, locale)
                self.assertLessEqual(len(messages['extensionDescription']['message'].encode('utf-16-le')) // 2, 132)
                for key in english:
                    self.assertTrue(messages[key]['message'].strip(), key)
                    self.assertEqual(set(re.findall(r'\$[1-9]|\{[sv]\}', english[key]['message'])),
                                     set(re.findall(r'\$[1-9]|\{[sv]\}', messages[key]['message'])), key)
        used = set()
        for path in [*ROOT.glob('pages/*.html'), *ROOT.glob('scripts/*.js')]:
            source = path.read_text(encoding='utf-8')
            used.update(re.findall(r'data-i18n(?:-(?:title|aria-label|placeholder))?="([\w]+)"', source))
            used.update(re.findall(r"(?:ExtensionI18n\.t|\bt)\('([\w]+)'", source))
        self.assertFalse(used - set(english), f'Missing messages: {used - set(english)}')

    def test_google_sheet_routes_load_the_app_in_frames(self):
        for manifest_file in ("manifest.json", "manifest.firefox.json"):
            manifest = json.loads((ROOT / manifest_file).read_text(encoding="utf-8"))
            for path in ("d/test-id/edit", "d/test-id/preview", "u/2/d/test-id/edit", "d/e/published-id/pubhtml"):
                url = f"https://docs.google.com/spreadsheets/{path}"
                scripts = {name: registration for registration in manifest["content_scripts"]
                           if any(fnmatchcase(url, pattern) for pattern in registration["matches"])
                           for name in registration.get("js", [])}
                for name in ("SheetsActiveCellLocator.js", "main.js"):
                    self.assertTrue(scripts[f"scripts/content/{name}"].get("all_frames"), (manifest_file, url))

    def test_excel_hosts_load_the_app_and_geometry_bridge_in_frames(self):
        urls = (
            "https://excel.cloud.microsoft/",
            "https://excel.cloud.microsoft/x/_layouts/xlviewerinternal.aspx?wopisrc=test",
            "https://excel.officeapps.live.com/x/_layouts/xlviewerinternal.aspx?wopisrc=test",
            "https://excel.officeapps.live.com/x/embedded.aspx",
        )
        for manifest_file in ("manifest.json", "manifest.firefox.json"):
            manifest = json.loads((ROOT / manifest_file).read_text(encoding="utf-8"))
            for url in urls:
                with self.subTest(manifest=manifest_file, url=url):
                    scripts = {
                        name: registration
                        for registration in manifest["content_scripts"]
                        if any(fnmatchcase(url, pattern) for pattern in registration["matches"])
                        for name in registration.get("js", [])
                    }
                    for name, world in (
                        ("ExcelGeometryBridge.js", "MAIN"),
                        ("ExcelActiveCellLocator.js", "ISOLATED"),
                        ("main.js", "ISOLATED"),
                    ):
                        registration = scripts.get(f"scripts/content/{name}")
                        self.assertIsNotNone(registration, f"{name} does not run on {url}")
                        self.assertTrue(registration.get("all_frames"))
                        self.assertEqual(registration.get("world", "ISOLATED"), world)

    def test_wps_has_narrow_registrations_and_a_native_geometry_bridge(self):
        for manifest_file in ("manifest.json", "manifest.firefox.json"):
            manifest = json.loads((ROOT / manifest_file).read_text(encoding="utf-8"))
            for host in ("eu.wps.com", "global.wps.com"):
                for path in ("/l/test-share-1234", "/docs/view/l/test-share-1234", "/cms/docs/d/test-share-1234", "/cms/docs/preview?sid=test-share-1234"):
                    url = f"https://{host}{path}"
                    scripts = {name: registration for registration in manifest["content_scripts"]
                               if any(fnmatchcase(url, pattern) for pattern in registration["matches"])
                               for name in registration.get("js", [])}
                    for name, world in (("WpsSdkGeometry.js", "MAIN"), ("WpsGeometryBridge.js", "MAIN"),
                                        ("WpsActiveCellLocator.js", "ISOLATED"), ("main.js", "ISOLATED")):
                        registration = scripts[f"scripts/content/{name}"]
                        self.assertTrue(registration.get("all_frames"))
                        self.assertEqual(registration.get("world", "ISOLATED"), world)
            for url in ("https://www.wps.com/academy/excel-spreadsheet/", "https://sg.docworkspace.com/d/test-share-1234", "https://eu.wps.com/office/docs/api/private"):
                scripts = {name for registration in manifest["content_scripts"]
                           if any(fnmatchcase(url, pattern) for pattern in registration["matches"])
                           for name in registration.get("js", [])}
                self.assertFalse(scripts, url)

    def test_onlyoffice_uses_separate_editor_and_document_scripts(self):
        for manifest_file in ("manifest.json", "manifest.firefox.json"):
            manifest = json.loads((ROOT / manifest_file).read_text(encoding="utf-8"))
            for url in (
                "https://docs-example.onlyoffice.com/web-apps/apps/spreadsheeteditor/main/index.html",
                "https://docs-example.onlyoffice.com/9.4.0-123/web-apps/apps/spreadsheeteditor/main/index.html",
            ):
                scripts = {
                    name: registration
                    for registration in manifest["content_scripts"]
                    if any(fnmatchcase(url, pattern) for pattern in registration["matches"])
                    for name in registration.get("js", [])
                }
                for name, world in (("OnlyOfficeSdkGeometry.js", "MAIN"), ("OnlyOfficeGeometryBridge.js", "MAIN"),
                                    ("OnlyOfficeActiveCellLocator.js", "ISOLATED"), ("main.js", "ISOLATED")):
                    registration = scripts[f"scripts/content/{name}"]
                    self.assertTrue(registration.get("all_frames"))
                    self.assertEqual(registration.get("world", "ISOLATED"), world)
                bridge_scripts = scripts["scripts/content/OnlyOfficeGeometryBridge.js"]["js"]
                self.assertLess(bridge_scripts.index("scripts/content/OnlyOfficeSdkGeometry.js"),
                                bridge_scripts.index("scripts/content/OnlyOfficeGeometryBridge.js"))
            for url, expected in (
                ("https://docspace-example.onlyoffice.com/doceditor?fileId=1234", {"scripts/content/OnlyOfficeDocumentHost.js"}),
                ("https://www.onlyoffice.com/", set()),
                ("https://docs-example.onlyoffice.com/web-apps/apps/documenteditor/main/index.html", set()),
                ("https://unrelated.example/web-apps/apps/spreadsheeteditor/main/index.html", set()),
            ):
                scripts = {name for registration in manifest["content_scripts"]
                           if any(fnmatchcase(url, pattern) for pattern in registration["matches"])
                           for name in registration.get("js", [])}
                self.assertEqual(scripts, expected, (manifest_file, url))

    def test_cryptpad_editor_frames_and_outer_pages_have_narrow_registrations(self):
        for manifest_file in ("manifest.json", "manifest.firefox.json"):
            manifest = json.loads((ROOT / manifest_file).read_text(encoding="utf-8"))
            for host in ("sandbox.cryptpad.info", "cryptpad.fr"):
                for version in ("v7", "v9"):
                    url = f"https://{host}/common/onlyoffice/dist/{version}/web-apps/apps/spreadsheeteditor/main/index.html"
                    scripts = {name: registration for registration in manifest["content_scripts"]
                               if any(fnmatchcase(url, pattern) for pattern in registration["matches"])
                               for name in registration.get("js", [])}
                    for name, world in (("OnlyOfficeSdkGeometry.js", "MAIN"), ("OnlyOfficeGeometryBridge.js", "MAIN"),
                                        ("OnlyOfficeActiveCellLocator.js", "ISOLATED"), ("main.js", "ISOLATED")):
                        registration = scripts[f"scripts/content/{name}"]
                        self.assertTrue(registration.get("all_frames"))
                        self.assertEqual(registration.get("world", "ISOLATED"), world)
            for url, expected in (
                ("https://cryptpad.fr/sheet/", {"scripts/content/CryptPadDocumentHost.js"}),
                ("https://sandbox.cryptpad.info/sheet/inner.html", set()),
                ("https://sandbox.cryptpad.info/common/onlyoffice/dist/v9/web-apps/apps/documenteditor/main/index.html", set()),
                ("https://unrelated.example/common/onlyoffice/dist/v9/web-apps/apps/spreadsheeteditor/main/index.html", set()),
            ):
                scripts = {name for registration in manifest["content_scripts"]
                           if any(fnmatchcase(url, pattern) for pattern in registration["matches"])
                           for name in registration.get("js", [])}
                self.assertEqual(scripts, expected, (manifest_file, url))

    def test_zoho_editor_hosts_have_explicit_regional_registrations(self):
        for manifest_file in ("manifest.json", "manifest.firefox.json"):
            manifest = json.loads((ROOT / manifest_file).read_text(encoding="utf-8"))
            for region in ("com", "eu", "in", "com.au", "com.cn", "jp", "ae", "ca", "sa"):
                for family in ("zoho", "zohopublic", "zohoexternal"):
                    domain = "zohocloud.ca" if family == "zoho" and region == "ca" else f"{family}.{region}"
                    for service in ("sheet", "workdrive"):
                        routes = ["sheet/open/test-private-workbook-1234", "sheet/published/test-public-workbook-1234"]
                        if service == "workdrive" and family == "zoho": routes.append("file/test-private-workbook-1234")
                        if service == "workdrive" and family == "zohoexternal": routes.extend(["external/test-share-link-1234", "embed/test-share-link-1234"])
                        for route in routes:
                            url = f"https://{service}.{domain}/{route}"
                            scripts = {name: registration for registration in manifest["content_scripts"]
                                       if any(fnmatchcase(url, pattern) for pattern in registration["matches"])
                                       for name in registration.get("js", [])}
                            for name, world in (("scripts/content/ZohoGeometryBridge.js", "MAIN"),
                                                ("scripts/ZohoLinks.js", "ISOLATED"),
                                                ("scripts/content/ZohoActiveCellLocator.js", "ISOLATED"),
                                                ("scripts/content/main.js", "ISOLATED")):
                                registration = scripts[name]
                                self.assertEqual(registration.get("world", "ISOLATED"), world)
                                self.assertTrue(registration.get("all_frames"))
                            app = scripts["scripts/content/main.js"]["js"]
                            self.assertLess(app.index("scripts/ZohoLinks.js"), app.index("scripts/content/ZohoActiveCellLocator.js"))
            for url in ("https://workdrive.zohopublic.com/", "https://workdrive.zohopublic.com/file/1234",
                        "https://workdrive.zoho.com/dashboard", "https://documents.example.com/file/test-workbook-1234",
                        "https://workdrive.zohopublic.com.evil.example/sheet/published/test-public-workbook-1234"):
                self.assertFalse(any(fnmatchcase(url, pattern) for registration in manifest["content_scripts"]
                                     for pattern in registration["matches"]), (manifest_file, url))

    def test_archives_are_complete_and_browser_specific(self):
        original = (ROOT / "manifest.json").read_bytes()
        manifests = []
        with tempfile.TemporaryDirectory() as directory:
            for browser in ("chrome", "firefox"):
                with self.subTest(browser=browser):
                    archive_path = package.build(browser, output_dir=directory)
                    with ZipFile(archive_path) as archive:
                        names = set(archive.namelist())
                        self.assertNotIn('scripts/content/types.js', names)
                        self.assertEqual(archive.testzip(), None)
                        self.assertTrue({"LICENSE", "NOTICE", "PRIVACY.md", "THIRD_PARTY_NOTICES.md"} <= names)
                        self.assertFalse(any(name.startswith(("tests/", "tools/", ".git", "dist/", "docs/")) for name in names))
                        self.assertNotIn("manifest.firefox.json", names)
                        manifest = json.loads(archive.read("manifest.json"))
                        manifests.append(manifest)
                        self.assertEqual(manifest['homepage_url'], 'https://luismica.github.io/spreadsheet-crosshair/')
                        self.assertEqual(manifest["action"]["default_popup"], "pages/start.html")
                        self.assertTrue(set(manifest["action"]["default_icon"].values()) <= names)
                        self.assertIn("scripts/ToolbarAction.js", names)
                        self.assertTrue({'scripts/I18n.js', 'styles/language.css', 'images/flags/gb.svg',
                                         'images/flags/pt.svg', '_locales/en/messages.json',
                                         '_locales/pt_PT/messages.json'} <= names)
                        for locale in ('en', 'pt_PT', 'pt_BR', 'es', 'fr', 'de', 'it', 'ja', 'zh_CN', 'zh_TW', 'hi'):
                            self.assertIn(f'_locales/{locale}/messages.json', names)
                        for flag in ('gb', 'pt', 'br', 'es', 'fr', 'de', 'it', 'jp', 'cn', 'tw', 'in'):
                            self.assertIn(f'images/flags/{flag}.svg', names)
                        self.assertEqual(manifest["permissions"], ["storage", "tabs"])
                        self.assertEqual(set(manifest['commands']), {'_execute_action', 'showHideGuides', 'showHideSelected',
                            'showHideHovered', 'cycleSelected', 'cycleHovered'})
                        self.assertEqual(manifest['commands']['_execute_action']['description'], '__MSG_showHideSettingsDescription__')
                        self.assertTrue(all('suggested_key' not in command for command in manifest['commands'].values()))
                        self.assertIn('scripts/ShortcutSettings.js', names)
                        self.assertIn('scripts/content/ExtensionContext.js', names)
                        self.assertTrue({"scripts/WorkbookLinks.js", "scripts/WorkbookServices.js", "scripts/WorkbookLibrary.js",
                                         "scripts/WorkbookList.js", "styles/workbooks.css"} <= names)
                        self.assertNotIn("side_panel", manifest)
                        self.assertNotIn("sidebar_action", manifest)
                        zoho_sites = []
                        for region in ("com", "eu", "in", "com.au", "com.cn", "jp", "ae", "ca", "sa"):
                            for family in ("zoho", "zohopublic", "zohoexternal"):
                                domain = "zohocloud.ca" if family == "zoho" and region == "ca" else f"{family}.{region}"
                                zoho_sites.extend(f"https://{service}.{domain}/*" for service in ("sheet", "workdrive"))
                        self.assertEqual(manifest["web_accessible_resources"], [{
                            "resources": ["pages/panel.html"],
                            "matches": ["https://docs.google.com/*", "https://*.officeapps.live.com/*", "https://excel.cloud.microsoft/*", "https://*.onlyoffice.com/*"] + zoho_sites + ["https://eu.wps.com/*", "https://global.wps.com/*"],
                        }])
                        self.assertNotIn("pages/sidebar.html", names)
                        if browser == "chrome":
                            self.assertNotIn("incognito", manifest)
                            self.assertIn("service_worker", manifest["background"])
                            self.assertNotIn("browser_specific_settings", manifest)
                        else:
                            self.assertEqual(manifest["incognito"], "spanning")
                            self.assertIn("scripts", manifest["background"])
                            gecko = manifest['browser_specific_settings']['gecko']
                            self.assertEqual(gecko['id'], '{62b8dbd7-d074-4e9d-811c-116690ab5ce9}')
                            self.assertEqual(gecko['data_collection_permissions'], {'required': ['none']})

                        for name in names:
                            if not name.endswith((".html", ".css")):
                                continue
                            text = archive.read(name).decode("utf-8")
                            references = re.findall(r'(?:src|href)="([^"#]+)"', text)
                            references += re.findall(r'url\([\'"]?([^\)\'"\s]+)', text)
                            for reference in references:
                                if ":" in reference or reference.startswith("#"):
                                    continue
                                target = (ROOT / name).parent / reference
                                normalized = target.resolve().relative_to(ROOT).as_posix()
                                self.assertIn(normalized, names, f"Broken link in {name}: {reference}")

        self.assertEqual(manifests[0]["name"], manifests[1]["name"])
        self.assertEqual(manifests[0]["version"], manifests[1]["version"])
        self.assertEqual((ROOT / "manifest.json").read_bytes(), original)

    def test_repeated_builds_have_identical_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            archive = package.build("chrome", output_dir=directory)
            first = hashlib.sha256(archive.read_bytes()).digest()
            package.build("chrome", output_dir=directory)
            self.assertEqual(hashlib.sha256(archive.read_bytes()).digest(), first)

    def test_lf_and_crlf_checkouts_build_identical_browser_packages(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            reference = package.build('chrome', output_dir=base / 'reference')
            with ZipFile(reference) as archive:
                names = set(archive.namelist()) | {'manifest.firefox.json'}
            results = {}
            tag = 'v' + json.loads((ROOT / 'manifest.json').read_text(encoding='utf-8'))['version']
            for ending in ('lf', 'crlf'):
                checkout = base / ending
                for name in names:
                    source = ROOT / name
                    target = checkout / name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    if source.suffix.lower() in {'.png', '.ico'}:
                        target.write_bytes(source.read_bytes())
                    else:
                        text = source.read_text(encoding='utf-8')
                        target.write_bytes(text.replace('\n', '\r\n' if ending == 'crlf' else '\n').encode('utf-8'))
                with patch.object(package, 'ROOT', checkout):
                    for browser in ('chrome', 'firefox'):
                        archive_path = package.build(browser, tag=tag, output_dir=base / f'{ending}-output')
                        with ZipFile(archive_path) as archive:
                            self.assertEqual(archive.read('images/icon128.png'), (ROOT / 'images/icon128.png').read_bytes())
                            self.assertNotIn(b'\r\n', archive.read('manifest.json'))
                            self.assertNotIn(b'\r\n', archive.read('scripts/panel.js'))
                        results[ending, browser] = archive_path.read_bytes()
            for browser in ('chrome', 'firefox'):
                with self.subTest(browser=browser):
                    self.assertEqual(results['lf', browser], results['crlf', browser])

    def test_mismatched_release_tag_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "does not match"):
                package.build("chrome", tag="v999.0.0", output_dir=directory)
            self.assertEqual(list(Path(directory).iterdir()), [])


if __name__ == "__main__":
    unittest.main()
