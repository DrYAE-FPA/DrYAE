// 1.7.5 (version perso) : protections (HTTPS uniquement, adresse IP, ne pas me suivre, JavaScript et images par site,
// certificat), détection (liens et ressources de la page, liens du site sur plusieurs niveaux), modes des téléchargements
// (pause sur batterie, nettoyage de la liste)
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http'); const https = require('https');
const { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const G = require(ROOT + '/src/main/grab.js');
const PR = require(ROOT + '/src/main/protect.js');

(async () => {
  // ---------- 1) sans Electron ----------
  const H = `<html><head><meta property="og:video" content="https://cdn.site.test/og.mp4"><base href="https://site.test/dossier/"></head><body>
    <a href="film.mp4">Le film</a> <a href='/docs/cours.pdf'>Cours</a> <a href="page2.html">Suite</a> <a href="javascript:void(0)">x</a> <a href="#haut">haut</a>
    <img src="a.jpg" srcset="b.jpg 1x, c.webp 2x"> <img data-src="lazy.png"> <video poster="affiche.jpg"><source src="clip.webm"></video>
    <a href="magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=x">aimant</a>
    <a href="https://autre.test/get?file=archive.zip">Archive</a>
    <script>var player = { src: "https:\\/\\/media.site.test\\/flux\\/master.m3u8?t=1" };</script>
    <div style="background-image:url('fond.png')"></div></body></html>`;
  const L = G.extractLinks(H, 'https://site.test/dossier/index.html');
  const by = u => L.find(l => l.url === u);
  ok('lien relatif résolu avec <base> et classé « vidéo »', by('https://site.test/dossier/film.mp4')?.cat === 'video' && by('https://site.test/dossier/film.mp4').text === 'Le film');
  ok('document PDF trouvé', by('https://site.test/docs/cours.pdf')?.cat === 'document');
  ok('page web classée « page »', by('https://site.test/dossier/page2.html')?.cat === 'page');
  ok('javascript: et #ancre ignorés', !L.some(l => /javascript|#haut/.test(l.url)));
  ok('images srcset et data-src trouvées', !!by('https://site.test/dossier/c.webp') && !!by('https://site.test/dossier/lazy.png'));
  ok('source de vidéo et affiche trouvées', by('https://site.test/dossier/clip.webm')?.cat === 'video' && !!by('https://site.test/dossier/affiche.jpg'));
  ok('og:video trouvée', by('https://cdn.site.test/og.mp4')?.cat === 'video');
  ok('lien magnet classé « torrent »', L.some(l => l.url.startsWith('magnet:') && l.cat === 'torrent'));
  ok('fichier caché dans les paramètres (?file=archive.zip) classé « archive »', by('https://autre.test/get?file=archive.zip')?.cat === 'archive');
  ok('liste de lecture écrite dans un script trouvée', L.some(l => /master\.m3u8/.test(l.url) && l.cat === 'video'), L.filter(l => /m3u8/.test(l.url)));
  ok('image de fond (style) trouvée', !!by('https://site.test/dossier/fond.png'));
  ok('même site : cdn.site.test et www.site.test', G.siteOf('https://cdn.site.test/a') === G.siteOf('https://www.site.test/b'));

  const SITE = {
    'https://s.test/': '<a href="/a.zip">a</a><a href="/p2">p2</a><a href="https://ailleurs.test/x">x</a>',
    'https://s.test/p2': '<a href="/b.rar">b</a><a href="/p3">p3</a><a href="/login">connexion</a>',
    'https://s.test/p3': '<a href="/c.7z">c</a><a href="/p4">p4</a>',
    'https://s.test/p4': '<a href="/d.zip">d</a>',
    'https://ailleurs.test/x': '<a href="/autre.zip">autre</a>',
  };
  const asked = []; const fetchPage = async u => { asked.push(u); return SITE[u] || null; };
  let r = await G.crawl(fetchPage, 'https://s.test/', { level: 1 });
  ok('niveau 1 : seulement la page', r.links.map(l => l.url).join() === 'https://s.test/a.zip' && r.pages === 1, r);
  asked.length = 0; r = await G.crawl(fetchPage, 'https://s.test/', { level: 2 });
  ok('niveau 2 : + les pages liées du même site', ['a.zip', 'b.rar'].every(f => r.links.some(l => l.url.endsWith(f))) && !r.links.some(l => /c\.7z/.test(l.url)) && !asked.includes('https://ailleurs.test/x'), r.links.map(l => l.url));
  r = await G.crawl(fetchPage, 'https://s.test/', { level: 3 });
  ok('niveau 3 : un niveau de plus (pas au-delà)', r.links.some(l => /c\.7z/.test(l.url)) && !r.links.some(l => /d\.zip/.test(l.url)), r.links.map(l => l.url));
  ok('pages de connexion jamais suivies', !asked.includes('https://s.test/login'));
  asked.length = 0; r = await G.crawl(fetchPage, 'https://s.test/', { level: 3, sameSite: false });
  ok('« Même site » décoché : autres sites lus aussi', asked.includes('https://ailleurs.test/x') && r.links.some(l => /autre\.zip/.test(l.url)));
  r = await G.crawl(fetchPage, 'https://s.test/', { level: 3, maxPages: 2 });
  ok('limite de pages respectée', r.pages === 2, r.pages);
  let n = 0; r = await G.crawl(fetchPage, 'https://s.test/', { level: 3, stop: () => ++n > 1 });
  ok('« Arrêter » interrompt la recherche', r.pages === 1, r.pages);

  ok('HTTPS uniquement : http → https', PR.httpsUpgrade('http://exemple.com/a?b=1', { on: true }) === 'https://exemple.com/a?b=1');
  ok('HTTPS uniquement éteint : rien ne change', PR.httpsUpgrade('http://exemple.com/', { on: false }) === null);
  ok('réseau local jamais passé en https (box, localhost, 192.168…)', ['http://192.168.1.1/', 'http://localhost:3000/', 'http://10.0.0.5/', 'http://imprimante.local/', 'http://box/'].every(u => PR.httpsUpgrade(u, { on: true }) === null));
  ok('site autorisé en http : pas de passage en https', PR.httpsUpgrade('http://www.vieux.com/', { on: true, except: ['vieux.com'] }) === null);
  ok('port 80 retiré, autre port gardé', PR.httpsUpgrade('http://a.com:80/', { on: true }) === 'https://a.com/' && PR.httpsUpgrade('http://a.com:8080/', { on: true }) === 'https://a.com:8080/');
  ok('réglage d\'un site valable pour ses sous-domaines', PR.siteRule({ 'exemple.com': 'block' }, 'video.exemple.com') === 'block' && PR.siteRule({ 'exemple.com': 'block' }, 'autre.com') === '');
  const hd = PR.addNoScript({ 'content-security-policy': ["default-src 'self'"] });
  ok('JavaScript bloqué : règle ajoutée sans retirer celle du site', hd['content-security-policy'].length === 2 && hd['content-security-policy'][1] === "script-src 'none'");
  const cs = PR.certSummary({ subject: { commonName: 'site.test' }, issuer: { commonName: 'Autorité', organizations: ['Org'] }, validStart: 1700000000, validExpiry: Math.floor(Date.now() / 1000) + 5 * 86400, fingerprint: 'sha256/abc' }, 'net::OK');
  ok('certificat résumé (délivré à / par, dates, expire bientôt)', cs.subject === 'site.test' && cs.issuer === 'Autorité' && cs.ok && cs.daysLeft <= 5 && cs.fingerprint === 'abc', cs);

  // ---------- 2) dans DrYAE ----------
  const seen = {};
  let slowRes = [];
  const pageHtml = `<!doctype html><title>Page 1</title><a href="/f.mp4">Film</a> <a href="/doc.pdf">Doc</a> <a href="/p2">Suite</a> <img src="/img.png"> <script src="/ext.js"></script><script>document.title = 'JS-ON';</script>`;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const handler = (q, res) => {
    seen[q.url.split('?')[0]] = q.headers;
    if (q.url === '/' || q.url.startsWith('/p1')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(pageHtml); }
    if (q.url.startsWith('/p2')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<a href="/deep.zip">deep</a><a href="/p3">p3</a>'); }
    if (q.url.startsWith('/p3')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<a href="/deeper.rar">deeper</a>'); }
    if (q.url.startsWith('/img.png')) { res.writeHead(200, { 'content-type': 'image/png', 'content-length': png.length }); return res.end(png); }
    if (q.url.startsWith('/ext.js')) { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end('window.EXT = 1;'); }
    if (q.url.startsWith('/petit.bin')) { const b = Buffer.alloc(2048, 7); res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': b.length }); return res.end(b); }
    if (q.url.startsWith('/lent.bin')) {
      const total = 50 * 1024 * 1024; res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': total, 'accept-ranges': 'none' });
      const t = setInterval(() => { if (!res.write(Buffer.alloc(16 * 1024, 1))) {} }, 200); slowRes.push(() => { clearInterval(t); res.destroy(); }); res.on('close', () => clearInterval(t)); return;
    }
    res.statusCode = 404; res.end();
  };
  const srv = http.createServer(handler).listen(0);
  const P = srv.address().port, U = p => `http://127.0.0.1:${P}${p}`;
  // site https avec un certificat fait maison (vérifié faux par Chromium : le cadenas le dit)
  const KD = '/tmp/claude-0/v175cert'; fs.mkdirSync(KD, { recursive: true });
  try { execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${KD}/k.pem -out ${KD}/c.pem -days 30 -subj "/CN=secure.dryaetest/O=Essai DrYAE" 2>/dev/null`); } catch {}
  const ssrv = https.createServer({ key: fs.readFileSync(KD + '/k.pem'), cert: fs.readFileSync(KD + '/c.pem') }, handler).listen(0);
  const SP = ssrv.address().port;

  const HOME = '/tmp/claude-0/uihome-v175perso'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  const DL = HOME + '/dl'; fs.mkdirSync(DL, { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'manager', dir: DL, categorize: false, duplicate: 'rename', security: { check: false }, power: { pauseOnBattery: true }, autoClean: 2, v175def: true,
    browser: { httpsOnly: true, gpc: true, safeBrowsing: false, adAutoUpdate: false } }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--host-resolver-rules=MAP *.dryaetest 127.0.0.1', '--no-proxy-server'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  const w = await app.firstWindow(); await wait(3500);
  const call = (ch, ...a) => w.evaluate(([ch, a]) => window.dryae.call(ch, ...a), [ch, a]);
  const br = await (async () => { await call('openBrowser', U('/p1')); let x; for (let i = 0; i < 40 && !x; i++) { x = app.windows().find(z => z.url().includes('browser.html')); await wait(250); } return x; })();
  await wait(3500);
  const bc = (ch, ...a) => br.evaluate(([ch, a]) => window.br.call(ch, ...a), [ch, a]);
  const wcInfo = () => app.evaluate(({ webContents }) => webContents.getAllWebContents().filter(w => w.getType() === 'webview').map(w => ({ id: w.id, url: w.getURL(), title: w.getTitle(), rtc: w.getWebRTCIPHandlingPolicy() })));
  let info = await wcInfo();
  ok('page ouverte (réseau local : pas de passage en https)', info.some(i => i.url === U('/p1')), info);
  ok('adresse IP protégée (WebRTC) dans les onglets', info.every(i => i.rtc === 'default_public_interface_only'), info);
  ok('« Ne pas me suivre » : signaux Sec-GPC et DNT envoyés', seen['/p1']?.['sec-gpc'] === '1' && seen['/p1']?.dnt === '1', seen['/p1']);
  ok('JavaScript actif par défaut', info.some(i => i.title === 'JS-ON'), info);

  // ressources de la page
  const wid = await br.evaluate(() => cur.wv.getWebContentsId());
  let rs = await bc('br:resources', wid);
  ok('« Chargé par la page » : image et script listés', rs.some(x => /img\.png/.test(x.url) && x.type === 'image' && x.size === png.length) && rs.some(x => /ext\.js/.test(x.url) && x.type === 'script'), rs.map(x => [x.type, x.url, x.size]));

  // JavaScript et images bloqués pour ce site (cadenas)
  await bc('br:setSitePerm', '127.0.0.1', 'js', 'block'); await bc('br:setSitePerm', '127.0.0.1', 'images', 'block');
  let sp = await bc('br:sitePerms', '127.0.0.1');
  ok('cadenas : JavaScript et Images « Bloquer » enregistrés', sp.js === 'block' && sp.images === 'block', sp);
  await br.evaluate(() => cur.wv.reload()); await wait(2500);
  info = await wcInfo();
  ok('JavaScript bloqué : le script de la page ne s\'exécute pas', info.some(i => i.url === U('/p1') && i.title === 'Page 1'), info);
  rs = await bc('br:resources', wid);
  ok('image bloquée notée « Bloqué (réglage du site) », script jamais chargé', rs.some(x => /img\.png/.test(x.url) && x.blocked === 'site') && !rs.some(x => /ext\.js/.test(x.url) && !x.blocked), rs.map(x => [x.url, x.blocked]));
  ok('JavaScript bloqué : même le script externe ne tourne pas', !(await app.evaluate(({ webContents }) => webContents.getAllWebContents().find(x => x.getType() === 'webview').executeJavaScript('!!window.EXT'))));
  await bc('br:setSitePerm', '127.0.0.1', 'js', 'allow'); await bc('br:setSitePerm', '127.0.0.1', 'images', 'allow');
  sp = await bc('br:sitePerms', '127.0.0.1');
  ok('« Autoriser » : réglages retirés', sp.js === 'allow' && sp.images === 'allow', sp);
  await br.evaluate(() => cur.wv.reload()); await wait(2000);
  ok('JavaScript de nouveau actif', (await wcInfo()).some(i => i.title === 'JS-ON'));

  // liens du site sur plusieurs niveaux
  let g = await bc('br:grabDeep', { wcId: wid, page: U('/p1'), level: 1 });
  ok('liens de la page (niveau 1)', g.links.some(l => /f\.mp4$/.test(l.url) && l.cat === 'video') && !g.links.some(l => /deep\.zip/.test(l.url)), g.links.map(l => l.url));
  g = await bc('br:grabDeep', { wcId: wid, page: U('/p1'), level: 3 });
  ok('liens du site sur 3 niveaux (pages lues sans être affichées)', g.links.some(l => /deep\.zip$/.test(l.url) && l.level === 2) && g.links.some(l => /deeper\.rar$/.test(l.url) && l.level === 3), g);
  // panneau « Liens et ressources »
  await br.evaluate(() => grabLinks()); await wait(800);
  const pan = await br.evaluate(() => ({ title: document.querySelector('#pTitle').textContent, cats: [...document.querySelectorAll('[data-gcat]')].map(b => b.textContent.trim()), rows: document.querySelectorAll('#gList [data-g]').length }));
  ok('panneau « Liens et ressources » : catégories avec nombres', pan.title === 'Liens et ressources' && pan.cats.some(c => /^Vidéos 1/.test(c)) && pan.cats.some(c => /^Documents 1/.test(c)) && pan.rows >= 3, pan);
  await br.evaluate(() => document.querySelector('[data-gcat=video]').click()); await wait(200);
  ok('filtre « Vidéos » : seulement la vidéo', await br.evaluate(() => document.querySelectorAll('#gList [data-g]').length === 1));
  await br.evaluate(() => { document.querySelector('#gLv').value = '3'; document.querySelector('#gLv').dispatchEvent(new Event('change')); document.querySelector('[data-gcat=""]').click(); }); await wait(100);
  await br.evaluate(() => document.querySelector('#gGo').click()); await wait(3500);
  ok('bouton « Chercher » (3 niveaux) : fichiers des pages liées ajoutés', await br.evaluate(() => /deeper\.rar/.test(document.querySelector('#gList').textContent) && /page\(s\) lue\(s\)/.test(document.querySelector('#gProg').textContent)));
  await br.evaluate(() => document.querySelector('[data-gtab=res]').click()); await wait(800);
  ok('onglet « Chargé par la page » : liste et filtres', await br.evaluate(() => document.querySelectorAll('#rList .hrow').length >= 2 && !!document.querySelector('[data-rcat=image]')));
  await br.evaluate(() => { GST.tab = 'links'; closePanel(); });

  // mode HTTPS uniquement : site sans https → page d'avertissement, puis « Continuer »
  const HOST = `vieux.dryaetest:${P}`;
  await br.evaluate(u => cur.wv.loadURL(u).catch(() => {}), `http://${HOST}/p1`); await wait(3500);
  info = await wcInfo();
  ok('HTTPS uniquement : site sans https → avertissement de DrYAE', info.some(i => i.url.startsWith('dryae://https/') && i.url.includes(encodeURIComponent(`http://${HOST}/p1`))), info.map(i => i.url));
  const hp = await app.evaluate(({ webContents }) => { const w = webContents.getAllWebContents().find(x => x.getURL().startsWith('dryae://https/')); return w.executeJavaScript("({ t: document.body.innerText, go: !!document.querySelector('#go'), D: typeof D })").catch(e => ({ err: String(e) })); });
  ok('page d\'avertissement : texte et boutons', /Pas de connexion sécurisée/.test(hp.t || '') && hp.go && hp.D === 'object', hp);
  await app.evaluate(({ webContents }) => { const w = webContents.getAllWebContents().find(x => x.getURL().startsWith('dryae://https/')); w.executeJavaScript("setTimeout(() => document.querySelector('#go').click(), 10); 1").catch(() => {}); }); await wait(3000);
  info = await wcInfo();
  ok('« Continuer vers le site » : la page s\'ouvre en http', info.some(i => i.url === `http://${HOST}/p1`), info.map(i => i.url));

  // certificat : site en https avec un certificat fait maison
  await br.evaluate(u => cur.wv.loadURL(u).catch(() => {}), `https://secure.dryaetest:${SP}/p1`); await wait(3000);
  sp = await bc('br:sitePerms', 'secure.dryaetest');
  ok('cadenas → Certificat : délivré à, par, dates, problème signalé', sp.cert && sp.cert.subject === 'secure.dryaetest' && /Essai DrYAE|secure\.dryaetest/.test(sp.cert.issuer + sp.cert.org) && sp.cert.ok === false && /^\d{4}-\d\d-\d\d$/.test(sp.cert.to), sp.cert);

  // le cadenas montre le certificat et les réglages JavaScript / Images
  await br.evaluate(u => { cur.url = u; popOpen('site', document.querySelector('#lock') || document.body); }, `https://secure.dryaetest:${SP}/p1`); await wait(800);
  const pop = await br.evaluate(() => ({ js: !!document.querySelector('[data-perm=js]'), img: !!document.querySelector('[data-perm=images]'), cert: document.querySelector('#siteCert')?.textContent || '' }));
  ok('cadenas : JavaScript, Images et Certificat affichés', pop.js && pop.img && /Délivré à/.test(pop.cert) && /secure\.dryaetest/.test(pop.cert), pop);
  await br.evaluate(() => popClose());
  // page des paramètres
  await br.evaluate(() => navigate(cur, 'dryae://settings')); await wait(2500);
  const st = await app.evaluate(({ webContents }) => webContents.getAllWebContents().find(x => x.getURL().startsWith('dryae://settings'))?.executeJavaScript('document.body.innerText'));
  ok('Paramètres : nouvelles protections et modes affichés', ['Mode HTTPS uniquement', 'Protéger mon adresse IP', 'Demander aux sites de ne pas me suivre', 'Pause sur batterie', 'Retirer les téléchargements terminés'].every(t => (st || '').includes(t)), (st || '').slice(0, 100));

  // pause sur batterie
  const [a] = await call('add', { urls: [U('/lent.bin')], startNow: true });
  for (let i = 0; i < 30 && (await call('details', a.id))?.status !== 'running'; i++) await wait(200);
  const nb = await app.evaluate(() => global.DRYAE_POWER(true)); await wait(800);
  ok('sur batterie : téléchargement mis en pause', nb >= 1 && (await call('details', a.id)).status === 'paused', await call('details', a.id));
  await app.evaluate(() => global.DRYAE_POWER(false)); await wait(1500);
  ok('sur secteur : il reprend tout seul', ['running', 'queued'].includes((await call('details', a.id)).status), (await call('details', a.id)).status);
  await call('pause', a.id).catch(() => {}); slowRes.forEach(f => f());

  // nettoyage de la liste des terminés
  const [b] = await call('add', { urls: [U('/petit.bin')], startNow: true });
  for (let i = 0; i < 40 && (await call('details', b.id))?.status !== 'done'; i++) await wait(200);
  ok('petit fichier terminé', (await call('details', b.id))?.status === 'done');
  let k = await app.evaluate(() => global.DRYAE_AUTOCLEAN(Date.now()));
  ok('terminé aujourd\'hui : gardé dans la liste', k === 0 && !!(await call('details', b.id)));
  k = await app.evaluate(() => global.DRYAE_AUTOCLEAN(Date.now() + 3 * 864e5));
  ok('terminé depuis plus de 2 jours : retiré de la liste, fichier gardé', k === 1 && !(await call('details', b.id)) && fs.existsSync(DL + '/petit.bin'));

  await app.close(); srv.close(); ssrv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
