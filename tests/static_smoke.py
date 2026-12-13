"""Dependency-free static route checks; not a browser or deployment test."""
import re
import unittest
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://preview.invalid'
PAGES = {'': 'index.html', 'studio/': 'studio/index.html'}


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = []
        self.links = []
        self.assets = []
        self.feed(path.read_text(encoding='utf-8'))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            self.ids.append(a['id'])
        if tag == 'a' and 'href' in a:
            self.links.append(a['href'])
        if tag == 'link' and 'href' in a:
            self.assets.append(a['href'])
        if tag in ('script', 'img', 'audio', 'video', 'source', 'iframe') and 'src' in a:
            self.assets.append(a['src'])


def resolve(base, value, prefix):
    url = urlsplit(urljoin(base, value))
    if url.netloc != 'preview.invalid':
        return None, url.fragment
    path = unquote(url.path)
    if not path.startswith(prefix):
        raise AssertionError(f'Route escaped deployment prefix: {value}')
    relative = path[len(prefix):]
    if path.endswith('/'):
        relative += 'index.html'
    target = (ROOT / relative).resolve()
    if not target.is_relative_to(ROOT):
        raise AssertionError(f'Route escaped repository: {value}')
    return target, url.fragment


class StaticSmoke(unittest.TestCase):
    def test_local_route_and_asset_resolution(self):
        for prefix in ('/', '/MONOMITH/'):
            for route, file in PAGES.items():
                page = Page(ROOT / file)
                base = ORIGIN + prefix + route
                for ref in page.assets:
                    with self.subTest(prefix=prefix, route=route, asset=ref):
                        target, _ = resolve(base, ref, prefix)
                        self.assertIsNotNone(target, 'No external runtime assets')
                        self.assertTrue(target.is_file(), str(target))
                for ref in page.links:
                    with self.subTest(prefix=prefix, route=route, link=ref):
                        target, fragment = resolve(base, ref, prefix)
                        if target is None:
                            continue  # External navigation is not a runtime asset.
                        self.assertTrue(target.is_file(), str(target))
                        if fragment and target.suffix == '.html':
                            self.assertIn(fragment, Page(target).ids)

    def test_landing_studio_reciprocal_navigation(self):
        for prefix in ('/', '/MONOMITH/'):
            for start, end in (('', 'studio/'), ('studio/', '')):
                page = Page(ROOT / PAGES[start])
                targets = [resolve(ORIGIN + prefix + start, r, prefix)[0]
                           for r in page.links]
                self.assertIn(ROOT / PAGES[end], targets)

    def test_studio_dom_contract(self):
        page = Page(ROOT / 'studio/index.html')
        self.assertFalse([x for x, n in Counter(page.ids).items() if n > 1])
        app = (ROOT / 'app.js').read_text(encoding='utf-8')
        ids = set(re.findall(r"\$\('([^']+)'\)", app))
        self.assertGreater(len(ids), 10)
        self.assertEqual(ids - set(page.ids), set())

    def test_module_entry_and_static_distribution(self):
        studio = (ROOT / 'studio/index.html').read_text(encoding='utf-8')
        self.assertIn('type="module" src="../app.js"', studio)
        app = (ROOT / 'app.js').read_text(encoding='utf-8')
        imports = re.findall(r"\bfrom\s+['\"]([^'\"]+)['\"]", app)
        self.assertIn('./model.js', imports)
        for ref in imports:
            self.assertTrue(ref.startswith('./'))
            self.assertTrue((ROOT / ref).is_file())
        self.assertTrue((ROOT / '.nojekyll').is_file())


if __name__ == '__main__':
    unittest.main(verbosity=2)
