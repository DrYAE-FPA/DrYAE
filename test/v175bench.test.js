// 1.7.5 : banc d'essai du détecteur de vidéos : les façons courantes dont un site diffuse une vidéo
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
};

(async () => {
  let P2 = 0;
  const handler = (q, r) => {
    const u = q.url;
    if (u === '/page/drm') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<video muted></video><script>navigator.requestMediaKeySystemAccess("com.widevine.alpha",[{videoCapabilities:[{contentType:\'video/mp4; codecs="avc1.42E01E"\'}]}]).catch(()=>{})</script>'); }
    if (u.startsWith('/page/')) { const c = CASES[u.slice(6)]; r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<title>Banc ' + u.slice(6) + '</title>' + c[0].replace('CADRE', `http://localhost:${P2}`)); }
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
  // vidéo protégée (DRM) : message clair au lieu de « rien trouvé »
  if (!only) {
    await b.evaluate(u => navigate(cur, u), `http://127.0.0.1:${P}/page/drm`); await wait(2500);
    ok('vidéo protégée : DrYAE sait que la page demande une clé DRM', await b.evaluate(() => !!cur.drm), await b.evaluate(() => cur.drm));
    await b.evaluate(() => openQuick(cur, {})); await wait(2500);
    const txt = await b.evaluate(() => document.querySelector('#qsMeta')?.textContent + ' | ' + document.querySelector('#qsBody')?.textContent);
    ok('vidéo protégée : message clair dans la fenêtre « Télécharger »', /protégée/.test(txt), txt);
  }
  await app.close(); srv.close(); srv2.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
