// DrYAE — lecteur de BD, de mangas et de livres : les pages sont lues sur le PC, rien n'est envoyé. Seuls les fichiers
// ouverts par l'utilisateur (menu, « Ouvrir avec », bibliothèque) sont servis au lecteur, sous un numéro tiré au hasard :
// une page web ne peut pas lire les fichiers du PC.
// Formats : .cbz .cbr .cb7 .cbt / .zip .rar .7z .tar .gz .bz2 .xz .tgz .cab (7-Zip, 7za fourni avec DrYAE) ; .lzh .arj
// (7-Zip complet, 7z.exe + 7z.dll, LGPL) ; RAR avec node-unrar-js (MIT, code UnRAR dont la licence permet l'extraction) ;
// .epub (BD en images, ou livre en texte : lecteur de livres) ; .pdf (« Lire comme une BD », pages dessinées par pdf.js) ;
// .tif / .tiff, aussi à plusieurs pages (UTIF.js, MIT) ; dossiers d'images, dossiers de chapitres, archives dans une archive.
// .ace / .cba : format fermé, non pris en charge (message pour convertir en .cbz).
const fs = require('fs'); const path = require('path'); const os = require('os'); const crypto = require('crypto'); const { spawn, execFile } = require('child_process');
const IMG = /\.(jpe?g|jfif|png|webp|gif|avif|bmp|tiff?)$/i;
const TIF = /\.tiff?$/i;
const ARCH = /\.(cb[zr7t]|zip|rar|7z|tar|tgz|tbz2?|txz|gz|bz2|xz|cab|lzh|lha|arj)$/i;
const EXTS = ['cbz', 'cbr', 'cb7', 'cbt', 'zip', 'rar', '7z', 'tar', 'tgz', 'tbz', 'tbz2', 'txz', 'gz', 'bz2', 'xz', 'cab', 'lzh', 'lha', 'arj', 'epub', 'pdf', 'tif', 'tiff'];
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const open = new Map(); // id -> { path, kind, pages: [{ s: source, n: nom, ch: chapitre }], name, key, … }
const cache = new Map(); // id|i -> { buf, mime } (60 dernières pages)
const TMP = path.join(os.tmpdir(), 'dryae-bd');
// fichiers temporaires (archives dans une archive, .tar.gz…) : effacés au bout de 2 jours
try { for (const d of fs.readdirSync(TMP)) { const f = path.join(TMP, d); if (Date.now() - fs.statSync(f).mtimeMs > 2 * 864e5) fs.rmSync(f, { recursive: true, force: true }); } } catch {}

function sevenZip() { try { const z = require('./tools').sevenZipPath(); if (z && process.platform !== 'win32') try { fs.accessSync(z, fs.constants.X_OK); } catch { try { fs.chmodSync(z, 0o755); } catch {} } return z; } catch { return null; } }
// 7-Zip complet (lzh, arj) : fourni avec DrYAE sous Windows ; ailleurs, celui du système s'il existe
function sevenZipFull() {
  try { const d = require('./tools').binDir(); for (const n of ['7z.exe', '7z', '7zz']) { const f = path.join(d, n); if (fs.existsSync(f)) return f; } } catch {}
  for (const d of (process.env.PATH || '').split(path.delimiter)) for (const n of ['7z', '7zz']) { const f = path.join(d, n); try { fs.accessSync(f, fs.constants.X_OK); return f; } catch {} }
  return null;
}
class Unsupported extends Error {}
function head(file, n = 512) { const fd = fs.openSync(file, 'r'); const b = Buffer.alloc(n); const k = fs.readSync(fd, b, 0, n, 0); fs.closeSync(fd); return b.subarray(0, k); }
function kindOf(file) {
  const st = fs.statSync(file); if (st.isDirectory()) return 'dir';
  const b = head(file), s = (a, z) => b.subarray(a, z).toString('latin1');
  if (s(0, 4) === 'Rar!') return 'rar';
  if (b[0] === 0x50 && b[1] === 0x4b) return s(30, 38) === 'mimetype' && s(38, 58) === 'application/epub+zip' || /\.epub$/i.test(file) ? 'epub' : 'zip';
  if (s(0, 6) === '7z\xbc\xaf\x27\x1c') return '7z';
  if (s(0, 4) === '%PDF') return 'pdf';
  if (s(0, 4) === 'II*\0' || s(0, 4) === 'MM\0*') return 'tiff';
  if (s(257, 262) === 'ustar') return 'tar';
  if (b[0] === 0x1f && b[1] === 0x8b) return 'gz';
  if (s(0, 3) === 'BZh') return 'bz2';
  if (b[0] === 0xfd && s(1, 6) === '7zXZ\0') return 'xz';
  if (s(0, 4) === 'MSCF') return 'cab';
  if (/^-l[hz][0-9a-z]-$/.test(s(2, 7))) return 'lzh';
  if (b[0] === 0x60 && b[1] === 0xea) return 'arj';
  if (s(7, 14) === '**ACE**') throw new Unsupported('ACE');
  if (/\.(cba|ace)$/i.test(file)) throw new Unsupported('ACE');
  if (/\.tar$|\.cbt$/i.test(file) && st.size > 512) return 'tar'; // vieux tar sans « ustar »
  throw new Error('format non reconnu');
}
function walk(dir, base = dir, out = [], depth = 0) {
  let L = []; try { L = fs.readdirSync(dir, { withFileTypes: true }); } catch {}
  for (const e of L) {
    if (e.name.startsWith('.')) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory() && depth < 4) walk(f, base, out, depth + 1);
    else if (e.isFile() && (IMG.test(e.name) || ARCH.test(e.name) || /\.(epub|pdf)$/i.test(e.name) || /^comicinfo\.xml$/i.test(e.name))) out.push(path.relative(base, f));
  }
  return out;
}
const run7 = (args, full) => new Promise((ok, no) => { const z = full ? sevenZipFull() : sevenZip(); if (!z) return no(new Error(full ? '7-Zip complet introuvable (7z.exe)' : '7-Zip introuvable')); execFile(z, args, { maxBuffer: 64e6, windowsHide: true }, (e, so) => e ? no(e) : ok(so)); });
const out7 = (file, name, full) => new Promise((ok, no) => { const z = full ? sevenZipFull() : sevenZip(); if (!z) return no(new Error('7-Zip introuvable')); const p = spawn(z, ['e', '-so', '-sccUTF-8', file, name], { windowsHide: true }); const parts = []; p.stdout.on('data', d => parts.push(d)); p.on('error', no); p.on('close', code => code === 0 ? ok(Buffer.concat(parts)) : no(new Error('lecture impossible (' + code + ')'))); });
let unrar = null;
async function rarExtractor(file) {
  if (!unrar) unrar = require('node-unrar-js');
  const wasmBinary = fs.readFileSync(path.join(path.dirname(require.resolve('node-unrar-js')), 'js', 'unrar.wasm')).buffer;
  return unrar.createExtractorFromData({ wasmBinary, data: fs.readFileSync(file).buffer });
}
const FULL = k => k === 'lzh' || k === 'arj';
// liste des fichiers d'une archive (tous, pas seulement les images)
async function entries(file, kind) {
  if (kind === 'dir') return walk(file);
  if (kind === 'rar') { const x = await rarExtractor(file); return [...x.getFileList().fileHeaders].filter(h => !h.flags.directory).map(h => h.name); }
  const out = await run7(['l', '-slt', '-ba', '-sccUTF-8', file], FULL(kind));
  const names = []; let cur = null;
  for (const l of out.split(/\r?\n/)) { const m = /^Path = (.*)$/.exec(l); if (m) cur = m[1]; if (/^Folder = \+/.test(l)) cur = null; if (l === '' && cur) { names.push(cur); cur = null; } }
  if (cur) names.push(cur);
  return names;
}
async function readEntry(file, kind, name) {
  if (kind === 'dir') return fs.promises.readFile(path.join(file, name));
  if (kind === 'rar') { const x = await rarExtractor(file); const r = x.extract({ files: [name] }); const f = [...r.files][0]; return Buffer.from(f.extraction); }
  return out7(file, name, FULL(kind));
}
// fichier compressé seul (.gz, .bz2, .xz, souvent un .tar) : décompressé une fois dans le dossier temporaire
async function unpackStream(file, kind) {
  const key = crypto.createHash('sha1').update(file + '|' + fs.statSync(file).mtimeMs).digest('hex').slice(0, 16);
  const dir = path.join(TMP, key); fs.mkdirSync(dir, { recursive: true });
  const inner = (await entries(file, kind))[0] || path.basename(file).replace(/\.(gz|bz2|xz)$/i, '');
  const out = path.join(dir, path.basename(inner).replace(/\.tgz$/i, '.tar').replace(/\.tbz2?$/i, '.tar').replace(/\.txz$/i, '.tar') || 'contenu');
  if (!fs.existsSync(out)) { const buf = await out7(file, inner); await fs.promises.writeFile(out, buf); }
  return out;
}
// archives dans l'archive (un chapitre par archive) : extraites une fois dans le dossier temporaire
async function unpackInner(file, kind, names) {
  const key = crypto.createHash('sha1').update(file + '|' + fs.statSync(file).mtimeMs).digest('hex').slice(0, 16);
  const dir = path.join(TMP, key + '-in'); fs.mkdirSync(dir, { recursive: true });
  const out = [];
  for (const n of names) {
    const f = path.join(dir, crypto.createHash('sha1').update(n).digest('hex').slice(0, 10) + path.extname(n));
    if (!fs.existsSync(f)) await fs.promises.writeFile(f, await readEntry(file, kind, n));
    out.push({ n, f });
  }
  return out;
}
// ComicInfo.xml (format courant des BD) : série, numéro, titre, résumé, auteurs, sens manga
function comicInfo(xml) {
  const g = t => { const m = new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>', 'i').exec(xml); return m ? m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").trim() : ''; };
  const o = { series: g('Series'), number: g('Number'), title: g('Title'), summary: g('Summary').slice(0, 2000), writer: g('Writer'), artist: g('Penciller') || g('Artist'), year: g('Year'), volume: g('Volume'), manga: /^yes/i.test(g('Manga')), rtl: /righttoleft/i.test(g('Manga')) };
  for (const k of Object.keys(o)) if (!o[k]) delete o[k];
  return o;
}
// ---------- EPUB ----------
const rel = (base, href) => path.posix.normalize(path.posix.join(path.posix.dirname(base), decodeURIComponent(href.split('#')[0])));
const attr = (tag, a) => { const m = new RegExp('\\s' + a + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(tag); return m ? (m[1] ?? m[2] ?? '') : ''; };
async function epubOpen(file) {
  const names = await entries(file, 'zip');
  const rd = async n => (await readEntry(file, 'zip', n)).toString('utf8');
  const cont = await rd('META-INF/container.xml').catch(() => '');
  const opfPath = attr((/<rootfile[^>]*>/i.exec(cont) || [''])[0], 'full-path') || names.find(n => /\.opf$/i.test(n));
  if (!opfPath) throw new Error('livre EPUB abîmé (pas de table des matières)');
  const opf = await rd(opfPath);
  const man = {};
  for (const t of opf.match(/<item\b[^>]*>/gi) || []) man[attr(t, 'id')] = { href: rel(opfPath, attr(t, 'href')), type: attr(t, 'media-type'), props: attr(t, 'properties') };
  const spine = (opf.match(/<itemref\b[^>]*>/gi) || []).map(t => man[attr(t, 'idref')]).filter(Boolean).map(x => x.href);
  const title = ((/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i.exec(opf) || [])[1] || '').replace(/<[^>]+>/g, '').trim();
  const author = ((/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i.exec(opf) || [])[1] || '').replace(/<[^>]+>/g, '').trim();
  const rtl = /page-progression-direction\s*=\s*["']rtl/i.test(opf);
  const coverId = attr((/<meta[^>]*name=["']cover["'][^>]*>/i.exec(opf) || [''])[0], 'content');
  const cover = (Object.values(man).find(x => /cover-image/.test(x.props)) || man[coverId] || {}).href || '';
  // BD en images : chaque page du livre ne contient qu'une image et presque pas de texte
  const imgs = []; let textual = 0;
  for (const h of spine.slice(0, 400)) {
    const x = await rd(h).catch(() => '');
    const body = (/<body[\s\S]*<\/body>/i.exec(x) || [x])[0];
    const txt = body.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, '').length;
    const im = (body.match(/<(img|image)\b[^>]*>/gi) || []).map(t => attr(t, 'src') || attr(t, 'xlink:href') || attr(t, 'href')).filter(Boolean);
    if (txt > 120 || im.length !== 1) textual++; else imgs.push(rel(h, im[0]));
  }
  const book = !spine.length || textual > Math.max(2, spine.length * 0.2) || !imgs.length;
  return { names, opfPath, spine, title, author, rtl, cover, imgs, book, toc: await epubToc(file, opf, opfPath, man, rd).catch(() => []) };
}
async function epubToc(file, opf, opfPath, man, rd) {
  const nav = Object.values(man).find(x => /\bnav\b/.test(x.props));
  if (nav) { const x = await rd(nav.href); const n = (/<nav[^>]*toc[\s\S]*?<\/nav>/i.exec(x) || [x])[0]; return (n.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || []).map(a => ({ t: a.replace(/<[^>]+>/g, '').trim(), h: rel(nav.href, attr(a, 'href')) })).filter(x => x.t).slice(0, 500); }
  const ncxId = attr((/<spine\b[^>]*>/i.exec(opf) || [''])[0], 'toc'); const ncx = man[ncxId] || Object.values(man).find(x => /ncx/.test(x.type));
  if (!ncx) return [];
  const x = await rd(ncx.href);
  return (x.match(/<navPoint\b[\s\S]*?<content[^>]*>/gi) || []).map(p => ({ t: ((/<text>([\s\S]*?)<\/text>/i.exec(p) || [])[1] || '').trim(), h: rel(ncx.href, attr((/<content[^>]*>/i.exec(p) || [''])[0], 'src')) })).filter(x => x.t).slice(0, 500);
}
// ---------- TIFF ----------
function tiffToPng(buf, k = 0) {
  const UTIF = require('utif'); const ifds = UTIF.decode(buf); const f = ifds[Math.min(k, ifds.length - 1)]; UTIF.decodeImage(buf, f, ifds);
  const rgba = Buffer.from(UTIF.toRGBA8(f)); const { width: w, height: h } = f;
  for (let i = 0; i < rgba.length; i += 4) { const r = rgba[i]; rgba[i] = rgba[i + 2]; rgba[i + 2] = r; } // RVBA → BVRA
  return require('electron').nativeImage.createFromBitmap(rgba, { width: w, height: h }).toPNG();
}
function tiffCount(buf) { try { return require('utif').decode(buf).filter(f => f.t256).length || 1; } catch { return 1; } }

// ---------- ouverture ----------
// pages d'une source : images (dans l'ordre naturel), chapitres = dossiers, et archives incluses = chapitres
async function collect(file, kind, depth = 0) {
  if (kind === 'gz' || kind === 'bz2' || kind === 'xz') { const f = await unpackStream(file, kind); return collect(f, kindOf(f), depth); }
  const names = await entries(file, kind);
  const src = { file, kind };
  let pages = names.filter(n => IMG.test(n)).sort(natural).map(n => ({ s: src, n, ch: path.dirname(n.replace(/\\/g, '/')) }));
  const info = names.find(n => /(^|[\\/])comicinfo\.xml$/i.test(n));
  let meta = {};
  if (info) try { meta = comicInfo((await readEntry(file, kind, info)).toString('utf8')); } catch {}
  const inner = names.filter(n => ARCH.test(n) || (/\.epub$/i.test(n) && depth === 0)).sort(natural);
  if (inner.length && depth < 2) {
    const list = kind === 'dir' ? inner.map(n => ({ n, f: path.join(file, n) })) : await unpackInner(file, kind, inner);
    for (const { n, f } of list) {
      try {
        const k = kindOf(f); if (k === 'pdf') continue;
        const sub = k === 'epub' ? await epubPages(f) : (await collect(f, k, depth + 1)).pages;
        const ch = n.replace(/\.[^.\\/]+$/, '').replace(/\\/g, '/');
        pages.push(...sub.map(p => ({ ...p, ch: ch + (p.ch && p.ch !== '.' ? '/' + p.ch : '') })));
      } catch {}
    }
    pages.sort((a, b) => natural(a.ch, b.ch) || natural(a.n, b.n));
  }
  // TIFF à plusieurs pages dans un dossier : chaque page devient une page
  return { pages, meta };
}
async function epubPages(file) { const e = await epubOpen(file); if (e.book) return []; const src = { file, kind: 'zip' }; return e.imgs.map(n => ({ s: src, n, ch: '.' })); }
function chaptersOf(pages) {
  const out = []; let last = null;
  pages.forEach((p, i) => { const c = p.ch || '.'; if (c !== last) { out.push({ name: c === '.' ? '' : c.split('/').pop(), path: c, start: i }); last = c; } });
  return out.length > 1 ? out : [];
}
const keyOf = f => crypto.createHash('sha1').update(f).digest('hex').slice(0, 16);

// 1.7.1 : une image ouverte avec DrYAE (Explorateur, « Ouvrir avec ») : toutes les images de son dossier, en commençant par elle
function registerImage(file) {
  file = path.resolve(file); const dir = path.dirname(file), base = path.basename(file);
  let id = [...open].find(([, c]) => c.path === dir && c.kind === 'imgs')?.[0];
  if (!id) {
    const names = fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile() && IMG.test(e.name)).map(e => e.name).sort(natural);
    if (!names.includes(base)) names.unshift(base);
    const src = { file: dir, kind: 'dir' };
    id = crypto.randomBytes(9).toString('hex');
    open.set(id, { path: dir, kind: 'imgs', pages: names.map(n => ({ s: src, n, ch: '.' })), name: path.basename(dir) || dir, image: true, key: keyOf('img:' + dir), meta: {} });
  }
  const c = open.get(id);
  return { id, name: c.name, count: c.pages.length, start: Math.max(0, c.pages.findIndex(p => p.n === base)) };
}
async function register(file) {
  file = path.resolve(file);
  const st = fs.statSync(file);
  for (const [id, c] of open) if (c.path === file && c.mtime === st.mtimeMs) return { id, name: c.name, count: c.pages.length, book: !!c.book, pdf: c.kind === 'pdf', key: c.key };
  let kind;
  try { kind = st.isFile() && IMG.test(file) && !TIF.test(file) ? 'img' : kindOf(file); }
  catch (e) { if (e instanceof Unsupported) throw new Error('le format ACE (.cba, .ace) n\'est pas pris en charge : convertissez ce fichier en .cbz (avec un convertisseur de BD) puis rouvrez-le'); throw new Error('format non reconnu (cbz, cbr, cb7, cbt, zip, rar, 7z, tar, epub, pdf, tiff ou dossier d\'images)'); }
  if (kind === 'img') return registerImage(file);
  const id = crypto.randomBytes(9).toString('hex');
  const name = path.basename(file).replace(/\.(cb[zr7t]|zip|rar|7z|tar|tgz|tbz2?|txz|gz|bz2|xz|cab|lzh|lha|arj|epub|pdf|tiff?)$/i, '').replace(/\.tar$/i, '');
  const base = { path: file, mtime: st.mtimeMs, kind, name, key: keyOf(file), meta: {} };
  if (kind === 'pdf') { open.set(id, { ...base, pages: [] }); return { id, name, count: 0, pdf: true, key: base.key }; }
  if (kind === 'tiff') {
    const buf = await fs.promises.readFile(file); const n = tiffCount(buf); const src = { file, kind: 'tiff' };
    open.set(id, { ...base, pages: Array.from({ length: n }, (_, k) => ({ s: src, n: String(k), ch: '.' })) });
    return { id, name, count: n, key: base.key };
  }
  if (kind === 'epub') {
    const e = await epubOpen(file);
    const meta = { title: e.title, writer: e.author, rtl: e.rtl };
    if (e.book) { open.set(id, { ...base, name: e.title || name, pages: [], book: e, meta }); return { id, name: e.title || name, count: 0, book: true, key: base.key }; }
    const src = { file, kind: 'zip' };
    open.set(id, { ...base, name: e.title || name, pages: e.imgs.map(n => ({ s: src, n, ch: '.' })), meta });
    return { id, name: e.title || name, count: e.imgs.length, key: base.key };
  }
  const { pages, meta } = await collect(file, kind);
  if (!pages.length) throw new Error('aucune image dans ce fichier');
  const nm = meta.series ? meta.series + (meta.number ? ' #' + meta.number : '') + (meta.title ? ' — ' + meta.title : '') : name;
  open.set(id, { ...base, name: nm, pages, meta });
  return { id, name: nm, count: pages.length, key: base.key };
}
function info(id) {
  const c = open.get(id); if (!c) return null;
  return { name: c.name, count: c.pages.length, key: c.key, image: !!c.image, pdf: c.kind === 'pdf', book: !!c.book, pages: c.pages.map(p => path.basename(p.n)), chapters: chaptersOf(c.pages), meta: c.meta || {}, file: c.path };
}
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', xhtml: 'application/xhtml+xml', html: 'text/html', htm: 'text/html', css: 'text/css', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', pdf: 'application/pdf' };
const mimeOf = n => MIME[(/\.(\w+)$/.exec(n) || [])[1]?.toLowerCase()] || 'application/octet-stream';
async function page(id, i) {
  const c = open.get(id); if (!c) throw new Error('fichier non ouvert');
  i = Math.max(0, Math.min(c.pages.length - 1, i | 0));
  const k = id + '|' + i; if (cache.has(k)) return cache.get(k);
  const p = c.pages[i]; let buf, mime = mimeOf(p.n);
  if (p.s.kind === 'tiff') { buf = tiffToPng(await fs.promises.readFile(p.s.file), +p.n); mime = 'image/png'; }
  else { buf = await readEntry(p.s.file, p.s.kind, p.n); if (TIF.test(p.n)) { buf = tiffToPng(buf, 0); mime = 'image/png'; } }
  const r = { buf, name: p.n, mime };
  cache.set(k, r); if (cache.size > 60) cache.delete(cache.keys().next().value);
  return r;
}
// fichier d'un livre EPUB (pages, images, styles) ou le PDF entier
async function resource(id, p) {
  const c = open.get(id); if (!c) throw new Error('fichier non ouvert');
  if (c.kind === 'pdf') return { buf: await fs.promises.readFile(c.path), mime: 'application/pdf' };
  if (!c.book) throw new Error('pas un livre');
  p = path.posix.normalize(String(p || '')).replace(/^\/+/, '');
  if (!c.book.names.includes(p)) throw new Error('introuvable');
  return { buf: await readEntry(c.path, 'zip', p), mime: mimeOf(p) };
}
function bookInfo(id) { const c = open.get(id); if (!c?.book) return null; const b = c.book; return { name: c.name, key: c.key, author: b.author, spine: b.spine, toc: b.toc, rtl: b.rtl }; }
// première page en petite image (bibliothèque, Explorateur)
async function cover(file, size = 360) {
  const r = await register(file); const c = open.get(r.id);
  let buf;
  if (c.book) { const cv = c.book.cover || c.book.imgs[0]; if (!cv) return null; buf = await readEntry(c.path, 'zip', cv); if (TIF.test(cv)) buf = tiffToPng(buf); }
  else if (c.kind === 'pdf') return null;
  else buf = (await page(r.id, 0)).buf;
  const img = require('electron').nativeImage.createFromBuffer(buf); if (img.isEmpty()) return null;
  const s = img.getSize(); const w = Math.min(size, s.width);
  return img.resize({ width: w, quality: 'good' }).toJPEG(82);
}
// 1.7.5 (proposition n° 8, d'après CDisplayEx) : exporter une BD ouverte en PDF (une page par image) ou en dossier d'images.
// Rien n'est recompressé pour les images déjà en JPEG/PNG ; les autres formats passent par nativeImage (déjà fourni).
const IMG_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'];
async function exportComic(id, fmt, dest, onProgress) {
  const c = open.get(id); if (!c) throw new Error('fichier non ouvert');
  if (c.book || c.kind === 'pdf') throw new Error('export disponible seulement pour les BD en images (cbz, cbr…)');
  const { nativeImage } = require('electron');
  const N = c.pages.length; if (!N) throw new Error('aucune page');
  if (fmt === 'pdf') {
    const { imagesToPdf } = require('./pdf-images');
    const jpegs = [];
    for (let i = 0; i < N; i++) {
      const r = await page(id, i);
      let j = r.mime === 'image/jpeg' ? r.buf : null;
      if (!j) { const img = nativeImage.createFromBuffer(r.buf); if (img.isEmpty()) continue; j = img.toJPEG(88); }
      jpegs.push(j); onProgress?.(i + 1, N);
    }
    if (!jpegs.length) throw new Error('aucune image lisible');
    const { pdf } = imagesToPdf(jpegs);
    await fs.promises.writeFile(dest, pdf);
    return { n: jpegs.length, file: dest };
  }
  await fs.promises.mkdir(dest, { recursive: true });
  const pad = String(N).length;
  for (let i = 0; i < N; i++) {
    const r = await page(id, i);
    let ext = path.extname(r.name).toLowerCase(); let buf = r.buf;
    if (!IMG_EXT.includes(ext)) { const img = nativeImage.createFromBuffer(r.buf); buf = img.isEmpty() ? r.buf : img.toJPEG(90); ext = img.isEmpty() ? (ext || '.img') : '.jpg'; }
    await fs.promises.writeFile(path.join(dest, String(i + 1).padStart(pad, '0') + ext), buf);
    onProgress?.(i + 1, N);
  }
  return { n: N, dir: dest };
}
const isComic = f => new RegExp('\\.(' + EXTS.filter(e => !['pdf', 'tif', 'tiff'].includes(e)).join('|') + '|cba)$', 'i').test(f || '');

module.exports = { register, info, page, resource, bookInfo, cover, mimeOf, isComic, IMG, ARCH, EXTS, kindOf, comicInfo, open, exportComic };
