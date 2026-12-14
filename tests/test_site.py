"""Check privacy-policy synchronization and portable, self-contained website assets."""

import importlib.util
from html.parser import HTMLParser
from pathlib import Path
import re
import unittest
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('build_site', ROOT / 'tools/build_site.py')
site = importlib.util.module_from_spec(spec)
spec.loader.exec_module(site)


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.references = []

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        for field in ('src', 'href'):
            if field in attributes:
                resource = field == 'src' or tag == 'link' and attributes.get('rel') == 'stylesheet'
                self.references.append((attributes[field], resource))


class WebsiteTests(unittest.TestCase):
    def test_published_policy_icon_and_version_match_their_sources(self):
        for name, expected in site.generated_files().items():
            path = ROOT / name
            with self.subTest(path=name):
                if path.suffix == '.png':
                    self.assertEqual(path.read_bytes(), expected)
                else:
                    self.assertEqual(path.read_text(encoding='utf-8'), expected.decode('utf-8'),
                                     'Run python tools/build_site.py to update generated website files')

    def test_website_resources_and_relative_links_are_complete(self):
        self.assertTrue((ROOT / 'docs/.nojekyll').is_file())
        for path in (ROOT / 'docs').rglob('*.html'):
            parser = Links()
            parser.feed(path.read_text(encoding='utf-8'))
            for reference, resource in parser.references:
                url = urlsplit(reference)
                with self.subTest(path=path.name, reference=reference):
                    if url.scheme or url.netloc:
                        if resource:
                            self.fail('Website resources must be bundled: ' + reference)
                        continue
                    self.assertFalse(url.path.startswith('/'), 'Use relative paths for the GitHub project subdirectory')
                    target = (path.parent / unquote(url.path)).resolve() if url.path else path
                    self.assertTrue(target.is_relative_to(ROOT / 'docs'))
                    self.assertTrue(target.is_file(), f'Broken local reference in {path}: {reference}')

    def test_self_hosted_font_files_and_licences_are_complete(self):
        fonts = ROOT / 'docs/assets/fonts'
        for name in ('spacegrotesk', 'ibmplexsans', 'ibmplexmono'):
            self.assertTrue((fonts / (name + '-OFL.txt')).is_file())
        for css in (ROOT / 'docs').rglob('*.css'):
            for reference in re.findall(r'url\(([^)]+)\)', css.read_text(encoding='utf-8')):
                reference = reference.strip(' \"\'')
                with self.subTest(css=css.name, reference=reference):
                    self.assertFalse(urlsplit(reference).scheme, 'Keep all website resources self-hosted')
                    target = (css.parent / reference).resolve()
                    self.assertTrue(target.is_relative_to(ROOT / 'docs'))
                    self.assertTrue(target.is_file())

    def test_policy_renderer_preserves_wrapped_prose_and_escapes_html(self):
        result = site.render_policy('# Policy\n\nRead <script> safely.\nSecond line.\n\n- **Setting:** use `$1`.\n  This stays in the item.\n- [Contact](https://example.com/?a=1&b=2)\n')
        self.assertIn('Read &lt;script&gt; safely. Second line.', result)
        self.assertIn('<strong>Setting:</strong> use <code>$1</code>. This stays in the item.', result)
        self.assertIn('href="https://example.com/?a=1&amp;b=2"', result)
        self.assertEqual(result.count('<li>'), 2)


if __name__ == '__main__':
    unittest.main()
