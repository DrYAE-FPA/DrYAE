// 1.7.5 : panneau latéral caché par défaut + bouton coulissant visible + engrenage « Personnaliser ».
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = '/tmp/claude-0/v175rail'; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 250) : '');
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
  const shot = async (name) => { const b64 = await app.evaluate(async ({ BrowserWindow }) => { const v = BrowserWindow.getAllWindows()[0].contentView.children[0]; const img = await v.webContents.capturePage(); return img.toPNG().toString('base64'); }); fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(b64, 'base64')); };

  // afficher la barre des marque-pages avec un favori
  await UI(async () => { CFG.showBookmarksBar = true; if (!BM.bar.children.some(c => c.id === 't1')) BM.bar.children.push({ id: 't1', type: 'link', url: 'https://example.com', title: 'Exemple' }); drawBmBar(); });

  // 1) état par défaut : panneau caché ; bouton barre d'outils TOUJOURS visible (même sur l'accueil)
  const a = await UI(() => {
    const tb = document.getElementById('bSide');
    const tr = tb ? tb.getBoundingClientRect() : null;
    const bi = document.querySelector('#bmbar [data-side-toggle]');
    return { hasTb: !!tb, tbVisible: !!tr && tr.width > 6 && tr.height > 6, tbHref: tb ? tb.querySelector('use')?.getAttribute('href') : null, iconDefined: !!document.getElementById('i-pane'), hasBi: !!bi, railOn: document.body.classList.contains('rail-on'), railW: Math.round($('#sideBar').getBoundingClientRect().width) };
  });
  ok('A1 : bouton barre d\'outils présent et VISIBLE sur l\'accueil', a.hasTb && a.tbVisible && a.tbHref === '#i-pane', a);
  ok('A2 : icône i-pane définie dans le sprite du navigateur', a.iconDefined, { iconDefined: a.iconDefined });
  // fermé : TOUT est à 0, aucune bordure résiduelle (le contenu #side ne doit pas rester à 21px)
  const a0 = await UI(() => { const s = $('#side'); const c = getComputedStyle(s); return { sideW: Math.round(s.getBoundingClientRect().width), bl: c.borderLeftWidth, br: c.borderRightWidth }; });
  ok('A3 : panneau caché par défaut — colonne ET contenu à 0, aucune bordure', !a.railOn && a.railW <= 1 && a0.sideW <= 1 && a0.bl === '0px' && a0.br === '0px', { ...a, ...a0 });
  await shot('1-defaut');

  // 2) clic sur le bouton → SEULE la colonne d'icônes (le menu) apparaît, pas de contenu
  await UI(() => document.getElementById('bSide').click());
  await wait(400);
  const b = await UI(() => ({ railOn: document.body.classList.contains('rail-on'), railW: Math.round($('#sideBar').getBoundingClientRect().width), sideOn: $('#side').classList.contains('on'), sideW: Math.round($('#side').getBoundingClientRect().width), btnOn: document.getElementById('bSide').classList.contains('on'), activeIcons: document.querySelectorAll('#sideBar button.on').length }));
  ok('B : le bouton affiche SEULEMENT la colonne d\'icônes (contenu fermé, aucune icône active)', b.railOn && b.railW >= 40 && !b.sideOn && b.sideW <= 1 && b.btnOn && b.activeIcons === 0, b);
  await shot('2-menu-seul');

  // 3) clic sur une icône (Favoris) → son contenu s'ouvre
  await UI(() => document.querySelector('#sideBar [data-st="bm"]').click());
  await wait(300);
  const b2 = await UI(() => ({ sideOn: $('#side').classList.contains('on'), sideW: Math.round($('#side').getBoundingClientRect().width) }));
  ok('B2 : un clic sur une icône ouvre son panneau', b2.sideOn && b2.sideW >= 300, b2);
  await shot('3-contenu');

  // 4) engrenage → « Personnaliser le panneau latéral »
  await UI(() => document.querySelector('#sideBar .side-gear').click());
  await wait(300);
  const c = await UI(() => ({ title: $('#sideTitle').textContent, hasCustom: !!$('#sideBody .side-custom'), tools: document.querySelectorAll('#sideBody .sctool').length, hasLeft: !!$('#scLeft'), hasSettings: !!$('#scSettings') }));
  ok('C : l\'engrenage ouvre « Personnaliser le panneau latéral »', /Personnaliser/.test(c.title) && c.hasCustom && c.tools >= 6 && c.hasLeft && c.hasSettings, c);
  await shot('4-personnaliser');

  // 5) re-clic sur le bouton → tout se referme à 0, sans bordure
  await UI(() => document.getElementById('bSide').click());
  await wait(400);
  const d = await UI(() => { const s = $('#side'); const c = getComputedStyle(s); return { railOn: document.body.classList.contains('rail-on'), railW: Math.round($('#sideBar').getBoundingClientRect().width), sideOn: s.classList.contains('on'), sideW: Math.round(s.getBoundingClientRect().width), br: c.borderRightWidth, bl: c.borderLeftWidth }; });
  ok('D : re-clic → tout disparaît (colonne + contenu à 0, aucune bordure)', !d.railOn && d.railW <= 1 && !d.sideOn && d.sideW <= 1 && d.br === '0px' && d.bl === '0px', d);
  await shot('5-referme');

  await app.close(); process.exit(0);
})().catch(e => { console.error('ÉCHEC exception', e.message); process.exit(1); });
