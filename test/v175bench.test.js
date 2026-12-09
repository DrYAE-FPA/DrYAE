// 1.7.4 : banc d'essai du détecteur de vidéos : les façons courantes dont un site diffuse une vidéo
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const mp4 = (() => { const b = Buffer.alloc(300 * 1024, 2); b.writeUInt32BE(24, 0); b.write('ftypisom', 4, 'latin1'); return b; })();
const M3U = '#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\nseg0.ts\n#EXT-X-ENDLIST\n';
const MPD = '<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static"></MPD>';

const CASES = {
  // nom : [page HTML, attendu dans l'adresse détectée]
  simple: ['<video src="/v/simple.mp4" autoplay muted></video>', 'simple.mp4'],
  source: ['<video autoplay muted><source src="/v/source.webm" type="video/webm"></video>', 'source.webm'],
  majuscules: ['<video src="/v/MAJ.MP4" autoplay muted></video>', 'MAJ.MP4'],
  sansExtension: ['<video src="/v/stream?id=42" autoplay muted></video>', 'stream?id=42'],
  octetStream: ['<video src="/o/fichier?id=7" autoplay muted></video>', 'fichier?id=7'],
  hlsFetch: ['<script>fetch("/h/master.m3u8").then(r=>r.text())</script>', 'master.m3u8'],
  hlsSansExt: ['<script>fetch("/h/playlist?id=9").then(r=>r.text())</script>', 'playlist?id=9'],
  dash: ['<script>fetch("/d/manifest.mpd").then(r=>r.text())</script>', 'manifest.mpd'],
  auClic: ['<button id=b onclick="document.querySelector(\'video\').src=\'/v/clic.mp4\';document.querySelector(\'video\').play()">▶</button><video muted></video><script>setTimeout(()=>b.click(),800)</script>', 'clic.mp4'],
  cadre: ['<iframe src="CADRE/cadre" width=400 height=300></iframe>', 'cadre.mp4'],
  ombre: ['<div id=h></div><script>const r=h.attachShadow({mode:"closed"});r.innerHTML=\'<video src="/v/ombre.mp4" autoplay muted></video>\'</script>', 'ombre.mp4'],
  xhrMp4: ['<script>const x=new XMLHttpRequest();x.open("GET","/v/xhr.mp4");x.setRequestHeader("Range","bytes=0-");x.send()</script>', 'xhr.mp4'],
  m3u8DansQuery: ['<script>fetch("/h/get?file=film.m3u8&t=1").then(r=>r.text())</script>', 'film.m3u8'],
  // 1.7.4 : vidéos annoncées dans la page, avant toute lecture
  nonLue: ['<video preload="none" poster="/x.jpg" controls><source src="/v/non_lue.mp4" type="video/mp4"></video>', 'non_lue.mp4'],
  openGraph: ['<meta property="og:video" content="/v/og_video.mp4"><p>Article</p>', 'og_video.mp4'],
  jsonLd: ['<script type="application/ld+json">{"@context":"https://schema.org","@type":"VideoObject","name":"Cours","contentUrl":"/v/jsonld_cours.mp4"}</script>', 'jsonld_cours.mp4'],
  dataSrc: ['<video data-video-url="/v/plus_tard.mp4" preload="none" controls></video>', 'plus_tard.mp4'],
  videoJs: ['<video class="video-js" controls data-setup=\'{"sources":[{"src":"/v/vjs_setup.mp4","type":"video/mp4"}]}\'></video>', 'vjs_setup.mp4'],
  configJson: ['<script>fetch("/api/player-config").then(r=>r.json())</script>', 'config_flux.m3u8'],
  audioSeul: ['<audio controls preload="none" src="/v/podcast.mp3"></audio>', 'podcast.mp3'],
  dansCadreAnnonce: ['<iframe src="CADRE/cadre2" width=400 height=300></iframe>', 'cadre_annonce.mp4'],
};


(async () => {
  let P2 = 0;
  const handler = (q, r) => {
    const u = q.url;
    if (u === '/page/variantes') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<script>fetch("/h/master.m3u8").then(()=>fetch("/h/720p/index.m3u8"))</script>'); }
    if (u === '/page/fil') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<article><a href="/status/11111111"><time>1 h</time></a><video poster="/thumb/11111111/img.jpg" muted></video></article><article><a href="/status/22222222"><time>2 h</time></a><video poster="/thumb/22222222/img.jpg" muted></video></article><script>fetch("/h/11111111/pl.m3u8").then(()=>fetch("/h/22222222/pl.m3u8"))</script>'); }
    if (u.startsWith('/page/')) { const c = CASES[u.slice(6)]; r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<title>Banc ' + u.slice(6) + '</title>' + c[0].replace('CADRE', `http://localhost:${P2}`)); }
    if (u === '/cadre2') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<video preload="none" controls src="/v/cadre_annonce.mp4"></video>'); }
    if (u === '/api/player-config') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ player: { sources: [{ file: `http://127.0.0.1:${P}/h/config_flux.m3u8` }] } })); }
    if (u === '/cadre') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<video src="/v/cadre.mp4" autoplay muted></video>'); }
    if (u.startsWith('/v/')) { r.writeHead(200, { 'content-type': /webm/.test(u) ? 'video/webm' : 'video/mp4', 'content-length': mp4.length }); return r.end(mp4); }
    if (u.startsWith('/o/')) { r.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': mp4.length }); return r.end(mp4); }
    if (u.startsWith('/h/playlist')) { r.writeHead(200, { 'content-type': 'text/plain' }); return r.end(M3U); }
    if (u.startsWith('/h/')) { r.writeHead(200, { 'content-type': /get\?/.test(u) ? 'application/octet-stream' : 'application/vnd.apple.mpegurl' }); return r.end(M3U); }
    if (u.startsWith('/d/')) { r.writeHead(200, { 'content-type': 'application/dash+xml' }); return r.end(MPD); }
    r.statusCode = 404; r.end();
  };
  const srv = http.createServer(handler).listen(0), srv2 = http.createServer(handler).listen(0);
  const P = srv.address().port; P2 = srv2.address().port;
  const HOME = '/tmp/claude-0/uihome-v175bench'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'browser' }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(2500);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  const only = process.env.CASE;
  for (const k of Object.keys(CASES)) {
    if (only && k !== only) continue;
    await b.evaluate(u => navigate(cur, u), `http://127.0.0.1:${P}/page/${k}`);
    let media = [];
    for (let i = 0; i < 16; i++) { await wait(300); media = await b.evaluate(() => (cur?.media || []).map(m => m.kind + ' ' + m.url)); if (media.some(m => m.includes(CASES[k][1]))) break; }
    ok('détecteur : ' + k, media.some(m => m.includes(CASES[k][1])), media);
  }
  if (!only) {
    // 1.7.4 : une qualité rangée dans un sous-dossier est cachée derrière sa liste « maître »
    await b.evaluate(u => navigate(cur, u), `http://127.0.0.1:${P}/page/variantes`); await wait(3500);
    const media = await b.evaluate(() => (cur?.media || []).map(m => m.kind + ' ' + m.url));
    ok('doublons : la qualité 720p (sous-dossier) est cachée derrière la liste maître', media.some(m => /hls .*\/h\/master\.m3u8/.test(m)) && !media.some(m => /720p/.test(m)), media);
    // 1.7.4 : un flux DASH peut être téléchargé (menu « Télécharger » présent, plus de « non pris en charge »)
    await b.evaluate(u => navigate(cur, u), `http://127.0.0.1:${P}/page/dash`); await wait(2500);
    const dashOk = await b.evaluate(() => { const x = (cur.media || []).find(m => m.kind === 'dash'); if (!x) return 'absent'; let called = null; const o = window.openQuick; window.openQuick = (t, i) => { called = i; }; try { openMediaItem(x, cur); } finally { window.openQuick = o; } return called && called.src; });
    ok('DASH : « Télécharger » ouvre « Choisir un format » avec le flux .mpd', /manifest\.mpd/.test(String(dashOk)), dashOk);
    // 1.7.4 : fil de publications : la vidéo choisie (et pas la dernière chargée, celle d'en dessous)
    await b.evaluate(u => navigate(cur, u), `http://127.0.0.1:${P}/page/fil`); await wait(3000);
    await app.evaluate(({ ipcMain }) => { global.__yt = []; ipcMain.removeHandler('br:ytInspect'); ipcMain.handle('br:ytInspect', (_e, url, page) => { global.__yt.push([url, page]); return { ok: false, error: 'test' }; }); });
    const mfil = await b.evaluate(async post => { await openQuick(cur, { page: cur.url, ids: ['11111111'], post, playing: true }); document.querySelector('#qs')?.classList.remove('on'); return cur.media.map(m => m.url); }, `http://127.0.0.1:${P}/status/11111111`);
    const fil = { calls: await app.evaluate(() => global.__yt), media: mfil };
    ok('fil : la publication choisie est analysée (son lien, pas le fil)', /status\/11111111/.test(fil.calls[0]?.[0] || ''), fil.calls);
    ok('fil : le flux de LA vidéo choisie est pris (pas celui d\'en dessous)', /11111111\/pl\.m3u8/.test(fil.calls[1]?.[0] || '') && /22222222/.test(fil.media[0]), fil);
  }
  await app.close(); srv.close(); srv2.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
