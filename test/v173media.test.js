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
  // voix de test (espeak-ng) et modèle Whisper local : si absents (machine de test sans eux), l'essai de la voix est passé
  const ASR_MODEL = process.env.DRYAE_ASR_MODEL || '/tmp/wt/package/models';
  if (!fs.existsSync('/tmp/speech2.wav')) try { require('child_process').execFileSync('espeak-ng', ['-v', 'en', '-s', '140', '-w', '/tmp/speech2.wav', 'Welcome to the show. This is a test of live captions. The weather is nice today and the music is great. Thank you for watching this video.']); } catch {}
  const CAN_ASR = fs.existsSync('/tmp/speech2.wav') && fs.existsSync(ASR_MODEL);
  const SPEECH = CAN_ASR ? fs.readFileSync('/tmp/speech2.wav') : Buffer.alloc(0);
  const vtt = 'WEBVTT\n\n00:00:00.000 --> 00:01:00.000\nHello my friend\n';
  const serve = body => (q, r) => {
    if (q.url === '/s.wav') { const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); const a = m ? +m[1] : 0, e = m && m[2] ? +m[2] : wav.length - 1; r.writeHead(m ? 206 : 200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${e}/${wav.length}` } : {}), 'content-length': e - a + 1, 'access-control-allow-origin': '*' }); return r.end(wav.subarray(a, e + 1)); }
    if (q.url === '/speech.wav') { const sp = SPEECH; const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); const a = m ? +m[1] : 0, e = m && m[2] ? +m[2] : sp.length - 1; r.writeHead(m ? 206 : 200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${e}/${sp.length}` } : {}), 'content-length': e - a + 1 }); return r.end(sp.subarray(a, e + 1)); }
    if (q.url === '/s.vtt') { r.writeHead(200, { 'content-type': 'text/vtt', 'access-control-allow-origin': '*' }); return r.end(vtt); }
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(body(q.url));
  };
  // lecteur d'un autre site (autre port = autre origine), sans boutons du navigateur
  const inner = http.createServer(serve(() => `<title>lecteur</title><style>body{margin:0}</style><video id="v" src="/s.wav" autoplay loop style="width:480px;height:270px;background:#000"><track kind="subtitles" srclang="en" src="/s.vtt" default></video>`)).listen(0);
  const IP = inner.address().port;
  const outer = http.createServer(serve(u => (u === '/blank' ? '<title>Vide</title><p>rien</p>' : u === '/talk' ? '<title>Parole</title><video id="v" src="/speech.wav" autoplay loop style="width:480px;height:270px;background:#000"></video>' : `<title>Épisode 1</title><h1>Épisode</h1><iframe src="http://localhost:${IP}/player" width="520" height="300" allow="autoplay; picture-in-picture"></iframe>`))).listen(0);
  const P = outer.address().port;
  const HOME = '/tmp/claude-0/uihome-v173media'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  if (CAN_ASR) fs.cpSync(ASR_MODEL, HOME + '/.config/DrYAE/asr-models', { recursive: true });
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
  const card = () => b.evaluate(() => { const k = document.querySelector('#pop .mcard'); return k && { n: document.querySelectorAll('#pop .mcard').length, title: k.querySelector('.minfo b').textContent, play: k.querySelector('.mplay use').getAttribute('href'), shot: !!k.querySelector('[data-a=shot]'), dl: !!k.querySelector('[data-a=dl]'), cc: document.querySelector('#pop [data-tg=mcCC]')?.classList.contains('on'), tr: document.querySelector('#pop [data-tg=mcTR]')?.classList.contains('on'), lang: !!document.querySelector('#pop #mcTo') }; });
  let c = await card();
  ok('carte comme Chrome : titre de la page, en lecture, bouton « image de la vidéo », plus de « Télécharger »', c && c.n === 1 && c.title === 'Épisode 1' && c.play === '#i-pause' && c.shot && !c.dl, c);
  if (process.env.SHOT) { await wait(500); await b.screenshot({ path: '/tmp/mpop.png' }); }
  const vs = () => b.evaluate(() => B.call('br:media', cur.wcId, MJS(''), null));
  await b.click('#pop .mcard .mplay'); await wait(800);
  let s = await vs(); ok('pause de la vidéo du cadre depuis le panneau', s && s.paused === true && s.frame === 1, s);
  await b.click('#pop .mcard .mplay'); await wait(800);
  s = await vs(); ok('lecture reprise', s && s.paused === false, s);
  // image de la vidéo à cet instant
  const pics = await app.evaluate(({ app }) => app.getPath('pictures'));
  await b.click('#pop .mcard [data-a=shot]'); await wait(1500);
  const shots = fs.existsSync(pics + '/DrYAE') ? fs.readdirSync(pics + '/DrYAE').filter(f => /^Épisode 1 - 0 min \d\d s\.png$/.test(f)) : [];
  ok('image de la vidéo enregistrée dans Images\\DrYAE (nom : titre - minute)', shots.length === 1, shots);
  // sous-titres instantanés (réglage commun) : sous-titres de la vidéo
  await b.click('#pop [data-tg=mcCC]'); await wait(1800);
  const txt = () => b.evaluate(() => B.call('br:media', cur.wcId, '(() => ({ paused: !document.querySelector("video"), area: document.querySelector("video") ? 1 : 0, cc: window[Symbol.for("dryae.cc")] || "", t: window[Symbol.for("dryae.cctext")] || "" }))()', null));
  s = await txt(); c = await card();
  ok('sous-titres instantanés : allumés, texte des sous-titres de la vidéo', s && s.cc === 'cc' && /Hello my friend/.test(s.t) && c.cc && !c.tr, [s, c]);
  await b.click('#pop [data-tg=mcTR]'); await wait(1200); c = await card(); s = await txt();
  ok('traduction instantanée : les deux allumés, choix de la langue', s && s.cc === 'tr' && c.cc && c.tr && c.lang, [s, c]);
  const cfg = await b.evaluate(() => CFG.liveCaption);
  ok('réglage gardé pour toutes les vidéos', cfg && cfg.on && cfg.tr, cfg);
  await b.click('#pop [data-tg=mcTR]'); await wait(800);
  // vidéo sans sous-titres : la voix est reconnue sur le PC (modèle Whisper local)
  await b.evaluate(() => popClose());
  if (CAN_ASR) {
  await b.evaluate(u => newTab(u), `http://127.0.0.1:${P}/talk`);
  let heard = '';
  for (let i = 0; i < 40 && !/(test|captions|weather|show|music|watching)/i.test(heard); i++) { await wait(1000); const r = await txt().catch(() => null); heard = (r && r.t) || ''; }
  ok('vidéo sans sous-titres : la voix est reconnue et affichée', /(test|captions|weather|show|music|watching)/i.test(heard), heard);
  if (process.env.SHOT) await b.screenshot({ path: '/tmp/asr.png' });
  } else console.log('OK  (voix : modèle Whisper absent sur cette machine, essai passé)');
  await b.evaluate(() => { const t = tabs.find(x => x.ms) || cur; mediaAct(t, 'cc'); }); await wait(1000); s = await txt();
  ok('éteindre les sous-titres instantanés', s && s.cc === '', s);
  await app.close(); inner.close(); outer.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
