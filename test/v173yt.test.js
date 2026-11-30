// 1.7.3 (tests partie 3) : sous-titres instantanés sur un lecteur qui ressemble à celui de YouTube
// — les sous-titres du lecteur sont demandés traduits par le lecteur lui-même (comme Sous-titres → Traduction automatique) ;
// — sous-titres qui s'écrivent mot par mot : la traduction s'affiche quand même ;
// — passage à une autre vidéo sans recharger la page : l'ancien texte disparaît tout de suite.
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const https = require('https');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const sr = 8000, n = sr * 60, wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVE', 8); wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(Math.sin(i / sr * 2 * Math.PI * 440) * 9000), 44 + i * 2);
  // faux lecteur : getOption / setOption comme l'API du lecteur de YouTube ; ?list=0 : aucun sous-titre dans la liste
  const page = list => `<title>Vidéo</title><style>body{margin:0}</style>
<div class="html5-video-player" id="movie_player" style="width:480px;height:270px;position:relative"><video id="v" src="/s.wav?a" autoplay loop style="width:480px;height:270px;background:#000"></video>
<div class="ytp-caption-window-container"><span class="ytp-caption-segment" id="seg"></span></div></div>
<script>
const p = document.getElementById('movie_player'); window.setCalls = []; let track = {};
const LIST = ${list ? `[{ languageCode: 'en', languageName: 'English', kind: 'asr' }]` : '[]'};
p.loadModule = () => {}; p.getOption = (m, k) => k === 'tracklist' ? LIST : k === 'track' ? track : null;
p.setOption = (m, k, v) => { setCalls.push(v); track = v; };
// texte « traduit par le lecteur » quand la traduction est demandée, sinon des mots qui arrivent un par un
const words = 'this is a long sentence that keeps growing word by word like automatic captions'.split(' ');
let i = 0, quiet = 0; setInterval(() => {
  const seg = document.getElementById('seg');
  if (Date.now() < quiet) { seg.textContent = ''; return; } // nouvelle vidéo : personne ne parle encore
  if (track.translationLanguage) { seg.textContent = 'Bonjour de YouTube'; return; }
  i = (i + 1) % (words.length + 4); seg.textContent = words.slice(0, Math.min(i, words.length)).join(' ');
}, 180);
// autre vidéo sans recharger la page
window.nextVideo = () => { history.pushState({}, '', '/watch?v=2'); const v = document.getElementById('v'); v.src = '/s.wav?b'; v.play(); quiet = Date.now() + 3000; i = 0; };
</script>`;
  // youtube.com est toujours en https (liste HSTS de Chromium) : petit certificat fait pour le test
  if (!fs.existsSync('/tmp/yt.crt')) require('child_process').execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', '/tmp/yt.key', '-out', '/tmp/yt.crt', '-days', '30', '-subj', '/CN=www.youtube.com'], { stdio: 'ignore' });
  const srv = https.createServer({ key: fs.readFileSync('/tmp/yt.key'), cert: fs.readFileSync('/tmp/yt.crt') }, (q, r) => {
    if (q.url.startsWith('/s.wav')) { const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); const a = m ? +m[1] : 0, e = m && m[2] ? +m[2] : wav.length - 1; r.writeHead(m ? 206 : 200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${e}/${wav.length}` } : {}), 'content-length': e - a + 1 }); return r.end(wav.subarray(a, e + 1)); }
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(page(!/list=0/.test(q.url)));
  }).listen(0); await new Promise(r => srv.on('listening', r));
  const P = srv.address().port;
  const HOME = '/tmp/claude-0/uihome-v173yt'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'manager' }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--host-resolver-rules=MAP www.youtube.com 127.0.0.1', '--no-proxy-server', '--ignore-certificate-errors'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config', DRYAE_NO_UPDATE: '1' } });
  // traduction : fausse, lente (0,8 s) et reconnaissable (en majuscules)
  await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('tr:text'); ipcMain.handle('tr:text', async (_e, t) => { await new Promise(r => setTimeout(r, 800)); return { texts: t.map(x => 'FR:' + x.toUpperCase()) }; }); });
  const w = await app.firstWindow(); await wait(2500);
  await w.evaluate(u => window.dryae.call('openBrowser', u), `https://www.youtube.com:${P}/watch?v=1`);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  await b.evaluate(() => setB({ liveCaption: { on: true, tr: true, to: 'fr' } })); await wait(3000);
  const st = () => b.evaluate(() => B.call('br:media', cur.wcId, '(() => ({ cc: window[Symbol.for("dryae.cc")] || "", box: document.querySelectorAll(".dcc").length, seg: (document.getElementById("seg")||{}).textContent, t: window[Symbol.for("dryae.cctext")] || "", calls: window.setCalls || null, href: location.href }))()', null));
  let s; for (let i = 0; i < 20; i++) { s = await st().catch(() => null); if (s && /Bonjour de YouTube/.test(s.t)) break; await wait(500); }
  ok('lecteur YouTube : les sous-titres sont demandés traduits en français au lecteur', s && s.calls && s.calls.some(c => c.translationLanguage && c.translationLanguage.languageCode === 'fr'), s && s.calls);
  ok('…et affichés tels quels (pas traduits une 2e fois)', s && s.t === 'Bonjour de YouTube', s && s.t);
  // autre vidéo sans recharger : l'ancien texte part tout de suite
  await b.evaluate(() => B.call('br:media', cur.wcId, 'nextVideo()', null)); await wait(400);
  s = await st(); ok('autre vidéo : l\'ancien texte disparaît tout de suite', s && !/Bonjour de YouTube/.test(s.t) && /v=2/.test(s.href), s);
  // vidéo sans sous-titres de YouTube, mais sous-titres qui s'écrivent mot par mot : la traduction s'affiche quand même
  await b.evaluate(u => { cur.wv.loadURL(u); }, `https://www.youtube.com:${P}/watch?v=3&list=0`);
  let got = []; for (let i = 0; i < 24; i++) { await wait(250); const r = await st().catch(() => null); if (r) got.push(r.t); }
  const tr = got.filter(t => /^FR:/.test(t));
  ok('sous-titres mot par mot : la traduction s\'affiche (au lieu d\'être toujours remplacée)', tr.length >= 6, got.slice(-8));
  await app.close(); srv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
