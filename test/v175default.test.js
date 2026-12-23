// 1.7.5 : navigateur par défaut (fenêtre à l'ouverture, menu, paramètres) + fenêtre principale refermée puis rouverte.
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = '/tmp/claude-0/v175default'; fs.rmSync(OUT, { recursive: true, force: true });
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const HOME = OUT + '/home'; fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  const SF = HOME + '/.config/DrYAE/settings.json';
  fs.writeFileSync(SF, JSON.stringify({ lang: 'fr', langChosen: true, tray: false }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(4500);
  const UI = (fn, arg) => app.evaluate(({ BrowserWindow }, [src, a]) => { const w = BrowserWindow.getAllWindows().sort((x, y) => x.id - y.id)[0]; return w.contentView.children.filter(c => c.webContents)[0].webContents.executeJavaScript('(' + src + ')(' + JSON.stringify(a) + ')'); }, [fn.toString(), arg]);
  const shot = async n => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(await app.evaluate(async ({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return (await w.contentView.children.filter(c => c.webContents)[0].webContents.capturePage()).toPNG().toString('base64'); }), 'base64'));
  const on = () => UI(() => document.getElementById('defWin').classList.contains('on'));
  ok('hors Windows : rien n\'est proposé', !(await on()) && await UI(() => !mainMenu().some(e => e && e.top)));
  // on simule un Windows où DrYAE est installé mais pas par défaut
  await app.evaluate(({ ipcMain }) => { global.__d = { supported: true, isDefault: false, on: false, made: 0 }; const real = ipcMain._invokeHandlers.get('br:defaultInfo');
    const inf = async e => ({ ...(await real(e)), ...global.__d });
    ipcMain.removeHandler('br:defaultInfo'); ipcMain.handle('br:defaultInfo', inf);
    ipcMain.removeHandler('br:defaultMake'); ipcMain.handle('br:defaultMake', e => { global.__d.made++; return inf(e); }); });
  await UI(() => offerDefault()); await wait(300);
  ok('fenêtre affichée à l\'ouverture', await on()); await shot('1-fenetre');
  const g = await UI(() => { const r = document.getElementById('defWin').getBoundingClientRect(), x = document.getElementById('defX').getBoundingClientRect(), n = document.getElementById('defNo').getBoundingClientRect(); return { cross: x.top < r.top + 50 && x.right > r.right - 50, bottom: n.top > r.bottom - 60, free: document.elementFromPoint(20, innerHeight - 20) !== document.getElementById('defWin') }; });
  ok('croix en haut, case tout en bas, page libre', g.cross && g.bottom && g.free, g);
  await UI(() => document.getElementById('bMenu').click()); await wait(400);
  const m = await UI(() => { const t = document.querySelector('.menu.on .mtop button, #menu .mtop button'), k = document.querySelector('.mtiles'); return { t: t && t.textContent, above: !!t && t.getBoundingClientRect().bottom <= k.getBoundingClientRect().top }; });
  ok('ligne tout en haut du menu', m.above && /par défaut/.test(m.t), m); await shot('2-menu');
  await UI(() => document.querySelector('.mtop button').click()); await wait(300);
  ok('la ligne lance le réglage et ferme la fenêtre', await app.evaluate(() => global.__d.made) === 1 && !(await on()));
  await UI(() => offerDefault()); await UI(() => document.getElementById('defX').click());
  ok('la croix ferme', !(await on()));
  await UI(() => offerDefault()); ok('elle revient à l\'ouverture suivante', await on());
  await UI(() => { document.getElementById('defNo').click(); document.getElementById('defX').click(); }); await wait(300);
  await UI(() => offerDefault()); ok('« Ne plus afficher » : elle ne revient plus', !(await on()));
  // réactivation dans les paramètres
  await UI(() => openPage('settings', 'default')); await wait(3500);
  const pg = fn => app.evaluate(({ webContents }, src) => webContents.getAllWebContents().find(w => /^dryae:\/\/settings/.test(w.getURL())).executeJavaScript('(' + src + ')()'), fn.toString());
  const s = await pg(() => ({ nav: !!document.querySelector('#nav [data-s=default]'), order: [...document.querySelectorAll('#nav [data-s]')].slice(0, 2).map(b => b.dataset.s), sec: !!document.querySelector('#s-default #defTxt'), ids: ['defOn', 'defPdf', 'defGo'].map(i => document.querySelectorAll('#' + i).length), ask: document.querySelector('[data-k="defaultBrowser.ask"]').checked }));
  ok('section à part dans les paramètres, case décochée', s.nav && s.order[1] === 'default' && s.sec && s.ids.every(n => n === 1) && s.ask === false, s); await shot('3-parametres');
  await pg(() => document.querySelector('[data-k="defaultBrowser.ask"]').click()); await wait(700);
  await UI(() => offerDefault()); ok('réactivée dans les paramètres : elle revient', await on());
  await app.evaluate(() => { global.__d.isDefault = true; }); await UI(() => loadDefault());
  ok('DrYAE par défaut : fenêtre et ligne disparaissent', !(await on()) && await UI(() => !mainMenu().some(e => e && e.top)));

  // fenêtre principale fermée, une autre ouverte, clic sur l'icône : pas de fenêtre invisible
  const wins = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(w => ({ id: w.id, vis: w.isVisible(), cs: w.getContentSize(), v: w.contentView.children.filter(c => c.webContents).map(c => c.getBounds().width) })));
  await UI(() => B.call('br:newWindow', '')); await wait(2500);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().sort((a, b) => a.id - b.id)[0].close()); await wait(1200);
  await app.evaluate(({ app }) => { app.emit('second-instance', {}, ['dryae'], '/'); }); await wait(2000);
  const w1 = await wins(); ok('aucune fenêtre fantôme invisible', w1.length === 1 && w1[0].vis, w1);
  // fenêtre principale recréée : le navigateur suit sa taille
  await app.evaluate(({ BrowserWindow }) => { global.__keep = new BrowserWindow({ show: false }); BrowserWindow.getAllWindows().filter(w => w !== global.__keep).forEach(w => w.close()); }); await wait(1200);
  await app.evaluate(({ app }) => { app.emit('second-instance', {}, ['dryae'], '/'); }); await wait(3000);
  for (const width of [950, 1500]) { await app.evaluate(({ BrowserWindow }, width) => BrowserWindow.getAllWindows().filter(w => w !== global.__keep)[0].setBounds({ x: 0, y: 0, width, height: 800 }), width); await wait(500); }
  const w2 = (await wins()).filter(w => w.v.length); ok('fenêtre recréée : le navigateur la remplit après agrandissement', w2.length === 1 && w2[0].v[0] === w2[0].cs[0] && w2[0].cs[0] === 1500, w2);
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {}); process.exit(0);
})().catch(e => { console.error('ÉCHEC exception', e.message); process.exit(1); });
