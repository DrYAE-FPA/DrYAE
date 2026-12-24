// 1.7.5 : téléchargement séquentiel : le début d'abord, dans l'ordre ; lecture pendant le téléchargement, même quand
// l'index du MP4 est à la fin ; cocher « Séquentiel » en cours de route ne casse pas le torrent. (tout en local)
const { _electron } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto'); const { spawn, execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), OUT = '/tmp/claude-0/v175seq'; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT + '/src', { recursive: true });
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 400) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const ARIA = path.join(ROOT, 'bin', process.platform === 'win32' ? 'win/aria2c.exe' : 'linux/aria2c');
(async () => {
  if (!fs.existsSync(ARIA)) { console.log('OK  (moteur torrent absent sur cette machine : test sauté)'); process.exit(0); }
  // 96 Mo ; si ffmpeg est là, le début est un vrai MP4 dont l'index (moov) est à la fin
  let mp4 = null; try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'nullsrc=size=640x360:rate=25,geq=random(1)*255:128:128', '-t', '24', '-c:v', 'libx264', '-preset', 'ultrafast', '-movflags', '-faststart', '-qp', '18', OUT + '/src/video.mp4']); mp4 = true; } catch { fs.writeFileSync(OUT + '/src/video.mp4', crypto.randomBytes(96e6)); }
  const F = OUT + '/src/video.mp4', size = fs.statSync(F).size;
  // petit tracker local : donne l'adresse de la source
  const SP = 20000 + Math.floor(Math.random() * 20000);
  const tr = http.createServer((q, r) => r.end(Buffer.concat([Buffer.from('d8:intervali5e5:peers6:'), Buffer.from([127, 0, 0, 1, SP >> 8, SP & 255]), Buffer.from('e')]))).listen(0, '127.0.0.1'); await new Promise(r => tr.once('listening', r));
  const ann = `http://127.0.0.1:${tr.address().port}/announce`;
  const ct = (await import('create-torrent')).default;
  const buf = await new Promise((res, rej) => ct(F, { announceList: [[ann]], pieceLength: 262144 }, (e, b) => (e ? rej(e) : res(b)))); fs.writeFileSync(OUT + '/v.torrent', buf);
  // série de 4 épisodes de 30 Mo, dont un qui n'est pas choisi
  fs.mkdirSync(OUT + '/src/Serie'); for (let i = 1; i <= 4; i++) fs.writeFileSync(`${OUT}/src/Serie/E${i}.bin`, crypto.randomBytes(35e6 + i));
  fs.writeFileSync(OUT + '/p.torrent', await new Promise((res, rej) => ct(OUT + '/src/Serie', { name: 'Serie', announceList: [[ann]], pieceLength: 262144 }, (e, b) => (e ? rej(e) : res(b)))));
  const RATE = +process.env.RATE || 3;
  const seed = spawn(ARIA, ['--enable-dht=false', '--enable-dht6=false', '--seed-ratio=0.0', '--check-integrity=true', `--listen-port=${SP}`, `--max-overall-upload-limit=${RATE}M`, '--dir=' + OUT + '/src', OUT + '/v.torrent', OUT + '/p.torrent'], { stdio: 'ignore' });
  const HOME = OUT + '/home'; fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'manager', dir: OUT + '/dl', torrent: { dht: false, useDefaultTrackers: false, trackersUrl: '', seed: false, askAdd: false } }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  const w = await app.firstWindow(); await wait(3000);
  const call = (c, ...a) => w.evaluate(([c, a]) => window.dryae.call(c, ...a), [c, a]);
  const it = async () => (await call('list'))[0];
  const end = c => { try { seed.kill('SIGKILL'); } catch {} app.process().kill('SIGKILL'); process.exit(c); };
  setTimeout(() => { console.log('ÉCHEC délai dépassé'); end(1); }, 280000).unref();
  const inf = await call('torrent:inspect', OUT + '/v.torrent', {}); await call('torrent:add', { ...inf, selected: null, dir: OUT + '/dl', sequential: false, startNow: true });
  for (let i = 0; i < 40 && !((await it())?.downloaded > 2e6); i++) await wait(500);
  const a = await it(); ok('torrent en cours', a?.status === 'running' && a.downloaded > 0, { size, d: a?.downloaded, e: a?.error });
  await call('torrent:sequential', a.id, true); const seen = [];
  for (let i = 0; i < 12; i++) { await wait(1000); const x = await it(); seen.push(x.status + ':' + Math.round(x.downloaded / 1e6)); }
  const b = await it(); ok('« Séquentiel » coché en cours de route : le téléchargement continue', b.status === 'running' && b.downloaded > a.downloaded, seen);
  // lecture pendant le téléchargement : on lit comme le ferait le lecteur
  await call('torrent:stream', a.id); await wait(500);
  let pl; for (let i = 0; i < 40 && !pl; i++) { pl = app.windows().find(x => x.url().includes('player.html')); await wait(250); }
  const src = new URL(pl.url()).searchParams.get('src'); const t0 = Date.now(); let tailAt = 0, got0 = 0;
  // la fin du fichier (index du MP4) arrive sans attendre tout le reste
  http.get(src, { headers: { Range: `bytes=${size - 5000}-` } }, r => { r.on('data', () => { tailAt = tailAt || Date.now() - t0; }); r.on('error', () => {}); }).on('error', () => {});
  http.get(src, r => { r.on('data', c => { got0 += c.length; }); r.on('error', () => {}); }).on('error', () => {});
  const o = []; let st = {}, tailPct = 1, play = 0;
  for (let i = 0; i < 160; i++) {
    await wait(500); const x = await it(); if (x.status !== 'running') break; const pc = x.downloaded / size;
    if (tailAt && tailPct === 1) tailPct = pc;
    if (!play) { st = await pl.evaluate(() => { const v = document.querySelector('video'); return { t: v.currentTime, r: v.readyState, e: v.error && v.error.code }; }); if (st.t > 0.5) play = pc; }
    o.push([Math.round(got0 / 1e6), Math.round(x.downloaded / 1e6)]); if (pc > 0.9) break;
  }
  if (process.env.DBG) console.log(JSON.stringify(o));
  const mid = o[Math.floor(o.length * 0.6)] || [0, 1];
  ok('la fin du fichier est servie tout de suite', tailPct < 0.75, { tailPct, tailAt });
  if (mp4) ok('la vidéo se lit avant la fin du téléchargement', play > 0 && play < 0.75, { play, st });
  ok('morceaux reçus dans l\'ordre : la partie lisible suit la partie reçue', mid[0] / mid[1] > 0.6, { lisible: mid[0], recu: mid[1] });
  for (let i = 0; i < 120 && (await it()).status === 'running'; i++) await wait(500);
  const z = await it(); const h = f => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
  const got = fs.readdirSync(OUT + '/dl', { recursive: true }).map(x => OUT + '/dl/' + x).find(x => x.endsWith('video.mp4'));
  ok('fichier reçu intact', z.status === 'done' && got && h(got) === h(F), { s: z.status, e: z.error });
  // plusieurs fichiers : l'un après l'autre, sans celui qui n'est pas choisi
  const i2 = await call('torrent:inspect', OUT + '/p.torrent', {}); await call('torrent:add', { ...i2, selected: [0, 1, 3], dir: OUT + '/dl', sequential: true, startNow: true });
  const ser = async () => (await call('list')).find(x => x.name === 'Serie'); let lone = 0, tot = 0, s2;
  for (let i = 0; i < 260; i++) { await wait(400); s2 = await ser(); if (!s2 || s2.status !== 'running') { if (s2 && ['done', 'error'].includes(s2.status)) break; continue; }
    const f = (await call('details', s2.id)).torrent?.files || []; if (!f.length) continue; tot++; if (f[0].progress >= 1 || (f[3].progress < 0.35)) lone++; }
  const g2 = n => { try { return h(`${OUT}/dl/Serie/E${n}.bin`) === h(`${OUT}/src/Serie/E${n}.bin`); } catch { return false; } };
  ok('plusieurs fichiers : dans l\'ordre et complets, fichier non choisi laissé de côté', s2?.status === 'done' && tot > 5 && lone / tot > 0.9 && g2(1) && g2(2) && g2(4) && !g2(3), { s: s2?.status, e: s2?.error, tot, lone, g: [1, 2, 3, 4].map(g2) });
  end(0);
})().catch(e => { console.log('ÉCHEC exception', e.message.slice(0, 400)); process.exit(1); });
