// Le logo et le nom DrYAE font partie de la marque : plus de réglage pour les cacher, et ils restent toujours affichés.
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 200) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const HOME = '/tmp/claude-0/uihome-v175logo'; fs.rmSync(HOME, { recursive: true, force: true });
  const UD = HOME + '/.config/DrYAE'; fs.mkdirSync(UD, { recursive: true });
  // un ancien utilisateur qui avait caché le logo (logo:false) doit le revoir
  fs.writeFileSync(UD + '/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, tabsx: { ntp: { logo: false } } }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(4000);
  const UI = async (fn, arg) => app.evaluate(async ({ BrowserWindow }, [src, a]) => {
    const w = BrowserWindow.getAllWindows()[0]; const v = w.contentView.children[0];
    return v.webContents.executeJavaScript('(' + src + ')(' + JSON.stringify(a) + ')');
  }, [fn.toString(), arg]);

  await UI(async () => { if (typeof drawTiles === 'function') await drawTiles(); }); await wait(500);
  const shown = await UI(() => { const b = document.querySelector('#start .brand'); return b ? getComputedStyle(b).display : 'absent'; });
  ok('logo et nom affichés même pour un ancien réglage « caché »', shown !== 'none' && shown !== 'absent', shown);

  // ouvrir le panneau Personnaliser : plus de réglage « Logo et nom DrYAE »
  const panel = await UI(async () => { if (typeof ntPanel === 'function') await ntPanel(true); await new Promise(r => setTimeout(r, 300));
    const p = document.getElementById('ntPanel');
    return { hasLogoToggle: !!p.querySelector('[data-k="logo"]'), text: /Logo et nom DrYAE/.test(p.textContent) }; });
  ok('plus de bouton « Logo et nom DrYAE » dans Personnaliser', panel.hasLogoToggle === false && panel.text === false, panel);

  await app.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
