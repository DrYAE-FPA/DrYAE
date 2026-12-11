// 1.7.3 : barre latérale à droite comme Firefox (Favoris, Historique… Mes BD en dernier, plus de Traducteur),
// recherche, tri de l'historique ; « Autres marque-pages » au bout de la barre des favoris ; lumières tamisées
// qui suivent la taille de la fenêtre
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(`<title>Page ${q.url}</title><h1>${q.url}</h1><video src="/none" style="width:400px;height:220px;background:#000"></video>`); }).listen(0);
  const P = srv.address().port;
  const HOME = '/tmp/claude-0/uihome-v173side'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'browser', browser: { showBookmarksBar: true, modules: { lights: { installed: true, enabled: true, pinned: true } } } }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(2500);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  for (const p of ['/a', '/b', '/a', '/c']) { await b.evaluate(u => navigate(cur, u), `http://127.0.0.1:${P}${p}`); await wait(900); }
  await b.evaluate(() => setRail(true)); await wait(500);   // 1.7.5 : le panneau est masqué par défaut, on l'ouvre pour accéder aux icônes
  const strip = await b.evaluate(() => [...document.querySelectorAll('#sideBar [data-st]')].map(x => x.dataset.st));
  const tools = strip.filter(s => s !== '__custom');
  ok('barre de droite : Favoris en premier, Historique ensuite, Mes BD en dernier (pas de Traducteur), engrenage en bas', tools[0] === 'bm' && tools[1] === 'hist' && tools[tools.length - 1] === 'lib' && !tools.includes('tr') && strip[strip.length - 1] === '__custom', strip);
  ok('bouton « panneau latéral » visible dans la barre d\'outils', await b.evaluate(() => { const t = document.querySelector('#bSide'); const r = t && t.getBoundingClientRect(); return !!t && r.width > 6; }));
  await b.click('#sideBar [data-st=hist]'); await wait(900);
  let h = await b.evaluate(() => ({ title: document.querySelector('#sideTitle').textContent, day: document.querySelector('#sideBody .hday')?.textContent, n: document.querySelectorAll('#sideBody .sl').length, search: !!document.querySelector('#shQ') }));
  ok('Historique : titre, recherche, groupé par jour (« Aujourd\'hui – … »)', h.title === 'Historique' && h.search && /Aujourd'hui/.test(h.day) && h.n >= 3, h);
  await b.click('#shSort'); await wait(400);
  const menu = await b.evaluate(() => [...document.querySelectorAll('#menu .mi, #menu button, #menu .item')].map(x => x.textContent.trim()).filter(Boolean));
  ok('menu « Trier par » : Date, Site, Date et site, Date de visite, Les plus visités, Effacer l\'historique', ['Date', 'Site', 'Date et site', 'Date de visite', 'Les plus visités', 'Effacer l\'historique'].every(x => menu.some(m => m.includes(x))), menu);
  await b.evaluate(() => { const m = [...document.querySelectorAll('#menu .mi, #menu button, #menu .item')].find(x => /Les plus visités/.test(x.textContent)); m && m.click(); }); await wait(700);
  h = await b.evaluate(() => [...document.querySelectorAll('#sideBody .sl')].map(x => x.textContent.trim()));
  ok('« Les plus visités » : /a (2 visites) en premier', /\/a/.test(h[0] || '') && /2$/.test(h[0] || ''), h);
  if (process.env.SHOT) await b.screenshot({ path: '/tmp/side-hist.png' });
  await b.evaluate(() => { SIDEQ.histSort = 'date'; });
  // favoris : arbre Barre personnelle / Autres marque-pages
  await b.evaluate(() => B.call('br:bmAdd', { url: 'https://example.org/', title: 'Exemple', parentId: 'other' }).catch(() => null));
  await b.click('#sideBar [data-st=bm]'); await wait(900);
  const f = await b.evaluate(() => ({ title: document.querySelector('#sideTitle').textContent, folders: [...document.querySelectorAll('#sideBody .tree summary')].map(x => x.textContent.trim()), search: !!document.querySelector('#sbQ') }));
  ok('Favoris : recherche, « Barre personnelle » et « Autres marque-pages »', f.title === 'Favoris' && f.search && f.folders.includes('Barre personnelle') && f.folders.includes('Autres marque-pages'), f);
  if (process.env.SHOT) await b.screenshot({ path: '/tmp/side-bm.png' });
  await b.click('#sideBar [data-st=bm]'); await wait(300);
  ok('2e clic sur l\'icône : le panneau se ferme', await b.evaluate(() => !document.querySelector('#side').classList.contains('on')));
  // lumières : voile sur toute la fenêtre, même après changement de taille
  await b.evaluate(() => pageCmd('lights')); await wait(900);
  // couleur du coin en bas à droite de la page (noir = voile)
  const veil = () => b.evaluate(async () => { const img = await cur.wv.capturePage(); const u = img.toDataURL(); const sz = img.getSize(); const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = sz.width; c.height = sz.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(sz.width - 8, sz.height - 8, 1, 1).data; return { w: sz.width, top: d[0] + d[1] + d[2] < 150 ? 'DRYAE-UI' : 'clair' }; });
  let v1 = await veil();
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().filter(x => x.isVisible()).pop(); const [W, H] = w.getSize(); w.setSize(W - 300, H - 150); setTimeout(() => w.setSize(W + 200, H + 100), 700); });
  await wait(1800);
  let v2 = await veil();
  ok('lumières : le voile couvre aussi le coin après agrandissement de la fenêtre', v1.top === 'DRYAE-UI' && v2.top === 'DRYAE-UI' && v2.w > v1.w, [v1, v2]);
  // Mots de passe : présentation (liste factice, rien de vrai)
  await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('br:pwList'); ipcMain.handle('br:pwList', () => ({ logins: [
    { origin: 'https://exemple.org', host: 'exemple.org', site: 'exemple.org', username: 'lecteur42', t: 3 },
    { origin: 'https://www.forum-test.net', host: 'www.forum-test.net', site: 'forum-test.net', username: 'moi@exemple.org', t: 2 },
    { origin: 'https://boutique.test', host: 'boutique.test', site: 'boutique.test', username: '', t: 1 }], never: [], settings: {} })); });
  await b.evaluate(() => toggleSide('pw')); await wait(900);
  const pw = await b.evaluate(() => ({ sites: [...document.querySelectorAll('#side .pwc .pws span')].map(e => e.textContent), cards: document.querySelectorAll('#side .pwc').length, copyU: document.querySelectorAll('#side [data-pwu]').length, copyP: document.querySelectorAll('#side [data-pwc]').length, eye: document.querySelectorAll('#side [data-pwe]').length, edit: document.querySelectorAll('#side [data-pwm]').length, menu: !!document.querySelector('#pwMenu'), flt: document.querySelector('#side .pwflt')?.textContent.replace(/\s+/g, ' ').trim() }));
  ok('Mots de passe (modèle demandé) : une carte par mot de passe (site, identifiant, mot de passe masqué, Modifier), menu ⋯, filtre Tout / Alertes', pw.cards === 3 && pw.sites.join() === 'exemple.org,forum-test.net,boutique.test' && pw.copyU === 2 && pw.copyP === 3 && pw.eye === 3 && pw.edit === 3 && pw.menu && /Tout \(3\)/.test(pw.flt) && /Alertes/.test(pw.flt), pw);
  // afficher : le mot de passe vient du gestionnaire (ici une réponse fixe), puis Modifier → formulaire
  await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('br:pwReveal'); ipcMain.handle('br:pwReveal', () => 'motdepasse-test'); global.__upd = null; ipcMain.removeHandler('br:pwUpdate'); ipcMain.handle('br:pwUpdate', (_e, o, old) => { global.__upd = { o, old }; return true; }); });
  await b.click('#side [data-pwe]'); await wait(300);
  const shown = await b.evaluate(() => document.querySelector('#side .pwp').textContent);
  ok('œil : le mot de passe s\'affiche', shown === 'motdepasse-test', shown);
  await b.click('#side [data-pwm]'); await wait(300);
  await b.fill('#side #pwEP', 'nouveau-mdp'); await b.click('#side .pwc.edit [data-ok]'); await wait(400);
  const upd = await app.evaluate(() => global.__upd);
  ok('Modifier : le nouveau mot de passe est enregistré pour ce site et cet identifiant', upd && upd.o.password === 'nouveau-mdp' && upd.old.origin === 'https://exemple.org' && upd.old.username === 'lecteur42', upd);
  if (process.env.SHOT) { await wait(500); await b.screenshot({ path: '/tmp/pwside.png' }); }
  await app.close(); srv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
