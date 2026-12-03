// 1.7.5 : vérification de sécurité des fichiers téléchargés (vrai type, faux fichiers bloqués, marque du web, antivirus)
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FC = require(ROOT + '/src/main/filecheck.js');

// faux contenus
const pe = (() => { const b = Buffer.alloc(200 * 1024, 1); b.write('MZ', 0, 'latin1'); b.writeUInt32LE(0x80, 0x3c); b.write('PE\0\0', 0x80, 'latin1'); return b; })();
const mp4 = (() => { const b = Buffer.alloc(200 * 1024, 2); b.writeUInt32BE(24, 0); b.write('ftypisom', 4, 'latin1'); return b; })();
const html = Buffer.from('<!DOCTYPE html><html><body>Lien expiré</body></html>' + ' '.repeat(150 * 1024));
const bat = Buffer.from('@echo off\r\npowershell -w hidden -enc AAAA\r\n');

(async () => {
  // 1) tests sans Electron
  ok('programme Windows reconnu par son contenu', FC.sniff(pe).kind === 'program', FC.sniff(pe));
  ok('vraie vidéo MP4 reconnue', FC.sniff(mp4).kind === 'media');
  ok('page web reconnue', FC.sniff(html).kind === 'web');
  ok('script de commandes reconnu', FC.sniff(bat).kind === 'script');
  let v = FC.verdict('Film.mp4', pe); ok('« Film.mp4 » qui est un programme → dangereux', v.level === 'danger' && /programme Windows/.test(v.why.join()), v);
  v = FC.verdict('Film.mp4', mp4); ok('vraie vidéo → aucun souci', v.level === 'ok', v);
  v = FC.verdict('Film.mp4.exe', pe); ok('double extension « .mp4.exe » → dangereux', v.level === 'danger' && /double extension/.test(v.why.join()), v);
  v = FC.verdict('Film‮4pm.exe', pe); ok('caractère qui inverse le nom → dangereux', v.level === 'danger', v);
  v = FC.verdict('Film.mp4', html); ok('page web au lieu de la vidéo → avertissement', v.level === 'warn', v);
  v = FC.verdict('setup.exe', pe); ok('vrai programme annoncé .exe → simple information', v.level === 'info', v);
  v = FC.verdict('chanson.mp3', bat); ok('script déguisé en .mp3 → dangereux', v.level === 'danger', v);
  ok('marque du web : zone Internet + adresses sans identifiants', /ZoneId=3/.test(FC.zoneText('https://u:p@site.test/a.mp4', 'https://site.test/p')) && !/u:p/.test(FC.zoneText('https://u:p@site.test/a.mp4', '')));

  // 2) dans DrYAE
  const srv = http.createServer((q, r) => {
    const send = (b, ct, name) => { r.writeHead(200, { 'Content-Length': b.length, 'Content-Type': ct, ...(name ? { 'Content-Disposition': `attachment; filename="${name}"` } : {}) }); r.end(b); };
    if (q.url.startsWith('/faux.mp4')) return send(pe, 'video/mp4');
    if (q.url.startsWith('/vrai.mp4')) return send(mp4, 'video/mp4');
    if (q.url.startsWith('/setup.exe')) return send(pe, 'application/x-msdownload');
    if (q.url.startsWith('/page')) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(`<video src="/faux2.mp4" autoplay muted></video><video src="/vrai2.mp4" autoplay muted></video>`); }
    if (q.url.startsWith('/faux2.mp4')) return send(pe, 'application/x-msdownload');
    if (q.url.startsWith('/vrai2.mp4')) return send(mp4, 'video/mp4');
    r.statusCode = 404; r.end();
  }).listen(0);
  const P = srv.address().port, U = p => `http://127.0.0.1:${P}${p}`;
  const HOME = '/tmp/claude-0/uihome-v175sec'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  const DL = HOME + '/dl'; fs.mkdirSync(DL, { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'manager', dir: DL, categorize: false, duplicate: 'rename' }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config', DRYAE_MOTW_TEST: '1' } });
  const w = await app.firstWindow(); await wait(3500);
  // antivirus simulé (pas de Defender sous Linux)
  await app.evaluate(() => { global.__avCalls = []; global.DRYAE_TEST_AV = f => { global.__avCalls.push(f); return { state: 'clean' }; }; });
  const call = (ch, ...a) => w.evaluate(([ch, a]) => window.dryae.call(ch, ...a), [ch, a]);
  const get = async id => (await call('details', id));
  const until = async (id, f) => { for (let i = 0; i < 40; i++) { const d = await get(id); if (f(d)) return d; await wait(250); } return get(id); };

  const [a] = await call('add', { urls: [U('/faux.mp4')], startNow: true });
  let d = await until(a.id, x => x?.security?.checked);
  ok('faux .mp4 téléchargé : marqué dangereux', d.security?.level === 'danger', d.security);
  ok('faux .mp4 renommé en « .bloque »', /\.mp4\.bloque$/.test(d.file || '') && fs.existsSync(d.file) && !fs.existsSync(DL + '/faux.mp4'), d.file);
  ok('marque du web écrite à côté du fichier', fs.existsSync(d.file + '.Zone.Identifier') && /HostUrl=.*faux\.mp4/.test(fs.readFileSync(d.file + '.Zone.Identifier', 'utf8')));
  await wait(800);
  ok('fenêtre « Fichier dangereux » affichée', await w.evaluate(() => document.querySelector('#askModal').classList.contains('on') && /Fichier dangereux/.test(document.querySelector('#askTitle').textContent)));
  await w.evaluate(() => document.querySelector('#askModal [data-askx]').click()); await wait(300);
  ok('pastille « Bloqué » dans la liste', await w.evaluate(() => !!document.querySelector('.sec.bad')));
  // « Ouvrir » refusé sans confirmation
  await call('open', a.id); await wait(600);
  const askOpen = await w.evaluate(() => [...document.querySelectorAll('#askBtns [data-v]')].map(b => b.dataset.v));
  ok('« Ouvrir » : DrYAE demande d\'abord (Supprimer / Dossier / Ouvrir quand même)', askOpen.includes('del') && askOpen.includes('open'), askOpen);
  await w.evaluate(() => document.querySelector('#askBtns [data-v=del]').click()); await wait(1200);
  ok('« Supprimer le fichier » : le faux fichier est effacé', !fs.existsSync(d.file));

  const [b] = await call('add', { urls: [U('/vrai.mp4')], startNow: true });
  d = await until(b.id, x => x?.security?.checked);
  ok('vraie vidéo : aucun souci, pas renommée', d.security?.level === 'ok' && /vrai\.mp4$/.test(d.file), d.security);
  ok('vraie vidéo : pas d\'analyse antivirus inutile', !(await app.evaluate(() => global.__avCalls)).some(f => /vrai\.mp4/.test(f)));

  const [c] = await call('add', { urls: [U('/setup.exe')], startNow: true });
  d = await until(c.id, x => x?.security?.av);
  ok('programme .exe : analysé automatiquement par l\'antivirus', d.security?.level === 'info' && d.security?.av === 'clean', d.security);
  await app.evaluate(() => { global.DRYAE_TEST_AV = () => ({ state: 'threat' }); });
  const [e] = await call('add', { urls: [U('/setup.exe?2')], startNow: true, dupAction: 'rename' });
  d = await until(e.id, x => x?.security?.av);
  ok('antivirus qui trouve une menace : marqué « Dangereux »', d.security?.av === 'threat', d.security);
  await call('open', e.id); await wait(600);
  ok('ouvrir un fichier avec menace : DrYAE demande d\'abord', await w.evaluate(() => document.querySelector('#askModal').classList.contains('on')));
  await w.evaluate(() => document.querySelector('#askModal [data-askx]').click());

  // 3) détecteur de vidéos du navigateur
  const br = await (async () => { await call('openBrowser', U('/page')); let x; for (let i = 0; i < 40 && !x; i++) { x = app.windows().find(z => z.url().includes('browser.html')); await wait(250); } return x; })();
  await wait(3500);
  const media = await br.evaluate(() => (cur?.media || []).map(m => m.url));
  ok('détecteur : la vraie vidéo est proposée', media.some(u => /vrai2\.mp4/.test(u)), media);
  ok('détecteur : le programme déguisé en vidéo n\'est pas proposé', !media.some(u => /faux2\.mp4/.test(u)), media);
  await app.close(); srv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
