// 1.7.5 : bouton du panneau latéral sur la barre des marque-pages (A) + appui long sur Précédent/Suivant → historique de l'onglet (B)
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const HOME = '/tmp/claude-0/uihome-v175nav'; fs.rmSync(HOME, { recursive: true, force: true });
  const UD = HOME + '/.config/DrYAE'; fs.mkdirSync(UD, { recursive: true });
  fs.writeFileSync(UD + '/settings.json', JSON.stringify({ lang: 'fr', langChosen: true }));
  const P = HOME + '/pages'; fs.mkdirSync(P, { recursive: true });
  for (const n of [1, 2, 3]) fs.writeFileSync(`${P}/p${n}.html`, `<!doctype html><title>Page ${n}</title><h1>Page ${n}</h1>`);

  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  await app.firstWindow(); await wait(4000);
  const UI = async (fn, arg) => app.evaluate(async ({ BrowserWindow }, [src, a]) => {
    const w = BrowserWindow.getAllWindows()[0]; const v = w.contentView.children[0];
    return v.webContents.executeJavaScript('(' + src + ')(' + JSON.stringify(a) + ')');
  }, [fn.toString(), arg]);
  const inv = (ch, ...a) => app.evaluate(async ({ ipcMain }, [c, args]) => { const h = ipcMain._invokeHandlers?.get?.(c); return h ? h({ sender: null }, ...args) : '__none'; }, [ch, a]);

  // ---------- A : bouton du panneau latéral sur la barre des marque-pages ----------
  const a = await UI(async () => {
    CFG.showBookmarksBar = true;
    if (!BM.bar.children.some(c => c.id === 't1')) BM.bar.children.push({ id: 't1', type: 'link', url: 'https://example.com', title: 'Exemple' });
    drawBmBar();
    const q = () => document.querySelector('#bmbar [data-side-toggle]');   // re-dessiné à chaque bascule : on le ré-interroge
    const S = document.getElementById('side');
    const before = S.classList.contains('on');
    q() && q().click(); await new Promise(r => setTimeout(r, 180));
    const afterOpen = S.classList.contains('on');
    q() && q().click(); await new Promise(r => setTimeout(r, 180));
    const afterClose = S.classList.contains('on');
    // le bouton est bien après « Autres marque-pages » quand il existe, sinon tout à droite
    const kids = [...document.getElementById('bmbar').children];
    const last = kids[kids.length - 1];
    return { hasBtn: !!q(), before, afterOpen, afterClose, lastIsToggle: last && last.hasAttribute('data-side-toggle') };
  });
  ok('A : bouton présent sur la barre, tout à droite', a.hasBtn && a.lastIsToggle, a);
  ok('A : il masque/affiche le panneau latéral', a.afterOpen !== a.before && a.afterClose !== a.afterOpen, a);

  // ---------- B : appui long sur Précédent → liste des pages visitées ----------
  // on visite 3 pages dans l'onglet courant
  for (const n of [1, 2, 3]) {
    await UI((url) => { navigate(cur, url); }, 'file://' + P + `/p${n}.html`);
    await wait(1100);
  }
  const wcId = await UI(() => cur.wcId);
  const entries = await inv('br:navEntries', wcId);
  ok('B : l\'historique de l\'onglet est lu (au moins 3 pages, la dernière active)',
    entries && entries.entries && entries.entries.length >= 3 && entries.active === entries.entries.length - 1 && /p3\.html$/.test(entries.entries[entries.active].url), entries && { n: entries.entries.length, active: entries.active });

  // revenir à la première page par l'index (ce que fait un clic dans la liste)
  await inv('br:navGoTo', wcId, 0); await wait(900);
  const after = await inv('br:navEntries', wcId);
  ok('B : aller à une page de la liste fonctionne (retour à l\'index 0)', after && after.active === 0, after && { active: after.active });

  // appui long réel sur le bouton Précédent → le menu s'ouvre
  await inv('br:navGoTo', wcId, (entries.entries.length - 1)); await wait(900); // se remettre à la fin pour avoir des pages en arrière
  const lp = await UI(async () => {
    const b = document.getElementById('bBack');
    const r = b.getBoundingClientRect();
    b.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true, clientX: r.left + 5, clientY: r.top + 5 }));
    await new Promise(r => setTimeout(r, 650));
    const open = document.getElementById('menu').classList.contains('on');
    const count = document.querySelectorAll('#menu [data-i]').length;
    document.getElementById('menu').classList.remove('on');
    b.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
    return { open, count };
  });
  ok('B : l\'appui long ouvre bien la liste', lp.open && lp.count >= 1, lp);

  await app.close(); process.exit(0);
})().catch(e => { console.error('ÉCHEC exception', e.message); process.exit(1); });
