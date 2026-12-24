// 1.7.5 : croix du gestionnaire (icône près de l'heure activée) : retour au navigateur de la même fenêtre, sans toucher aux autres.
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = '/tmp/claude-0/v175close'; fs.rmSync(OUT, { recursive: true, force: true });
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const HOME = OUT + '/home'; fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, tray: true }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(4500);
  const wins = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().sort((a, b) => a.id - b.id).map(w => { const v = w.contentView.children.filter(c => c.webContents && !c.webContents.isDestroyed())[0]; return { id: w.id, vis: w.isVisible(), nav: !!v && v.getVisible(), wc: v ? v.webContents.id : 0, full: !v || v.getBounds().width === w.getContentSize()[0] }; }));
  const ui = (i, js) => app.evaluate(({ BrowserWindow }, [i, js]) => BrowserWindow.getAllWindows().sort((a, b) => a.id - b.id)[i].contentView.children.filter(c => c.webContents)[0].webContents.executeJavaScript(js + ';1'), [i, js]);
  const X = i => app.evaluate(({ BrowserWindow }, i) => { BrowserWindow.getAllWindows().sort((a, b) => a.id - b.id)[i].close(); }, i);
  await ui(0, "newTab('')"); await wait(500);
  const n0 = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].contentView.children.filter(c => c.webContents)[0].webContents.executeJavaScript('tabs.length'));
  await ui(0, "B.call('br:newWindow','')"); await wait(2500);
  const a = await wins();
  await ui(0, "B.call('br:openMain')"); await wait(500);
  ok('téléchargements affichés dans la première fenêtre', (await wins())[0].nav === false);
  await X(0); await wait(600);
  let w = await wins();
  const n1 = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().sort((x, y) => x.id - y.id)[0].contentView.children.filter(c => c.webContents)[0].webContents.executeJavaScript('tabs.length'));
  ok('croix des téléchargements : retour au navigateur, mêmes onglets', w[0].vis && w[0].nav && w[0].wc === a[0].wc && n0 === n1 && w[0].full, { w, n0, n1 });
  ok('l\'autre fenêtre n\'a pas bougé', w.length === 2 && w[1].vis && w[1].nav && w[1].wc === a[1].wc);
  await ui(1, "B.call('br:openMain')"); await wait(500); await X(1); await wait(600); w = await wins();
  ok('même chose dans une fenêtre ouverte avec Ctrl+N', w.length === 2 && w[1].vis && w[1].nav && w[1].wc === a[1].wc && w[0].nav, w);
  await X(1); await wait(800); w = await wins();
  ok('croix du navigateur : ferme seulement sa fenêtre', w.length === 1 && w[0].id === a[0].id && w[0].vis && w[0].nav, w);
  await ui(0, "B.call('br:newWindow','')"); await wait(2500); await X(0); await wait(900); w = await wins();
  ok('fenêtre principale fermée : l\'autre reste ouverte', w.length === 2 && !w[0].vis && w[1].vis && w[1].nav, w);
  // Quitter quand les téléchargements sont affichés : DrYAE se termine vraiment
  await ui(1, "B.call('br:openMain')"); await wait(500);
  let gone = false; app.process().on('exit', () => { gone = true; });
  await app.evaluate(({ app }) => { setTimeout(() => app.quit(), 50); }).catch(() => {}); await wait(5000);
  ok('Quitter ferme vraiment DrYAE', gone);
  if (!gone) app.process().kill('SIGKILL'); process.exit(0);
})().catch(e => { console.error('ÉCHEC exception', e.message); process.exit(1); });
