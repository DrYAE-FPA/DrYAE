// 1.7.4 (propositions n° 11) : outils du lecteur PDF de DrYAE — tout se fait sur le PC.
// Lire le texte des pages scannées (OCR) et enregistrer un PDF où l'on peut chercher, images → PDF, pages → images,
// réduire la taille, protéger par mot de passe, remplacer un passage, documents récents et recherche dans tous les PDF.
// Bibliothèques : pdf-lib (fork @cantoo/pdf-lib, MIT, avec le chiffrement) et @cantoo/fontkit (MIT) ; pdf.js (Apache-2.0)
// pour lire le texte des PDF. Les appels ne sont acceptés que depuis le lecteur PDF (dryae://pdf/…) ou l'interface.
const { ipcMain, dialog, nativeImage, clipboard, app, session } = require('electron');
const fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto'), { pathToFileURL, fileURLToPath } = require('url');

let PL = null; const pl = () => PL || (PL = require('@cantoo/pdf-lib'));
const T = s => (global.DRYAE_T || (x => x))(s);
const fromViewer = e => { try { return /^dryae:\/\/pdf\//.test(e.sender.getURL()); } catch { return false; } };
const fromUi = e => { try { return /^file:.*\/browser\.html/.test(e.senderFrame ? e.senderFrame.url : e.sender.getURL()); } catch { return false; } };

// adresse du fichier d'origine à partir de l'adresse du lecteur (…viewer.html?file=dryae://pdf/_get?u=<adresse>)
function origOf(u) {
  u = String(u || '');
  for (let i = 0; i < 3; i++) {
    try { const x = new URL(u); if (/^dryae:\/\/pdf\/web\//.test(u)) { u = x.searchParams.get('file') || u; continue; } if (/^dryae:\/\/pdf\/_get/.test(u)) { u = x.searchParams.get('u') || u; continue; } } catch {}
    break;
  }
  return u;
}
async function bytesOf(u, ses) {
  u = origOf(u);
  if (/^file:/i.test(u)) return fsp.readFile(fileURLToPath(u));
  if (/^https?:/i.test(u)) { const r = await (ses || session.defaultSession).fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); }
  throw new Error(T('document introuvable'));
}
const baseName = (u, fb = 'document') => { try { u = origOf(u); const n = decodeURIComponent(u.split(/[?#]/)[0].split('/').pop() || ''); return (n.replace(/\.pdf$/i, '') || fb).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 100) || fb; } catch { return fb; } };

// police pour écrire du texte (accents, etc.) : une police de Windows, sinon une police libre du système
function fontFile() {
  const W = process.env.WINDIR || 'C:\\Windows';
  for (const f of [path.join(W, 'Fonts', 'arial.ttf'), path.join(W, 'Fonts', 'segoeui.ttf'), '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', '/usr/share/fonts/truetype/freefont/FreeSans.ttf'])
    try { if (fs.existsSync(f)) return f; } catch {}
  return '';
}
async function embedFont(doc) {
  const { StandardFonts } = pl(); const f = fontFile();
  if (f) { try { doc.registerFontkit(require('@cantoo/fontkit')); const font = await doc.embedFont(fs.readFileSync(f), { subset: true }); let cs = null; try { cs = new Set(font.getCharacterSet()); } catch {} return { font, ok: c => !cs || cs.has(c.codePointAt(0)) }; } catch {} }
  const font = await doc.embedFont(StandardFonts.Helvetica);
  return { font, ok: c => c.codePointAt(0) < 256 };
}
const clean = (s, F) => [...String(s || '')].map(c => (c === '\n' || c === '\t' ? ' ' : F.ok(c) ? c : '?')).join('');

module.exports = function init(ctx) {
  // ctx : { win(), open(url, from), ses(), library, ocr(img, owner) }
  const save = async (bytes, name, title) => {
    const r = await dialog.showSaveDialog(ctx.win(), { title: title || T('Enregistrer le PDF'), defaultPath: path.join(app.getPath('documents'), name.endsWith('.pdf') ? name : name + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return null;
    await fsp.writeFile(r.filePath, Buffer.from(bytes)); return r.filePath;
  };
  const openFile = (f, from) => { try { ctx.open(pathToFileURL(f).href, from); } catch {} };
  const load = async (u, ses, pw) => { const { PDFDocument } = pl(); const b = await bytesOf(u, ses); return { doc: await PDFDocument.load(b, pw != null ? { password: pw } : { ignoreEncryption: true }), size: b.length }; };

  // ---------- lecture du texte d'une page (OCR) ----------
  ipcMain.handle('pdf:ocr', async (e, data) => {
    if (!fromViewer(e)) throw new Error('refusé');
    const img = nativeImage.createFromBuffer(Buffer.from(data)); if (img.isEmpty()) return { w: 0, h: 0, groups: [] };
    const sz = img.getSize(), bm = img.toBitmap(); for (let i = 0; i < bm.length; i += 4) { const t = bm[i]; bm[i] = bm[i + 2]; bm[i + 2] = t; }
    const gs = await ctx.ocr({ width: sz.width, height: sz.height, data: bm }, e.sender.id);
    return { w: sz.width, h: sz.height, groups: (gs || []).map(g => ({ x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1, text: g.text, parts: g.parts, boxes: g.boxes })) };
  });
  // PDF où l'on peut chercher : le texte lu est écrit, invisible, sur chaque page (les pages ne changent pas à l'œil)
  ipcMain.handle('pdf:searchable', async (e, o) => {
    if (!fromViewer(e)) throw new Error('refusé');
    const { doc } = await load(e.sender.getURL(), e.sender.session);
    const F = await embedFont(doc), pages = doc.getPages(); let n = 0;
    for (const pg of o.pages || []) {
      const p = pages[pg.n - 1]; if (!p || !pg.w) continue;
      const { width, height } = p.getSize(), k = width / pg.w;
      for (const g of pg.groups || []) {
        const lines = Array.isArray(g.boxes) && Array.isArray(g.parts) && g.parts.length === g.boxes.length ? g.boxes.map((b, i) => [b, g.parts[i]]) : [[[g.x0, g.y0, g.x1, g.y1], g.text]];
        for (const [b, t] of lines) {
          const s = clean(t, F).trim(); if (!s) continue;
          const h = Math.max(4, (b[3] - b[1]) * k * 0.8), x = b[0] * k, y = height - b[3] * k + (b[3] - b[1]) * k * 0.2;
          // largeur ajustée à celle du texte de l'image, pour que la sélection tombe au bon endroit
          let size = h; try { const tw = F.font.widthOfTextAtSize(s, h); const want = (b[2] - b[0]) * k; if (tw > 0 && want > 0) size = Math.max(3, Math.min(h * 1.6, h * want / tw)); } catch {}
          p.drawText(s, { x, y, size, font: F.font, opacity: 0 }); n++;
        }
      }
    }
    const f = await save(await doc.save(), baseName(e.sender.getURL()) + ' (' + T('texte cherchable') + ')', T('Enregistrer le PDF avec son texte'));
    if (f) openFile(f, e.sender.hostWebContents || e.sender);
    return { file: f, lines: n };
  });
  // ---------- images ----------
  ipcMain.handle('pdf:clipImage', (e, data) => { if (!fromViewer(e)) throw new Error('refusé'); const img = nativeImage.createFromBuffer(Buffer.from(data)); if (img.isEmpty()) return false; clipboard.writeImage(img); return true; });
  ipcMain.handle('pdf:clipText', (e, t) => { if (!fromViewer(e)) throw new Error('refusé'); clipboard.writeText(String(t || '').slice(0, 2e6)); return true; });
  ipcMain.handle('pdf:saveImages', async (e, o) => {
    if (!fromViewer(e)) throw new Error('refusé');
    const name = baseName(e.sender.getURL()), list = o.pages || [];
    if (list.length === 1) {
      const ext = o.fmt === 'jpg' ? 'jpg' : 'png';
      const r = await dialog.showSaveDialog(ctx.win(), { title: T('Enregistrer l\'image'), defaultPath: path.join(app.getPath('pictures'), `${name} - ${T('page')} ${list[0].n}${o.zone ? ' (' + T('zone') + ')' : ''}.${ext}`), filters: [{ name: 'Image', extensions: [ext] }] });
      if (r.canceled || !r.filePath) return null;
      const img = nativeImage.createFromBuffer(Buffer.from(list[0].data)); await fsp.writeFile(r.filePath, ext === 'jpg' ? img.toJPEG(90) : img.toPNG()); return { file: r.filePath };
    }
    const r = await dialog.showOpenDialog(ctx.win(), { title: T('Choisir où créer le dossier des images'), defaultPath: app.getPath('pictures'), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths?.[0]) return null;
    let dir = path.join(r.filePaths[0], name); for (let k = 2; fs.existsSync(dir) && k < 100; k++) dir = path.join(r.filePaths[0], name + ' ' + k);
    await fsp.mkdir(dir, { recursive: true });
    const w = Math.max(3, String(o.total || list.length).length);
    for (const p of list) { const img = nativeImage.createFromBuffer(Buffer.from(p.data)); await fsp.writeFile(path.join(dir, `${T('page')} ${String(p.n).padStart(w, '0')}.${o.fmt === 'jpg' ? 'jpg' : 'png'}`), o.fmt === 'jpg' ? img.toJPEG(90) : img.toPNG()); }
    return { file: dir, dir: true };
  });
  // images (photos de pages de cahier…) → un PDF, une image par page A4
  async function imagesToPdf(from) {
    const r = await dialog.showOpenDialog(ctx.win(), { title: T('Choisir les images (dans l\'ordre des pages)'), properties: ['openFile', 'multiSelections'], filters: [{ name: T('Images'), extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'] }] });
    if (r.canceled || !r.filePaths?.length) return null;
    const { PDFDocument } = pl(); const doc = await PDFDocument.create();
    const files = r.filePaths.slice().sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    for (const f of files) {
      const b = await fsp.readFile(f); let img = nativeImage.createFromBuffer(b); if (img.isEmpty()) continue;
      const jpg = b[0] === 0xff && b[1] === 0xd8, png = b[0] === 0x89 && b[1] === 0x50;
      const em = jpg ? await doc.embedJpg(b) : png ? await doc.embedPng(b) : await doc.embedJpg(img.toJPEG(92));
      const land = em.width > em.height, PW = land ? 842 : 595, PH = land ? 595 : 842, m = 18;
      const s = Math.min((PW - 2 * m) / em.width, (PH - 2 * m) / em.height);
      const p = doc.addPage([PW, PH]); p.drawImage(em, { x: (PW - em.width * s) / 2, y: (PH - em.height * s) / 2, width: em.width * s, height: em.height * s });
    }
    if (!doc.getPageCount()) return null;
    const out = await save(await doc.save(), path.basename(path.dirname(files[0])) || T('Images'), T('Enregistrer le PDF'));
    if (out) openFile(out, from); return out ? { file: out, pages: doc.getPageCount() } : null;
  }
  ipcMain.handle('pdf:fromImages', e => { if (!fromViewer(e) && !fromUi(e)) throw new Error('refusé'); return imagesToPdf(e.sender.hostWebContents || e.sender); });
  // ---------- réduire la taille : les photos du PDF sont réenregistrées plus légères (le texte ne change pas) ----------
  ipcMain.handle('pdf:compress', async (e, o = {}) => {
    if (!fromViewer(e)) throw new Error('refusé');
    const { PDFName, PDFRawStream, PDFNumber } = pl();
    const { doc, size } = await load(e.sender.getURL(), e.sender.session);
    const maxW = o.level === 'strong' ? 1200 : 1800, q = o.level === 'strong' ? 55 : 72; let n = 0;
    const fflate = require('fflate');
    for (const [, obj] of doc.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream)) continue;
      const d = obj.dict; if (String(d.get(PDFName.of('Subtype'))) !== '/Image') continue;
      if (d.get(PDFName.of('SMask')) || d.get(PDFName.of('Mask')) || d.get(PDFName.of('ImageMask'))) continue;
      const filt = String(d.get(PDFName.of('Filter')) || ''), cs = String(d.get(PDFName.of('ColorSpace')) || ''), bpc = +String(d.get(PDFName.of('BitsPerComponent')) || 8);
      const W0 = +String(d.get(PDFName.of('Width')) || 0), H0 = +String(d.get(PDFName.of('Height')) || 0);
      if (!W0 || !H0 || W0 * H0 < 90000) continue;
      let img = null;
      try {
        if (filt === '/DCTDecode') img = nativeImage.createFromBuffer(Buffer.from(obj.contents));
        else if (filt === '/FlateDecode' && bpc === 8 && (cs === '/DeviceRGB' || cs === '/DeviceGray') && !d.get(PDFName.of('DecodeParms'))) {
          const raw = fflate.unzlibSync(obj.contents), ch = cs === '/DeviceRGB' ? 3 : 1; if (raw.length < W0 * H0 * ch) continue;
          const bm = Buffer.alloc(W0 * H0 * 4); for (let i = 0, j = 0; i < W0 * H0; i++, j += ch) { const r = raw[j], g = ch === 3 ? raw[j + 1] : r, b = ch === 3 ? raw[j + 2] : r; bm[i * 4] = b; bm[i * 4 + 1] = g; bm[i * 4 + 2] = r; bm[i * 4 + 3] = 255; }
          img = nativeImage.createFromBitmap(bm, { width: W0, height: H0 });
        }
      } catch { img = null; }
      if (!img || img.isEmpty()) continue;
      if (img.getSize().width > maxW) img = img.resize({ width: maxW, quality: 'best' });
      const jpg = img.toJPEG(q); if (jpg.length >= obj.contents.length * 0.9) continue;
      const nd = d.clone(doc.context); const z = img.getSize();
      nd.set(PDFName.of('Filter'), PDFName.of('DCTDecode')); nd.delete(PDFName.of('DecodeParms'));
      nd.set(PDFName.of('Width'), PDFNumber.of(z.width)); nd.set(PDFName.of('Height'), PDFNumber.of(z.height));
      nd.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB')); nd.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8)); nd.set(PDFName.of('Length'), PDFNumber.of(jpg.length));
      const ref = doc.context.getObjectRef(obj); if (!ref) continue;
      doc.context.assign(ref, PDFRawStream.of(nd, new Uint8Array(jpg))); n++;
    }
    if (!n) return { file: null, before: size, after: size, images: 0, nothing: true }; // aucune photo à alléger : rien n'est enregistré
    const bytes = await doc.save({ useObjectStreams: true });
    const f = await save(bytes, baseName(e.sender.getURL()) + ' (' + T('réduit') + ')', T('Enregistrer le PDF réduit'));
    if (f) openFile(f, e.sender.hostWebContents || e.sender);
    return { file: f, before: size, after: bytes.length, images: n };
  });
  // ---------- protéger par mot de passe (AES-256) ----------
  ipcMain.handle('pdf:protect', async (e, o = {}) => {
    if (!fromViewer(e)) throw new Error('refusé');
    const pw = String(o.password || ''); if (pw.length < 4) throw new Error(T('mot de passe trop court'));
    const { doc } = await load(e.sender.getURL(), e.sender.session);
    doc.encrypt({ userPassword: pw, ownerPassword: pw + '-' + crypto.randomBytes(6).toString('hex') });
    const f = await save(await doc.save(), baseName(e.sender.getURL()) + ' (' + T('protégé') + ')', T('Enregistrer le PDF protégé'));
    return { file: f };
  });
  // ---------- remplacer des passages : l'ancien texte est caché par un rectangle de la couleur du fond, le nouveau écrit dessus ----------
  ipcMain.handle('pdf:edit', async (e, o = {}) => {
    if (!fromViewer(e)) throw new Error('refusé');
    const { rgb } = pl();
    const { doc } = await load(e.sender.getURL(), e.sender.session);
    const F = await embedFont(doc), pages = doc.getPages();
    for (const ed of o.edits || []) {
      const p = pages[ed.n - 1]; if (!p) continue;
      const { width, height } = p.getSize();
      const x0 = ed.x0 * width, x1 = ed.x1 * width, y0 = height - ed.y1 * height, y1 = height - ed.y0 * height;
      const bg = ed.bg || [1, 1, 1], fg = ed.color || [0, 0, 0];
      p.drawRectangle({ x: x0 - 1, y: y0 - 1, width: x1 - x0 + 2, height: y1 - y0 + 2, color: rgb(...bg) });
      // une ou plusieurs lignes (retour à la ligne dans le texte), taille réduite jusqu'à ce que tout tienne dans la zone
      const L = String(ed.text || '').split(/\r?\n/).map(t => clean(t, F)).slice(0, 60), H = y1 - y0;
      let size = Math.max(4, H / L.length * 0.78);
      const wide = sz => { try { return Math.max(...L.map(t => F.font.widthOfTextAtSize(t, sz))); } catch { return 0; } };
      while (size > 4 && wide(size) > (x1 - x0) * 1.02) size -= 0.25;
      const lh = size * 1.22, top = y1 - (H - lh * L.length) / 2;
      L.forEach((t, i) => { if (t) p.drawText(t, { x: x0, y: top - lh * (i + 1) + size * 0.3, size, font: F.font, color: rgb(...fg) }); });
    }
    const f = await save(await doc.save(), baseName(e.sender.getURL()) + ' (' + T('modifié') + ')', T('Enregistrer le PDF modifié'));
    if (f) openFile(f, e.sender.hostWebContents || e.sender);
    return { file: f };
  });
  // ---------- lire comme une BD (même page) ----------
  ipcMain.handle('pdf:asComic', (e, page) => { if (!fromViewer(e)) throw new Error('refusé'); return ctx.asComic(e.sender.getURL(), e.sender.hostWebContents || e.sender, page).then(r => !!r); });
  // ---------- documents récents ----------
  ipcMain.handle('pdf:opened', (e, o = {}) => { if (!fromViewer(e)) return false; const u = origOf(e.sender.getURL()); if (!/^(https?|file):/i.test(u)) return false; ctx.library.docOpened(u, String(o.title || '').slice(0, 200), +o.pages || 0, +o.page || 1); return true; });
  ipcMain.handle('pdf:pos', (e, page) => { if (!fromViewer(e)) return false; ctx.library.docPos(origOf(e.sender.getURL()), +page || 1); return true; });
};
module.exports.origOf = origOf;

// ---------- recherche dans tous ses PDF (fichiers de l'ordinateur : documents récents et bibliothèque) ----------
// le texte de chaque PDF est lu une fois (pdf.js) puis gardé ; relu seulement si le fichier a changé
let pdfjs = null;
async function textOf(file, cacheDir) {
  const st = fs.statSync(file), key = crypto.createHash('sha1').update(file).digest('hex').slice(0, 16), cf = path.join(cacheDir, key + '.json');
  try { const c = JSON.parse(fs.readFileSync(cf, 'utf8')); if (c.m === st.mtimeMs && c.s === st.size) return c.p; } catch {}
  if (!pdfjs) pdfjs = await import(pathToFileURL(path.join(__dirname, '..', '..', 'assets', 'pdfjs', 'build', 'pdf.mjs')).href);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await fsp.readFile(file)), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 2000); i++) { const p = await doc.getPage(i); const tc = await p.getTextContent(); pages.push(tc.items.map(x => x.str + (x.hasEOL ? '\n' : '')).join(' ').replace(/[ \t]+/g, ' ')); p.cleanup(); }
  try { await doc.destroy(); } catch {}
  fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(cf, JSON.stringify({ m: st.mtimeMs, s: st.size, p: pages }));
  return pages;
}
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
async function searchAll(files, q, cacheDir, max = 60) {
  const want = fold(q.trim()); if (want.length < 2) return [];
  const out = [];
  for (const f of files) {
    let pages; try { pages = await textOf(f.file, cacheDir); } catch { continue; }
    pages.forEach((t, i) => { if (out.length >= max) return; const ft = fold(t); const k = ft.indexOf(want); if (k < 0) return; const a = Math.max(0, k - 60); out.push({ file: f.file, title: f.title, page: i + 1, snippet: (a ? '…' : '') + t.slice(a, k + want.length + 80).replace(/\s+/g, ' ').trim() + '…' }); });
    if (out.length >= max) break;
  }
  return out;
}
module.exports.searchAll = searchAll;
