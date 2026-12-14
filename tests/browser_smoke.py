"""Local synthetic Chromium smoke tests. Python Playwright is development-only."""
import base64
import json
import os
import threading
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
KEY = 'monomith.prototype.v1'


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def translate_path(self, path):
        if path.startswith('/MONOMITH/'):
            path = path[len('/MONOMITH'):]
        return super().translate_path(path)

    def log_message(self, *args):
        pass


class StudioSmoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.origin = f'http://127.0.0.1:{cls.server.server_port}'
        cls.pw = sync_playwright().start()
        executable = os.getenv('CHROMIUM_PATH')
        cls.browser = cls.pw.chromium.launch(executable_path=executable)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.context = self.browser.new_context(accept_downloads=True)
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.errors = []
        self.external = []
        self.failed_requests = []
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.on('request', lambda req: self.external.append(req.url)
                     if not req.url.startswith((self.origin + '/', 'data:', 'blob:')) else None)
        self.page.on('requestfailed', lambda req: self.failed_requests.append(req.url))
        self.page.on('response', lambda res: self.failed_requests.append(res.url)
                     if res.status >= 400 and not res.url.endswith('/favicon.ico') else None)
        self.page.on('dialog', lambda dialog: dialog.accept())
        self.page.set_default_timeout(5000)

    def open_studio(self, prefix=''):
        response = self.page.goto(self.origin + prefix + '/studio/')
        self.assertEqual(response.status, 200)
        expect(self.page.locator('#title')).to_have_value('The Signal')
        expect(self.page.locator('#writePanel')).to_be_visible()

    def mode(self, name):
        self.page.locator('#mode' + name.capitalize()).click()

    def files(self):
        if not self.page.locator('#projectMenu').evaluate('(el) => el.open'):
            self.page.locator('#projectMenu summary').click()

    def saved(self):
        return json.loads(self.page.evaluate('(key) => localStorage.getItem(key)', KEY))

    def assert_clean(self):
        self.assertEqual(self.errors, [])
        self.assertEqual(self.external, [])
        self.assertEqual(self.failed_requests, [])

    def test_routes_and_responsive_smoke(self):
        for prefix, width, height in [('', 1366, 900), ('/MONOMITH', 820, 1180),
                                      ('/MONOMITH', 390, 844)]:
            with self.subTest(prefix=prefix, width=width):
                self.page.set_viewport_size({'width': width, 'height': height})
                landing = self.page.goto(self.origin + prefix + '/')
                self.assertEqual(landing.status, 200)
                expect(self.page.locator('#hero-title')).to_be_visible()
                self.page.get_by_role('link', name='Launch MONOMITH').click()
                expect(self.page.locator('#title')).to_have_value('The Signal')
                expect(self.page.locator('#writePanel')).to_be_visible()
                self.files()
                menu = self.page.locator('#projectMenu .menu-body')
                expect(menu).to_be_visible()
                self.assertLessEqual(menu.bounding_box()['y'] + menu.bounding_box()['height'],
                                     self.page.locator('.modebar').bounding_box()['y'] + 1)
                self.assertTrue(self.page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
                self.page.locator('#projectMenu summary').click()
                self.mode('direct')
                expect(self.page.locator('#board canvas')).to_be_visible()
                self.assertEqual(self.page.url, self.origin + prefix + '/studio/')
                expect(self.page.locator('#blocks .block')).to_have_count(4)
                expect(self.page.locator('#shots button')).to_have_count(2)
                expect(self.page.locator('#play')).to_be_enabled()
                self.mode('sequence')
                expect(self.page.locator('#sequencePanel')).to_be_visible()
                self.mode('write')
                self.page.locator('#addBlock').focus()
                expect(self.page.locator('#addBlock')).to_be_focused()
        self.assert_clean()

    def test_linked_edit_reload_and_export(self):
        self.open_studio('/MONOMITH')
        self.page.locator('#title').fill('Synthetic continuity test')
        self.page.locator('#addBlock').click()
        self.page.locator('#blocks .selected textarea').fill('A new synthetic action.')
        self.mode('write')
        self.page.locator('#addShot').click()
        self.mode('sequence')
        self.page.locator('#addCue').click()
        before = self.saved()
        block = before['blocks'][-1]['id']
        shot = before['shots'][-1]['id']
        self.assertEqual(before['shots'][-1]['links'], [block])
        self.assertEqual(before['cues'][-1]['links'], [block])
        self.page.reload()
        expect(self.page.locator('#title')).to_have_value(before['title'])
        self.mode('direct')
        self.page.locator('#shots button').last.click()
        self.page.get_by_role('button', name='↑ Shot', exact=True).click()
        self.assertEqual(self.saved()['shots'][1]['id'], shot)
        self.mode('write')
        self.page.locator('#blocks .block').last.locator('textarea').focus()
        self.page.locator('#blocks .block').last.get_by_role('button', name='Delete', exact=True).click()
        after = self.saved()
        self.assertEqual(after['shots'][1]['links'], [block])
        self.assertEqual(after['cues'][-1]['links'], [block])
        self.mode('direct')
        expect(self.page.locator('#board .warn')).to_contain_text(block)
        self.files()
        with self.page.expect_download() as download:
            self.page.locator('#export').click()
        self.assertEqual(json.loads(Path(download.value.path()).read_text()), after)
        self.assert_clean()

    def test_json_reject_and_restore(self):
        self.open_studio()
        self.page.locator('#title').fill('Synthetic backup')
        before = self.saved()
        self.files()
        upload = self.page.locator('#import')
        upload.set_input_files({'name': 'bad.json', 'mimeType': 'application/json',
                                'buffer': b'{"version":99}'})
        expect(self.page.locator('#status')).to_contain_text('Import rejected')
        self.assertEqual(self.saved(), before)
        self.files()
        self.page.locator('#new').click()
        expect(self.page.locator('#title')).to_have_value('Untitled')
        upload.set_input_files({'name': 'backup.json', 'mimeType': 'application/json',
                                'buffer': json.dumps(before).encode()})
        expect(self.page.locator('#title')).to_have_value(before['title'])
        self.assertEqual(self.saved(), before)
        self.assert_clean()

    def test_invalid_saved_data_recovery(self):
        raw = '{"version":99,"title":"Synthetic — unsupported"}'
        self.page.add_init_script(f'localStorage.setItem({json.dumps(KEY)}, {json.dumps(raw)})')
        self.open_studio()
        expect(self.page.locator('#saveState')).to_contain_text('Recovery mode')
        self.page.locator('#title').fill('Synthetic recovery draft')
        self.assertEqual(self.page.evaluate('(key) => localStorage.getItem(key)', KEY), raw)
        with self.page.expect_download() as download:
            self.page.locator('#rawRecovery').click()
        self.assertEqual(Path(download.value.path()).read_text(encoding='utf-8'), raw)
        self.files()
        with self.page.expect_download() as draft:
            self.page.locator('#export').click()
        self.assertEqual(json.loads(Path(draft.value.path()).read_text())['title'], 'Synthetic recovery draft')
        self.assert_clean()

    def test_quota_retry_and_observed_conflict(self):
        self.open_studio()
        self.page.locator('#title').fill('Synthetic original')
        original = self.saved()
        self.page.evaluate("""() => {
            window.realSetItem = Storage.prototype.setItem;
            Storage.prototype.setItem = () => { throw new DOMException('Synthetic quota', 'QuotaExceededError') };
        }""")
        self.page.locator('#title').fill('Synthetic quota draft')
        expect(self.page.locator('#saveState')).to_contain_text('Unsaved')
        self.assertEqual(self.saved(), original)
        self.page.evaluate('() => { Storage.prototype.setItem = window.realSetItem }')
        self.page.locator('#retrySave').click()
        expect(self.page.locator('#saveState')).to_have_text('Saved locally')
        self.assertEqual(self.saved()['title'], 'Synthetic quota draft')
        other = {**self.saved(), 'title': 'Synthetic other tab'}
        self.page.evaluate('([key, raw]) => localStorage.setItem(key, raw)', [KEY, json.dumps(other)])
        self.page.locator('#title').fill('Synthetic stale draft')
        expect(self.page.locator('#saveState')).to_contain_text('changed elsewhere')
        self.assertEqual(self.saved(), other)
        self.assert_clean()

    def test_verified_recovery_replacement(self):
        raw = '{"version":99,"title":"Synthetic — unsupported"}'
        self.page.add_init_script(f'localStorage.setItem({json.dumps(KEY)}, {json.dumps(raw)})')
        self.open_studio()
        self.page.locator('#title').fill('Synthetic fallback draft')
        candidate = {'version': 1, 'title': 'Synthetic repaired', 'blocks': [], 'shots': [], 'cues': []}
        self.files()
        upload = self.page.locator('#import')
        payload = {'name': 'repair.json', 'mimeType': 'application/json', 'buffer': json.dumps(candidate).encode()}
        upload.set_input_files(payload)
        expect(self.page.locator('#status')).to_contain_text('verify the original')
        with self.page.expect_download() as original:
            self.page.locator('#rawRecovery').click()
        verify = self.page.locator('#verifyBackup')
        verify.set_input_files(original.value.path())
        expect(self.page.locator('#backupState')).to_contain_text('Original backup verified')
        upload.set_input_files(payload)
        expect(self.page.locator('#status')).to_contain_text('current unsaved draft')
        self.files()
        with self.page.expect_download() as draft:
            self.page.locator('#export').click()
        verify.set_input_files(draft.value.path())
        expect(self.page.locator('#backupState')).to_contain_text('Draft backup verified')
        upload.set_input_files(payload)
        expect(self.page.locator('#title')).to_have_value(candidate['title'])
        self.assertEqual(self.saved(), candidate)
        expect(self.page.locator('#saveState')).to_have_text('Saved locally')
        self.assert_clean()

    def test_replacement_quota_and_dirty_guard(self):
        self.open_studio()
        self.page.locator('#title').fill('Synthetic prior project')
        before = self.saved()
        self.page.evaluate("""() => {
            window.realSetItem = Storage.prototype.setItem;
            Storage.prototype.setItem = () => { throw new DOMException('Synthetic quota', 'QuotaExceededError') };
        }""")
        self.files()
        self.page.locator('#new').click()
        expect(self.page.locator('#status')).to_contain_text('candidate could not be saved')
        expect(self.page.locator('#title')).to_have_value(before['title'])
        self.assertEqual(self.saved(), before)
        self.page.locator('#title').fill('Synthetic unsaved project')
        self.files()
        self.page.locator('#new').click()
        expect(self.page.locator('#status')).to_contain_text('current unsaved draft')
        expect(self.page.locator('#title')).to_have_value('Synthetic unsaved project')
        self.assertEqual(self.saved(), before)
        self.assertTrue(self.page.locator('#projectMenu').evaluate('(el) => el.open'))
        expect(self.page.locator('#retrySave')).to_be_visible()
        self.page.evaluate('() => { Storage.prototype.setItem = window.realSetItem }')
        self.page.locator('#retrySave').click()
        expect(self.page.locator('#saveState')).to_have_text('Saved locally')
        self.assertEqual(self.saved()['title'], 'Synthetic unsaved project')
        self.assert_clean()

    def test_raster_import_and_export_readiness(self):
        self.open_studio()
        self.mode('direct')
        drawing = self.page.locator('#board input[type=file]')
        export = self.page.get_by_role('button', name='Export PNG', exact=True)
        for mime in ['image/png', 'image/jpeg', 'image/webp']:
            with self.subTest(mime=mime):
                url = self.page.evaluate("""mime => {
                    const c = document.createElement('canvas'); c.width=3; c.height=2;
                    const g=c.getContext('2d'); g.fillStyle='#dc1e28'; g.fillRect(0,0,3,2);
                    return c.toDataURL(mime);
                }""", mime)
                self.assertTrue(url.startswith('data:' + mime + ';base64,'))
                payload = base64.b64decode(url.split(',')[1])
                drawing.set_input_files({'name': 'synthetic.' + mime.split('/')[1],
                                         'mimeType': mime, 'buffer': payload})
                self.page.wait_for_function('([key,url]) => JSON.parse(localStorage.getItem(key) || "null")?.shots[0].image === url', arg=[KEY,url])
                expect(export).to_be_enabled()
                self.assertEqual(self.saved()['shots'][0]['image'], url)
        before = self.saved()
        drawing.set_input_files({'name': 'broken.png', 'mimeType': 'image/png', 'buffer': b'not a PNG'})
        expect(self.page.locator('#status')).to_contain_text('Image import rejected')
        self.assertEqual(self.saved(), before)
        # Delay the current frame's native decoder: PNG must not be offered early.
        self.mode('direct')
        self.page.evaluate("""() => {
            const real=HTMLImageElement.prototype.decode;
            HTMLImageElement.prototype.decode=function(){
                return new Promise((resolve,reject)=>{
                    window.releaseFrame=()=>{HTMLImageElement.prototype.decode=real;real.call(this).then(resolve,reject)};
                });
            };
        }""")
        self.page.locator('#shots button').first.click()
        expect(export).to_be_disabled()
        self.page.evaluate('() => window.releaseFrame()')
        expect(export).to_be_enabled()
        with self.page.expect_download() as download:
            export.click()
        png = Path(download.value.path()).read_bytes()
        self.assertEqual(png[:8], b'\x89PNG\r\n\x1a\n')
        self.assertEqual(int.from_bytes(png[16:20], 'big'), 960)
        self.assertEqual(int.from_bytes(png[20:24], 'big'), 400)
        self.assert_clean()

    def test_bad_embedded_raster_does_not_replace_project(self):
        self.open_studio()
        self.page.locator('#title').fill('Synthetic retained project')
        before = self.saved()
        candidate = json.loads(json.dumps(before))
        candidate['title'] = 'Rejected replacement'
        candidate['shots'][0]['image'] = 'data:image/png;base64,AAAA'
        self.files()
        self.page.locator('#import').set_input_files({'name': 'bad-raster.json', 'mimeType': 'application/json',
                                                     'buffer': json.dumps(candidate).encode()})
        expect(self.page.locator('#status')).to_contain_text('Import rejected')
        expect(self.page.locator('#title')).to_have_value(before['title'])
        self.assertEqual(self.saved(), before)
        self.assert_clean()

    def test_annotation_ownership_cancel_and_export_pixels(self):
        self.open_studio()
        self.page.locator('#title').fill('Synthetic annotation project')
        self.mode('direct')
        canvas = self.page.locator('#board canvas')
        export = self.page.get_by_role('button', name='Export PNG', exact=True)
        url = self.page.evaluate("""() => {
            const c=document.createElement('canvas');c.width=12;c.height=5;
            const g=c.getContext('2d');g.fillStyle='#00a050';g.fillRect(0,0,12,5);
            return c.toDataURL('image/png');
        }""")
        self.page.locator('#board input[type=file]').set_input_files({
            'name':'synthetic.png','mimeType':'image/png','buffer':base64.b64decode(url.split(',')[1])})
        self.page.wait_for_function('([key,url]) => JSON.parse(localStorage.getItem(key)).shots[0].image === url', arg=[KEY,url])
        expect(export).to_be_enabled()
        before = self.saved()
        canvas.scroll_into_view_if_needed()
        r = canvas.bounding_box()
        x,y = r['x']+r['width']*.25,r['y']+r['height']*.5
        self.page.mouse.move(x,y)
        self.page.mouse.down()
        self.page.mouse.move(r['x']+r['width']*.75,y,steps=5)
        expect(export).to_be_disabled()
        self.assertEqual(self.saved(),before)
        canvas.dispatch_event('pointerup',{'pointerId':99,'pointerType':'touch','isPrimary':False})
        expect(export).to_be_disabled()
        self.page.keyboard.press('Escape')
        self.page.mouse.up()
        expect(export).to_be_enabled()
        self.assertEqual(self.saved(),before)
        self.page.mouse.move(x,y)
        self.page.mouse.down()
        self.page.mouse.move(r['x']+r['width']*.75,y,steps=5)
        self.page.mouse.up()
        expect(export).to_be_enabled()
        after=self.saved()
        self.assertEqual(after['shots'][0]['image'],url)
        self.assertEqual(len(after['shots'][0]['strokes']),1)
        with self.page.expect_download() as download:
            export.click()
        png_url='data:image/png;base64,'+base64.b64encode(Path(download.value.path()).read_bytes()).decode()
        pixels=self.page.evaluate("""async url=>{
            const im=new Image();im.src=url;await im.decode();
            const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
            const g=c.getContext('2d');g.drawImage(im,0,0);
            const live=document.querySelector('#board canvas').getContext('2d');
            const a=g.getImageData(0,0,c.width,c.height).data,b=live.getImageData(0,0,c.width,c.height).data;
            return {width:c.width,height:c.height,ink:Array.from({length:11},(_,i)=>[...g.getImageData(480,195+i,1,1).data]),
                    art:[...g.getImageData(480,100,1,1).data],equal:a.every((x,i)=>x===b[i])};
        }""",png_url)
        self.assertEqual((pixels['width'],pixels['height']),(960,400))
        self.assertEqual(pixels['art'],[0,160,80,255])
        self.assertIn([231,76,83,255],pixels['ink'])
        self.assertTrue(pixels['equal'])
        self.page.get_by_role('button',name='Undo ink',exact=True).click()
        expect(export).to_be_enabled()
        self.assertEqual(self.saved()['shots'][0]['strokes'],[])
        self.assertEqual(self.saved()['shots'][0]['image'],url)
        self.assert_clean()

    def test_stale_image_import_and_export_callbacks(self):
        self.open_studio()
        self.page.locator('#title').fill('Synthetic stale callback project')
        before=self.saved()
        url=self.page.evaluate("""() => {
            const c=document.createElement('canvas');c.width=3;c.height=2;
            return c.toDataURL('image/png');
        }""")
        self.mode('direct')
        self.page.evaluate("""() => {
            const real=HTMLImageElement.prototype.decode;
            HTMLImageElement.prototype.decode=function(){return new Promise((resolve,reject)=>{
                window.releaseDecode=()=>{HTMLImageElement.prototype.decode=real;return real.call(this).then(resolve,reject)};
            })};
        }""")
        self.page.locator('#board input[type=file]').set_input_files({
            'name':'synthetic.png','mimeType':'image/png','buffer':base64.b64decode(url.split(',')[1])})
        self.page.wait_for_function('typeof window.releaseDecode === "function"')
        self.page.locator('#shots button').last.click()
        self.page.evaluate('async () => {await window.releaseDecode();await new Promise(requestAnimationFrame)}')
        self.assertEqual(self.saved(),before)
        self.page.evaluate("""() => {
            window.downloadClicks=0;HTMLAnchorElement.prototype.click=()=>window.downloadClicks++;
            HTMLCanvasElement.prototype.toBlob=function(cb){window.releaseExport=()=>cb(new Blob(['synthetic']))};
        }""")
        self.page.get_by_role('button',name='Export PNG',exact=True).click()
        self.page.locator('#shots button').first.click()
        self.page.evaluate('() => window.releaseExport()')
        self.assertEqual(self.page.evaluate('window.downloadClicks'),0)
        self.assertEqual(self.saved(),before)
        self.assert_clean()

    def test_workspace_history_round_trip_and_branch(self):
        self.open_studio()
        undo,redo=self.page.locator('#undoEdit'),self.page.locator('#redoEdit')
        expect(undo).to_be_disabled()
        self.page.locator('#title').fill('Synthetic history')
        original=self.saved()
        block=original['blocks'][1]['id']
        self.mode('write')
        self.page.locator('#blocks .block').nth(1).locator('textarea').focus()
        self.page.locator('#blocks .block').nth(1).get_by_role('button',name='Delete',exact=True).click()
        deleted=self.saved()
        self.assertEqual(deleted['shots'][0]['links'],[block])
        self.mode('direct')
        expect(self.page.locator('#board .warn')).to_contain_text(block)
        undo.click()
        self.assertEqual(self.saved(),original)
        self.assertEqual(self.page.locator('#board .warn').count(),0)
        redo.click()
        self.assertEqual(self.saved(),deleted)
        undo.click()
        self.mode('write')
        self.page.locator('#addShot').click()
        expect(redo).to_be_disabled()
        linked=self.saved()
        self.assertEqual(len(linked['shots']),3)
        undo.click()
        self.assertEqual(self.saved(),original)
        redo.click()
        self.assertEqual(self.saved(),linked)
        self.page.reload()
        expect(self.page.locator('#title')).to_have_value('Synthetic history')
        expect(undo).to_be_disabled()
        expect(redo).to_be_disabled()
        self.assertEqual(self.saved(),linked)
        self.assert_clean()

    def test_history_quota_and_replacement_boundary(self):
        self.open_studio()
        undo,redo=self.page.locator('#undoEdit'),self.page.locator('#redoEdit')
        self.page.locator('#title').fill('Synthetic stored')
        self.page.locator('#title').blur()
        before=self.saved()
        self.page.evaluate("""() => {
            window.realSetItem=Storage.prototype.setItem;
            Storage.prototype.setItem=()=>{throw new DOMException('Synthetic quota','QuotaExceededError')};
        }""")
        self.page.locator('#title').fill('Synthetic intermediate')
        self.page.locator('#title').blur()
        self.page.locator('#title').fill('Synthetic unsaved')
        undo.click()
        expect(self.page.locator('#title')).to_have_value('Synthetic intermediate')
        expect(redo).to_be_enabled()
        self.assertEqual(self.saved(),before)
        self.page.evaluate('() => { Storage.prototype.setItem=window.realSetItem }')
        self.page.locator('#retrySave').click()
        expect(redo).to_be_enabled()
        redo.click()
        expect(self.page.locator('#title')).to_have_value('Synthetic unsaved')
        self.assertEqual(self.saved()['title'],'Synthetic unsaved')
        self.files()
        self.page.locator('#new').click()
        expect(self.page.locator('#title')).to_have_value('Untitled')
        expect(undo).to_be_disabled()
        expect(redo).to_be_disabled()
        self.assert_clean()

    def test_typing_session_history_and_keyboard_scope(self):
        self.open_studio()
        title=self.page.locator('#title')
        title.fill('')
        title.press_sequentially('Synthetic title')
        self.page.locator('.history-controls summary').click()
        expect(self.page.locator('#historyState')).to_contain_text('1 undo')
        self.assertEqual(self.saved()['title'],'Synthetic title')
        self.page.locator('#undoEdit').focus()
        self.page.keyboard.press('Control+z')
        expect(title).to_have_value('The Signal')
        self.page.keyboard.press('Control+Shift+z')
        expect(title).to_have_value('Synthetic title')
        title.fill('Second session')
        title.blur()
        self.page.locator('#undoEdit').click()
        expect(title).to_have_value('Synthetic title')
        self.assert_clean()

    def test_explicit_shot_and_cue_relink(self):
        self.open_studio()
        self.page.locator('#title').fill('Synthetic relationship project')
        before=self.saved()
        old=before['blocks'][1]['id']
        # Add the same unresolved identity to the cue, then delete the block.
        self.page.locator('#blocks .block').nth(1).get_by_role('button',name='Select passage 2 action',exact=True).click()
        self.mode('sequence')
        self.page.get_by_role('button',name='Link selected block',exact=True).click()
        self.mode('write')
        self.page.locator('#blocks .block').nth(1).locator('textarea').focus()
        self.page.locator('#blocks .block').nth(1).get_by_role('button',name='Delete',exact=True).click()
        deleted=self.saved()
        self.assertIn(old,deleted['shots'][0]['links']);self.assertIn(old,deleted['cues'][0]['links'])
        self.mode('direct')
        shot=self.page.locator('#board .repair');cue=self.page.locator('#cues .repair')
        expect(shot.get_by_role('button',name='Relink',exact=True)).to_be_disabled()
        shot.locator('select').select_option('b3')
        shot.get_by_role('button',name='Relink',exact=True).click()
        self.assertEqual(self.saved()['shots'][0]['links'],['b3'])
        self.assertEqual(self.saved()['shots'][1]['links'],deleted['shots'][1]['links'])
        self.mode('sequence')
        cue.locator('select').select_option('b1')
        cue.get_by_role('button',name='Relink',exact=True).click()
        self.assertEqual(self.saved()['cues'][0]['links'],['b4','b1'])
        self.page.locator('#undoEdit').click();self.page.locator('#undoEdit').click()
        self.assertEqual(self.saved(),deleted)
        self.assert_clean()

    def test_creative_modes_link_navigation_and_focus(self):
        self.open_studio()
        self.page.locator('#title').fill('Synthetic atelier')
        before = self.saved()
        self.mode('structure')
        expect(self.page.locator('#sceneCards .scene-card')).to_have_count(1)
        expect(self.page.locator('#writePanel')).to_be_hidden()
        self.page.get_by_role('button', name='Open scene').click()
        expect(self.page.locator('#writePanel')).to_be_visible()
        expect(self.page.locator('#blocks textarea').first).to_be_focused()
        self.page.locator('#focusMode').click()
        expect(self.page.locator('.navigator')).to_be_hidden()
        self.page.locator('#focusMode').click()
        expect(self.page.locator('.navigator')).to_be_visible()
        self.page.locator('#blocks textarea').nth(1).focus()
        expect(self.page.locator('#contextLinks button')).to_have_count(2)
        self.page.locator('#contextLinks button').first.click()
        expect(self.page.locator('#directPanel')).to_be_visible()
        expect(self.page.locator('#board canvas')).to_be_visible()
        self.page.locator('#contextLinks button').first.click()
        expect(self.page.locator('#blocks textarea').nth(1)).to_be_focused()
        self.mode('sequence')
        expect(self.page.locator('#sequenceList button')).to_have_count(3)
        self.assertEqual(self.saved(),before)
        self.files()
        self.page.locator('#import').focus()
        expect(self.page.locator('#import')).to_be_focused()
        self.assert_clean()

    def test_new_scene_and_shot_round_trip_across_modes(self):
        self.open_studio()
        self.page.locator('#addScene').click()
        self.page.locator('#blocks .selected textarea').fill('INT. STUDIO - DAY')
        self.mode('structure')
        expect(self.page.locator('#sceneCards .scene-card')).to_have_count(2)
        self.page.get_by_role('button',name='Open scene').last.click()
        self.page.locator('#addShot').click()
        expect(self.page.locator('#directPanel')).to_be_visible()
        project=self.saved()
        self.assertEqual(project['shots'][-1]['links'],[project['blocks'][-1]['id']])
        self.page.reload()
        self.mode('structure')
        expect(self.page.locator('#sceneCards .scene-card')).to_have_count(2)
        self.assertEqual(self.saved(),project)
        self.assert_clean()

    def test_direct_revision_navigation(self):
        self.open_studio()
        title = self.page.locator('#title')
        title.fill('Synthetic first revision')
        title.blur()
        first = self.saved()
        self.page.locator('#addShot').click()
        latest = self.saved()
        self.page.locator('.history-controls summary').click()
        picker = self.page.locator('#revisionSelect')
        go = self.page.locator('#restoreRevision')
        expect(go).to_be_disabled()
        options = picker.locator('option').evaluate_all('(items) => items.map(x => x.value)')
        picker.select_option(options[-2])
        go.click()
        self.assertEqual(self.saved(), first)
        expect(self.page.locator('#redoEdit')).to_be_enabled()
        picker.select_option(options[-1])
        go.click()
        self.assertEqual(self.saved(), latest)
        self.assertTrue(self.page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        self.page.reload()
        self.page.locator('.history-controls summary').click()
        expect(picker).to_be_disabled()
        self.assertEqual(self.saved(), latest)
        self.assert_clean()

    def test_library_native_transactions(self):
        self.open_studio('/MONOMITH')
        self.assertTrue(self.page.evaluate("async () => (await import('../tests/library_native.js')).exerciseLibrary()"))
        self.assert_clean()

    def test_library_legacy_copy(self):
        self.open_studio('/MONOMITH')
        self.assertTrue(self.page.evaluate("async () => (await import('../tests/migration_native.js')).exerciseMigration()"))
        self.assert_clean()

    def test_picture_seek_and_png(self):
        self.open_studio()
        self.mode('sequence')
        self.page.locator('#timeline .track').first.get_by_role('button', name='Light').click()
        expect(self.page.locator('#shots .selected')).to_contain_text('Light')
        expect(self.page.locator('#time')).to_have_text('4.0 s')
        with self.page.expect_download() as download:
            self.page.get_by_role('button', name='Export PNG', exact=True).click()
        png = Path(download.value.path()).read_bytes()
        self.assertEqual(png[:8], b'\x89PNG\r\n\x1a\n')
        self.assertEqual(int.from_bytes(png[16:20], 'big'), 960)
        self.assertEqual(int.from_bytes(png[20:24], 'big'), 400)
        self.assert_clean()


if __name__ == '__main__':
    unittest.main(verbosity=2)
