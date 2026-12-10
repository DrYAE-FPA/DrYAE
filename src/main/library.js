// DrYAE 1.7.3 — bibliothèque « Ma bibliothèque » (panneau latéral, « Mes BD » avant la 1.7.4) : les BD, mangas et livres ouverts avec DrYAE et ceux des
// dossiers choisis, avec leur couverture, la page où l'on s'est arrêté (« Continuer la lecture »), lu / non lu,
// les marque-pages ; et les séries suivies sur des sites (nouveaux chapitres repérés).
// Tout est gardé sur ce PC (library.json et les couvertures en petites images) ; rien n'est envoyé.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const C = require('./comics');
let dir = '', file = '', data = null, saveT = 0, emit = () => {};
const keyOf = f => crypto.createHash('sha1').update(path.resolve(f)).digest('hex').slice(0, 16);
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
const FILE_RE = new RegExp('(\\.tar\\.(gz|bz2|xz)|\\.(' + C.EXTS.filter(e => !['tif', 'tiff', 'gz', 'bz2', 'xz', 'cab'].includes(e)).join('|') + '))$', 'i');

function init(userDir, onChange) {
  dir = userDir; file = path.join(dir, 'library.json'); if (onChange) emit = onChange;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { data = null; }
  if (!data || typeof data !== 'object') data = {};
  data.items = data.items || {}; data.folders = data.folders || []; data.follows = data.follows || []; data.docs = data.docs || []; data.readers = data.readers || {};
}
const D = () => { if (!data) init(require('electron').app.getPath('userData')); return data; };
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); } catch {} }, 400); emit(); }
function saveNow() { clearTimeout(saveT); try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(data)); } catch {} }
// série : dossier qui contient le fichier (« One Piece/Tome 01.cbz » → One Piece), ou ComicInfo
const seriesOf = (f, meta = {}) => meta.series || path.basename(path.dirname(f));
function upsert(f, o = {}) {
  const d = D(), k = keyOf(f); const x = d.items[k] || { file: path.resolve(f), added: Date.now(), pos: 0, pages: 0, read: false, marks: [] };
  Object.assign(x, o); x.file = path.resolve(f); x.name = x.name || path.basename(f).replace(/\.[^.]+$/, ''); x.series = x.series || seriesOf(f);
  d.items[k] = x; return [k, x];
}
// fichier ouvert dans le lecteur
function opened(f, r = {}) {
  try { if (!fs.statSync(f).isFile() && !fs.existsSync(f)) return; } catch { return; }
  const i = C.info(r.id) || {};
  const [, x] = upsert(f, { name: i.name || r.name, last: Date.now(), book: !!r.book, pdf: !!r.pdf, series: seriesOf(f, i.meta) });
  if (i.meta && Object.keys(i.meta).length) x.meta = i.meta;
  save();
}
function byId(id) { const i = C.info(id); return i && i.file ? i.file : null; }
function progress(id, pos, n) {
  const f = byId(id); if (!f) return;
  const [, x] = upsert(f, {}); x.pos = Math.max(0, pos | 0); if (n > 0) x.pages = n | 0; x.last = Date.now();
  if (x.pages && x.pos >= x.pages - 1) x.read = true;
  save();
}
function mark(id, i, on) { const f = byId(id); if (!f) return; const [, x] = upsert(f, {}); x.marks = (x.marks || []).filter(n => n !== i); if (on) x.marks.push(i); x.marks.sort((a, b) => a - b); save(); }
function setRead(k, read) { const x = D().items[k]; if (!x) return; x.read = !!read; if (!read) x.pos = 0; save(); }
function forget(k) { delete D().items[k]; save(); }
// fichier suivant du même dossier (chapitre ou tome suivant)
function nextOf(f) {
  try {
    const d = path.dirname(f); const L = fs.readdirSync(d).filter(n => FILE_RE.test(n)).sort(natural);
    const i = L.indexOf(path.basename(f)); return i >= 0 && i + 1 < L.length ? path.join(d, L[i + 1]) : null;
  } catch { return null; }
}
function prevOf(f) {
  try { const d = path.dirname(f); const L = fs.readdirSync(d).filter(n => FILE_RE.test(n)).sort(natural); const i = L.indexOf(path.basename(f)); return i > 0 ? path.join(d, L[i - 1]) : null; } catch { return null; }
}
// dossiers de la bibliothèque : fichiers trouvés (3 niveaux), et dossiers d'images (un album par dossier)
function scanFolder(root) {
  const out = [];
  const walk = (p, depth) => {
    let L = []; try { L = fs.readdirSync(p, { withFileTypes: true }); } catch { return; }
    let imgs = 0;
    for (const e of L) {
      if (e.name.startsWith('.')) continue;
      const f = path.join(p, e.name);
      if (e.isDirectory() && depth < 3) walk(f, depth + 1);
      else if (e.isFile() && FILE_RE.test(e.name)) out.push(f);
      else if (e.isFile() && C.IMG.test(e.name)) imgs++;
    }
    if (imgs >= 3 && p !== root) out.push(p);
  };
  walk(root, 0);
  return out;
}
function refresh() {
  const d = D(); const seen = new Set();
  for (const root of d.folders) for (const f of scanFolder(root)) { const [k, x] = upsert(f, {}); x.inFolder = root; seen.add(k); }
  // fichiers d'un dossier retiré, ou supprimés du disque : retirés (les fichiers ouverts à la main restent)
  for (const [k, x] of Object.entries(d.items)) { if (x.inFolder && !seen.has(k) && (!d.folders.includes(x.inFolder) || !fs.existsSync(x.file))) delete d.items[k]; }
  save();
}
function addFolder(p) { const d = D(); p = path.resolve(p); if (!d.folders.includes(p)) d.folders.push(p); refresh(); }
function removeFolder(p) { const d = D(); d.folders = d.folders.filter(x => x !== p); refresh(); }
function view() {
  const d = D();
  const items = Object.entries(d.items).map(([k, x]) => ({ k, name: x.name, series: x.series, file: x.file, pos: x.pos || 0, pages: x.pages || 0, read: !!x.read, last: x.last || 0, added: x.added || 0, marks: (x.marks || []).length, book: !!x.book, pdf: !!x.pdf, missing: !fs.existsSync(x.file), meta: x.meta || null }));
  const cont = items.filter(x => !x.read && x.last && x.pos > 0 && !x.missing).sort((a, b) => b.last - a.last).slice(0, 8);
  return { docs: d.docs.map(o => ({ ...o, local: /^file:/i.test(o.u) })), folders: d.folders, items: items.sort((a, b) => natural(a.series, b.series) || natural(a.name, b.name)), cont, follows: d.follows.map(f => ({ ...f, seen: undefined, news: (f.news || []).length })) };
}
// petite couverture (gardée dans bd-covers)
async function cover(k) {
  const x = D().items[k]; if (!x) return '';
  const cdir = path.join(dir, 'bd-covers'), cf = path.join(cdir, k + '.jpg');
  try { const st = fs.statSync(cf); if (st.mtimeMs >= (fs.statSync(x.file).mtimeMs || 0)) return 'data:image/jpeg;base64,' + fs.readFileSync(cf).toString('base64'); } catch {}
  try { const j = await C.cover(x.file, 240); if (!j) return ''; fs.mkdirSync(cdir, { recursive: true }); fs.writeFileSync(cf, j); return 'data:image/jpeg;base64,' + j.toString('base64'); } catch { return ''; }
}

// ---------- séries suivies sur des sites ----------
// liens de chapitres d'une page : adresses qui ressemblent à un chapitre (numéro, « chapitre », « chapter », « episode »…)
const CHAP_JS = `(() => { const out = []; const seen = new Set();
  for (const a of document.querySelectorAll('a[href]')) { const h = a.href.split('#')[0], t = (a.textContent || '').replace(/\\s+/g, ' ').trim();
    if (!/^https?:/.test(h) || seen.has(h) || h === location.href.split('#')[0]) continue;
    if (/(chap|chapter|chapitre|episode|épisode|ch[-_.]?\\d|\\/c\\d|scan|vol)/i.test(h + ' ' + t) && /\\d/.test(h + t)) { seen.add(h); out.push({ h, t: t.slice(0, 80) }); } }
  return { title: (document.querySelector('meta[property="og:title"]') || {}).content || document.title, img: (document.querySelector('meta[property="og:image"]') || {}).content || '', list: out.slice(0, 2000) }; })()`;
function follow(url, title, img, list = []) {
  const d = D(); let f = d.follows.find(x => x.url === url);
  if (!f) { f = { id: crypto.randomBytes(5).toString('hex'), url, title, img, added: Date.now(), seen: list.map(x => x.h), news: [], checked: Date.now() }; d.follows.push(f); }
  else { f.title = title || f.title; f.img = img || f.img; }
  save(); return f;
}
function unfollow(id) { const d = D(); d.follows = d.follows.filter(x => x.id !== id); save(); }
// résultat d'une vérification (page ouverte dans un onglet, ou vérification en arrière-plan)
function seenOn(url, r) {
  const f = D().follows.find(x => x.url === url); if (!f || !r || !Array.isArray(r.list)) return null;
  const old = new Set(f.seen || []), fresh = r.list.filter(x => !old.has(x.h));
  if (r.list.length) { f.news = [...(f.news || []), ...fresh.filter(x => !(f.news || []).some(n => n.h === x.h))].slice(-100); f.seen = [...new Set([...(f.seen || []), ...r.list.map(x => x.h)])].slice(-3000); }
  f.checked = Date.now(); f.err = r.list.length ? '' : 'vide'; if (r.title && !f.title) f.title = r.title;
  save(); return f;
}
function readNews(id) { const f = D().follows.find(x => x.id === id); if (f) { f.news = []; save(); } }
function followsList() { return D().follows; }

// 1.7.4 : documents (PDF) ouverts dans le lecteur PDF : les 40 derniers, avec la page où l'on s'est arrêté
function docOpened(u, title, pages, page) {
  const d = D(); let x = d.docs.find(o => o.u === u);
  if (!x) { x = { u, added: Date.now() }; d.docs.unshift(x); }
  Object.assign(x, { title: title || x.title || '', pages: pages || x.pages || 0, last: Date.now() }); if (page) x.page = page;
  d.docs.sort((a, b) => (b.last || 0) - (a.last || 0)); d.docs.length = Math.min(d.docs.length, 40); save();
}
function docPos(u, page) { const x = D().docs.find(o => o.u === u); if (x && x.page !== page) { x.page = page; x.last = Date.now(); save(); } }
function docForget(u) { const d = D(); d.docs = d.docs.filter(o => o.u !== u); save(); }
// 1.7.5 : page où l'on s'était arrêté pour ce PDF (pour rouvrir au bon endroit), 0 si aucune ou la 1re
function docPageOf(u) { const x = D().docs.find(o => o.u === u); return x && x.page > 1 ? x.page : 0; }
// lecteur choisi pour un fichier précis (un PDF qui est une BD, ou l'inverse)
function readerOf(f) { return D().readers[keyOf(f)] || ''; }
function setReader(f, r) { const d = D(); if (r) d.readers[keyOf(f)] = r; else delete d.readers[keyOf(f)]; save(); }
module.exports = { init, opened, progress, mark, setRead, forget, nextOf, prevOf, addFolder, removeFolder, refresh, view, cover, follow, unfollow, seenOn, readNews, followsList, CHAP_JS, keyOf, saveNow, D, docOpened, docPos, docForget, docPageOf, readerOf, setReader };
