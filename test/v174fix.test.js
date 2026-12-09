// 1.7.4 (corrections) : traduction quand Google répond « trop de demandes », Vimeo, menu en cartes,
// Ma bibliothèque repliable, réglages de sécurité dans les Paramètres, pas de « vidéo protégée »
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // Vimeo : adresse reconnue, configuration publique du lecteur lue quand yt-dlp demande une connexion
  const V = require(ROOT + '/src/main/vimeo.js');
  ok('Vimeo : adresses reconnues', V.idOf('https://vimeo.com/123456789')?.id === '123456789' && V.idOf('https://player.vimeo.com/video/123456?h=ff00aa')?.h === 'ff00aa' && !V.idOf('https://example.com/123456'));
  const ses = { fetch: async u => ({ ok: true, status: 200, json: async () => ({ video: { title: 'Titre', duration: 61 }, request: { files: { hls: { default_cdn: 'a', cdns: { a: { url: 'https://cdn.test/x.m3u8' } } } } } }) }) };
  const yt = { inspect: async u => { if (/vimeo\.com/.test(u)) throw new Error('ERROR: [vimeo] 1: The web client only works when logged-in. Use --cookies'); return { title: 'x', heights: [{ h: 720 }], hasVideo: true }; } };
  const r = await V.inspectWithFallback(yt, 'https://vimeo.com/123456789', {}, null, ses, 'UA');
  ok('Vimeo : formats trouvés sans connexion (flux du lecteur public)', r.realUrl === 'https://cdn.test/x.m3u8' && r.title === 'Titre' && r.heights.length === 1, r);
  ok('Vimeo : l\'ajout depuis le gestionnaire utilise le même flux', V.real.get('https://vimeo.com/123456789') === 'https://cdn.test/x.m3u8');
  const sesPriv = { fetch: async () => ({ ok: false, status: 403 }) };
  try { await V.inspectWithFallback(yt, 'https://vimeo.com/222222222', {}, null, sesPriv, 'UA'); ok('Vimeo privée : message clair', false); }
  catch (e) { ok('Vimeo privée : message clair', /privée/.test(e.message), e.message); }

  // HLS : segments qui sont des morceaux d'un même fichier (#EXT-X-BYTERANGE)
  const { parseMedia } = require(ROOT + '/src/main/engine/hls.js');
  const pm = parseMedia('#EXTM3U\n#EXTINF:4,\n#EXT-X-BYTERANGE:1000@0\nall.ts\n#EXTINF:4,\n#EXT-X-BYTERANGE:500\nall.ts\n#EXTINF:4,\nb.ts\n', 'http://x.test/a/');
  ok('HLS : morceaux d\'un même fichier (BYTERANGE) lus avec les bons débuts', JSON.stringify(pm.segs.map(x => x.range)) === JSON.stringify([{ start: 0, end: 999 }, { start: 1000, end: 1499 }, null]), pm.segs.map(x => x.range));
  const HOME = '/tmp/claude-0/uihome-v174fix'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'browser' }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(3000);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }

  // traduction : Google répond 429 → 2e adresse ; les deux en 429 → traduction sur le PC (simulée)
  const tr = await app.evaluate(async ({ net }) => {
    const M = process.mainModule.require('./src/main/modules.js'), LM = process.mainModule.require('./src/main/local-mt.js');
    const real = net.fetch, calls = [];
    const resp = (status, body) => ({ status, ok: status === 200, json: async () => body });
    net.fetch = async (u) => { calls.push(String(u).replace(/\?.*/, '')); if (/translate\.googleapis/.test(u)) return resp(429); if (/clients5\.google/.test(u)) return global.__alt429 ? resp(429) : resp(200, [['Bonjour', 'en']]); return real(u); };
    const out = {};
    try { out.a = await M.translate(['Hello'], 'fr', 'auto', { provider: 'google' }); } catch (e) { out.a = { err: e.message }; }
    out.callsA = calls.slice();
    global.__alt429 = true; const lt = LM.translate; LM.translate = async (t) => ({ texts: t.map(() => 'Salut (PC)'), from: 'en' });
    try { out.b = await M.translate(['Good evening'], 'fr', 'auto', { provider: 'google' }); } catch (e) { out.b = { err: e.message }; }
    out.callsB = calls.slice(out.callsA.length);
    LM.translate = lt; net.fetch = real;
    return out;
  });
  ok('traduction : « trop de demandes » → autre adresse de Google, pas d\'erreur', tr.a.texts?.[0] === 'Bonjour', tr);
  ok('traduction : ensuite DrYAE laisse la 1re adresse se reposer (pas de nouvel essai)', !tr.callsB.some(u => /googleapis/.test(u)), tr.callsB);
  ok('traduction : tout est occupé → traduction sur le PC', tr.b.texts?.[0] === 'Salut (PC)', tr.b);

  // mise à jour : pendant le téléchargement, au plus 2 annonces par seconde (la page des Paramètres ne rame plus)
  const up = await app.evaluate(async () => {
    const U = process.mainModule.require('./src/main/updater.js'); const Upd = U.Updater || U;
    const sent = []; const u = new Upd({ send: (c, v) => sent.push(v.progress), notify: () => {}, T: x => x });
    u.set({ status: 'downloading', progress: 0 });
    for (let i = 1; i <= 100; i++) { u.set({ status: 'downloading', progress: i }); await new Promise(r => setTimeout(r, 10)); }
    await new Promise(r => setTimeout(r, 700));
    return sent;
  });
  ok('mise à jour : annonces du téléchargement limitées (dernière valeur bien envoyée)', up.length <= 8 && up[up.length - 1] === 100, up);

  // Précédent / Suivant avec la page d'accueil (la page web n'est plus détruite)
  const http = require('http'); const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<title>P' + q.url + '</title><h1>' + q.url + '</h1>'); }).listen(0);
  const U = p => `http://127.0.0.1:${srv.address().port}${p}`;
  const at = () => b.evaluate(() => ({ url: cur.url, start: document.querySelector('#start').classList.contains('on'), back: !document.querySelector('#bBack').disabled, fwd: !document.querySelector('#bFwd').disabled }));
  await b.evaluate(u => navigate(cur, u), U('/a')); await wait(1200);
  await b.evaluate(u => navigate(cur, u), U('/b')); await wait(1200);
  await b.evaluate(() => document.querySelector('#bHome').click()); await wait(500);
  let st = await at(); ok('accueil depuis une page : « Précédent » actif', st.start && st.back, st);
  await b.evaluate(() => document.querySelector('#bBack').click()); await wait(800);
  st = await at(); ok('Précédent depuis l\'accueil : retour à la page /b', !st.start && /\/b$/.test(st.url), st);
  await b.evaluate(() => document.querySelector('#bBack').click()); await wait(1200);
  st = await at(); ok('Précédent encore : page /a', /\/a$/.test(st.url), st);
  await b.evaluate(() => document.querySelector('#bBack').click()); await wait(600);
  st = await at(); ok('première page → accueil, avec « Suivant » actif', st.start && st.fwd && !st.back, st);
  await b.evaluate(() => document.querySelector('#bFwd').click()); await wait(800);
  st = await at(); ok('Suivant depuis l\'accueil : retour à /a', !st.start && /\/a$/.test(st.url), st);
  await b.evaluate(() => document.querySelector('#bHome').click()); await wait(400);
  await b.evaluate(u => navigate(cur, u), U('/c')); await wait(1200);
  await b.evaluate(() => document.querySelector('#bBack').click()); await wait(1200);
  st = await at(); ok('recherche depuis l\'accueil puis Précédent : on revient en arrière (page /a)', /\/a$/.test(st.url), st);
  srv.close();

  // menu en cartes
  await b.click('#bMenu'); await wait(500);
  const m = await b.evaluate(() => ({ tiles: [...document.querySelectorAll('#menu .mtile')].map(x => x.textContent.trim()), secs: [...document.querySelectorAll('#menu .msec')].map(x => x.textContent), foot: [...document.querySelectorAll('#menu .mfoot')].map(x => x.textContent.trim()), dl: !!document.querySelector('#menu .mgrp .mhl') }));
  ok('menu : 3 grands boutons en haut', m.tiles.join('|') === 'Nouvel onglet|Nouvelle fenêtre|Navigation privée', m.tiles);
  ok('menu : groupes « Votre DrYAE » et « Outils et actions »', m.secs.join('|') === 'Votre DrYAE|Outils et actions', m.secs);
  ok('menu : barre du bas Paramètres / Aide / Quitter', m.foot.join('|') === 'Paramètres|Aide|Quitter' && m.dl, m);
  await b.evaluate(() => [...document.querySelectorAll('#menu .mfoot')].find(x => /Aide/.test(x.textContent)).click()); await wait(300);
  const aide = await b.evaluate(() => [...document.querySelectorAll('#menu [data-i]')].map(x => x.textContent.trim()));
  ok('menu : « Aide » ouvre son sous-menu', aide.some(t => /Mode d'emploi/.test(t)) && aide.some(t => /Signalements/.test(t)), aide);
  await b.evaluate(() => document.querySelector('#menu [data-back]').click()); await wait(300);
  ok('menu : retour au menu en cartes', await b.evaluate(() => document.querySelectorAll('#menu .mtile').length === 3));
  await b.keyboard.press('Escape');

  // Ma bibliothèque : sections repliables qui gardent leur état
  await b.evaluate(() => TABSX.toggleSide('lib')); await wait(1200);
  const L1 = await b.evaluate(() => [...document.querySelectorAll('#sideBody details.lib-sec')].map(d => d.dataset.sec + ':' + d.open));
  ok('Ma bibliothèque : sections repliables', L1.includes('docs:true'), L1);
  await b.evaluate(() => { const d = document.querySelector('#sideBody details[data-sec=docs]'); d.open = false; }); await wait(200);
  await b.evaluate(() => TABSX.toggleSide('lib')); await wait(300); await b.evaluate(() => TABSX.toggleSide('lib')); await wait(1200);
  ok('Ma bibliothèque : une section fermée reste fermée', await b.evaluate(() => document.querySelector('#sideBody details[data-sec=docs]')?.open === false));

  // Paramètres du navigateur : réglages de sécurité des fichiers
  await b.evaluate(() => openPage('settings', 'privacy')); await wait(2500);
  const pg = app.windows().find(x => /dryae:\/\/settings/.test(x.url())) || null;
  let wcSet = null;
  const t = await b.evaluate(() => cur.wv.executeJavaScript(`({ has: !!document.querySelector('#secCheck') && !!document.querySelector('#secBlock') && !!document.querySelector('#secAv'), on: document.querySelector('#secBlock')?.checked })`));
  ok('Paramètres → Confidentialité et sécurité : les 3 réglages des fichiers', t.has && t.on === true, t);
  await b.evaluate(() => cur.wv.executeJavaScript(`(() => { const c = document.querySelector('#secBlock'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); })()`)); await wait(800);
  await wait(800); let sec = null; try { sec = JSON.parse(fs.readFileSync(HOME + '/.config/DrYAE/settings.json', 'utf8')).security; } catch {}
  ok('réglage enregistré (Bloquer les faux fichiers : non)', sec && sec.block === false, sec);

  // plus de « vidéo protégée » : rien n'est caché ni bloqué
  ok('détection « vidéo protégée » retirée', !fs.readFileSync(ROOT + '/src/browser/page-preload.js', 'utf8').includes('requestMediaKeySystemAccess') && !fs.readFileSync(ROOT + '/src/browser/browser.js', 'utf8').includes('tab.drm'));
  await app.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
