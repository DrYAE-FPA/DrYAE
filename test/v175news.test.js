// 1.7.5 : la carte « Nouveautés » doit réapparaître après la mise à jour, même pour quelqu'un
// qui avait déjà vu (fermé) la carte de la version précédente. (NEWS.v doit être passé à 1.7.5.)
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const HOME = '/tmp/claude-0/uihome-v175news'; fs.rmSync(HOME, { recursive: true, force: true });
  fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(4000);
  const UI = async (fn, arg) => app.evaluate(async ({ BrowserWindow }, [src, a]) => {
    const w = BrowserWindow.getAllWindows()[0]; const v = w.contentView.children[0];
    return v.webContents.executeJavaScript('(' + src + ')(' + JSON.stringify(a) + ')');
  }, [fn.toString(), arg]);

  // la version annoncée par la carte est bien 1.7.5
  const ver = await UI(() => NEWS.v);
  ok('NEWS pointe sur la version publiée (1.7.5)', ver === '1.7.5', { ver });

  // on simule un utilisateur qui avait déjà fermé la carte de la 1.7.4
  const r = await UI(async () => {
    await setN({ news: true, newsSeen: '1.7.4' });
    await drawTiles();
    const n = document.getElementById('ntNews');
    const shown = !!n && getComputedStyle(n).display !== 'none' && n.innerHTML.length > 0;
    return { shown, hasVer: n ? n.textContent.includes('1.7.5') : false };
  });
  ok('la carte réapparaît après la maj (utilisateur venant de 1.7.4)', r.shown && r.hasVer, r);

  // après l'avoir fermée pour le build courant, elle ne revient plus (même session)
  const r2 = await UI(async () => {
    const x = document.getElementById('ntNewsX'); if (x) x.click();
    await new Promise(r => setTimeout(r, 400));
    await drawTiles();
    const n = document.getElementById('ntNews');
    return !!n && getComputedStyle(n).display !== 'none' && n.innerHTML.length > 0;
  });
  ok('une fois fermée, elle ne réapparaît plus (même build)', r2 === false, { stillShown: r2 });

  // MAJ corrigée (même numéro 1.7.5, nouveau build) : la carte doit réapparaître
  const r3 = await UI(async () => {
    CFG.build = (CFG.build || '') + '-maj';   // simule une mise à jour corrigée
    await drawTiles();
    const n = document.getElementById('ntNews');
    return !!n && getComputedStyle(n).display !== 'none' && n.textContent.includes('1.7.5');
  });
  ok('elle réapparaît après une MAJ corrigée (même 1.7.5, build différent)', r3 === true, { shown: r3 });

  await app.close(); process.exit(0);
})().catch(e => { console.error('ÉCHEC exception', e.message); process.exit(1); });
