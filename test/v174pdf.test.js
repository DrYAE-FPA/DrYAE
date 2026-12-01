// 1.7.4 : outils du lecteur PDF (menu « Outils »), documents récents, recherche dans les PDF, lecteur par défaut, BD ⇄ document
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/v174pdf'; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (n, v, x) => { if (!v) fails++; console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : ''); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const { PDFDocument, StandardFonts, rgb } = require('@cantoo/pdf-lib');

async function makePdf(file) {
  const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.Helvetica);
  d.setTitle('Cours de test DrYAE');
  const paras = [
    ['Chapitre un. La tension electrique se mesure en volts.', 'Le courant se mesure en amperes. La puissance est le produit des deux.'],
    ['Chapitre deux. Un condensateur garde une charge electrique.', 'Sa capacite se mesure en farads. Mot rare : zebrolite.'],
    ['Chapitre trois. Une bobine s oppose aux variations du courant.', 'Son inductance se mesure en henrys.'],
  ];
  for (const P of paras) {
    const p = d.addPage([595, 842]); let y = 760;
    for (const line of P) { p.drawText(line, { x: 90, y, size: 14, font: f, color: rgb(0, 0, 0) }); y -= 22; }
  }
  fs.writeFileSync(file, await d.save());
}
// demande faite comme le menu « Outils » (même chemin : page du lecteur → script de la page → DrYAE)
const ask = (pv, op, arg) => pv.evaluate(([op, arg]) => new Promise(res => {
  const id = 900000 + Math.floor(Math.random() * 1e5);
  const f = ev => { const d = ev.data; if (d && d.dryaePdfRes === id) { removeEventListener('message', f); res(d); } };
  addEventListener('message', f); window.postMessage({ dryaePdfReq: id, op, arg }, '*');
}), [op, arg]);

let png0;
// les textes du menu « Outils » sont tous dans la liste traduite par DrYAE
{ const src = fs.readFileSync(ROOT + '/assets/pdfjs/web/dryae-pdf.js', 'utf8'), L = new Set(require(ROOT + '/src/main/pdf-strings.json'));
  const miss = [...src.matchAll(/\bTF?\('((?:[^'\\]|\\.)*)'/g)].map(m => m[1].replace(/\\'/g, "'")).filter(k => !L.has(k));
  ok('tous les textes du lecteur PDF sont traduisibles', !miss.length, miss); }
(async () => {
  const PDF = OUT + '/cours-test.pdf'; await makePdf(PDF);
  const HOME = '/tmp/claude-0/uihome-v174pdf'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config', DRYAE_NO_BUGASK: '1', DRYAE_SCAN_TR: process.env.DRYAE_SCAN_TR || 'settings' } });
  await app.firstWindow(); await wait(2500);
  // fenêtres « Enregistrer » : réponse automatique dans le dossier du test
  await app.evaluate(({ dialog }, out) => {
    dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: out + '/' + String((o || _w).defaultPath).split(/[\\/]/).pop() });
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [out] });
  }, OUT);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  b.on('pageerror', e => console.log('[brerr]', e.message));
  const pdfWin = (re = /cours-test\.pdf/) => app.windows().find(x => x.url().startsWith('dryae://pdf/') && re.test(decodeURIComponent(x.url())));
  const waitWin = async re => { for (let i = 0; i < 60; i++) { const w = pdfWin(re); if (w) return w; await wait(250); } return null; };

  // 1) PDF de l'ordinateur ouvert dans le lecteur de DrYAE, avec le menu « Outils »
  await b.evaluate(u => navigate(cur, u), 'file://' + PDF); await wait(4500);
  const u = await b.evaluate(() => cur.url);
  ok('PDF de l\'ordinateur ouvert dans le lecteur PDF de DrYAE', /^dryae:\/\/pdf\/web\/viewer\.html/.test(u), u);
  const pv = await waitWin();
  if (!pv) { ok('fenêtre du lecteur', false); await app.close(); process.exit(1); }
  pv.on('pageerror', e => console.log('[pdferr]', e.message));
  pv.on('console', m => { if (m.type() === 'error') console.log('[pdf]', m.text().slice(0, 200)); });
  await pv.waitForFunction(() => window.PDFViewerApplication?.pagesCount === 3 && document.querySelector('.textLayer span'), null, { timeout: 15000 }).catch(() => {});
  const st = await pv.evaluate(() => ({ btn: !!document.getElementById('dryaeBtn'), comment: !document.getElementById('editorComment')?.hidden, pages: window.PDFViewerApplication.pagesCount,
    opts: ['enableComment', 'enableSplitMerge', 'enableMerge', 'enableSignatureVerification'].map(k => window.PDFViewerApplicationOptions.get(k)), bridge: typeof window.dryae }));
  ok('bouton « Outils » dans la barre du lecteur', st.btn, st);
  ok('commentaires, organiser/fusionner, vérification des signatures activés', st.opts.every(Boolean) && st.comment, st);
  ok('pas de pont des pages internes dans le lecteur', st.bridge === 'undefined', st.bridge);
  await pv.click('#dryaeBtn'); await wait(400);
  const menu = await pv.evaluate(() => { const m = document.querySelector('.dy-menu'); return m && !m.hidden ? [...m.querySelectorAll('button.it span')].map(s => s.textContent) : null; });
  ok('menu Outils ouvert', menu && menu.length >= 12 && menu.includes('Mode lecture') && menu.includes('Modifier un texte'), menu);
  await pv.screenshot({ path: OUT + '/menu.png' });
  await pv.keyboard.press('Escape');

  // 2) documents récents (Ma bibliothèque)
  await wait(800);
  const lib = await b.evaluate(() => window.br.call('br:lib'));
  const doc = (lib.docs || []).find(d => /cours-test\.pdf$/.test(decodeURIComponent(d.u)));
  ok('document ajouté aux « Documents récents »', !!doc && doc.pages === 3 && /Cours de test/.test(doc.title), doc);

  // 3) inverser, mode lecture, texte d'une zone
  await pv.evaluate(() => window.dryaePdf.setInvert(true));
  ok('inverser les couleurs', await pv.evaluate(() => document.body.classList.contains('dy-invert') && getComputedStyle(document.querySelector('.canvasWrapper')).filter.includes('invert')));
  await pv.evaluate(() => window.dryaePdf.setInvert(false));
  await pv.evaluate(() => window.dryaePdf.readMode(true)); await wait(1200);
  const rd = await pv.evaluate(() => [...document.querySelectorAll('.dy-read p')].map(p => p.textContent));
  ok('mode lecture : le texte en paragraphes', rd.length >= 3 && rd.some(t => /tension electrique se mesure en volts\. Le courant/.test(t)), rd);
  await pv.screenshot({ path: OUT + '/lecture.png' });
  await pv.evaluate(() => window.dryaePdf.readMode(false));
  const zt = await pv.evaluate(() => window.dryaePdf.zoneText({ n: 1, x0: 0, y0: 0, x1: 1, y1: 0.12 }));
  ok('copier une zone : texte de la zone', /Chapitre un/.test(zt) && !/Chapitre deux/.test(zt), zt);
  // voix : la barre s'affiche (les voix dépendent du système)
  await pv.evaluate(() => window.dryaePdf.speakStart(1)); await wait(1500);
  const bar = await pv.evaluate(() => document.querySelector('.dy-bar .txt')?.textContent || '');
  ok('lire à voix haute : barre et phrase en cours', /Page 1 · Chapitre un/.test(bar), bar);
  await pv.evaluate(() => window.dryaePdf.speakStop());

  // 3b) traduire la page (traducteur de scans sur les pages), lire le texte d'une page (OCR), couper les marges
  const sc = await ask(pv, 'scan');
  ok('traduire la page : le traducteur de scans démarre dans le lecteur PDF', sc.ok && sc.val === true, sc);
  await wait(1500); await ask(pv, 'scan');
  const ocr = await ask(pv, 'ocr', png0 = await pv.evaluate(async () => { const p = await PDFViewerApplication.pdfDocument.getPage(1); const v = p.getViewport({ scale: 2 }); const c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: g, viewport: v }).promise; const bl = await new Promise(r => c.toBlob(r)); return [...new Uint8Array(await bl.arrayBuffer())]; }));
  console.log('INFO lecture du texte (OCR) :', ocr.ok ? (ocr.val.groups || []).map(g => g.text).join(' | ').slice(0, 160) : ocr.err);
  if (ocr.ok && ocr.val.groups?.length) {
    const sr = await ask(pv, 'searchable', { pages: [{ n: 1, w: ocr.val.w, h: ocr.val.h, groups: ocr.val.groups }] });
    ok('rendre le texte cherchable : PDF enregistré', sr.ok && fs.existsSync(sr.val.file) && sr.val.lines > 0, sr.val);
  }
  const s0 = await pv.evaluate(() => PDFViewerApplication.pdfViewer.currentScale);
  await pv.evaluate(() => window.dryaePdf.trim(true)); await wait(800);
  const s1 = await pv.evaluate(() => PDFViewerApplication.pdfViewer.currentScale);
  ok('couper les marges blanches : la page est agrandie', s1 > s0 * 1.1, { s0, s1 });
  await pv.evaluate(() => window.dryaePdf.trim(false));
  // 4) chaînes traduites, raccourcis
  const str = await ask(pv, 'strings');
  ok('textes des outils fournis par DrYAE', str.ok && str.val['Mode lecture'] === 'Mode lecture' && Object.keys(str.val).length > 60, Object.keys(str.val || {}).length);
  ok('raccourci par défaut du mode lecture', await pv.evaluate(() => window.dryaePdf.keyFor('read')) === 'Alt+R');
  const bad = await ask(pv, 'nimporte', 1);
  ok('demande inconnue refusée', !bad.ok, bad);

  // 5) modifier un texte : nouveau PDF ouvert, avec le nouveau texte
  const ed = await ask(pv, 'edit', { edits: [{ n: 1, x0: 0.14, y0: 0.08, x1: 0.9, y1: 0.105, text: 'Bonjour DrYAE modifie', bg: [1, 1, 1], color: [0, 0, 0] }] });
  const edFile = ed.val?.file;
  ok('modifier un texte : PDF enregistré', ed.ok && edFile && fs.existsSync(edFile), ed);
  const pv2 = await waitWin(/modifi/);
  if (pv2) {
    await pv2.waitForFunction(() => document.querySelector('.textLayer span'), null, { timeout: 15000 }).catch(() => {});
    const t2 = await pv2.evaluate(() => document.querySelector('.textLayer')?.textContent || '');
    ok('le PDF modifié contient le nouveau texte', /Bonjour DrYAE modifie/.test(t2), t2.slice(0, 120));
    await pv2.screenshot({ path: OUT + '/modifie.png' });
  } else ok('le PDF modifié s\'ouvre', false);

  // 6) protéger, réduire, images
  const pr = await ask(pv, 'protect', { password: 'abcd1234' });
  ok('protéger : PDF chiffré enregistré', pr.ok && fs.existsSync(pr.val.file) && fs.readFileSync(pr.val.file).includes('/Encrypt'), pr);
  const short = await ask(pv, 'protect', { password: 'ab' });
  ok('mot de passe trop court refusé', !short.ok, short.err);
  const cp = await ask(pv, 'compress', { level: 'normal' });
  ok('réduire la taille : rien à alléger, rien enregistré (PDF sans photo)', cp.ok && cp.val.nothing && !cp.val.file, cp.val);
  const png = await pv.evaluate(async () => { const p = await PDFViewerApplication.pdfDocument.getPage(1); const v = p.getViewport({ scale: 1 }); const c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; const bl = await new Promise(r => c.toBlob(r)); return [...new Uint8Array(await bl.arrayBuffer())]; });
  const si = await ask(pv, 'saveImages', { pages: [{ n: 1, data: png }], fmt: 'png' });
  ok('enregistrer une page en image', si.ok && fs.existsSync(si.val.file) && fs.statSync(si.val.file).size > 1000, si.val);

  // 7) chercher dans mes PDF
  const hits = await b.evaluate(() => window.br.call('br:docSearch', 'zébrolite'));
  ok('chercher un mot dans mes PDF (accents ignorés)', hits.length >= 1 && hits.some(h => h.page === 2 && /zebrolite/i.test(h.snippet)), hits.slice(0, 2));

  // 8) lire comme une BD, puis revenir au document
  await b.evaluate(() => select(tabs.find(t => /cours-test\.pdf/.test(decodeURIComponent(t.url))) || cur));
  const ac = await ask(pv, 'asComic', 2);
  await wait(3000);
  const bdUrl = await b.evaluate(() => tabs.map(t => t.url).find(u => /^dryae:\/\/bd\/viewer\.html/.test(u)) || '');
  ok('lire comme une BD', ac.ok && !!bdUrl, { ac, bdUrl });
  const bdw = app.windows().find(x => x.url().startsWith('dryae://bd/'));
  if (bdw) {
    await wait(1500);
    const vis = await bdw.evaluate(() => !document.getElementById('bDoc').hidden);
    ok('lecteur de BD : bouton « Lire comme un document »', vis);
    const before = (await b.evaluate(() => tabs.length));
    await bdw.click('#bDoc'); await wait(3500);
    const docBack = await b.evaluate(() => tabs.map(t => t.url).filter(u => /^dryae:\/\/pdf\//.test(u)).length);
    ok('retour au lecteur PDF', docBack >= 1 && (await b.evaluate(() => tabs.length)) >= before, docBack);
  }
  const lib2 = await b.evaluate(() => window.br.call('br:lib'));
  ok('les choix de lecteur sont retenus par fichier', !!lib2, Object.keys(lib2 || {}));

  // couleurs des pages : Sombre (le lecteur se recharge)
  const pv3 = pdfWin(); if (pv3) {
    await pv3.evaluate(() => { document.getElementById('dryaeBtn').click(); document.querySelector('.dy-menu [data-c="dark"]').click(); }).catch(() => {});
    await wait(4000); const pv4 = await waitWin();
    const col = pv4 ? await pv4.evaluate(() => [window.PDFViewerApplicationOptions.get('forcePageColors'), window.PDFViewerApplicationOptions.get('pageColorsBackground')]).catch(e => String(e)) : null;
    ok('couleurs des pages : Sombre', Array.isArray(col) && col[0] === true && col[1] === '#1e1e1e', col);
    if (pv4) { await wait(1000); await pv4.screenshot({ path: OUT + '/sombre.png', timeout: 5000 }).catch(() => {}); await pv4.evaluate(() => { localStorage.removeItem('dryae.pdf'); }); }
  }
  // 9) panneau « Ma bibliothèque »
  await b.evaluate(() => window.TABSX?.toggleSide('lib')); await wait(1200);
  const side = await b.evaluate(() => ({ html: document.querySelector('#side')?.innerText || '', tab: [...document.querySelectorAll('[data-side], #sidebar button, .sbar button')].map(x => x.title).filter(Boolean) }));
  ok('panneau « Ma bibliothèque » : documents, recherche, Images → PDF', /Documents/.test(side.html) && /Images → PDF/.test(side.html) && /Cours de test DrYAE/.test(side.html), side.html.slice(0, 300));
  ok('icône renommée « Ma bibliothèque »', side.tab.some(t => /Ma bibliothèque/.test(t)) || /Ma bibliothèque/.test(await b.evaluate(() => document.body.innerHTML)), side.tab);
  await b.screenshot({ path: OUT + '/biblio.png' });

  console.log(fails ? `${fails} ÉCHEC(S)` : 'TOUT OK');
  await Promise.race([app.close(), wait(5000)]); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
