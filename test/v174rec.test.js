// 1.7.4 : « Enregistrer une vidéo pendant sa lecture » (lecteur MSE « blob: » sans fichier), réglage avancé
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const { execFileSync } = require('child_process');

(async () => {
  try { execFileSync('ffmpeg', ['-version']); execFileSync('ffprobe', ['-version']); } catch { console.log('OK  (ffmpeg absent sur cette machine : test sauté)'); process.exit(0); }
  // petite vidéo de test (4 s) : piste vidéo VP8 et piste audio Opus séparées, comme un lecteur adaptatif
  const T = '/tmp/claude-0/rec-media'; fs.mkdirSync(T, { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '4', '-c:v', 'libvpx', '-b:v', '300k', '-c:a', 'libopus', '-shortest', '-f', 'webm', T + '/all.webm']);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', T + '/all.webm', '-map', '0:v', '-c', 'copy', T + '/v.webm']);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', T + '/all.webm', '-map', '0:a', '-c', 'copy', T + '/a.webm']);
  const page = `<video id=v muted controls style="width:480px;height:270px"></video><script>
    const ms = new MediaSource(); v.src = URL.createObjectURL(ms);
    ms.addEventListener('sourceopen', async () => {
      const sv = ms.addSourceBuffer('video/webm; codecs="vp8"'), sa = ms.addSourceBuffer('audio/webm; codecs="opus"');
      const [bv, ba] = await Promise.all([fetch('/m/v').then(r => r.arrayBuffer()), fetch('/m/a').then(r => r.arrayBuffer())]);
      const put = (sb, b) => new Promise(r => { sb.addEventListener('updateend', r, { once: true }); sb.appendBuffer(b); });
      const feed = async () => { if (sv.buffered.length && sa.buffered.length) return; await put(sv, bv); await put(sa, ba); if (ms.readyState === 'open') try { ms.endOfStream(); } catch {} };
      await feed();
      // comme un vrai lecteur : quand ce qui était en mémoire est vidé, il redemande les morceaux
      setInterval(() => { if (!sv.updating && !sa.updating && (!sv.buffered.length || !sa.buffered.length)) { try { if (ms.readyState === 'ended') ms.duration = ms.duration; } catch {} feed().catch(() => {}); } }, 300);
    });
  </script>`;
  const srv = http.createServer((q, r) => {
    if (q.url === '/m/v') { r.writeHead(200, { 'content-type': 'application/octet-stream' }); return r.end(fs.readFileSync(T + '/v.webm')); }
    if (q.url === '/m/a') { r.writeHead(200, { 'content-type': 'application/octet-stream' }); return r.end(fs.readFileSync(T + '/a.webm')); }
    r.writeHead(200, { 'content-type': 'text/html' }); r.end(page);
  }).listen(0);
  const U = `http://127.0.0.1:${srv.address().port}/fil`;
  const HOME = '/tmp/claude-0/uihome-v174rec'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  const DL = HOME + '/dl'; fs.mkdirSync(DL, { recursive: true });
  const seed = rec => fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'browser', dir: DL, recorder: { enabled: rec } }));
  seed(false);
  let app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(2500);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  await b.evaluate(u => navigate(cur, u), U); await wait(2500);
  ok('réglage désactivé (par défaut) : rien n\'est ajouté aux pages', await b.evaluate(() => cur.wv.executeJavaScript('!window.__dyRecHook')));
  await b.evaluate(() => openQuick(cur, { page: cur.url })); await wait(1500);
  ok('réglage désactivé : pas de bouton « Enregistrer pendant la lecture »', await b.evaluate(() => !document.querySelector('#qsBody [data-rec]')));
  await app.close();

  seed(true);
  app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(2500);
  b = null; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  await b.evaluate(u => navigate(cur, u), U); await wait(3000);
  ok('réglage activé : le lecteur de la page est suivi', await b.evaluate(() => cur.wv.executeJavaScript('!!window.__dyRecHook')));
  await b.evaluate(() => openQuick(cur, { page: cur.url })); await wait(2500);
  ok('bouton « Enregistrer pendant la lecture » dans « Choisir un format »', await b.evaluate(() => !!document.querySelector('#qsBody [data-rec]')));
  await b.evaluate(() => document.querySelector('#qsBody [data-rec]').click());
  let files = [];
  for (let i = 0; i < 60; i++) { await wait(500); files = fs.readdirSync(DL); if (files.some(f => /\.(webm|mkv|mp4)$/.test(f))) break; }
  ok('vidéo enregistrée (en accéléré) jusqu\'au bout puis ajoutée au dossier', files.some(f => /\.(webm|mkv|mp4)$/.test(f)), files);
  const vid = files.find(f => /\.(webm|mkv|mp4)$/.test(f) && !/audio/.test(f));
  if (vid) {
    const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', path.join(DL, vid)]).toString().trim().split('\n');
    ok('le fichier se lit (piste vidéo présente)', probe.includes('video'), probe);
  }
  let inList = false;
  for (let i = 0; i < 10 && !inList; i++) { await wait(500); try { inList = JSON.parse(fs.readFileSync(HOME + '/.config/DrYAE/downloads.json', 'utf8')).some(d => d.status === 'done' && path.basename(d.file || '') === vid); } catch {} }
  ok('l\'enregistrement est dans la liste des téléchargements (terminé)', inList, vid);
  // avec ffmpeg : vidéo et audio assemblés dans un seul fichier
  const FF = path.join(ROOT, 'bin', process.platform === 'win32' ? 'win' : 'linux', 'ffmpeg'); let made = false;
  if (!fs.existsSync(FF)) { try { fs.symlinkSync(execFileSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']).toString().split(/\r?\n/)[0].trim(), FF); made = true; } catch {} }
  fs.readdirSync(DL).forEach(f => fs.rmSync(path.join(DL, f)));
  await b.evaluate(() => cur.wv.reload()); await wait(3000);
  await b.evaluate(() => openQuick(cur, { page: cur.url })); await wait(2000);
  await b.evaluate(() => document.querySelector('#qsBody [data-rec]').click());
  for (let i = 0; i < 60; i++) { await wait(500); files = fs.readdirSync(DL); if (files.length) { await wait(1500); files = fs.readdirSync(DL); break; } }
  const one = files.length === 1 && files[0];
  const st = one ? execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', path.join(DL, one)]).toString().trim().split('\n') : [];
  ok('avec ffmpeg : un seul fichier avec la vidéo ET le son', st.includes('video') && st.includes('audio'), { files, st });
  const dur = one ? +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(DL, one)]).toString().trim() : 0;
  ok('la vidéo entière est enregistrée (4 s), même en accéléré', dur > 3.5, dur);
  if (made) fs.rmSync(FF);
  // vidéo protégée (clés de déchiffrement attachées au lecteur) : jamais enregistrée
  fs.readdirSync(DL).forEach(f => fs.rmSync(path.join(DL, f)));
  await b.evaluate(() => cur.wv.reload()); await wait(2500);
  const keys = await b.evaluate(() => cur.wv.executeJavaScript(`navigator.requestMediaKeySystemAccess('org.w3.clearkey', [{ initDataTypes: ['webm'], videoCapabilities: [{ contentType: 'video/webm; codecs="vp8"' }] }]).then(a => a.createMediaKeys()).then(k => document.querySelector('video').setMediaKeys(k)).then(() => true, e => String(e))`));
  await b.evaluate(() => openQuick(cur, { page: cur.url })); await wait(1500);
  await b.evaluate(() => document.querySelector('#qsBody [data-rec]').click()); await wait(6000);
  ok('vidéo protégée (DRM) : rien n\'est enregistré', keys === true && fs.readdirSync(DL).length === 0, { keys, files: fs.readdirSync(DL) });
  await app.close(); srv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
