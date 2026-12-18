// 1.7.5 : « Choisir un format » en mini-fenêtre flottante (ne verrouille pas l'onglet) + carte des nouveautés liée au build.
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = '/tmp/claude-0/v175dlwin'; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 220) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const HOME = OUT + '/home'; fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(4000);
  const UI = async (fn, arg) => app.evaluate(async ({ BrowserWindow }, [src, a]) => {
    const v = BrowserWindow.getAllWindows()[0].contentView.children[0];
    return v.webContents.executeJavaScript('(' + src + ')(' + JSON.stringify(a) + ')');
  }, [fn.toString(), arg]);
  const shot = async (name) => { const b64 = await app.evaluate(async ({ BrowserWindow }) => { const v = BrowserWindow.getAllWindows()[0].contentView.children[0]; return (await v.webContents.capturePage()).toPNG().toString('base64'); }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(b64, 'base64')); };

  // ---- A : « Choisir un format » = mini-fenêtre flottante (pas de voile, page cliquable) ----
  await UI(() => { qsShow('Vidéo de test', 'Analyse de la vidéo…', ''); $('#qsBody').innerHTML = '<div class="spin"></div>'; });
  await wait(300);
  const a = await UI(() => {
    const q = $('#qs'); const m = $('#qs .modal'); const c = getComputedStyle(q); const cm = getComputedStyle(m); const r = m.getBoundingClientRect();
    return { miniwin: q.classList.contains('miniwin'), on: q.classList.contains('on'), qPe: c.pointerEvents, qBg: c.backgroundColor, mPe: cm.pointerEvents, w: Math.round(r.width), floatingRight: r.right <= window.innerWidth && r.left > window.innerWidth * 0.4 };
  });
  ok('A1 : #qs en mini-fenêtre (classe miniwin, affichée)', a.miniwin && a.on, a);
  ok('A2 : pas de voile — #qs laisse passer les clics et sans fond sombre', a.qPe === 'none' && (a.qBg === 'rgba(0, 0, 0, 0)' || a.qBg === 'transparent'), a);
  ok('A3 : la fenêtre elle-même reste cliquable et flotte à droite', a.mPe === 'auto' && a.w >= 300 && a.w <= 460 && a.floatingRight, a);
  await shot('1-mini-fenetre');

  // ---- B : l'ajout de torrent reste une vraie modale (voile) ----
  await UI(() => { torWide(true); $('#qs').classList.add('on'); });
  await wait(200);
  const b = await UI(() => { const q = $('#qs'); const c = getComputedStyle(q); return { miniwin: q.classList.contains('miniwin'), pe: c.pointerEvents, bg: c.backgroundColor }; });
  ok('B : l\'ajout de torrent reste modal (pas miniwin, voile sombre)', !b.miniwin && b.pe !== 'none' && b.bg !== 'rgba(0, 0, 0, 0)', b);
  await UI(() => $('#qs').classList.remove('on'));

  // ---- C : carte des nouveautés liée au build, non désactivable ----
  const c = await UI(() => {
    const src = drawTiles.toString() + ntPanel.toString();
    return {
      keyBuild: /CFG\.build/.test(src) && /newsKey/.test(src),           // clé liée au build
      noToggleInPanel: !/sw\('news'/.test(ntPanel.toString()),            // interrupteur retiré des paramètres
      cfgHasBuild: 'build' in (CFG || {}),                                // le build est exposé au renderer
    };
  });
  ok('C1 : « déjà vu » lié au build (réapparaît à chaque MAJ)', c.keyBuild, c);
  ok('C2 : interrupteur « Carte des nouveautés » retiré des paramètres', c.noToggleInPanel, c);
  ok('C3 : le build est exposé au renderer (CFG.build)', c.cfgHasBuild, c);

  await app.close(); process.exit(0);
})().catch(e => { console.error('ÉCHEC exception', e.message); process.exit(1); });
