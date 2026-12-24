// 1.7.3 (propositions n° 10) : Traducteur de scans — quelles images traduire, et comment
// colonne de lecture (image à part traduite en dernier, crédits laissés), galerie, images pas encore chargées (data-src),
// page en « canvas », tranches de webtoon lues avec leurs voisines, bouton « Traduire cette image » au survol,
// « Aucune image » avec deux boutons, message clair, enregistrement en dossier d'images.
// Les images sont faites pour le test (aplats de couleur) ; la lecture du texte est remplacée par une réponse fixe.
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http'); const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const D = '/tmp/claude-0/v173pick'; fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
  execFileSync('python3', ['-c', `
from PIL import Image
for n, (w, h, c) in {'p1': (600, 400, (230, 230, 240)), 'p2': (600, 400, (220, 240, 220)), 'p3': (600, 400, (240, 220, 220)), 'ad': (300, 250, (250, 200, 60)),
  's1': (600, 900, (200, 210, 250)), 's2': (600, 900, (210, 250, 200)), 's3': (600, 900, (250, 210, 200))}.items():
  Image.new('RGB', (w, h), c).save('${D}/' + n + '.png')
for i in range(6): Image.new('RGB', (300, 420), (40 * i, 120, 200)).save('${D}/g%d.png' % i)
`]);
  const page = {
    '/col': `<title>Colonne</title><body style="margin:0;width:1000px"><div style="float:right;width:300px"><img id="ad" src="/ad.png"></div><div style="width:600px;margin-left:40px"><img src="/p1.png" style="display:block;margin-bottom:24px"><img src="/p2.png" style="display:block;margin-bottom:24px"><img src="/p3.png" style="display:block"></div></body>`,
    '/gal': `<title>Galerie</title><body style="margin:0">${[0, 1, 2, 3, 4, 5].map(i => `<a href="/serie/${i}" style="display:inline-block;margin:4px"><img src="/g${i}.png"></a>`).join('')}</body>`,
    '/lazy': `<title>Plus tard</title><body style="margin:0"><img id="lz" src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==" data-src="/p1.png" style="width:600px;height:400px;display:block"></body>`,
    '/canvas': `<title>Canvas</title><body style="margin:0"><canvas id="cv" width="600" height="400"></canvas><script>const c = cv.getContext('2d'); c.fillStyle = '#ddeeff'; c.fillRect(0, 0, 600, 400);</script></body>`,
    '/web': `<title>Webtoon</title><body style="margin:0"><div style="width:600px">${['s1', 's2', 's3'].map(n => `<img src="/${n}.png" style="display:block">`).join('')}</div></body>`,
    '/long': `<title>Long</title><body style="margin:0"><div style="width:600px">${[1, 2, 3, 1, 2, 3].map((n, i) => `<img src="/p${n}.png?${i}" style="display:block;margin-bottom:30px">`).join('')}</div><div style="height:2000px"></div></body>`,
    '/empty': `<title>Vide</title><body><p>Rien à voir ici.</p></body>`,
  };
  const srv = http.createServer((q, r) => {
    const f = D + q.url.split('?')[0];
    if (/\.png$/.test(f) && fs.existsSync(f)) { r.writeHead(200, { 'content-type': 'image/png' }); return r.end(fs.readFileSync(f)); }
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(page[q.url] || '<title>?</title>');
  }).listen(0); await new Promise(r => srv.once('listening', r)); const port = srv.address().port, U = p => 'http://site.test:' + port + p;
  const HOME = '/tmp/claude-0/uihome-v173pick'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'manager', v175def: true, browser: { httpsOnly: false } }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--host-resolver-rules=MAP site.test 127.0.0.1'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  // lecture du texte remplacée : une bulle par image ; l'image « ad » contient les crédits d'une équipe
  await app.evaluate(({ ipcMain }) => {
    global.__calls = []; ipcMain.removeHandler('scan:image');
    ipcMain.handle('scan:image', async (_e, o) => {
      global.__calls.push({ src: (o.src || '').replace(/^.*\//, '').replace(/\?.*$/, ''), q: (/\?(\d+)$/.exec(o.src || '') || [])[1], data: !!o.data, region: !!o.region, join: o.join ? { prev: !!o.join.prev, next: !!o.join.next } : null, rect: o.rect || null });
      if (o.region) return { blocks: [{ x0: 5, y0: 5, x1: 60, y1: 30, text: 'FAR', tr: 'LOIN', bg: '#fff' }, { x0: 150, y0: 130, x1: 260, y1: 170, text: 'HERE', tr: 'ICI', bg: '#fff' }], w: o.rect.w, to: 'fr' };
      const text = /ad\.png/.test(o.src || '') ? 'JOIN OUR SCAN TEAM ON DISCORD' : 'HELLO THERE';
      return { blocks: [{ x0: 20, y0: 20, x1: 200, y1: 80, text, tr: 'BONJOUR', bubble: { x0: 10, y0: 10, x1: 210, y1: 90 }, bg: '#ffffff', caps: true, lh: 20 }], w: 600, to: 'fr', ...(o.join ? { join: { top: 300, H: 1500 } } : {}) };
    });
  });
  const w = await app.firstWindow(); await wait(2000);
  await w.evaluate(u => window.dryae.call('openBrowser', u), U('/col'));
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  await wait(2500);
  const calls = () => app.evaluate(() => global.__calls);
  const reset = () => app.evaluate(() => { global.__calls = []; });
  const go = async p => { await b.evaluate(() => { try { pageCmd('scan'); } catch {} }).catch(() => {}); await reset(); await b.evaluate(u => cur.wv.loadURL(u).catch(() => {}), U(p)); await wait(2200); await b.evaluate(() => pageCmd('scan-auto')); };
  const inPage = js => b.evaluate(j => cur.wv.executeJavaScript(j), js);
  // 1. colonne de lecture : les 3 pages d'abord, l'image à part ensuite ; crédits pas dessinés
  await b.evaluate(() => pageCmd('scan-auto')); await wait(4000);
  let c = await calls();
  ok('colonne de lecture : les 3 pages d\'abord, l\'image à part en dernier', c.length === 4 && c.slice(0, 3).every(x => /^p\d/.test(x.src)) && c[3].src === 'ad.png', c.map(x => x.src));
  const status = () => b.evaluate(() => cur.wv.executeJavaScript('0')).catch(() => null);
  // 1 bis. page par page : on commence à la page en cours de lecture, on descend, puis les pages du dessus
  await b.evaluate(() => { try { pageCmd('scan'); } catch {} }).catch(() => {}); await reset();
  await b.evaluate(u => cur.wv.loadURL(u).catch(() => {}), U('/long')); await wait(2200);
  await inPage('scrollTo(0, 3 * 430 + 20)'); await wait(400);
  await b.evaluate(() => pageCmd('scan-auto')); await wait(4000);
  c = (await calls()).map(x => x.q);
  ok('page par page : d\'abord la page lue, puis celles d\'en dessous, puis celles du dessus', c.join() === '3,4,5,2,1,0', c);
  // 2. galerie : rien tout seul ; survol → bouton « Traduire cette image »
  await go('/gal'); await wait(3000);
  c = await calls(); ok('galerie (chaque image est un lien) : rien n\'est traduit tout seul', c.length === 0, c);
  const box = await inPage('(() => { const r = document.images[1].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()');
  const wvb = await b.evaluate(() => { const r = cur.wv.getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await b.mouse.move(wvb.x + box.x, wvb.y + box.y); await wait(200); await b.mouse.move(wvb.x + box.x + 6, wvb.y + box.y + 4); await wait(500);
  const mark = () => inPage('window[Symbol.for("dryae.scan")] || null');
  const btnAt = (await mark())?.hv;
  ok('survol d\'une image non traduite : bouton « Traduire cette image »', !!btnAt, btnAt);
  if (btnAt) { await b.mouse.move(wvb.x + btnAt.x, wvb.y + btnAt.y); await wait(150); await b.mouse.click(wvb.x + btnAt.x, wvb.y + btnAt.y); await wait(1500); }
  c = await calls(); ok('clic sur le bouton : cette image est traduite (et elle seule)', c.length === 1 && c[0].src === 'g1.png', c.map(x => x.src));
  // 3. image pas encore chargée : prise à sa vraie adresse (data-src)
  await go('/lazy'); await wait(2500);
  c = await calls(); ok('image pas encore chargée : lue à sa vraie adresse (data-src)', c.length === 1 && c[0].src === 'p1.png', c);
  // 4. page dessinée dans un « canvas »
  await go('/canvas'); await wait(2500);
  c = await calls(); ok('page dessinée dans un canvas : lue aussi', c.length === 1 && c[0].data, c);
  // 5. webtoon : tranches qui se touchent, lues avec leurs voisines ; calque agrandi
  await go('/web'); await wait(3500);
  c = await calls();
  const mid = c.find(x => x.src === 's2.png'), first = c.find(x => x.src === 's1.png');
  ok('webtoon : la tranche du milieu est lue avec celle d\'avant et celle d\'après', mid && mid.join && mid.join.prev && mid.join.next, c);
  ok('webtoon : la 1re tranche, avec la suivante seulement', first && first.join && !first.join.prev && first.join.next, first);
  // 6. aucune image : deux boutons (zone, signaler)
  await go('/empty'); await wait(4500);
  const bar = await mark();
  ok('aucune image : bandeau avec « Traduire une zone » et « Signaler »', bar && bar.nobar && /Aucune image/.test(bar.st), bar);
  // 7. message clair : image que le site ne laisse pas prendre
  await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('scan:image'); ipcMain.handle('scan:image', async () => { throw new Error('Image inaccessible'); }); });
  await go('/lazy'); await wait(6000);
  const st = (await mark())?.st || '';
  ok('message clair quand le site refuse l\'image (bouton Zone proposé)', /ne laisse pas DrYAE|Zone/.test(st), st);
  // 8. collage des tranches (côté programme) : bas de la tranche d'avant + tranche + haut de la suivante, même largeur
  const J = await app.evaluate(async ({ nativeImage }, [root, d]) => {
    const { WebBrowser } = process.mainModule.require(root + '/src/main/browser.js');
    const fsx = process.mainModule.require('fs'), rd = n => fsx.readFileSync(d + '/' + n + '.png');
    const img = nativeImage.createFromBuffer(rd('s2'));
    const j = await WebBrowser.prototype.scanJoin.call({ decodeImage: async () => null }, { session: {} }, img, { join: { prev: { data: rd('s1') }, next: { data: rd('s3') } } });
    if (!j) return null;
    const bm = j.img.toBitmap(), W = j.img.getSize().width, at = y => { const i = (y * W + 10) * 4; return [bm[i + 2], bm[i + 1], bm[i]]; };
    return { W, H: j.img.getSize().height, top: j.top, h: j.h, c0: at(5), c1: at(j.top + 5), c2: at(j.top + j.h + 5) };
  }, [ROOT, D]);
  ok('tranches collées : 540 px de la tranche d\'avant, la tranche (900 px), 540 px de la suivante', J && J.W === 600 && J.top === 540 && J.h === 900 && J.H === 1980, J);
  ok('…dans l\'ordre (couleurs des 3 tranches)', J && J.c0.join() === '200,210,250' && J.c1.join() === '210,250,200' && J.c2.join() === '250,210,200', J);
  // 9. enregistrer en dossier d'images
  await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('scan:image'); ipcMain.handle('scan:image', async (_e, o) => ({ blocks: [], w: 600, to: 'fr' })); });
  await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, HOME);
  await go('/col'); await wait(2500);
  await b.evaluate(() => pageCmd('scan-export', { fmt: 'dir', original: true })); await wait(4000);
  const dirs = fs.readdirSync(HOME).filter(x => /\(original\)/.test(x));
  const files = dirs[0] ? fs.readdirSync(HOME + '/' + dirs[0]).sort() : [];
  ok('« Dossier d\'images » : un dossier « … (original) » avec page 001 à 003 (les pages de la colonne, sans l\'image à part)', files.length === 3 && /^page 001\.(jpg|png)$/.test(files[0]), { dirs, files });
  // 10. zone dessinée à la souris : lue un peu plus grande (bulle entière), seules les bulles qui touchent le rectangle gardées
  await app.evaluate(({ ipcMain }) => { global.__calls = []; ipcMain.removeHandler('scan:image'); ipcMain.handle('scan:image', async (_e, o) => { global.__calls.push({ region: !!o.region, rect: o.rect }); return o.region ? { blocks: [{ x0: 5, y0: 5, x1: 60, y1: 30, text: 'FAR', tr: 'LOIN', bg: '#fff' }, { x0: 100, y0: 60, x1: 260, y1: 100, text: 'HERE', tr: 'ICI', bg: '#fff' }], w: o.rect.w, to: 'fr' } : { blocks: [], w: 600, to: 'fr' }; }); });
  await b.evaluate(() => pageCmd('scan-region')); await wait(600);
  await b.mouse.move(wvb.x + 200, wvb.y + 150); await b.mouse.down(); await b.mouse.move(wvb.x + 250, wvb.y + 190, { steps: 4 }); await b.mouse.move(wvb.x + 300, wvb.y + 220, { steps: 4 }); await b.mouse.up(); await wait(300);
  if (process.env.SHOT) await b.screenshot({ path: '/tmp/zone.png' }); await b.mouse.click(wvb.x + 232, wvb.y + 249); await wait(1800);
  c = (await calls()).filter(x => x.region);
  ok('zone : lue avec une marge autour (bulle entière)', c.length === 1 && c[0].rect.w >= 190 && c[0].rect.x <= 155, c);
  const st2 = (await mark())?.st || '';
  ok('zone : seule la bulle qui touche le rectangle est traduite', /^1 bulle/.test(st2), st2);
  await Promise.race([app.close(), wait(5000)]); srv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
