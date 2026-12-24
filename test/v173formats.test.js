// 1.7.3 : lecteur de BD : nouveaux formats (.cbt, .tar.gz, .cab, .tif à plusieurs pages, .epub en images, .epub en
// texte → lecteur de livres, PDF « Lire comme une BD », archives dans une archive = chapitres, ComicInfo.xml, .cba refusé
// avec un message), confort de lecture, bibliothèque « Mes BD » dans le panneau latéral
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const HOME = '/tmp/claude-0/uihome-v173formats'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  // 1.7.4 : les PDF s'ouvrent par défaut dans le lecteur PDF ; ici, réglage « lecteur de BD » (le PDF lu comme une BD)
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'browser', browser: { showBookmarksBar: true, docReader: { pdf: 'bd' } } }));
  const F = HOME + '/bd'; fs.mkdirSync(F);
  execFileSync('python3', [path.join(__dirname, 'fixtures', 'make-v173.py'), F]);
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(2500);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  const pick = f => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, f);
  const reader = async (re = /^dryae:\/\/bd\//) => { for (let i = 0; i < 40; i++) { const u = await b.evaluate(() => cur && cur.url); if (re.test(u || '')) { await wait(1500); return u; } await wait(250); } return null; };
  const inTab = (fn, arg) => b.evaluate(([f, a]) => cur.wv.executeJavaScript(`(${f})(${JSON.stringify(a)})`), [fn.toString(), arg]);
  const state = () => inTab(() => ({ n: document.querySelectorAll('#pages img').length, num: document.querySelector('#num').textContent, chap: [...document.querySelectorAll('#chap option')].map(o => o.textContent), chapHidden: document.querySelector('#chap').hidden, dir: document.querySelector('#dir').value, loaded: [...document.querySelectorAll('#pages img')].filter(i => i.naturalWidth > 0).length, title: document.querySelector('#title').textContent }));
  const open = async (name, re) => { await b.evaluate(() => { window._lastToast = ''; }); await pick(F + '/' + name); await b.evaluate(() => B.call('br:openComic', 'file')); return reader(re); };
  const close = () => b.evaluate(() => closeTab(cur));
  // 1) .cbt (tar)
  await open('Tome 01.cbt'); let s = await state(); ok('.cbt (tar) : 4 pages lues', s.n === 4 && s.loaded >= 3, s); await close();
  // 2) .tar.gz
  await open('Tome 02.tar.gz'); s = await state(); ok('.tar.gz : 3 pages lues', s.n === 3 && s.loaded >= 3, s); await close();
  // 3) .cab
  await open('Tome 03.cab'); s = await state(); ok('.cab : 2 pages lues', s.n === 2 && s.loaded >= 2, s); await close();
  // 4) TIFF à plusieurs pages
  await open('scan.tif'); s = await state(); ok('.tif à 3 pages : 3 pages affichées', s.n === 3 && s.loaded >= 3, s); await close();
  // 5) archives dans l'archive : chapitres, + ComicInfo.xml (sens manga, titre de série)
  await open('Integrale.cbz'); s = await state();
  ok('archives dans l\'archive : 2 chapitres, 5 pages', s.n === 5 && !s.chapHidden && s.chap.length === 2, s);
  ok('ComicInfo.xml : série, numéro et sens manga', s.dir === 'rtl' && /Ma série #3/.test(s.title), s);
  let ui = await inTab(() => ({ ch: document.querySelector('.navb .chn').textContent, prevDis: document.querySelector('#navTop .chp[data-ch="-1"]').disabled, nextDis: document.querySelector('#navTop .chp[data-ch="1"]').disabled, seg: document.querySelector('#ddlDir .on')?.dataset.v }));
  ok('lecteur : chapitre affiché, « Suivant » actif, sens manga coché', /Chapitre 1/.test(ui.ch) && !ui.nextDis && ui.seg === 'rtl', ui);
  await inTab(() => document.querySelector('#navTop .chp[data-ch="1"]').click()); await wait(400);
  s = await state(); ok('« Suivant » : chapitre 2', s.num.startsWith('4 /'), s);
  await inTab(() => document.querySelector('#navTop .chp[data-ch="-1"]').click()); await wait(400);
  if (process.env.SHOT) { await inTab(() => scrollTo(0, 0)); await wait(500); const r = await b.evaluate(() => { const x = cur.wv.getBoundingClientRect(); return { x: x.x, y: x.y, width: x.width, height: Math.min(x.height, 420) }; }); await b.screenshot({ path: '/tmp/reader.png', clip: r });
    await b.screenshot({ path: '/tmp/reader-full.png' });
    await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().filter(x => x.isVisible()).pop(); w._sz = w.getSize(); w.setSize(700, 800); }); await wait(900);
    await b.screenshot({ path: '/tmp/reader-narrow.png' });
    await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().filter(x => x.isVisible()).pop(); w.setSize(...w._sz); }); await wait(900); }
  // barre compacte : liste « Affichage » qui glisse ; paramètres de BD (vitre) ; barre de progression ; raccourcis
  await inTab(() => document.querySelector('#ddMode').click()); await wait(300);
  let dd = await inTab(() => ({ open: document.querySelector('#ddMode').parentElement.classList.contains('open'), n: document.querySelectorAll('#ddlMode button').length }));
  await inTab(() => document.querySelector('#ddlMode [data-v=page]').click()); await wait(400);
  let pg = await inTab(() => ({ mode: document.querySelector('#mode').value, lb: document.querySelector('#lbMode').textContent, prog: !document.querySelector('#prog').hidden, segs: document.querySelectorAll('#segs i').length, done: document.querySelectorAll('#segs i.done').length }));
  ok('« Affichage » : la liste s\'ouvre et « Page par page » s\'applique ; barre de progression en cases', dd.open && dd.n === 3 && pg.mode === 'page' && pg.prog && pg.segs === 5 && pg.done >= 1, [dd, pg]);
  await inTab(() => document.querySelectorAll('#segs i')[2].click()); await wait(300);
  s = await state(); ok('clic sur une case de la barre : on va à la page', s.num.startsWith('3 /'), s);
  await inTab(() => openBdSettings()); await wait(300);
  let cf = await inTab(() => ({ open: !document.querySelector('#cfg').hidden, blur: getComputedStyle(document.querySelector('#cfg')).backdropFilter, tabs: document.querySelectorAll('#cfg .tabs button').length }));
  ok('paramètres de BD : fenêtre au-dessus de la BD, fond flou, 5 onglets', cf.open && /blur/.test(cf.blur) && cf.tabs === 5, cf);
  if (process.env.SHOT) await b.screenshot({ path: '/tmp/bdcfg.png' });
  await inTab(() => { document.querySelector('#cfg [data-k=bg] [data-v=black]').click(); document.querySelector('#cfg [data-c=grey]').click(); }); await wait(200);
  ok('fond noir et niveaux de gris', await inTab(() => document.body.classList.contains('bg-black') && document.body.classList.contains('grey')));
  await inTab(() => { document.querySelector('#cfg [data-k=bg] [data-v=theme]').click(); document.querySelector('#cfg [data-c=grey]').click(); document.querySelector('#cfg .tabs [data-tab=keys]').click(); }); await wait(200);
  await inTab(() => document.querySelector('#keys [data-add=next]').click()); await wait(100);
  await inTab(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN' }))); await wait(200);
  const kn = await inTab(() => [...document.querySelectorAll('#keys kbd[data-a=next]')].map(k => k.dataset.k));
  ok('raccourcis : touche N ajoutée à « Page suivante »', kn.includes('n'), kn);
  await inTab(() => document.querySelector('#cfgX').click()); await wait(200);
  await inTab(() => { go(2, true); dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN' })); }); await wait(300);
  s = await state(); ok('la nouvelle touche marche (touche « vers la droite » : en sens manga, page précédente)', s.num.startsWith('2 /'), s);
  await inTab(() => { document.querySelector('#keysReset').click(); const m = document.querySelector('#mode'); m.value = 'scroll'; m.onchange(); }); await wait(300);
  // confort : miniatures, double page intelligente, marque-page, réglages image, loupe
  await inTab(() => toggleThumbs());
  await wait(500); let th = await inTab(() => ({ n: document.querySelectorAll('#thumbs button').length, open: !document.querySelector('#thumbs').hidden, h: document.querySelectorAll('#thumbs h5').length }));
  ok('miniatures : toutes les pages, par chapitre', th.open && th.n === 5 && th.h === 2, th);
  await inTab(() => { document.querySelector('#thumbs button[data-i="3"]').click(); }); await wait(500);
  s = await state(); ok('clic sur une miniature : on va à la page', s.num.startsWith('4 /'), s);
  await inTab(() => { const m = document.querySelector('#mode'); m.value = 'double'; m.onchange(); }); await wait(600);
  await inTab(() => { cur = 0; go(0, true); }); await wait(300);
  let dbl = await inTab(() => [...document.querySelectorAll('#pages img.on')].map(i => +i.dataset.i));
  ok('double page : la couverture seule', dbl.length === 1 && dbl[0] === 0, dbl);
  await inTab(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))); await wait(300); // sens manga : ← avance
  dbl = await inTab(() => [...document.querySelectorAll('#pages img.on')].map(i => +i.dataset.i));
  ok('double page : ensuite deux pages côte à côte', dbl.length === 2 && dbl[0] === 1, dbl);
  await inTab(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))); await wait(300);
  dbl = await inTab(() => [...document.querySelectorAll('#pages img.on')].map(i => +i.dataset.i));
  ok('double page : une page large (déjà double) reste seule', dbl.length === 1 && dbl[0] === 3, dbl);
  await inTab(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'b' }))); await wait(300);
  ok('marque-page sur la page affichée', await inTab(() => document.querySelector('#bMark').classList.contains('on')));
  await inTab(() => { const r = document.querySelector('#lkB'); r.value = 130; r.oninput(); }); await wait(200);
  ok('réglages de l\'image : luminosité appliquée', /brightness\(130%\)/.test(await inTab(() => document.getElementById('lookCss').textContent)));
  await inTab(() => { document.querySelector('#lkReset').click(); });
  await close();
  // 6) EPUB fait d'images (BD)
  await open('BD.epub'); s = await state(); ok('.epub en images : lu comme une BD (3 pages)', s.n === 3 && s.loaded >= 3, s); await close();
  // 7) EPUB en texte : lecteur de livres
  let u = await open('Roman.epub', /^dryae:\/\/bd\/book\.html/);
  ok('.epub en texte : lecteur de livres', !!u, u);
  await wait(1200);
  let bk = await inTab(() => ({ title: document.querySelector('#title').textContent, toc: document.querySelectorAll('#toc option').length, num: document.querySelector('#num').textContent, txt: (document.querySelector('#page').contentDocument.body || {}).textContent || '', bg: getComputedStyle(document.querySelector('#page').contentDocument.body).backgroundColor }));
  ok('livre : titre, table des matières, premier chapitre affiché (couleurs sépia)', /Mon roman/.test(bk.title) && bk.toc === 2 && bk.num === '1 / 2' && /Il était une fois/.test(bk.txt) && bk.bg === 'rgb(244, 236, 216)', bk);
  await inTab(() => document.querySelector('#next').click()); await wait(1000);
  bk = await inTab(() => ({ num: document.querySelector('#num').textContent, txt: document.querySelector('#page').contentDocument.body.textContent }));
  ok('livre : chapitre suivant', bk.num === '2 / 2' && /Chapitre deux/.test(bk.txt), bk);
  ok('livre : les scripts du livre ne tournent pas', await inTab(() => !document.querySelector('#page').contentWindow.EVIL));
  await close();
  // 8) PDF lu comme une BD
  await open('doc.pdf'); s = await state(); await wait(2500); s = await state();
  ok('PDF lu comme une BD : 3 pages dessinées', s.n === 3 && s.loaded >= 2, s); await close();
  // 9) .cba (ACE) : message clair
  await pick(F + '/vieux.cba'); await b.evaluate(() => { window._toasts = []; const o = window.toast; window.toast = (m, ...a) => { window._toasts.push(String(m)); return o(m, ...a); }; });
  await b.evaluate(() => B.call('br:openComic', 'file')); await wait(1200);
  const t = await b.evaluate(() => window._toasts.join(' | '));
  ok('.cba (ACE) : message pour convertir en .cbz', /ACE/.test(t) && /\.cbz/.test(t), t);
  // 10) fichier suivant du même dossier (chapitre suivant) et bibliothèque
  await open('Tome 01.cbt');
  await inTab(() => { const m = document.querySelector('#mode'); m.value = 'page'; m.onchange(); go(1e9, true); }); await wait(800);
  let e = await inTab(() => ({ show: document.querySelector('#end').classList.contains('show'), next: document.querySelector('#endNext').textContent }));
  ok('fin du fichier : « Suivant : Tome 02 »', e.show && /Tome 02/.test(e.next), e);
  await close(); await wait(1200);
  const L = await b.evaluate(() => B.call('br:lib'));
  const t1 = L.items.find(x => /Tome 01/.test(x.name));
  ok('bibliothèque : fichiers ouverts gardés, page atteinte retenue (lu)', L.items.length >= 6 && t1 && t1.read && t1.pages === 4, L.items.map(x => [x.name, x.pos, x.pages, x.read]));
  await b.evaluate(() => TABSX.toggleSide('lib')); await wait(1500);
  const side = await b.evaluate(() => ({ cards: document.querySelectorAll('#sideBody .lib-card').length, covers: document.querySelectorAll('#sideBody img.cv').length, bar: [...document.querySelectorAll('#sideBar button[data-st]')].filter(b => b.dataset.st !== '__custom').pop()?.dataset.st, on: document.querySelector('#sideBar [data-st=lib]')?.classList.contains('on') }));
  ok('panneau « Mes BD » : couvertures ; « Mes BD » en dernier dans la barre latérale de droite', side.cards >= 6 && side.covers >= 3 && side.bar === 'lib' && side.on, side);
  if (process.env.SHOT) await b.screenshot({ path: '/tmp/lib.png' });
  await app.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
