// 1.7.3 : « Suivre cette série » : DrYAE retient les chapitres de la page et signale les nouveaux
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let n = 3;
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(`<title>Ma série — lecture</title><h1>Ma série</h1><ul>${Array.from({ length: n }, (_, i) => `<li><a href="/serie/chapitre-${i + 1}">Chapitre ${i + 1}</a></li>`).join('')}</ul><a href="/contact">Contact</a>`); }).listen(0);
  const P = srv.address().port;
  const HOME = '/tmp/claude-0/uihome-v173follow'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'browser', browser: { showBookmarksBar: true } }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(2500);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  await b.evaluate(u => navigate(cur, u), `http://127.0.0.1:${P}/serie`); await wait(2000);
  await b.evaluate(() => TABSX.toggleSide('lib')); await wait(1000);
  const btn = await b.evaluate(() => !!document.querySelector('#sideBody [data-la="follow"]'));
  ok('page d\'une série : bouton « Suivre cette série »', btn);
  await b.click('#sideBody [data-la="follow"]'); await wait(1500);
  let L = await b.evaluate(() => B.call('br:lib'));
  ok('série suivie, aucun nouveau chapitre au départ', L.follows.length === 1 && L.follows[0].news === 0 && /Ma série/.test(L.follows[0].title), L.follows);
  n = 5; // deux chapitres sortent
  await b.evaluate(() => B.call('br:followCheck')); await wait(500);
  L = await b.evaluate(() => B.call('br:lib'));
  ok('vérification : 2 nouveaux chapitres repérés', L.follows[0].news === 2, L.follows);
  const news = await b.evaluate(id => B.call('br:followNews', id), L.follows[0].id);
  ok('nouveaux chapitres : chapitres 4 et 5 (pas « Contact »)', news.length === 2 && news.every(x => /chapitre-[45]$/.test(x.h)), news);
  await wait(800);
  const badge = await b.evaluate(() => document.querySelector('#sideBar [data-st=lib] .nb')?.textContent);
  ok('pastille « 2 » sur l\'icône « Mes BD » de la barre de droite', badge === '2', badge);
  await app.close(); srv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
