// 1.7.5 (version perso, 2e partie) : corrections des tests de la partie 8 et propositions n° 13
// (cookies des autres sites, types de fichiers par site, élément autorisé, verrou, pastille du certificat,
// liens copiés, noms tirés du texte des liens, limites par site, connexion limitée, déplacer les terminés,
// relancer de zéro, sons, raccourcis du menu, thèmes, pages hors ligne dans la bibliothèque)
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http'); const https = require('https');
const { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const PR = require(ROOT + '/src/main/protect.js'); const G = require(ROOT + '/src/main/grab.js'); const LK = require(ROOT + '/src/main/lock.js');
const TH = require(ROOT + '/src/main/themes.js'); const MT = require(ROOT + '/src/main/metered.js');

(async () => {
  // ---------- 1) sans Electron ----------
  ok('domaine principal (cookies des autres sites)', PR.siteOf('a.b.bbc.co.uk') === 'bbc.co.uk' && PR.siteOf('cdn.lemonde.fr') === 'lemonde.fr' && PR.siteOf('127.0.0.1') === '127.0.0.1');
  ok('cookie d\'un autre site reconnu, même site non', PR.isThirdParty('https://pub.doubleclick.net/x', 'https://www.lemonde.fr/') && !PR.isThirdParty('https://img.lemonde.fr/a.jpg', 'https://www.lemonde.fr/'));
  ok('cookies retirés des en-têtes (envoyés et reçus)', !('Cookie' in (PR.dropCookies({ Cookie: 'a=1', Accept: '*/*' }, 'send') || {})) && !('set-cookie' in (PR.dropCookies({ 'set-cookie': ['a=1'], 'content-type': ['x'] }, 'set') || {})) && PR.dropCookies({ Accept: '*/*' }, 'send') === null);
  ok('élément autorisé à la main sur un site (et seulement là)', PR.adAllowed({ 'site.com': ['https://cdn.x/lecteur.js'] }, 'www.site.com', 'https://cdn.x/lecteur.js?v=2') && !PR.adAllowed({ 'site.com': ['https://cdn.x/lecteur.js'] }, 'autre.com', 'https://cdn.x/lecteur.js'));
  const soon = PR.certSummary({ subject: { commonName: 'a' }, issuer: { commonName: 'b' }, validStart: 1, validExpiry: Math.floor(Date.now() / 1000) + 3 * 86400 }, 'net::OK');
  ok('pastille du cadenas : orange (expire bientôt), rouge (problème), rien sinon', PR.certBadge(soon) === 'soon' && PR.certBadge({ ...soon, ok: false }) === 'bad' && PR.certBadge({ ...soon, daysLeft: 200 }) === '' && PR.certBadge(null) === '');
  ok('nom tiré du texte du lien', G.nameFromText('Cours de physique chapitre 3', 'https://x.org/f/c3.pdf') === 'Cours de physique chapitre 3.pdf' && G.nameFromText('Télécharger', 'https://x.org/a.pdf') === null && G.nameFromText('Cours 3', 'https://x.org/download.php?id=3') === 'Cours 3' && G.nameFromText('Livre: tome/2', 'https://x/a.epub') === 'Livre tome 2.epub');
  ok('liens trouvés dans un texte copié', JSON.stringify(G.linksInText('voir https://a.com/x.zip, et\nhttps://b.com/y.pdf. et https://a.com/x.zip')) === '["https://a.com/x.zip","https://b.com/y.pdf"]');
  const h = LK.hashPin('1234');
  ok('code de secours : gardé sous forme chiffrée et vérifié', !h.includes('1234') && LK.checkPin('1234', h) && !LK.checkPin('1235', h) && LK.pinOk('1234') && !LK.pinOk('12a4') && !LK.pinOk('123'));
  { let t = 0; const cfg = { on: true, minutes: 5, private: true, passwords: true, history: false, pin: h };
    const L = new LK.Lock(() => cfg, async () => ({ ok: true, unavailable: true }), () => t);
    ok('verrou : pages verrouillées au démarrage (historique non coché : libre)', L.pageLocked('passwords') && !L.pageLocked('history') && L.locked('private'));
    let r = await L.unlock('passwords');
    ok('sans Windows Hello : code de secours demandé', r.needPin === true);
    r = await L.unlock('passwords', '0000'); ok('mauvais code refusé', !r.ok && r.bad);
    r = await L.unlock('passwords', '1234'); ok('bon code : page déverrouillée', r.ok && !L.pageLocked('passwords'));
    ok('inactif moins longtemps que le délai : reste ouvert', !L.idle(120) && !L.pageLocked('passwords'));
    ok('inactif plus longtemps : tout se reverrouille', L.idle(400) && L.pageLocked('passwords'));
    for (let i = 0; i < 5; i++) await L.unlock('passwords', '9999');
    r = await L.unlock('passwords', '1234'); ok('5 mauvais codes : attente de 30 s', !r.ok && r.wait > 0);
    const L2 = new LK.Lock(() => ({ ...cfg, pin: '' }), async () => ({ ok: true, unavailable: true }), () => t);
    ok('sans Windows Hello et sans code : rien n\'est bloqué', (await L2.unlock('passwords')).ok);
    const L3 = new LK.Lock(() => cfg, async () => ({ ok: false }), () => t);
    ok('Windows Hello refusé : reste verrouillé', !(await L3.unlock('private')).ok && L3.locked('private'));
    const L4 = new LK.Lock(() => ({ ...cfg, on: false }), async () => ({ ok: false }), () => t);
    ok('verrou désactivé : rien n\'est verrouillé', !L4.pageLocked('passwords') && !L4.locked('private')); }
  const my = TH.mine('#f5f0e6', '#b45309');
  ok('« Mon thème » : couleurs calculées (fond clair → thème clair)', my.mode === 'light' && my.accent === '#b45309' && /^#[0-9a-f]{6}$/.test(my.vars['--panel2']) && TH.mine('#101418', '#22c55e').mode === 'dark');
  ok('thèmes clairs « Sépia » et « Menthe » proposés', ['sepia', 'menthe'].every(id => TH.BUILTIN.some(t => t.id === id && t.theme.mode === 'light')));
  ok('connexion limitée lue dans la réponse de Windows', MT.parseCost('COST:Fixed:False:False') === true && MT.parseCost('COST:Unrestricted:False:False') === false && MT.parseCost('COST:Unrestricted:True:False') === true && MT.parseCost('NONE') === null);

  // certificat lu directement (quand Chromium ne l'a pas transmis)
  const KD = '/tmp/claude-0/v175cert2'; fs.mkdirSync(KD, { recursive: true });
  try { execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${KD}/k.pem -out ${KD}/c.pem -days 10 -subj "/CN=secure.dryaetest/O=Essai DrYAE" 2>/dev/null`); } catch {}
  const pageOf = q => `<!doctype html><title>P</title><img src="//tiers.dryaetest:${PORT()}/pixel.png"><img src="/livre.cbz">`;
  let PORT = () => 0; const seen = []; let flipped = false;
  const BIG = Buffer.alloc(4 * 1048576, 3), MID = Buffer.alloc(2 * 1048576, 5);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const ranged = (q, res, buf) => {
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    if (!m) { res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': buf.length, 'accept-ranges': 'bytes' }); return res.end(buf); }
    const a = +m[1], b = m[2] ? +m[2] : buf.length - 1; res.writeHead(206, { 'content-type': 'application/octet-stream', 'content-length': b - a + 1, 'content-range': `bytes ${a}-${b}/${buf.length}`, 'accept-ranges': 'bytes' }); res.end(buf.subarray(a, b + 1));
  };
  const active = { n: 0, max: 0 };
  const handler = (q, res) => {
    seen.push({ host: q.headers.host, url: q.url, cookie: q.headers.cookie || '' });
    if (q.url.startsWith('/pixel.png')) { res.writeHead(200, { 'content-type': 'image/png', 'set-cookie': 'pisteur=1; SameSite=None; Secure; Path=/' }); return res.end(png); }
    if (q.url.startsWith('/livre.cbz')) { const b = Buffer.alloc(300 * 1024, 1); res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': b.length }); return res.end(b); }
    if (q.url.startsWith('/p')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(pageOf(q)); }
    if (q.url.startsWith('/gros.bin')) { active.n++; active.max = Math.max(active.max, active.n); res.on('close', () => active.n--); return ranged(q, res, BIG); }
    if (q.url.startsWith('/moyen.bin') || q.url.startsWith('/a-deplacer.bin') || q.url.startsWith('/forfait.bin')) return ranged(q, res, MID);
    if (q.url.startsWith('/instable.bin')) {
      const r = q.headers.range || '';
      if (flipped) { res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': MID.length }); return res.end(MID); }
      if (r === 'bytes=0-') return ranged(q, res, MID);
      flipped = true; res.writeHead(206, { 'content-type': 'application/octet-stream', 'content-range': `bytes 0-${MID.length - 1}/${MID.length}`, 'content-length': MID.length }); res.write(MID.subarray(0, 1000)); return setTimeout(() => res.destroy(), 50);
    }
    res.statusCode = 404; res.end();
  };
  const ssrv = https.createServer({ key: fs.readFileSync(KD + '/k.pem'), cert: fs.readFileSync(KD + '/c.pem') }, handler).listen(0); const SP = ssrv.address().port; PORT = () => SP;
  const pc = await PR.probeCert('127.0.0.1', { port: SP });
  ok('certificat lu directement : délivré à, dates, problème signalé (fait maison)', pc && pc.subject === 'secure.dryaetest' && pc.ok === false && pc.daysLeft <= 10 && /^[0-9a-f]{64}$/.test(pc.fingerprint), pc);
  const srv = http.createServer(handler).listen(0); const P = srv.address().port, U = p => `http://127.0.0.1:${P}${p}`;

  // ---------- 2) dans DrYAE ----------
  const HOME = '/tmp/claude-0/uihome-v175perso2'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  const DL = HOME + '/dl', MV = HOME + '/autre-disque'; fs.mkdirSync(DL, { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'manager', dir: DL, categorize: false, duplicate: 'rename', security: { check: false }, maxRetries: 1, v175def: true,
    browser: { safeBrowsing: false, adAutoUpdate: false, httpsOnly: false, blockThirdPartyCookies: true, siteSniff: { 'secure.dryaetest': 'cbz' }, lock: { on: true, minutes: 5, private: true, passwords: true, history: false, pin: LK.hashPin('2468') } } }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--host-resolver-rules=MAP *.dryaetest 127.0.0.1', '--no-proxy-server', '--ignore-certificate-errors'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  const w = await app.firstWindow(); await wait(3500);
  const call = (ch, ...a) => w.evaluate(([ch, a]) => window.dryae.call(ch, ...a), [ch, a]);
  const S0 = await call('getSettings');
  ok('réglages par défaut : HTTPS uniquement et « ne pas me suivre » activés pour les nouvelles installations', (() => { const d = require(ROOT + '/src/main/settings.js'); const s = new d.Settings({ getPath: () => '/tmp/claude-0/none-' + Date.now(), }); return s.get().browser.httpsOnly === true && s.get().browser.gpc === true && s.get().autoClean === 0; })());
  ok('sur batterie : les torrents continuent (choix de l\'utilisateur)', !!S0 && (S0.power || {}).torrents !== false);
  const br = await (async () => { await call('openBrowser', `https://secure.dryaetest:${SP}/p1`); let x; for (let i = 0; i < 40 && !x; i++) { x = app.windows().find(z => z.url().includes('browser.html')); await wait(250); } return x; })();
  await wait(4000);
  const bc = (ch, ...a) => br.evaluate(([ch, a]) => window.br.call(ch, ...a), [ch, a]);
  // cookies des autres sites
  await br.evaluate(() => cur.wv.reload()); await wait(2500);
  const tiers = seen.filter(x => /^tiers\.dryaetest/.test(x.host) && x.url.startsWith('/pixel.png'));
  ok('cookies des autres sites bloqués : le pisteur ne reçoit jamais son cookie', tiers.length >= 2 && tiers.every(x => !/pisteur/.test(x.cookie)), tiers);
  // types de fichiers par site
  const media = await br.evaluate(() => (cur.media || []).map(m => m.url));
  ok('« Détecter aussi ces fichiers sur ce site » : .cbz détecté sur ce site', media.some(u => /livre\.cbz/.test(u)), media);
  let sp = await bc('br:sitePerms', 'secure.dryaetest');
  ok('cadenas : types du site et cookies des autres sites proposés', sp.sniff === 'cbz' && sp.tpcOn === true && sp.tpcAllowed === false, sp);
  await bc('br:setSitePerm', 'secure.dryaetest', 'tpc', true);
  await br.evaluate(() => cur.wv.reload()); await wait(2000); await br.evaluate(() => cur.wv.reload()); await wait(2000);
  ok('« Autoriser les cookies des autres sites ici » : le cookie passe de nouveau', seen.filter(x => /^tiers\.dryaetest/.test(x.host)).some(x => /pisteur/.test(x.cookie)));
  ok('certificat : pastille rouge sur le cadenas (certificat fait maison)', await br.evaluate(() => document.querySelector('#lockB').dataset.cert === 'bad'));
  // élément autorisé à la main
  await bc('br:adAllow', 'www.site.test', 'https://cdn.x/lecteur.js?v=1', true);
  ok('« Autoriser sur ce site » : enregistré sans les paramètres de l\'adresse', JSON.stringify((await call('getSettings')).browser.adAllow) === '{"site.test":["https://cdn.x/lecteur.js"]}');
  // menu : grands boutons au choix
  ok('grands boutons du menu : ceux choisis, complétés par les habituels', await br.evaluate(() => { CFG.menuTiles = ['links', 'history', 'zzz']; const a = menuTiles().map(x => x.label).join('|'); CFG.menuTiles = undefined; const b = menuTiles().map(x => x.label).join('|'); return a === 'Liens et ressources|Historique|Nouvel onglet' && b === 'Nouvel onglet|Nouvelle fenêtre|Navigation privée'; }));
  // liens copiés
  await app.evaluate(({ clipboard }, t) => clipboard.writeText(t), `Voici les fichiers :\nhttps://127.0.0.1:${P}/moyen.bin\n${U('/a-deplacer.bin')} merci`);
  let clipSeen = false; for (let i = 0; i < 20 && !clipSeen; i++) { await wait(300); clipSeen = await br.evaluate(() => /2 liens copiés/.test(document.body.innerText)); }
  ok('plusieurs liens copiés : DrYAE propose de les télécharger', clipSeen, await app.evaluate(({ clipboard }) => String(clipboard.readText()).slice(0, 40)));
  await br.evaluate(u => grabLinks(cur, u), [U('/moyen.bin'), U('/x/cours.pdf')]); await wait(600);
  ok('fenêtre « Liens copiés » avec les liens', await br.evaluate(() => document.querySelector('#pTitle').textContent === 'Liens copiés' && document.querySelectorAll('#gList [data-g]').length === 2 && !!document.querySelector('#gNamed')));
  await br.evaluate(() => closePanel());
  // nom tiré du texte du lien
  let r = await bc('br:downloadMany', { urls: [U('/moyen.bin')], page: '', names: { [U('/moyen.bin')]: 'Cours de physique chapitre 3' } });
  await wait(2500);
  let list = (await call('list')).v || (await call('list'));
  const named = (Array.isArray(list) ? list : []).find(d => /moyen\.bin/.test(d.url));
  ok('nom du fichier = texte du lien', r.added === 1 && named && /^Cours de physique chapitre 3/.test(named.name), named && named.name);
  // limites par site : connexions et vitesse
  await call('setSettings', { siteLimits: [{ host: '127.0.0.1', max: 0, speed: 0, conns: 2 }], connections: 8 });
  const [a] = await call('add', { urls: [U('/gros.bin')], startNow: true });
  for (let i = 0; i < 60 && (await call('details', a.id))?.status !== 'done'; i++) await wait(200);
  ok('connexions par site : jamais plus de 2 en même temps', (await call('details', a.id))?.status === 'done' && active.max <= 2 && active.max >= 1, active);
  await call('setSettings', { siteLimits: [{ host: '127.0.0.1', max: 0, speed: 400, conns: 0 }] });
  const [b] = await call('add', { urls: [U('/gros.bin?v=2')], startNow: true }); await wait(2500);
  const d1 = (await call('details', b.id)).downloaded; await wait(4000); const db = await call('details', b.id);
  ok('vitesse par site : limitée (~400 Ko/s)', db.status === 'running' && (db.downloaded - d1) / 4 < 650 * 1024, { st: db.status, kos: Math.round((db.downloaded - d1) / 4 / 1024) });
  await call('pause', b.id); await call('setSettings', { siteLimits: [] });
  // déplacer les fichiers terminés
  await call('setSettings', { moveDone: { enabled: true, dir: MV } });
  const [c] = await call('add', { urls: [U('/a-deplacer.bin')], startNow: true });
  for (let i = 0; i < 50 && !(fs.existsSync(MV + '/a-deplacer.bin')); i++) await wait(200);
  ok('fichier terminé déplacé dans l\'autre dossier', fs.existsSync(MV + '/a-deplacer.bin') && !fs.existsSync(DL + '/a-deplacer.bin') && (await call('details', c.id)).file === MV + '/a-deplacer.bin', (await call('details', c.id)).file);
  await call('setSettings', { moveDone: { enabled: false, dir: '' } });
  // relancer de zéro un lien sans reprise
  const [d] = await call('add', { urls: [U('/instable.bin')], startNow: true });
  for (let i = 0; i < 80 && (await call('details', d.id))?.status !== 'done'; i++) await wait(250);
  const dd = await call('details', d.id);
  ok('lien sans reprise : recommencé depuis le début, puis terminé', dd.status === 'done' && fs.statSync(dd.file).size === MID.length, { st: dd.status, err: dd.error });
  // connexion limitée
  await call('setSettings', { metered: { enabled: true, askMb: 1, torrents: true } });
  await app.evaluate(() => global.DRYAE_METER(true));
  const [e] = await call('add', { urls: [U('/forfait.bin')], startNow: true });
  for (let i = 0; i < 30 && (await call('details', e.id))?.status !== 'paused'; i++) await wait(200);
  ok('connexion limitée : gros fichier en attente de votre accord', (await call('details', e.id)).status === 'paused');
  await call('resume', e.id);
  for (let i = 0; i < 40 && (await call('details', e.id))?.status !== 'done'; i++) await wait(200);
  ok('« Reprendre » : téléchargé quand même', (await call('details', e.id)).status === 'done');
  await app.evaluate(() => global.DRYAE_METER(false));
  // verrou : panneau latéral (ne doit PAS contourner le verrou — retour de test)
  await br.evaluate(() => { sideTab = 'pw'; const S = document.querySelector('#side'); S.classList.add('on'); return drawSide(); }); await wait(900);
  ok('verrou : mots de passe du panneau latéral aussi verrouillés', await br.evaluate(() => { const b = document.querySelector('#sideBody').innerText; return /verrouill/i.test(b) && !!document.querySelector('#sideUnlock'); }));
  // verrou : page des mots de passe
  await br.evaluate(() => navigate(cur, 'dryae://passwords')); await wait(2500);
  const pw = () => app.evaluate(({ webContents }) => webContents.getAllWebContents().find(x => x.getURL().startsWith('dryae://passwords'))?.executeJavaScript('document.body.innerText'));
  ok('mots de passe verrouillés : page de déverrouillage', /Page verrouillée/.test(await pw() || ''), (await pw() || '').slice(0, 80));
  await app.evaluate(({ webContents }) => webContents.getAllWebContents().find(x => x.getURL().startsWith('dryae://passwords')).executeJavaScript("document.querySelector('#go').click(); 1")); await wait(1500);
  ok('pas de Windows Hello : code de secours demandé', await app.evaluate(({ webContents }) => webContents.getAllWebContents().find(x => x.getURL().startsWith('dryae://passwords')).executeJavaScript("getComputedStyle(document.querySelector('#pinRow')).display !== 'none'")));
  await app.evaluate(({ webContents }) => webContents.getAllWebContents().find(x => x.getURL().startsWith('dryae://passwords')).executeJavaScript("document.querySelector('#pin').value = '2468'; document.querySelector('#ok').click(); 1")); await wait(2500);
  ok('bon code : le gestionnaire de mots de passe s\'ouvre', !/Page verrouillée/.test(await pw() || '') && (await pw() || '').length > 20, (await pw() || '').slice(0, 80));
  // onglets privés
  await br.evaluate(() => newTab('', { incognito: true })); await wait(800);
  ok('premier onglet privé : pas verrouillé tout de suite', await br.evaluate(() => !document.querySelector('#privLock').classList.contains('on')));
  // pages hors ligne dans la bibliothèque
  ok('bibliothèque : section « Pages à lire hors ligne »', await br.evaluate(async () => { const d = document.createElement('div'); await drawLib(d); return /Pages à lire hors ligne/.test(d.textContent); }));
  // filtre et tri de la liste des fichiers détectés
  ok('fichiers détectés : tri « Qualité » et masquer les petits fichiers', await br.evaluate(() => { const t = { media: [{ url: 'a', kind: 'video', size: 2e5, height: 360 }, { url: 'b', kind: 'video', size: 5e6, height: 1080 }, { url: 'c', kind: 'subtitle', size: 900 }] };
    dSort = 4; const q = mediaVisible(t).map(x => x.url).join(); DOPT.small = true; DOPT.nosub = true; const s = mediaVisible(t).map(x => x.url).join(); DOPT.small = false; DOPT.nosub = false; dSort = 0; return q.startsWith('b') && s === 'b'; }));

  await app.close(); srv.close(); ssrv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
