// Pages internes du navigateur DrYAE (dryae://history, dryae://passwords…).
// Elles s'ouvrent dans un onglet. Seules ces pages reçoivent le pont « dryae » (voir page-preload.js),
// et le processus principal vérifie l'adresse de la page à chaque appel : un site web ne peut pas s'en servir.
const { protocol, ipcMain, webContents } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PDFJS = path.join(ROOT, '..', 'assets', 'pdfjs');
const DIRS = { _doc: path.join(ROOT, '..', 'docs'), '': path.join(ROOT, 'pages'), _shared: path.join(ROOT, 'shared'), _ui: path.join(ROOT, 'ui'), _assets: path.join(ROOT, '..', 'assets') };
const PAGES = ['history', 'bookmarks', 'passwords', 'extensions', 'settings', 'downloads', 'danger', 'https', 'tasks', 'reading', 'shortcuts', 'guide'];
const TYPES = { '.mjs': 'text/javascript; charset=utf-8', '.ftl': 'text/plain; charset=utf-8', '.json': 'application/json', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.icc': 'application/octet-stream', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };

function registerScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: 'dryae', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
}

function resolve(u) {
  let x; try { x = new URL(u); } catch { return null; }
  const page = x.hostname;
  // lecteur PDF (pdf.js) : dryae://pdf/web/viewer.html, dryae://pdf/build/…
  if (page === 'pdf') { const f = path.normalize(path.join(PDFJS, decodeURIComponent(x.pathname || '/'))); return f.startsWith(PDFJS + path.sep) ? f : null; }
  if (!PAGES.includes(page)) return null;
  let p = decodeURIComponent(x.pathname || '/');
  if (p === '/' || p === '') return path.join(DIRS[''], page + '.html');
  const parts = p.split('/').filter(Boolean);
  let base = DIRS[''];
  if (DIRS[parts[0]] && parts[0]) { base = DIRS[parts[0]]; parts.shift(); }
  const f = path.normalize(path.join(base, ...parts));
  if (!f.startsWith(base + path.sep)) return null; // pas de « ../ »
  return f;
}

const BD_DIR = path.join(ROOT, 'pages', 'bd');
async function bdRequest(url) {
  const C = require('./comics'); const x = new URL(url); const id = (x.searchParams.get('id') || '').replace(/[^a-f0-9]/g, '');
  const csp = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' data: blob:; worker-src 'self' blob:; font-src 'self' data:; frame-src 'self'";
  try {
    if (x.pathname === '/_list') { const i = C.info(id); return i ? new Response(JSON.stringify(i), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }) : new Response('{}', { status: 404 }); }
    if (x.pathname === '/_img') { if (!C.info(id)) return new Response('', { status: 404 }); const r = await C.page(id, +x.searchParams.get('i') || 0); return new Response(r.buf, { headers: { 'content-type': r.mime || C.mimeOf(r.name), 'cache-control': 'max-age=3600' } }); }
    // 1.7.3 : PDF lu comme une BD (pages dessinées par pdf.js dans le lecteur) ; livres EPUB (pages du livre, sans script)
    // livres : dryae://bd/_res/<numéro>/<chemin dans le livre> (les liens et images du livre restent relatifs)
    const rm = /^\/_res\/([a-f0-9]+)\/(.+)$/.exec(x.pathname);
    if (x.pathname === '/_file' || rm) {
      const r = await C.resource(rm ? rm[1] : id, rm ? decodeURIComponent(rm[2]) : '');
      const h = { 'content-type': /^(text|application\/xhtml)/.test(r.mime) ? r.mime + '; charset=utf-8' : r.mime, 'cache-control': 'no-store' };
      if (/html/.test(r.mime)) h['content-security-policy'] = "default-src 'self' data:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'";
      return new Response(r.buf, { headers: h });
    }
    // 1.7.3 : bibliothèque (page où l'on s'est arrêté, marque-pages) et fichier suivant du même dossier
    if (x.pathname === '/_progress' || x.pathname === '/_mark') { if (!C.info(id)) return new Response('', { status: 404 }); const L = require('./library'); if (x.pathname === '/_progress') L.progress(id, +x.searchParams.get('i') || 0, +x.searchParams.get('n') || 0); else L.mark(id, +x.searchParams.get('i') || 0, x.searchParams.get('on') === '1'); return new Response('{}', { headers: { 'content-type': 'application/json' } }); }
    if (x.pathname === '/_next' || x.pathname === '/_prev') {
      const i = C.info(id); const Lb = require('./library'); const nf = i && i.file && !i.image ? (x.pathname === '/_next' ? Lb.nextOf(i.file) : Lb.prevOf(i.file)) : null;
      if (!nf) return new Response('{}', { headers: { 'content-type': 'application/json' } });
      // ouvert seulement quand on y va (le lecteur demande « _next » puis suit le lien) : numéro donné maintenant
      try { const r = await C.register(nf); return new Response(JSON.stringify({ id: r.id, name: r.name, book: !!r.book }), { headers: { 'content-type': 'application/json' } }); } catch { return new Response('{}', { headers: { 'content-type': 'application/json' } }); }
    }
    // 1.7.4 : « Lire comme un document » (un PDF ouvert dans le lecteur de BD → lecteur PDF, même page)
    if (x.pathname === '/_asdoc') { const i = C.info(id); if (i && i.file && /\.pdf$/i.test(i.file) && global.DRYAE_ASDOC) global.DRYAE_ASDOC(i.file, +x.searchParams.get('p') || 1); return new Response('{}', { headers: { 'content-type': 'application/json' } }); }
    if (x.pathname === '/_theme') { let t = {}; try { t = global.DRYAE_THEMEFN ? global.DRYAE_THEMEFN() : {}; } catch {} return new Response(JSON.stringify({ mode: t.mode, accent: t.accent }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }); }
    // 1.7.5 (proposition n° 8) : exporter la BD ouverte en PDF ou en dossier d'images
    if (x.pathname === '/_export') {
      const i = C.info(id); if (!i) return new Response('{}', { status: 404 });
      const fmt = x.searchParams.get('fmt') === 'images' ? 'images' : 'pdf';
      const { dialog, BrowserWindow } = require('electron');
      const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
      const base = String(i.name || 'BD').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 100) || 'BD';
      const json = o => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
      let dest;
      if (fmt === 'pdf') { const r = await dialog.showSaveDialog(win, { title: (global.DRYAE_T || (s => s))('Enregistrer la BD en PDF'), defaultPath: base + '.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] }); if (r.canceled || !r.filePath) return json({ canceled: true }); dest = r.filePath; }
      else { const r = await dialog.showOpenDialog(win, { title: (global.DRYAE_T || (s => s))('Choisir un dossier pour les images'), properties: ['openDirectory', 'createDirectory'] }); if (r.canceled || !r.filePaths[0]) return json({ canceled: true }); dest = path.join(r.filePaths[0], base); }
      try { const res = await C.exportComic(id, fmt, dest); return json({ ok: true, ...res }); }
      catch (e) { return json({ ok: false, error: String(e.message || e) }); }
    }
    if (x.pathname === '/_book') { const i = C.bookInfo(id); return i ? new Response(JSON.stringify(i), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }) : new Response('{}', { status: 404 }); }
    // pdf.js (déjà fourni pour le lecteur PDF) servi aussi au lecteur de BD
    if (x.pathname.startsWith('/_pdfjs/')) { const f = path.normalize(path.join(PDFJS, 'build', decodeURIComponent(x.pathname.slice(8)))); if (!f.startsWith(path.join(PDFJS, 'build') + path.sep) || !fs.existsSync(f)) return new Response('', { status: 404 }); return new Response(await fs.promises.readFile(f), { headers: { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'text/javascript; charset=utf-8', 'cache-control': 'max-age=3600' } }); }
    const f = path.normalize(path.join(BD_DIR, decodeURIComponent(x.pathname === '/' ? '/viewer.html' : x.pathname)));
    if (!f.startsWith(BD_DIR + path.sep) || !fs.existsSync(f)) return new Response('Page introuvable', { status: 404 });
    let body = await fs.promises.readFile(f);
    // textes de la page dans la langue de DrYAE (la page n'a pas accès au reste de DrYAE)
    if (/\.(html|js)$/.test(f) && global.DRYAE_T) {
      const T = global.DRYAE_T; let t = body.toString('utf8');
      if (f.endsWith('.html')) t = t.replace(/>([^<>{}]*\p{L}[^<>{}]*)</gu, (m, a) => '>' + T(a.trim()) + '<').replace(/title="([^"]+)"/g, (m, a) => 'title="' + T(a).replace(/"/g, '&quot;') + '"');
      else t = t.replace(/tr\('([^']+)'\)/g, (m, a) => JSON.stringify(T(a)));
      body = Buffer.from(t);
    }
    return new Response(body, { headers: { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', 'content-security-policy': csp } });
  } catch (e) { return new Response(String(e.message || e), { status: 500 }); }
}

const ASR_DIRS = { '': path.join(ROOT, 'pages', 'asr'), tf: path.join(ROOT, '..', 'assets', 'transformers'), ort: (() => { try { return path.dirname(require.resolve('onnxruntime-web')); } catch { return path.join(ROOT, '..', 'node_modules', 'onnxruntime-web', 'dist'); } })() };
async function asrRequest(url) {
  const x = new URL(url); const parts = decodeURIComponent(x.pathname).split('/').filter(Boolean);
  let base = ASR_DIRS[''];
  if (parts[0] === 'models') { base = path.join(require('electron').app.getPath('userData'), 'asr-models'); parts.shift(); }
  else if (ASR_DIRS[parts[0]] && parts[0]) { base = ASR_DIRS[parts[0]]; parts.shift(); }
  const f = path.normalize(path.join(base, ...parts));
  if (!f.startsWith(base + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('', { status: 404 });
  const ext = path.extname(f).toLowerCase();
  const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json' }[ext] || 'application/octet-stream';
  return new Response(await fs.promises.readFile(f), { headers: { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; connect-src 'self' data: blob:; worker-src 'self' blob:" } });
}
function handleSession(ses) {
  if (ses._dryaePages) return;
  ses._dryaePages = true;
  try {
    ses.protocol.handle('dryae', async req => {
      // fichier PDF demandé par le lecteur : lu avec la session du navigateur (cookies du site)
      if (/^dryae:\/\/pdf\/_get\?/.test(req.url)) {
        const u = new URL(req.url).searchParams.get('u') || '';
        if (!/^(https?|file):/.test(u)) return new Response('adresse refusée', { status: 400 });
        try { const r = await ses.fetch(u); return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/pdf' } }); } catch (e) { return new Response(String(e.message || e), { status: 502 }); }
      }
      // 1.7.0 : lecteur de BD (dryae://bd/…) : seulement les fichiers ouverts par l'utilisateur
      if (/^dryae:\/\/bd\//.test(req.url)) return bdRequest(req.url);
      // 1.7.3 : reconnaissance de la parole (fenêtre cachée) : page, transformers.js, ONNX Runtime, modèle téléchargé
      if (/^dryae:\/\/asr\//.test(req.url)) return asrRequest(req.url);
      // 1.7.5 (perso) : page verrouillée (mots de passe, historique) : page de déverrouillage à la place
      let f = resolve(req.url);
      try { const x = new URL(req.url); if ((x.pathname === '/' || x.pathname === '') && global.DRYAE_PAGE_LOCKED?.(x.hostname)) f = path.join(DIRS[''], 'lock.html'); } catch {}
      if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('Page introuvable', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      const body = await fs.promises.readFile(f);
      return new Response(body, { status: 200, headers: { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store',
        'content-security-policy': /^dryae:\/\/pdf\//.test(req.url) ? "default-src 'self' dryae: blob: data:; script-src 'self' dryae: 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' dryae:; img-src * data: blob:; connect-src 'self' dryae: blob: data:; worker-src 'self' dryae: blob:; font-src 'self' dryae: data:" : "default-src 'self' dryae:; img-src * data: blob: crx:; style-src 'self' 'unsafe-inline' dryae:; script-src 'self' dryae:; connect-src 'self' dryae:" } });
    });
  } catch (e) { console.error('dryae protocol', e.message); }
}

// un appel n'est accepté que s'il vient du cadre principal d'une page dryae:// affichée dans un onglet
function trusted(e) {
  const f = e.senderFrame;
  if (!f || f !== e.sender.mainFrame) return false;
  if (!/^dryae:\/\//.test(f.url || '') || /^dryae:\/\/pdf\//.test(f.url || '')) return false; // le lecteur PDF n'a pas accès au pont
  return e.sender.getType() === 'webview';
}

const handlers = new Map();
function on(name, fn) { handlers.set(name, fn); }
ipcMain.handle('dp', async (e, name, ...args) => {
  if (!trusted(e)) throw new Error('refusé');
  const fn = handlers.get(name);
  if (!fn) throw new Error('inconnu : ' + name);
  module.exports.sender = e.sender; // page qui appelle (lu tout de suite par la fonction appelée)
  return fn(...args);
});
// envoi d'un événement à toutes les pages internes ouvertes
function broadcast(name, data) {
  for (const wc of webContents.getAllWebContents()) {
    try { if (!wc.isDestroyed() && wc.getType() === 'webview' && /^dryae:\/\//.test(wc.getURL())) wc.send('dp-ev', name, data); } catch {}
  }
}
const isPageUrl = u => /^dryae:\/\//i.test(String(u || ''));

module.exports = { registerScheme, handleSession, on, broadcast, isPageUrl, PAGES };
