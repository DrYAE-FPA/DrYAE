// 1.7.2 : Contrôle multimédia (vidéos et sons des onglets commandés depuis la barre, avec image dans l'image)
// et Lumières tamisées : 1 clic sur le bouton éteint / rallume, 2 clics ouvrent les réglages (sans gros bouton)
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const sr = 8000, n = sr * 30, wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVE', 8); wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(Math.sin(i / sr * 2 * Math.PI * 440) * 9000), 44 + i * 2);
  const page = `<title>Ma musique</title><audio id="a" src="/s.wav" autoplay loop></audio><script>
    navigator.mediaSession.metadata = new MediaMetadata({ title: 'Chanson test', artist: 'Artiste test' });
    window.nextN = 0; navigator.mediaSession.setActionHandler('nexttrack', () => { window.nextN++; });</script>`;
  const srv = http.createServer((q, r) => { if (q.url === '/s.wav') { const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); if (m) { const a = +m[1], e = m[2] ? +m[2] : wav.length - 1; r.writeHead(206, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${e}/${wav.length}`, 'content-length': e - a + 1 }); return r.end(wav.subarray(a, e + 1)); } r.writeHead(200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-length': wav.length }); return r.end(wav); } r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/blank' ? '<title>Vide</title><p>rien</p>' : page); }).listen(0);
  const P = srv.address().port;
  const HOME = '/tmp/claude-0/uihome-v172media'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'manager', browser: { modules: { lights: { pinned: true } } } }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  const w = await app.firstWindow(); await wait(2500);
  await w.evaluate(u => window.dryae.call('openBrowser', u), `http://127.0.0.1:${P}/blank`);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  await wait(2000);
  const btn = () => b.evaluate(() => !!document.querySelector('#tbItems [data-mod="pip"]'));
  ok('sans vidéo ni son : pas de bouton Contrôle multimédia', !(await btn()));
  await b.evaluate(u => newTab(u), `http://127.0.0.1:${P}/music`);
  for (let i = 0; i < 20 && !(await btn()); i++) await wait(500);
  ok('une page joue un son : le bouton apparaît dans la barre', await btn());
  await b.evaluate(() => select(tabs[0])); await wait(1500);
  await b.click('#tbItems [data-mod="pip"]'); await wait(800);
  let c = await b.evaluate(() => { const k = document.querySelector('#pop .mcard'); return k && { title: k.querySelector('.minfo b').textContent, artist: k.querySelector('.minfo > span')?.textContent, play: k.querySelector('.mplay use').getAttribute('href'), next: !k.querySelector('[data-a=next]').disabled, prev: !k.querySelector('[data-a=prev]').disabled, n: document.querySelectorAll('#pop .mcard').length }; });
  if (process.env.SHOT) { await wait(1300); await b.screenshot({ path: '/tmp/media-pop.png' }); }
  ok('panneau : la carte du son (titre, artiste, bouton pause)', c && c.n === 1 && c.title === 'Chanson test' && c.artist === 'Artiste test' && c.play === '#i-pause', c);
  ok('« suivant » proposé (la page le déclare), « précédent » non', c && c.next && !c.prev, c);
  const st = () => b.evaluate(() => tabs[1].wv.executeJavaScript('({ p: document.getElementById("a").paused, t: document.getElementById("a").currentTime, n: window.nextN })'));
  await b.click('#pop .mcard .mplay'); await wait(700);
  let s = await st(); ok('pause depuis l\'autre onglet', s.p === true, s);
  await b.click('#pop .mcard .mplay'); await wait(700);
  const t0 = (await st()).t; await b.click('#pop .mcard [data-a=f10]'); await wait(500); s = await st();
  ok('lecture reprise et +10 s', s.p === false && s.t >= t0 + 9, [t0, s]);
  await b.click('#pop .mcard [data-a=next]'); await wait(500); s = await st();
  ok('« suivant » appelle la page', s.n === 1, s);
  await b.click('#pop .mcard [data-a=mute]'); await wait(600);
  ok('couper le son de cet onglet', await b.evaluate(() => !!tabs[1].muted));
  await b.click('#pop .mcard [data-a=mute]'); await wait(400);
  await b.click('#pop .mcard .minfo'); await wait(500);
  ok('clic sur le titre : on va à l\'onglet', await b.evaluate(() => tabs.indexOf(cur) === 1 && !document.getElementById('pop').classList.contains('on')));
  ok('nom de l\'extension changé', await b.evaluate(() => MODS.find(m => m[0] === 'pip')[1] === 'Contrôle multimédia'));
  // Lumières tamisées
  await b.evaluate(() => select(tabs[0])); await wait(600);
  await b.click('#tbItems [data-mod="lights"]'); await wait(900);
  let L = await b.evaluate(() => ({ lit: !!cur.lit, pop: document.getElementById('pop').classList.contains('on') }));
  ok('1 clic : lumières éteintes, sans ouvrir le panneau', L.lit && !L.pop, L);
  await b.click('#tbItems [data-mod="lights"]'); await wait(900);
  L = await b.evaluate(() => ({ lit: !!cur.lit, pop: document.getElementById('pop').classList.contains('on') }));
  ok('1 clic de plus : lumières rallumées', !L.lit && !L.pop, L);
  await b.dblclick('#tbItems [data-mod="lights"]'); await wait(900);
  L = await b.evaluate(() => ({ lit: !!cur.lit, pop: document.getElementById('pop').classList.contains('on') && document.getElementById('pop').dataset.kind, big: !!document.querySelector('#pop #liPow'), op: !!document.querySelector('#pop #liOp') }));
  if (process.env.SHOT) await b.screenshot({ path: '/tmp/lights-pop.png' });
  ok('2 clics : les réglages s\'ouvrent (plus de gros bouton, opacité toujours là), sans changer la lumière', !L.lit && L.pop === 'lights' && !L.big && L.op, L);
  await app.close(); srv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
