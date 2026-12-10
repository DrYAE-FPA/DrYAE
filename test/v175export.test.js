// 1.7.5 (proposition n° 8) : exporter une BD ouverte en PDF ou en dossier d'images.
// On ouvre une vraie BD dans le lecteur, puis on déclenche l'export (fenêtre d'enregistrement simulée).
const { _electron } = require('playwright');
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 200) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const HOME = '/tmp/claude-0/uihome-v175export'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'browser' }));
  const F = HOME + '/bd'; fs.mkdirSync(F, { recursive: true });
  execFileSync('python3', ['-c', `
import zipfile, io
from PIL import Image
def png(w,h,c):
    b=io.BytesIO(); Image.new('RGB',(w,h),c).save(b,'PNG'); return b.getvalue()
with zipfile.ZipFile('${F}/Tome 01.cbz','w') as z:
    z.writestr('p1.png', png(400,600,(200,40,40)))
    z.writestr('p2.png', png(420,600,(40,160,60)))
    z.writestr('p3.png', png(400,620,(40,60,200)))
`]);
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--lang=fr'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(2500);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  const stubOpen = f => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, f);
  const stubSave = f => app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, f);
  const inTab = (fn, arg) => b.evaluate(([f, a]) => cur.wv.executeJavaScript(`(${f})(${JSON.stringify(a)})`), [fn.toString(), arg]);
  const reader = async () => { for (let i = 0; i < 40; i++) { const u = await b.evaluate(() => cur && cur.url); if (/^dryae:\/\/bd\//.test(u || '')) { await wait(1200); return u; } await wait(250); } return null; };

  await stubOpen(F + '/Tome 01.cbz');
  await b.evaluate(() => B.call('br:openComic', 'file'));
  await reader();
  const n = await inTab(() => document.querySelectorAll('#pages img').length);
  ok('BD ouverte : 3 pages, bouton Exporter visible', n === 3 && await inTab(() => !document.querySelector('#bExport').hidden), { n });

  // export PDF (fenêtre d'enregistrement simulée)
  const pdf = F + '/export.pdf';
  await stubSave(pdf);
  const rp = await inTab(() => fetch('_export?id=' + id + '&fmt=pdf').then(r => r.json()));
  const head = fs.existsSync(pdf) ? fs.readFileSync(pdf).subarray(0, 5).toString('latin1') : '';
  ok('export PDF : %PDF, 3 pages', rp.ok && head === '%PDF-' && rp.n === 3, { ok: rp.ok, head, n: rp.n, size: fs.existsSync(pdf) ? fs.statSync(pdf).size : 0 });

  // export images (dossier choisi simulé → sous-dossier au nom de la BD)
  await stubOpen(F);
  const ri = await inTab(() => fetch('_export?id=' + id + '&fmt=images').then(r => r.json()));
  const dir = F + '/Tome 01';
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  ok('export images : 3 fichiers .png dans un sous-dossier', ri.ok && files.length === 3 && files.every(f => f.endsWith('.png')), files);

  // diaporama page par page (n°5) : en mode « page par page », la page avance toute seule
  await inTab(() => { document.querySelector('#mode').value = 'page'; document.querySelector('#mode').onchange(); document.querySelector('#autoSpd').value = '3'; document.querySelector('#autoSpd').onchange(); go(0, true); });
  const before = await inTab(() => document.querySelector('#num').textContent);
  await inTab(() => document.querySelector('#bAuto').click());
  await wait(3000);
  const after = await inTab(() => document.querySelector('#num').textContent);
  await inTab(() => document.querySelector('#bAuto').click());
  ok('diaporama page par page : la page avance toute seule', before.startsWith('1 /') && !after.startsWith('1 /'), { before, after });

  await app.close(); process.exit(0);
})().catch(e => { console.error('ÉCHEC exception', e.message); process.exit(1); });
