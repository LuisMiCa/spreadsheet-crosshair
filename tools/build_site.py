"""Sync the GitHub Pages privacy policy, icon and version. Python 3.10+, no dependencies."""

import argparse
from html import escape
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
TOKENS = re.compile(r'`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https?://[^\s)]+)\)|(https?://[^\s<>]+)')


def inline(text):
    """Render the code, emphasis and links used by the plain-text privacy policy."""
    result = []
    end = 0
    for match in TOKENS.finditer(text):
        result.append(escape(text[end:match.start()]))
        code, bold, label, href, url = match.groups()
        if code is not None:
            result.append(f'<code>{escape(code)}</code>')
        elif bold is not None:
            result.append(f'<strong>{inline(bold)}</strong>')
        else:
            result.append(f'<a href="{escape(href or url, quote=True)}">{escape(label or url)}</a>')
        end = match.end()
    result.append(escape(text[end:]))
    return ''.join(result)


def render_policy(source):
    """Render paragraphs, headings and bullet lists without accepting raw HTML."""
    blocks, paragraph, items = [], [], []

    def flush():
        if paragraph:
            blocks.append('<p>' + inline(' '.join(paragraph)) + '</p>')
            paragraph.clear()
        if items:
            blocks.append('<ul>\n' + '\n'.join('<li>' + inline(item) + '</li>' for item in items) + '\n</ul>')
            items.clear()

    for raw in source.splitlines():
        line = raw.strip()
        heading = re.fullmatch(r'(#{1,6}) (.+)', line)
        if not line:
            flush()
        elif heading:
            flush()
            level = len(heading[1])
            blocks.append(f'<h{level}>' + inline(heading[2]) + f'</h{level}>')
        elif line.startswith('- '):
            if paragraph:
                flush()
            items.append(line[2:])
        elif items:
            items[-1] += ' ' + line
        else:
            paragraph.append(line)
    flush()
    return '\n'.join(blocks)


def generated_files(root=ROOT):
    manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
    source = (root / 'PRIVACY.md').read_text(encoding='utf-8')
    template = (root / 'tools/site/privacy.html').read_text(encoding='utf-8')
    if template.count('{{POLICY}}') != 1 or template.count('{{SITE_URL}}') != 1:
        raise ValueError('The privacy template must contain one policy and one site URL placeholder')
    policy = template.replace('{{POLICY}}', render_policy(source)).replace('{{SITE_URL}}', escape(manifest['homepage_url'], quote=True))
    metadata = 'globalThis.CrosshairWebsite = Object.freeze(' + json.dumps({'version': manifest['version']}) + ');\n'
    return {
        'docs/privacy/index.html': policy.encode('utf-8'),
        'docs/assets/project.js': metadata.encode('utf-8'),
        'docs/assets/icon128.png': (root / 'images/icon128.png').read_bytes(),
    }


def sync(check=False):
    stale = []
    for name, data in generated_files().items():
        path = ROOT / name
        # Text comparisons ignore checkout line-ending conversion on Windows.
        matches = path.is_file() and (path.read_bytes() == data if path.suffix == '.png' else
                  path.read_text(encoding='utf-8') == data.decode('utf-8'))
        if matches:
            continue
        if check:
            stale.append(name)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    if stale:
        raise SystemExit('Website files need updating. Run python tools/build_site.py:\n' + '\n'.join(stale))
    print('Website files are up to date.' if check else 'Prepared GitHub Pages files in docs/.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Fail if generated privacy, icon or version files are stale')
    sync(parser.parse_args().check)
