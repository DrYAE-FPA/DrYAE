// 1.7.4 (propositions n° 12 et retours des tests) : couleurs sans toucher aux images, raccourcis déjà pris par DrYAE,
// palette Ctrl+K, mise en page retenue, organiser / fusionner (signets), effacer pour de bon, nettoyer, propriétés,
// droits, en-tête / numéros, exporter le texte, commentaires, accessibilité, comparer, mesurer, OCR « document »,
// PDF protégé, sauvegarde automatique et fermeture d'un PDF annoté.
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); const OUT = '/tmp/claude-0/v174pdf2'; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (n, v, x) => { if (!v) fails++; console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : ''); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const P = require('@cantoo/pdf-lib');
const { PDFDocument, StandardFonts, rgb, PDFName, PDFString } = P;

async function makePdf(file, o = {}) {
  const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.Helvetica), fb = await d.embedFont(StandardFonts.HelveticaBold);
  if (o.title) { d.setTitle(o.title); d.setAuthor('Auteur secret'); }
  const paras = o.paras || [
    ['Chapitre un. La tension electrique se mesure en volts.', 'Le courant se mesure en amperes. Numero secret 4417 ici.'],
    ['Chapitre deux. Un condensateur garde une charge electrique.', 'Sa capacite se mesure en farads.'],
    ['Chapitre trois. Une bobine s oppose aux variations du courant.', 'Son inductance se mesure en henrys.'],
  ];
  for (const [k, L] of paras.entries()) {
    const p = d.addPage([595, 842]); let y = 760;
    p.drawText('Titre ' + (k + 1), { x: 90, y: 790, size: 24, font: fb });
    for (const line of L) { p.drawText(line, { x: 90, y, size: 14, font: f, color: rgb(0, 0, 0) }); y -= 22; }
    if (o.image && k === 0) {
      // image rouge 40×40 (PNG fait à la main : rouge plein)
      const png = require('zlib'); const W = 40, H = 40, raw = Buffer.alloc((W * 3 + 1) * H); for (let r = 0; r < H; r++) { raw[r * (W * 3 + 1)] = 0; for (let c = 0; c < W; c++) { const i = r * (W * 3 + 1) + 1 + c * 3; raw[i] = 230; raw[i + 1] = 20; raw[i + 2] = 20; } }
      const chunk = (t, b) => { const l = Buffer.alloc(4); l.writeUInt32BE(b.length); const tb = Buffer.from(t); const crc = Buffer.alloc(4); crc.writeUInt32BE(require('zlib').crc32 ? require('zlib').crc32(Buffer.concat([tb, b])) : 0); return Buffer.concat([l, tb, b, crc]); };
      const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
      const pngb = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', png.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
      const em = await d.embedPng(pngb); p.drawImage(em, { x: 300, y: 300, width: 200, height: 200 });
    }
  }
  if (o.annot) {
    const p = d.getPage(0);
    const a = d.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [100, 600, 120, 620], Contents: PDFString.of('Note de test DrYAE'), Name: 'Comment' });
    p.node.addAnnot(d.context.register(a));
  }
  if (o.form) { const tf = d.getForm().createTextField('nom'); tf.addToPage(d.getPage(0), { x: 90, y: 500, width: 200, height: 24 }); }
  if (o.encrypt) d.encrypt(o.encrypt);
  fs.writeFileSync(file, await d.save());
}
const ask = (pv, op, arg) => pv.evaluate(([op, arg]) => new Promise(res => {
  const id = 900000 + Math.floor(Math.random() * 1e5);
  const f = ev => { const d = ev.data; if (d && d.dryaePdfRes === id) { removeEventListener('message', f); res(d); } };
  addEventListener('message', f); window.postMessage({ dryaePdfReq: id, op, arg }, '*');
}), [op, arg]);
const errOf = r => String(r.err || '');
const isEnc = async f => (await PDFDocument.load(fs.readFileSync(f), { ignoreEncryption: true, updateMetadata: false })).isEncrypted;
// texte d'une page d'un fichier, lu par le pdf.js du lecteur
const textOf = (pv, f, n) => pv.evaluate(async ([u, n]) => { const d = await pdfjsLib.getDocument({ url: 'dryae://pdf/_get?u=' + encodeURIComponent(u), isEvalSupported: false }).promise; const t = (await (await d.getPage(n)).getTextContent()).items.map(x => x.str).join(' '); d.loadingTask?.destroy?.(); return t; }, ['file://' + f, n]);

(async () => {
  const A = OUT + '/cours.pdf', B2 = OUT + '/cours-v2.pdf', IMG = OUT + '/image.pdf', ENC = OUT + '/restreint.pdf', PROT = OUT + '/protege.pdf', ANN = OUT + '/annote.pdf', FORM = OUT + '/formulaire.pdf';
  await makePdf(A, { title: 'Cours DrYAE' });
  await makePdf(B2, { paras: [['Chapitre un. La tension electrique se mesure en kilovolts.', 'Le courant se mesure en amperes. Numero secret 4417 ici.'], ['Chapitre deux. Un condensateur garde une charge electrique.', 'Sa capacite se mesure en farads.'], ['Chapitre trois. Une bobine s oppose aux variations du courant.', 'Son inductance se mesure en henrys.']] });
  await makePdf(IMG, { image: true });
  await makePdf(ENC, { encrypt: { userPassword: '', ownerPassword: 'proprio123', permissions: { copying: false, modifying: false } } });
  await makePdf(PROT, { encrypt: { userPassword: 'ouvre1234', ownerPassword: 'proprio999' } });
  await makePdf(ANN, { annot: true });
  await makePdf(FORM, { form: true });
  const HOME = '/tmp/claude-0/uihome-v174pdf2'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config', DRYAE_NO_BUGASK: '1', DRYAE_SCAN_TR: 'settings' } });
  await app.firstWindow(); await wait(2500);
  // fenêtres « Enregistrer » / « Ouvrir » : réponses automatiques (global.__open = prochaine réponse)
  await app.evaluate(({ dialog }, out) => {
    dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: out + '/' + String((o || _w).defaultPath).split(/[\\/]/).pop() });
    dialog.showOpenDialog = async () => { const r = global.__open || [out]; return { canceled: false, filePaths: r }; };
  }, OUT);
  const setOpen = list => app.evaluate((_e, l) => { global.__open = l; }, list);
  let b; for (let i = 0; i < 40 && !b; i++) { b = app.windows().find(x => x.url().includes('browser.html')); await wait(250); }
  const win = re => app.windows().filter(x => x.url().startsWith('dryae://pdf/') && re.test(decodeURIComponent(decodeURIComponent(x.url())))).pop();
  const waitWin = async re => { for (let i = 0; i < 80; i++) { const w = win(re); if (w) return w; await wait(250); } return null; };
  const open = async (file, re) => {
    await b.evaluate(u => { const t = newTab(u); }, 'file://' + file).catch(async () => b.evaluate(u => navigate(cur, u), 'file://' + file));
    const w = await waitWin(re); if (!w) return null;
    w.on('pageerror', e => console.log('[pdferr]', e.message));
    await w.waitForFunction(() => window.PDFViewerApplication?.pagesCount > 0 && window.dryaePdf, null, { timeout: 20000 }).catch(() => {});
    await w.waitForFunction(() => document.querySelector('.textLayer span') || document.querySelector('#passwordDialog[open]'), null, { timeout: 8000 }).catch(() => {});
    return w;
  };
  const readPdf = async f => PDFDocument.load(fs.readFileSync(f), { ignoreEncryption: true, updateMetadata: false });

  // 1) couleurs « Sombre » : le fond et le texte changent, l'image garde sa couleur (comme Word)
  let pv = await open(IMG, /image\.pdf/);
  await pv.evaluate(() => { localStorage.setItem('dryae.pdf', JSON.stringify({ colors: 'dark' })); location.reload(); });
  await wait(1500); pv = await waitWin(/image\.pdf/); await pv.waitForFunction(() => document.querySelector('.canvasWrapper canvas') && window.PDFViewerApplication?.pdfViewer?.getPageView(0)?.renderingState === 3, null, { timeout: 20000 }).catch(() => {});
  await wait(800);
  const px = await pv.evaluate(() => {
    const c = document.querySelector('.page[data-page-number="1"] canvas'), g = c.getContext('2d');
    const at = (fx, fy) => [...g.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data].slice(0, 3);
    // image : x 300..500 / 595, y (842-500)..(842-300) / 842 depuis le haut
    return { img: at(400 / 595, (842 - 400) / 842), bg: at(0.05, 0.5) };
  });
  ok('couleurs Sombre : le fond devient foncé', px.bg[0] < 60 && px.bg[1] < 60, px);
  ok('couleurs Sombre : l\'image garde sa couleur (rouge)', px.img[0] > 180 && px.img[1] < 80 && px.img[2] < 80, px);
  await pv.evaluate(() => { localStorage.removeItem('dryae.pdf'); });

  // 2) raccourcis : ceux de DrYAE sont refusés
  pv = await open(A, /cours\.pdf/);
  const tk = await pv.evaluate(() => ['Ctrl+Maj+L', 'Alt+E', 'Ctrl+K', 'Alt+R', 'Alt+X', 'Ctrl+Alt+J'].map(k => [k, window.dryaePdf.takenBy(k)]));
  ok('raccourcis déjà pris par DrYAE repérés (Ctrl+Maj+L = lumières)', tk[0][1] && tk[1][1] && tk[2][1] && !tk[3][1] && !tk[4][1] && !tk[5][1], tk);
  ok('modifier un texte : Alt+X par défaut (Alt+E est pris par DrYAE)', await pv.evaluate(() => window.dryaePdf.keyFor('edit')) === 'Alt+X');

  // 3) palette Ctrl+K
  await pv.click('#viewerContainer', { position: { x: 30, y: 300 } }).catch(() => {});
  await pv.keyboard.press('Control+k'); await wait(400);
  let pal = await pv.evaluate(() => !!document.querySelector('.dy-pal'));
  ok('Ctrl+K ouvre la palette des outils', pal);
  if (pal) { await pv.keyboard.type('fusion'); await wait(200); const first = await pv.evaluate(() => document.querySelector('.dy-pal .it span')?.textContent); ok('palette : chercher « fusion »', /Fusionner/.test(first || ''), first); await pv.keyboard.press('Escape'); }

  // 4) mise en page retenue
  await pv.evaluate(() => window.dryaePdf.setLayout('two', true)); await wait(300);
  ok('mise en page « Deux pages »', await pv.evaluate(() => PDFViewerApplication.pdfViewer.spreadMode) === 1);
  await pv.evaluate(() => location.reload()); await wait(1500); pv = await waitWin(/cours\.pdf/); await pv.waitForFunction(() => window.PDFViewerApplication?.pagesCount > 0, null, { timeout: 15000 }).catch(() => {}); await wait(800);
  ok('mise en page retenue après rechargement', await pv.evaluate(() => PDFViewerApplication.pdfViewer.spreadMode) === 1);
  await pv.evaluate(() => window.dryaePdf.setLayout('cont', true));

  // 5) organiser : page blanche, extraire, diviser
  let r = await ask(pv, 'pages', { op: 'blank', after: 1, count: 2 });
  ok('insérer 2 pages blanches', r.ok && (await readPdf(r.val.file)).getPageCount() === 5, r.val || r.err);
  r = await ask(pv, 'pages', { op: 'extract', pages: '1, 3' });
  ok('extraire les pages 1 et 3', r.ok && (await readPdf(r.val.file)).getPageCount() === 2, r.val || r.err);
  fs.mkdirSync(OUT + '/parts', { recursive: true }); await setOpen([OUT + '/parts']);
  r = await ask(pv, 'pages', { op: 'split', every: 1 });
  ok('diviser toutes les pages', r.ok && r.val.parts === 3 && fs.readdirSync(OUT + '/parts').length === 3, r.val || r.err);
  await setOpen([B2]);
  r = await ask(pv, 'pages', { op: 'insert', after: 3 });
  ok('insérer les pages d\'un autre PDF', r.ok && (await readPdf(r.val.file)).getPageCount() === 6, r.val || r.err);

  // 6) fusion avec signets, recherche dans le sommaire
  await setOpen([B2]);
  r = await ask(pv, 'merge', {});
  ok('fusionner : 2 fichiers, 6 pages', r.ok && r.val.files === 2 && r.val.pages === 6, r.val || r.err);
  if (r.ok) {
    const mw = await waitWin(/fusionn/); await mw?.waitForFunction(() => document.querySelectorAll('#outlinesView .treeItem').length >= 2, null, { timeout: 10000 }).catch(() => {});
    const tree = mw ? await mw.evaluate(() => [...document.querySelectorAll('#outlinesView .treeItem > a')].map(a => a.textContent)) : [];
    ok('fusion : un signet par fichier', tree.length === 2 && /Cours DrYAE/.test(tree[0]) && /cours-v2/.test(tree[1]), tree);
    if (mw) {
      await mw.evaluate(() => { PDFViewerApplication.viewsManager?.switchView?.(2, true); PDFViewerApplication.pdfSidebar?.switchView?.(2, true); }); await wait(500);
      const sr = await mw.evaluate(() => { const i = document.querySelector('.dy-osearch input'); if (!i) return null; i.value = 'v2'; i.dispatchEvent(new Event('input')); return [...document.querySelectorAll('#outlinesView .treeItem')].map(x => x.style.display !== 'none'); });
      ok('sommaire : recherche (garde « cours-v2 »)', sr && sr.filter(Boolean).length === 1 && sr[1], sr);
    }
  }

  // 7) effacer pour de bon : « Numero secret 4417 » sur la page 1
  r = await pv.evaluate(() => window.dryaePdf.redactRun([{ n: 1, x0: 0.14, x1: 0.95, y0: (842 - 760 + 6) / 842, y1: (842 - 738 + 6) / 842 }]));
  ok('caviardage enregistré et vérifié', r && r.file && r.verified, r);
  if (r?.file) {
    const rw = await waitWin(/caviard/); await rw?.waitForFunction(() => document.querySelector('.textLayer span'), null, { timeout: 15000 }).catch(() => {});
    const t = rw ? await rw.evaluate(async () => { const p = await PDFViewerApplication.pdfDocument.getPage(1); return (await p.getTextContent()).items.map(x => x.str).join(' '); }) : '';
    ok('caviardage : le texte effacé a disparu, le reste est cherchable', !/4417/.test(t) && /Chapitre un/.test(t), t.slice(0, 160));
  }

  // 11) accessibilité
  r = await ask(pv, 'a11y', { scannedPages: 0 });
  const a11 = r.ok ? Object.fromEntries(r.val.map(x => [x.id, x.status])) : {};
  ok('accessibilité : titre présent, langue manquante, pas de structure', a11.title && a11.lang === 'fail' && a11.tagged === 'fail' && a11.text === 'ok', a11);

  // 8) nettoyer, propriétés
  r = await ask(pv, 'clean', { comments: true });
  const cl = r.ok ? await readPdf(r.val.file) : null;
  ok('nettoyer : auteur et titre enlevés', cl && !cl.getAuthor() && !cl.getTitle(), r.val || r.err);
  r = await ask(pv, 'props', { title: 'Mon cours', author: 'Moi', subject: 'Électricité', keywords: 'volts, ampères', lang: 'fr-FR' });
  const pr = r.ok ? await readPdf(r.val.file) : null;
  ok('propriétés : titre, auteur, langue', pr && pr.getTitle() === 'Mon cours' && pr.getAuthor() === 'Moi' && String(pr.catalog.get(PDFName.of('Lang'))).includes('fr-FR'), r.val || r.err);

  // 9) en-tête, pied de page, numéros, filigrane
  r = await ask(pv, 'stamp', { header: 'Rapport {date}', footer: 'UPB L2', numbers: 'long', numAlign: 'right', watermark: 'BROUILLON' });
  if (r.ok) {
    const t = await textOf(pv, r.val.file, 2);
    ok('en-tête, pied, « Page 2 sur 3 », filigrane', /Rapport/.test(t) && /UPB L2/.test(t) && /Page 2 sur 3/.test(t) && /BROUILLON/.test(t), t.slice(0, 200));
  } else ok('en-tête / numéros', false, r.err);

  // 10) exporter le texte en Word (titres) et en texte simple
  const blocks = await pv.evaluate(async () => { const { lines } = await window.dryaePdf.pageLines(1); return window.dryaePdf.paraBlocks(lines); });
  r = await ask(pv, 'exportText', { fmt: 'docx', blocks: blocks.map((x, i) => ({ t: x.t, h: i === 0 ? 1 : 0 })) });
  let xml = ''; try { const z = require('fflate').unzipSync(fs.readFileSync(r.val.file)); xml = Buffer.from(z['word/document.xml']).toString(); } catch {}
  ok('exporter en Word : titre + paragraphes', /Heading1/.test(xml) && /Titre 1/.test(xml) && /tension electrique/.test(xml), (r.val || r.err));
  r = await ask(pv, 'exportText', { fmt: 'txt', blocks: [{ t: 'Bonjour' }, { pb: true }, { t: 'Page 2' }] });
  ok('exporter en texte simple', r.ok && /Bonjour/.test(fs.readFileSync(r.val.file, 'utf8')), r.val || r.err);

  // 12) comparer avec l'ancienne version (« volts » → « kilovolts »)
  const pv2 = await open(B2, /cours-v2\.pdf/);
  await setOpen([A]);
  await pv2.evaluate(() => window.dryaePdf.compare()); await pv2.waitForSelector('.dy-cmp-panel', { timeout: 20000 }).catch(() => {});
  const cmp = await pv2.evaluate(() => ({ list: [...document.querySelectorAll('.dy-cmp-panel .it span')].map(x => x.textContent), ins: document.querySelectorAll('.dy-ov .dy-ins').length, del: document.querySelectorAll('.dy-ov .dy-del').length }));
  ok('comparer : « kilovolts » ajouté, « volts » supprimé, surlignés', cmp.list.some(t => /＋ kilovolts/.test(t)) && cmp.list.some(t => /－ volts/.test(t)) && cmp.ins >= 1 && cmp.del >= 1, cmp);
  await pv2.screenshot({ path: OUT + '/comparer.png' });
  const dd = await pv2.evaluate(() => window.dryaePdf.diff(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd', 'e']));
  ok('différences mot par mot (Myers)', JSON.stringify(dd) === JSON.stringify([['-', 1], ['+', 1], ['+', 4]]), dd);

  // 13) mesurer : taille réelle du papier
  ok('mesurer : 25,4 mm sur le papier', await pv2.evaluate(() => window.dryaePdf.measureFmt(25.4)) === '25.4 mm');

  // 14) commentaires : exporter puis importer
  const pa = await open(ANN, /annote\.pdf/);
  r = await ask(pa, 'commentsExport', {});
  ok('exporter les commentaires', r.ok && r.val.count === 1 && fs.existsSync(r.val.file), r.val || r.err);
  if (r.ok) {
    await setOpen([r.val.file]);
    r = await ask(pv, 'commentsImport', {});
    let note = false; if (r.ok) { const d = await readPdf(r.val.file); const an = d.getPage(0).node.Annots(); note = !!an && an.size() >= 1 && String(d.context.lookup(an.get(0)).get(PDFName.of('Contents'))).includes('Note de test'); }
    ok('importer les commentaires sur un autre PDF', r.ok && r.val.count === 1 && note, r.val || r.err);
  }

  // 15) droits : PDF restreint ; lever avec le mot de passe du propriétaire seulement
  const pe = await open(ENC, /restreint\.pdf/);
  const perms = await pe.evaluate(async () => { const x = await PDFViewerApplication.pdfDocument.getPermissions(); return x ? [...x] : null; });
  ok('droits : copie interdite repérée', Array.isArray(perms) && !perms.includes(16), perms);
  r = await ask(pe, 'unlock', { owner: 'mauvais' });
  ok('lever les restrictions : mauvais mot de passe refusé', !r.ok, errOf(r));
  r = await ask(pe, 'unlock', { owner: 'proprio123' });
  ok('lever les restrictions avec le mot de passe du propriétaire', r.ok && !(await isEnc(r.val.file)), r.val || r.err);
  r = await ask(pe, 'stamp', { footer: 'pied' });
  ok('PDF restreint : un outil marche et le PDF reste protégé (mêmes droits)', r.ok && (await isEnc(r.val.file)) && !(await PDFDocument.load(fs.readFileSync(r.val.file), { password: '' }).then(() => false, () => true)), r.val || r.err);

  // 16) PDF protégé par mot de passe : l'outil le demande ; le résultat reste protégé
  const pp = await open(PROT, /protege\.pdf/);
  if (pp) {
    await pp.waitForSelector('#password', { timeout: 8000 }).catch(() => {});
    await pp.fill('#password', 'ouvre1234').catch(() => {}); await pp.click('#passwordSubmit').catch(() => {});
    await pp.waitForFunction(() => window.PDFViewerApplication?.pagesCount > 0, null, { timeout: 10000 }).catch(() => {});
    r = await ask(pp, 'stamp', { footer: 'pied' });
    ok('PDF protégé : mot de passe demandé', !r.ok && /PASSWORD/.test(errOf(r)), errOf(r));
    r = await ask(pp, 'stamp', { footer: 'pied', password: 'ouvre1234' });
    ok('PDF protégé : avec le mot de passe, enregistré et toujours protégé', r.ok && (await isEnc(r.val.file)) && await PDFDocument.load(fs.readFileSync(r.val.file), {}).then(() => false, () => true) && await PDFDocument.load(fs.readFileSync(r.val.file), { password: 'ouvre1234' }).then(() => true, () => false), r.val || r.err);
    r = await ask(pp, 'pages', { op: 'extract', pages: '1', password: 'ouvre1234' });
    ok('PDF protégé : pages extraites protégées aussi', r.ok && (await isEnc(r.val.file)), r.val || r.err);
    r = await ask(pp, 'unlock', { owner: 'ouvre1234', password: 'ouvre1234' });
    ok('le mot de passe d\'ouverture ne lève pas les restrictions', !r.ok, errOf(r));
  }

  // 17) lecture du texte en mode « document » (OCR), image nettoyée et redressée
  const oc = await pv.evaluate(async () => {
    const A = PDFViewerApplication; const pages = await window.dryaePdf.ocrDoc(A.pdfDocument, [1], { clean: true, deskew: true }, document.createElement('div'), 'test');
    return pages[0].groups.map(g => [g.text, +g.score.toFixed(2)]);
  });
  ok('OCR document : lignes lues à leur place, avec leur note', oc.some(g => /tension electrique se mesure en volts/i.test(g[0])) && oc.every(g => g[1] > 0), oc.slice(0, 4));

  // 18) sauvegarde automatique, fermeture d'un PDF annoté (champ de formulaire rempli)
  const pf = await open(FORM, /formulaire\.pdf/);
  await pf.waitForSelector('.annotationLayer input', { timeout: 10000 }).catch(() => {});
  await pf.click('.annotationLayer input').catch(() => {}); await pf.keyboard.type('Jean'); await pf.keyboard.press('Tab'); await wait(300);
  ok('champ rempli : PDF modifié', await pf.evaluate(() => !!PDFViewerApplication._annotationStorageModified));
  await pf.evaluate(() => window.dryaePdf.autosaveTick(true)); await wait(1000);
  r = await ask(pf, 'autosaveCheck');
  ok('sauvegarde automatique des annotations', r.ok && r.val && r.val.time > 0, r.val);
  await b.evaluate(() => { const t = tabs.find(x => /formulaire\.pdf/.test(decodeURIComponent(x.url))); select(t); closeTab(t); });
  await wait(1500);
  const asked = await b.evaluate(() => document.querySelector('#askDlg')?.classList.contains('on') && document.querySelector('#askH').textContent);
  ok('fermer un PDF annoté : DrYAE demande avant', /Annotations non enregistrées/.test(asked || ''), asked);
  if (asked) { await b.evaluate(() => document.querySelector('#askF [data-v=""]').click()); await wait(300); }
  ok('« Ne pas fermer » garde l\'onglet', await b.evaluate(() => tabs.some(x => /formulaire\.pdf/.test(decodeURIComponent(x.url)))));
  ok('historique des actions disponible', await pf.evaluate(() => !!globalThis.DRYAE_CMDS?.dyHistory));
  // « Fermer quand même », puis rouvert : DrYAE propose de récupérer
  await b.evaluate(() => { const t = tabs.find(x => /formulaire\.pdf/.test(decodeURIComponent(x.url))); closeTab(t); });
  await b.waitForFunction(() => document.querySelector('#askDlg')?.classList.contains('on'), null, { timeout: 8000 }).catch(() => {}); await b.evaluate(() => document.querySelector('#askF [data-v="close"]')?.click()); await wait(4000);
  ok('« Fermer quand même » ferme l\'onglet', !(await b.evaluate(() => tabs.some(x => /formulaire\.pdf/.test(decodeURIComponent(x.url))))));
  const pf2 = await open(FORM, /formulaire\.pdf/); await pf2?.waitForSelector('.dy-dlg', { timeout: 8000 }).catch(() => {});
  const offer = pf2 ? await pf2.evaluate(() => document.querySelector('.dy-dlg h3')?.textContent) : '';
  ok('à la réouverture : proposition de récupérer les annotations', /Annotations non enregistrées/.test(offer || ''), offer);
  if (pf2 && offer) { await pf2.evaluate(() => [...document.querySelectorAll('.dy-dlg button')].find(x => /supprimer/i.test(x.textContent))?.click()); await wait(600); }
  r = pf2 ? await ask(pf2, 'autosaveCheck') : { ok: false };
  ok('« Non, les supprimer » efface la sauvegarde', r.ok && !r.val, r.val);

  console.log(fails ? `${fails} ÉCHEC(S)` : 'TOUT OK');
  await Promise.race([app.close(), wait(5000)]); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
