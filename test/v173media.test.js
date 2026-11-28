// 1.7.3 : Contrôle multimédia sur tous les sites (vidéo dans un cadre d'un autre site), bouton « Télécharger »,
// sous-titres instantanés et traduction instantanée
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const sr = 8000, n = sr * 40, wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVE', 8); wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(Math.sin(i / sr * 2 * Math.PI * 440) * 9000), 44 + i * 2);
  const vtt = 'WEBVTT\n\n00:00:00.000 --> 00:01:00.000\nHello my friend\n';
  const serve = body => (q, r) => {
    if (q.url === '/s.wav') { const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); const a = m ? +m[1] : 0, e = m && m[2] ? +m[2] : wav.length - 1; r.writeHead(m ? 206 : 200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${e}/${wav.length}` } : {}), 'content-length': e - a + 1, 'access-control-allow-origin': '*' }); return r.end(wav.subarray(a, e + 1)); }
    if (q.url === '/s.vtt') { r.writeHead(200, { 'content-type': 'text/vtt', 'access-control-allow-origin': '*' }); return r.end(vtt); }
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(body(q.url));
  };
  // lecteur d'un autre site (autre port = autre origine), sans boutons du navigateur
  const inner = http.createServer(serve(() => `<title>lecteur</title><style>body{margin:0}</style><video id="v" src="/s.wav" autoplay loop style="width:480px;height:270px;background:#000"><track kind="subtitles" srclang="en" src="/s.vtt" default></video>`)).listen(0);
  const IP = inner.address().port;
  const outer = http.createServer(serve(u => (u === '/blank' ? '<title>Vide</title><p>rien</p>' : `<title>Épisode 1</title><h1>Épisode</h1><iframe src="http://localhost:${IP}/player" width="520" height="300" allow="autoplay; picture-in-picture"></iframe>`))).listen(0);
  const P = outer.address().port;
  const HOME = '/tmp/claude-0/uihome-v173media'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'manager' }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  const w = await app.firstWindow(); await wait(2500);
  await w.evaluate(u => window.dryae.call('openBrowser', u), `http://127.0.0.1:${P}/blank`);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  await wait(2000);
  const btn = () => b.evaluate(() => !!document.querySelector('#tbItems [data-mod="pip"]'));
  await b.evaluate(u => newTab(u), `http://127.0.0.1:${P}/ep1`);
  for (let i = 0; i < 24 && !(await btn()); i++) await wait(500);
  ok('vidéo dans le cadre d\'un autre site : le bouton apparaît', await btn());
  await b.click('#tbItems [data-mod="pip"]'); await wait(900);
  const card = () => b.evaluate(() => { const k = document.querySelector('#pop .mcard'); return k && { n: document.querySelectorAll('#pop .mcard').length, title: k.querySelector('.minfo b').textContent, play: k.querySelector('.mplay use').getAttribute('href'), dl: !!k.querySelector('[data-a=dl]'), cc: k.querySelector('[data-a=cc]')?.classList.contains('on'), tr: k.querySelector('[data-a=cctr]')?.classList.contains('on') }; });
  let c = await card();
  ok('carte : titre de la page (pas celui du cadre), en lecture, bouton Télécharger', c && c.n === 1 && c.title === 'Épisode 1' && c.play === '#i-pause' && c.dl, c);
  const vs = () => b.evaluate(() => B.call('br:media', cur.wcId, MJS(''), null));
  await b.click('#pop .mcard .mplay'); await wait(800);
  let s = await vs(); ok('pause de la vidéo du cadre depuis le panneau', s && s.paused === true && s.frame === 1, s);
  await b.click('#pop .mcard .mplay'); await wait(800);
  s = await vs(); ok('lecture reprise', s && s.paused === false, s);
  // sous-titres instantanés : bande sous la vidéo, dans le cadre
  await b.click('#pop .mcard [data-a=cc]'); await wait(1500);
  const frameCC = () => b.evaluate(() => B.call("br:media", cur.wcId, MJS(""), null));
  s = await frameCC(); c = await card();
  ok('sous-titres instantanés activés (bouton allumé)', s && s.cc === 'cc' && c.cc && !c.tr, [s, c]);
  if (process.env.SHOT) { await b.evaluate(() => popClose()); await wait(800); await b.screenshot({ path: '/tmp/cc.png' }); await b.click('#tbItems [data-mod="pip"]'); await wait(700); }
  await b.click('#pop .mcard [data-a=cctr]'); await wait(1200); c = await card(); s = await frameCC();
  ok('traduction instantanée : les deux boutons allumés', s && s.cc === 'tr' && c.cc && c.tr, [s, c]);
  await b.click('#pop .mcard [data-a=cc]'); await wait(1000); c = await card(); s = await frameCC();
  ok('éteindre les sous-titres éteint aussi la traduction', s && s.cc === '' && !c.cc && !c.tr, [s, c]);
  // bouton Télécharger : fenêtre de choix du format pour la page
  await b.click('#pop .mcard [data-a=dl]'); await wait(1500);
  const q = await b.evaluate(() => ({ pop: document.getElementById('pop').classList.contains('on'), page: typeof qsCtx !== 'undefined' && qsCtx && qsCtx.page }));
  ok('« Télécharger » ouvre le choix du format pour cette page', !q.pop && q.page && q.page.includes('/ep1'), q);
  await app.close(); inner.close(); outer.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
