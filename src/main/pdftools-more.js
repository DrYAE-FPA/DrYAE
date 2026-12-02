// 1.7.4 (propositions n° 12) : outils de plus pour le lecteur PDF — organiser les pages, fusionner avec un sommaire,
// effacer pour de bon (caviardage), nettoyer, propriétés, droits, en-tête / pied de page / filigrane / numéros,
// exporter le texte (Word, texte), commentaires (exporter / importer), vérifier l'accessibilité, sauvegarde automatique.
// Tout se fait sur le PC. Appels acceptés seulement depuis le lecteur PDF (dryae://pdf/…).
const { ipcMain, dialog, app } = require('electron');
const fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto'), { pathToFileURL, fileURLToPath } = require('url');

module.exports = function more(ctx, H) {
  const { pl, load, reprotect, save, writeSafe, openFile, baseName, embedFont, clean, fromViewer, origOf, T, dirOf } = H;
  const guard = e => { if (!fromViewer(e)) throw new Error('refusé'); };
  const from = e => e.sender.hostWebContents || e.sender;
  const name = (e, tag) => baseName(e.sender.getURL()) + (tag ? ' (' + T(tag) + ')' : '');
  const pdfjsDoc = async bytes => (await H.pdfjsLib()).getDocument({ data: new Uint8Array(bytes).slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
  const closeDoc = d => { try { (d.loadingTask || d).destroy?.(); } catch {} };
  // « 1-3, 7, 10-12 » → [0, 1, 2, 6, 9, 10, 11] (pages comptées à partir de 1)
  const range = (txt, max) => {
    const out = new Set();
    for (const part of String(txt || '').split(/[,;]/)) {
      const m = part.trim().match(/^(\d+)\s*(?:-|à|–)\s*(\d+)?$|^(\d+)$/); if (!m) continue;
      const a = +(m[1] || m[3]), b = m[3] ? a : +(m[2] || max);
      for (let i = Math.max(1, Math.min(a, b)); i <= Math.min(max, Math.max(a, b)); i++) out.add(i - 1);
    }
    return [...out].sort((x, y) => x - y);
  };

  // ---------- organiser : page blanche, pages d'un autre PDF, extraire, diviser ----------
  ipcMain.handle('pdf:pages', async (e, o = {}) => {
    guard(e);
    const { PDFDocument } = pl();
    const { doc, sec } = await load(e.sender.getURL(), e.sender.session, o.password);
    const N = doc.getPageCount(), after = Math.max(0, Math.min(N, +o.after || 0));
    if (o.op === 'blank') {
      const ref = doc.getPage(Math.max(0, Math.min(N - 1, after - 1))).getSize();
      for (let i = 0; i < Math.max(1, Math.min(50, +o.count || 1)); i++) doc.insertPage(after + i, [ref.width, ref.height]);
      const f = await save(await doc.save(), name(e, 'modifié'), T('Enregistrer le PDF'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e)); return { file: f };
    }
    if (o.op === 'insert') {
      const r = await dialog.showOpenDialog(ctx.win(), { title: T('Choisir le PDF à insérer'), properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      if (r.canceled || !r.filePaths?.[0]) return null;
      const src = await PDFDocument.load(await fsp.readFile(r.filePaths[0]), { ignoreEncryption: false });
      const pages = await doc.copyPages(src, src.getPageIndices());
      pages.forEach((p, i) => doc.insertPage(after + i, p));
      const f = await save(await doc.save(), name(e, 'modifié'), T('Enregistrer le PDF'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e)); return { file: f, added: pages.length };
    }
    if (o.op === 'extract') {
      const idx = range(o.pages, N); if (!idx.length) throw new Error(T('Aucune page choisie'));
      const out = await PDFDocument.create(); (await out.copyPages(doc, idx)).forEach(p => out.addPage(p));
      reprotect(out, sec);
      const f = await save(await out.save(), name(e) + ' - ' + T('pages') + ' ' + String(o.pages).replace(/[^\d,\-]/g, ''), T('Enregistrer les pages extraites'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e)); return { file: f, pages: idx.length };
    }
    if (o.op === 'split') {
      const every = Math.max(1, +o.every || 1);
      const cuts = o.at ? range(o.at, N).map(i => i + 1) : []; // « couper après les pages 3, 7 »
      const parts = [];
      if (cuts.length) { let a = 0; for (const c of [...cuts, N]) { if (c > a) parts.push([a, c]); a = c; } }
      else for (let a = 0; a < N; a += every) parts.push([a, Math.min(N, a + every)]);
      if (parts.length < 2) throw new Error(T('Il n\'y aurait qu\'une seule partie'));
      const r = await dialog.showOpenDialog(ctx.win(), { title: T('Choisir où enregistrer les parties'), defaultPath: dirOf(e.sender.getURL()) || app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths?.[0]) return null;
      const w = String(parts.length).length;
      for (let k = 0; k < parts.length; k++) {
        const out = await PDFDocument.create(); const [a, b] = parts[k];
        (await out.copyPages(doc, Array.from({ length: b - a }, (_, i) => a + i))).forEach(p => out.addPage(p));
        reprotect(out, sec);
        await writeSafe(path.join(r.filePaths[0], `${name(e)} (${T('partie')} ${String(k + 1).padStart(w, '0')}).pdf`), await out.save());
      }
      return { file: r.filePaths[0], parts: parts.length, dir: true };
    }
    throw new Error('?');
  });

  // ---------- fusionner, avec un signet par fichier et ses propres signets dessous ----------
  async function outlineOf(bytes) {
    try {
      const d = await pdfjsDoc(bytes), ol = await d.getOutline(); if (!ol) { closeDoc(d); return []; }
      const walk = async items => {
        const out = [];
        for (const it of items.slice(0, 500)) {
          let dest = it.dest, page = null;
          try { if (typeof dest === 'string') dest = await d.getDestination(dest); if (Array.isArray(dest) && dest[0]) page = typeof dest[0] === 'object' ? await d.getPageIndex(dest[0]) : +dest[0]; } catch {}
          out.push({ title: String(it.title || '').slice(0, 300), page, items: it.items?.length ? await walk(it.items) : [] });
        }
        return out;
      };
      const r = await walk(ol); closeDoc(d); return r;
    } catch { return []; }
  }
  // signets du PDF : arbre { title, page (index), items } écrit dans le catalogue
  function writeOutline(doc, tree) {
    const { PDFName, PDFString, PDFHexString, PDFNumber, PDFNull } = pl();
    const ctxp = doc.context, pages = doc.getPages();
    const root = ctxp.obj({ Type: 'Outlines' }), rootRef = ctxp.register(root);
    const build = (items, parentRef) => {
      const refs = items.map(() => ctxp.nextRef());
      let count = 0;
      items.forEach((it, i) => {
        const p = pages[Math.max(0, Math.min(pages.length - 1, it.page | 0))];
        const d = ctxp.obj({});
        d.set(PDFName.of('Title'), /^[\x20-\x7e]*$/.test(it.title) ? PDFString.of(it.title) : PDFHexString.fromText(it.title));
        d.set(PDFName.of('Parent'), parentRef);
        if (i > 0) d.set(PDFName.of('Prev'), refs[i - 1]);
        if (i < items.length - 1) d.set(PDFName.of('Next'), refs[i + 1]);
        d.set(PDFName.of('Dest'), ctxp.obj([p.ref, PDFName.of('XYZ'), PDFNull, PDFNull, PDFNull]));
        if (it.items?.length) { const sub = build(it.items, refs[i]); d.set(PDFName.of('First'), sub.first); d.set(PDFName.of('Last'), sub.last); d.set(PDFName.of('Count'), PDFNumber.of(-sub.count)); }
        ctxp.assign(refs[i], d); count++;
      });
      return { first: refs[0], last: refs[refs.length - 1], count };
    };
    if (!tree.length) return;
    const top = build(tree, rootRef);
    root.set(PDFName.of('First'), top.first); root.set(PDFName.of('Last'), top.last); root.set(PDFName.of('Count'), PDFNumber.of(top.count));
    doc.catalog.set(PDFName.of('Outlines'), rootRef);
  }
  ipcMain.handle('pdf:merge', async (e, o = {}) => {
    guard(e);
    const { PDFDocument } = pl();
    const r = await dialog.showOpenDialog(ctx.win(), { title: T('Choisir les PDF à ajouter à la suite'), properties: ['openFile', 'multiSelections'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePaths?.length) return null;
    const first = await load(e.sender.getURL(), e.sender.session, o.password);
    const list = [{ title: first.doc.getTitle() || baseName(e.sender.getURL()), doc: first.doc, bytes: first.bytes }];
    for (const f of r.filePaths) { const b = await fsp.readFile(f); list.push({ title: path.basename(f).replace(/\.pdf$/i, ''), doc: await PDFDocument.load(b), bytes: b }); }
    const out = await PDFDocument.create(), tree = [];
    for (const it of list) {
      const at = out.getPageCount();
      (await out.copyPages(it.doc, it.doc.getPageIndices())).forEach(p => out.addPage(p));
      const shift = items => items.map(x => ({ title: x.title, page: x.page == null ? at : at + x.page, items: shift(x.items || []) }));
      tree.push({ title: it.title, page: at, items: shift(await outlineOf(it.bytes)) });
    }
    writeOutline(out, tree); reprotect(out, first.sec);
    const f = await save(await out.save(), name(e, 'fusionné'), T('Enregistrer le PDF fusionné'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e));
    return { file: f, files: list.length, pages: out.getPageCount() };
  });

  // ---------- effacer pour de bon : la page devient une image (zones en noir) + le reste du texte, invisible ----------
  ipcMain.handle('pdf:redact', async (e, o = {}) => {
    guard(e);
    const { PDFDocument } = pl();
    const { doc } = await load(e.sender.getURL(), e.sender.session, o.password);
    const F = await embedFont(doc); const removed = [];
    for (const pg of (o.pages || []).slice().sort((a, b) => b.n - a.n)) {
      const i = pg.n - 1; if (i < 0 || i >= doc.getPageCount()) continue;
      const b = Buffer.from(pg.img); const img = b[0] === 0xff && b[1] === 0xd8 ? await doc.embedJpg(b) : await doc.embedPng(b);
      const W = pg.w, Hh = pg.h;
      doc.removePage(i); const p = doc.insertPage(i, [W, Hh]);
      p.drawImage(img, { x: 0, y: 0, width: W, height: Hh });
      for (const it of pg.items || []) {
        const s = clean(it.s, F).trim(); if (!s) continue;
        let size = Math.max(3, it.h); try { const tw = F.font.widthOfTextAtSize(s, size); if (tw > 0 && it.w > 0) size = Math.max(2, Math.min(size * 1.5, size * it.w / tw)); } catch {}
        p.drawText(s, { x: it.x, y: Hh - it.y, size, font: F.font, opacity: 0 });
      }
      for (const s of pg.removed || []) removed.push({ n: pg.n, s });
    }
    const bytes = await doc.save();
    // vérification : le texte des pages redessinées est relu ; aucun mot effacé ne doit y rester
    let verified = true, left = [];
    try {
      const d = await pdfjsDoc(bytes);
      const fold = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ');
      const text = {};
      for (const n of new Set(removed.map(x => x.n))) { const tc = await (await d.getPage(n)).getTextContent(); text[n] = fold(tc.items.map(x => x.str).join(' ')); }
      for (const r of removed) { const w = fold(r.s).trim(); if (w.length >= 4 && text[r.n].includes(w)) { verified = false; left.push(r.s); } }
      closeDoc(d);
    } catch (err) { verified = false; left.push('? ' + (err && err.message || err)); }
    if (!verified) throw new Error(T('Vérification : du texte effacé est encore lisible. Rien n\'a été enregistré.') + (left.length ? ' (' + left.slice(0, 3).join(', ') + ')' : ''));
    const f = await save(bytes, name(e, 'caviardé'), T('Enregistrer le PDF caviardé'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e));
    return { file: f, verified, pages: (o.pages || []).length };
  });

  // ---------- nettoyer : informations cachées enlevées ----------
  ipcMain.handle('pdf:clean', async (e, o = {}) => {
    guard(e);
    const { PDFName, PDFDict, PDFArray } = pl();
    const { doc } = await load(e.sender.getURL(), e.sender.session, o.password);
    const done = [], cat = doc.catalog, N = k => PDFName.of(k);
    const drop = (d, k, label) => { if (d && d.has && d.has(N(k))) { d.delete(N(k)); if (label && !done.includes(label)) done.push(label); } };
    drop(cat, 'Metadata', 'métadonnées'); drop(cat, 'OpenAction', 'action à l\'ouverture'); drop(cat, 'AA', 'actions automatiques');
    const names = cat.lookupMaybe(N('Names'), PDFDict);
    if (names) { drop(names, 'JavaScript', 'JavaScript'); drop(names, 'EmbeddedFiles', 'pièces jointes'); }
    const af = cat.lookupMaybe(N('AcroForm'), PDFDict); if (af) drop(af, 'XFA', 'formulaire XFA');
    // informations du document (auteur, logiciel, dates)
    try { const info = doc.context.lookup(doc.context.trailerInfo.Info); if (info instanceof PDFDict && info.keys().length) { for (const k of info.keys()) info.delete(k); done.push('auteur, logiciel et dates'); } } catch {}
    let annDropped = 0;
    for (const p of doc.getPages()) {
      drop(p.node, 'AA', 'actions automatiques');
      const annots = p.node.lookupMaybe(N('Annots'), PDFArray); if (!annots) continue;
      for (let i = annots.size() - 1; i >= 0; i--) {
        const a = annots.lookupMaybe(i, PDFDict); if (!a) continue;
        const sub = String(a.get(N('Subtype')) || ''), act = a.lookupMaybe(N('A'), PDFDict), js = act && String(act.get(N('S')) || '') === '/JavaScript';
        const comment = !['/Link', '/Widget'].includes(sub);
        if (sub === '/FileAttachment' || js || (o.comments && comment && sub !== '/Popup') || (o.comments && sub === '/Popup')) { annots.remove(i); annDropped++; }
        else if (a.has(N('AA'))) a.delete(N('AA'));
      }
    }
    if (annDropped) done.push(o.comments ? 'commentaires et liens à script' : 'pièces jointes et liens à script');
    const bytes = await doc.save({ updateFieldAppearances: false });
    const f = await save(bytes, name(e, 'nettoyé'), T('Enregistrer le PDF nettoyé'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e));
    return { file: f, removed: done.map(T) };
  });

  // ---------- propriétés : titre, auteur, sujet, mots-clés, langue ----------
  ipcMain.handle('pdf:props', async (e, o = {}) => {
    guard(e);
    const { PDFName, PDFString, PDFBool, PDFDict } = pl();
    const { doc } = await load(e.sender.getURL(), e.sender.session, o.password);
    const v = (x, n = 500) => String(x ?? '').slice(0, n);
    doc.setTitle(v(o.title), { showInWindowTitleBar: !!o.title }); doc.setAuthor(v(o.author)); doc.setSubject(v(o.subject));
    doc.setKeywords(v(o.keywords).split(/[,;]/).map(x => x.trim()).filter(Boolean));
    if (o.lang) doc.catalog.set(PDFName.of('Lang'), PDFString.of(v(o.lang, 20)));
    if (o.title) { let vp = doc.catalog.lookupMaybe(PDFName.of('ViewerPreferences'), PDFDict); if (!vp) { vp = doc.context.obj({}); doc.catalog.set(PDFName.of('ViewerPreferences'), vp); } vp.set(PDFName.of('DisplayDocTitle'), PDFBool.True); }
    const f = await save(await doc.save(), name(e), T('Enregistrer le PDF'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e));
    return { file: f };
  });

  // ---------- droits : lever les restrictions avec le mot de passe du propriétaire (jamais sans) ----------
  ipcMain.handle('pdf:unlock', async (e, o = {}) => {
    guard(e);
    const pw = String(o.owner || ''); if (!pw) throw new Error(T('Il faut le mot de passe du propriétaire'));
    const { PDFDocument } = pl(); const opened = await load(e.sender.getURL(), e.sender.session, o.password);
    if (!opened.encrypted) throw new Error(T('Ce PDF n\'a pas de restrictions'));
    // le mot de passe doit être celui du propriétaire : celui qui sert à ouvrir le PDF (utilisateur) ne suffit pas
    if (pw === opened.pw) throw new Error(T('Ce mot de passe ouvre le PDF, mais ce n\'est pas celui du propriétaire'));
    let doc; try { doc = await PDFDocument.load(opened.bytes, { password: pw, updateMetadata: false }); } catch { throw new Error(T('Mot de passe du propriétaire incorrect')); }
    // chargé à part : enregistré sans chiffrement (l'ancien dictionnaire de chiffrement est retiré du fichier)
    try { const probe = await PDFDocument.load(opened.bytes, { ignoreEncryption: true, updateMetadata: false }); const ref = probe.context.trailerInfo.Encrypt; if (ref) doc.context.delete(ref); } catch {}
    delete doc.context.trailerInfo.Encrypt;
    const out = await doc.save();
    const f = await save(out, name(e, 'sans restrictions'), T('Enregistrer le PDF'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e));
    return { file: f };
  });
  // ---------- en-tête, pied de page, filigrane, numéros de page ----------
  ipcMain.handle('pdf:stamp', async (e, o = {}) => {
    guard(e);
    const { rgb, degrees } = pl();
    const { doc } = await load(e.sender.getURL(), e.sender.session, o.password);
    const F = await embedFont(doc), pages = doc.getPages(), N = pages.length, date = new Date().toLocaleDateString('fr-FR');
    const fill = (t, i) => clean(String(t || '').replace(/\{n\}/g, i + 1).replace(/\{N\}/g, N).replace(/\{date\}/g, date), F).slice(0, 300);
    const size = Math.max(6, Math.min(24, +o.size || 10)), grey = rgb(0.25, 0.25, 0.25);
    const from1 = Math.max(1, +o.start || 1) - 1;
    pages.forEach((p, i) => {
      if (i < from1) return;
      const { width: W, height: Hh } = p.getSize(), m = Math.max(14, Math.min(W, Hh) * 0.035);
      const put = (t, y, align) => { if (!t) return; const tw = F.font.widthOfTextAtSize(t, size); const x = align === 'left' ? m : align === 'right' ? W - m - tw : (W - tw) / 2; p.drawText(t, { x, y, size, font: F.font, color: grey }); };
      put(fill(o.header, i), Hh - m - size * 0.6, o.headerAlign || 'center');
      put(fill(o.footer, i), m, o.footerAlign || 'center');
      if (o.numbers) put(fill(o.numbers === 'long' ? T('Page {n} sur {N}').replace('{n}', '{n}') : '{n}', i), o.numPos === 'top' ? Hh - m - size * 0.6 - (o.header ? size * 1.5 : 0) : m + (o.footer ? size * 1.5 : 0), o.numAlign || 'right');
      if (o.watermark) {
        const t = fill(o.watermark, i), diag = Math.hypot(W, Hh); let ws = diag / Math.max(4, t.length) * 1.1; ws = Math.min(ws, 140);
        const tw = F.font.widthOfTextAtSize(t, ws), ang = Math.atan2(Hh, W);
        p.drawText(t, { x: W / 2 - Math.cos(ang) * tw / 2 + Math.sin(ang) * ws * 0.35, y: Hh / 2 - Math.sin(ang) * tw / 2 - Math.cos(ang) * ws * 0.35, size: ws, font: F.font, color: rgb(0.5, 0.5, 0.5), opacity: Math.max(0.05, Math.min(0.6, +o.opacity || 0.15)), rotate: degrees(ang * 180 / Math.PI) });
      }
    });
    const f = await save(await doc.save(), name(e, 'modifié'), T('Enregistrer le PDF'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e));
    return { file: f };
  });

  // ---------- exporter le texte : Word (.docx) ou texte simple (.txt) ----------
  const xmlEsc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  function docx(blocks, title, lang) {
    const { zipSync, strToU8 } = require('fflate');
    const par = b => b.pb ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : `<w:p>${b.h ? `<w:pPr><w:pStyle w:val="Heading${b.h}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${xmlEsc(b.t)}</w:t></w:r></w:p>`;
    const L = lang || 'fr-FR';
    const files = {
      '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
      '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
      'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlEsc(title)}</dc:title><dc:language>${L}</dc:language></cp:coreProperties>`,
      'word/_rels/document.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      'word/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="${L}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style></w:styles>`,
      'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${blocks.map(par).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    };
    return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 6 });
  }
  ipcMain.handle('pdf:exportText', async (e, o = {}) => {
    guard(e);
    const blocks = (o.blocks || []).slice(0, 200000).map(b => ({ t: String(b.t || '').slice(0, 20000), h: b.h === 1 || b.h === 2 ? b.h : 0, pb: !!b.pb }));
    const fmt = o.fmt === 'docx' ? 'docx' : 'txt', base = name(e);
    const data = fmt === 'docx' ? docx(blocks, base, o.lang) : Buffer.from('﻿' + blocks.map(b => b.pb ? '\f' : b.t).join('\r\n\r\n'), 'utf8');
    const r = await dialog.showSaveDialog(ctx.win(), { title: T('Enregistrer le texte'), defaultPath: path.join(dirOf(e.sender.getURL()) || app.getPath('documents'), base + '.' + fmt), filters: [fmt === 'docx' ? { name: 'Word', extensions: ['docx'] } : { name: T('Texte'), extensions: ['txt'] }] });
    if (r.canceled || !r.filePath) return null;
    await writeSafe(r.filePath, data); return { file: r.filePath };
  });

  // ---------- commentaires : exporter dans un petit fichier, importer sur un autre exemplaire ----------
  // les commentaires (pas les liens ni les champs) avec tout ce qu'ils utilisent (apparence, bulle, réponses)
  function serialize(doc, roots) {
    const P = pl(), ids = new Map(), objs = [];
    const val = (x, depth = 0) => {
      if (depth > 40 || x == null) return { t: 'z' };
      if (x instanceof P.PDFRef) {
        if (!ids.has(x.tag)) { ids.set(x.tag, objs.length); objs.push(null); const o = doc.context.lookup(x); objs[ids.get(x.tag)] = val(o, depth + 1); }
        return { t: 'r', i: ids.get(x.tag) };
      }
      if (x instanceof P.PDFDict) { const v = {}; for (const [k, y] of x.entries()) { const key = k.asString().slice(1); if (key === 'P' || key === 'Parent' && String(x.get(P.PDFName.of('Type')) || '') === '/Page') continue; v[key] = val(y, depth + 1); } return { t: 'd', v }; }
      if (x instanceof P.PDFArray) return { t: 'a', v: x.asArray().map(y => val(y, depth + 1)) };
      if (x instanceof P.PDFName) return { t: 'n', v: x.asString().slice(1) };
      if (x instanceof P.PDFHexString) return { t: 'x', v: x.asString() };
      if (x instanceof P.PDFString) return { t: 's', v: x.asString() };
      if (x instanceof P.PDFNumber) return { t: '#', v: x.asNumber() };
      if (x instanceof P.PDFBool) return { t: 'b', v: x.asBoolean() };
      if (x instanceof P.PDFRawStream || x instanceof P.PDFStream) {
        let data; try { data = Buffer.from(x.getContents ? x.getContents() : x.contents).toString('base64'); } catch { data = ''; }
        return { t: 'st', d: val(x.dict, depth + 1), data };
      }
      return { t: 'z' };
    };
    const list = roots.map(r => ({ n: r.n, a: val(r.ref) }));
    return { objs, list };
  }
  function rebuild(doc, objs, v, refs) {
    const P = pl(), c = doc.context;
    const mk = x => {
      switch (x.t) {
        case 'r': { if (!refs[x.i]) { refs[x.i] = c.nextRef(); c.assign(refs[x.i], mk(objs[x.i])); } return refs[x.i]; }
        case 'd': { const d = c.obj({}); for (const [k, y] of Object.entries(x.v)) d.set(P.PDFName.of(k), mk(y)); return d; }
        case 'a': return c.obj(x.v.map(mk));
        case 'n': return P.PDFName.of(x.v);
        case 'x': return P.PDFHexString.of(x.v);
        case 's': return P.PDFString.of(x.v);
        case '#': return P.PDFNumber.of(x.v);
        case 'b': return x.v ? P.PDFBool.True : P.PDFBool.False;
        case 'st': { const d = mk(x.d); const data = new Uint8Array(Buffer.from(x.data || '', 'base64')); d.set(P.PDFName.of('Length'), P.PDFNumber.of(data.length)); return P.PDFRawStream.of(d, data); }
        default: return P.PDFNull;
      }
    };
    return mk(v);
  }
  ipcMain.handle('pdf:commentsExport', async (e, o = {}) => {
    guard(e);
    const P = pl();
    // commentaires pas encore enregistrés : le lecteur envoie le PDF tel qu'il est à l'écran
    const doc = o.data ? await P.PDFDocument.load(Buffer.from(o.data), { ignoreEncryption: false }) : (await load(e.sender.getURL(), e.sender.session, o.password)).doc;
    const roots = [];
    doc.getPages().forEach((p, i) => {
      const annots = p.node.lookupMaybe(P.PDFName.of('Annots'), P.PDFArray); if (!annots) return;
      for (let k = 0; k < annots.size(); k++) {
        const ref = annots.get(k); if (!(ref instanceof P.PDFRef)) continue;
        const a = doc.context.lookup(ref); if (!(a instanceof P.PDFDict)) continue;
        const sub = String(a.get(P.PDFName.of('Subtype')) || '');
        if (['/Link', '/Widget', '/Popup'].includes(sub)) continue;
        roots.push({ n: i, ref });
      }
    });
    if (!roots.length) return { file: null, count: 0 };
    const data = { dryae: 'commentaires-pdf', v: 1, from: baseName(e.sender.getURL()), ...serialize(doc, roots) };
    const r = await dialog.showSaveDialog(ctx.win(), { title: T('Enregistrer les commentaires'), defaultPath: path.join(dirOf(e.sender.getURL()) || app.getPath('documents'), name(e, 'commentaires') + '.json'), filters: [{ name: T('Commentaires'), extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return null;
    await writeSafe(r.filePath, Buffer.from(JSON.stringify(data))); return { file: r.filePath, count: roots.length };
  });
  ipcMain.handle('pdf:commentsImport', async (e, o = {}) => {
    guard(e);
    const P = pl();
    const r = await dialog.showOpenDialog(ctx.win(), { title: T('Choisir le fichier de commentaires'), properties: ['openFile'], filters: [{ name: T('Commentaires'), extensions: ['json'] }] });
    if (r.canceled || !r.filePaths?.[0]) return null;
    let data; try { data = JSON.parse(await fsp.readFile(r.filePaths[0], 'utf8')); } catch { data = null; }
    if (!data || data.dryae !== 'commentaires-pdf' || !Array.isArray(data.objs) || !Array.isArray(data.list)) throw new Error(T('Ce fichier ne contient pas de commentaires de DrYAE'));
    const { doc } = await load(e.sender.getURL(), e.sender.session, o.password);
    const pages = doc.getPages(), refs = []; let n = 0;
    for (const it of data.list) {
      const p = pages[it.n]; if (!p) continue;
      const ref = rebuild(doc, data.objs, it.a, refs); if (!(ref instanceof P.PDFRef)) continue;
      const a = doc.context.lookup(ref); a.set(P.PDFName.of('P'), p.ref);
      const pop = a.lookupMaybe?.(P.PDFName.of('Popup'), P.PDFDict); if (pop) { pop.set(P.PDFName.of('P'), p.ref); const pr = a.get(P.PDFName.of('Popup')); if (pr instanceof P.PDFRef) p.node.addAnnot(pr); }
      p.node.addAnnot(ref); n++;
    }
    const f = await save(await doc.save(), name(e, 'avec commentaires'), T('Enregistrer le PDF'), dirOf(e.sender.getURL())); if (f) openFile(f, from(e));
    return { file: f, count: n };
  });

  // ---------- vérifier l'accessibilité (lecture seule ; titre et langue corrigeables dans Propriétés) ----------
  ipcMain.handle('pdf:a11y', async (e, o = {}) => {
    guard(e);
    const P = pl(); const { doc } = await load(e.sender.getURL(), e.sender.session, o.password);
    const N = k => P.PDFName.of(k), cat = doc.catalog, out = [];
    const add = (id, status, label, help, ...a) => out.push({ id, status, label: T(label), help: T(help).replace(/\{(\d+)\}/g, (_m, i) => a[i] ?? '') });
    const title = doc.getTitle() || ''; const vp = cat.lookupMaybe(N('ViewerPreferences'), P.PDFDict);
    add('title', title.trim() ? (vp && String(vp.get(N('DisplayDocTitle'))) === 'true' ? 'ok' : 'check') : 'fail', 'Titre du document', title.trim() ? 'Le titre existe. Il est mieux affiché à la place du nom du fichier (réglé par « Propriétés »).' : 'Ajoutez un titre avec « Propriétés du document ».');
    const lang = String(cat.lookupMaybe(N('Lang'), P.PDFString, P.PDFHexString)?.decodeText?.() || '');
    add('lang', lang ? 'ok' : 'fail', 'Langue du document', lang ? 'Langue : {0}' : 'Indiquez la langue (ex. fr-FR) avec « Propriétés du document » : les lecteurs d\'écran choisissent la bonne voix.', lang);
    const mi = cat.lookupMaybe(N('MarkInfo'), P.PDFDict), tagged = !!(mi && String(mi.get(N('Marked'))) === 'true' && cat.has(N('StructTreeRoot')));
    add('tagged', tagged ? 'ok' : 'fail', 'Document balisé (structure)', tagged ? 'Titres, paragraphes et images sont décrits pour les lecteurs d\'écran.' : 'Le PDF n\'a pas de structure (balises). Il faut le recréer depuis le logiciel d\'origine (Word : Enregistrer en PDF, option « Balises de structure »).');
    const scanned = +o.scannedPages || 0, total = doc.getPageCount();
    add('text', scanned ? 'fail' : 'ok', 'Texte réel (pas seulement des images)', scanned ? '{0}/{1} page(s) sans texte : utilisez « Rendre le texte cherchable ».' : 'Toutes les pages contiennent du texte.', scanned, total);
    add('outline', total <= 20 || cat.has(N('Outlines')) ? 'ok' : 'fail', 'Signets (sommaire)', total <= 20 ? 'Document court : pas obligatoire.' : cat.has(N('Outlines')) ? 'Le sommaire existe.' : 'Document long sans sommaire.');
    // images sans texte de remplacement (structure balisée)
    if (tagged) {
      let figs = 0, noAlt = 0, seen = 0;
      const walk = (x, d = 0) => {
        if (d > 60 || seen++ > 50000) return; x = x instanceof P.PDFRef ? doc.context.lookup(x) : x;
        if (x instanceof P.PDFArray) { for (const y of x.asArray()) walk(y, d + 1); return; }
        if (!(x instanceof P.PDFDict)) return;
        if (String(x.get(N('S')) || '') === '/Figure') { figs++; if (!x.has(N('Alt')) && !x.has(N('ActualText'))) noAlt++; }
        if (x.has(N('K'))) walk(x.get(N('K')), d + 1);
      };
      try { walk(cat.get(N('StructTreeRoot'))); } catch {}
      add('alt', !figs ? 'ok' : noAlt ? 'fail' : 'ok', 'Texte de remplacement des images', !figs ? 'Aucune image décrite dans la structure.' : noAlt ? '{0}/{1} image(s) sans description.' : '{1} image(s) décrite(s).', noAlt, figs);
    } else add('alt', 'check', 'Texte de remplacement des images', 'Impossible à vérifier sans structure (balises).');
    let annPages = 0, noTabs = 0, fields = 0, noTU = 0;
    for (const p of doc.getPages()) {
      const an = p.node.lookupMaybe(N('Annots'), P.PDFArray); if (!an || !an.size()) continue;
      annPages++; if (String(p.node.get(N('Tabs')) || '') !== '/S') noTabs++;
      for (let i = 0; i < an.size(); i++) { const a = an.lookupMaybe(i, P.PDFDict); if (a && String(a.get(N('Subtype'))) === '/Widget') { fields++; if (!a.has(N('TU')) && !(a.lookupMaybe(N('Parent'), P.PDFDict)?.has(N('TU')))) noTU++; } }
    }
    add('tabs', !annPages ? 'ok' : noTabs ? 'check' : 'ok', 'Ordre de tabulation', !annPages ? 'Pas de liens ni de champs.' : noTabs ? '{0} page(s) sans ordre de tabulation selon la structure.' : 'Ordre de tabulation défini.', noTabs);
    add('fields', !fields ? 'ok' : noTU ? 'fail' : 'ok', 'Description des champs de formulaire', !fields ? 'Pas de formulaire.' : noTU ? '{0}/{1} champ(s) sans description.' : 'Tous les champs ont une description.', noTU, fields);
    add('perm', o.accessDenied ? 'fail' : 'ok', 'Lecture par les lecteurs d\'écran autorisée', o.accessDenied ? 'Le PDF interdit l\'extraction du texte pour l\'accessibilité.' : 'Autorisée.');
    return out;
  });

  // ---------- choisir un PDF / un dossier de PDF (comparer, rendre cherchables tous les PDF d'un dossier) ----------
  ipcMain.handle('pdf:pickPdf', async e => {
    guard(e);
    const r = await dialog.showOpenDialog(ctx.win(), { title: T('Choisir l\'autre version du PDF'), defaultPath: dirOf(e.sender.getURL()) || app.getPath('documents'), properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePaths?.[0]) return null;
    return { url: pathToFileURL(r.filePaths[0]).href, name: path.basename(r.filePaths[0]) };
  });
  ipcMain.handle('pdf:pickFolderPdfs', async e => {
    guard(e);
    const r = await dialog.showOpenDialog(ctx.win(), { title: T('Choisir le dossier des PDF scannés'), defaultPath: dirOf(e.sender.getURL()) || app.getPath('documents'), properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths?.[0]) return null;
    const dir = r.filePaths[0];
    return (await fsp.readdir(dir)).filter(f => /\.pdf$/i.test(f) && !/\(.*cherchable.*\)\.pdf$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).slice(0, 500)
      .map(f => ({ url: pathToFileURL(path.join(dir, f)).href, name: f }));
  });

  // ---------- historique : rouvrir une version enregistrée par un outil ----------
  ipcMain.handle('pdf:openVersion', async (e, f) => {
    guard(e); f = String(f || '');
    if (!/\.pdf$/i.test(f) || !path.isAbsolute(f) || !fs.existsSync(f)) throw new Error(T('Fichier introuvable (déplacé ou supprimé ?)'));
    openFile(f, from(e)); return true;
  });
  // ---------- sauvegarde automatique des annotations (chaque minute, sur le PC) et récupération ----------
  const asDir = () => path.join(app.getPath('userData'), 'pdf-autosave');
  const keyOf = u => crypto.createHash('sha1').update(origOf(u)).digest('hex').slice(0, 20);
  ipcMain.handle('pdf:autosave', async (e, o = {}) => {
    guard(e); const u = origOf(e.sender.getURL()); if (!/^(https?|file):/i.test(u)) return false;
    const k = keyOf(u); await fsp.mkdir(asDir(), { recursive: true });
    if (!o.data) { for (const x of ['.pdf', '.json']) try { await fsp.unlink(path.join(asDir(), k + x)); } catch {} return true; }
    await writeSafe(path.join(asDir(), k + '.pdf'), Buffer.from(o.data));
    await fsp.writeFile(path.join(asDir(), k + '.json'), JSON.stringify({ u, time: Date.now(), title: String(o.title || '').slice(0, 200) }));
    return true;
  });
  ipcMain.handle('pdf:autosaveCheck', async e => {
    guard(e); const u = origOf(e.sender.getURL()); const k = keyOf(u);
    try { const m = JSON.parse(await fsp.readFile(path.join(asDir(), k + '.json'), 'utf8')); if (m.u === u && fs.existsSync(path.join(asDir(), k + '.pdf'))) return { time: m.time, title: m.title }; } catch {}
    return null;
  });
  ipcMain.handle('pdf:autosaveOpen', async e => {
    guard(e); const u = origOf(e.sender.getURL()), k = keyOf(u), src = path.join(asDir(), k + '.pdf'); if (!fs.existsSync(src)) return null;
    const d = path.join(asDir(), 'récupérés'); await fsp.mkdir(d, { recursive: true });
    const f = path.join(d, baseName(u) + ' (' + T('récupéré') + ').pdf'); await fsp.copyFile(src, f);
    for (const x of ['.pdf', '.json']) try { await fsp.unlink(path.join(asDir(), k + x)); } catch {}
    openFile(f, from(e)); return { file: f };
  });
  // vieilles sauvegardes (plus de 30 jours) effacées au démarrage
  setTimeout(() => { try { for (const f of fs.readdirSync(asDir())) { const p = path.join(asDir(), f); if (fs.statSync(p).isFile() && Date.now() - fs.statSync(p).mtimeMs > 30 * 864e5) fs.unlinkSync(p); } } catch {} }, 20000).unref?.();
};
