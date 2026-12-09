// 1.7.5 : récupération des liens d'un site (page en cours, puis pages du même site sur 1 ou 2 niveaux)
// et classement des liens par type de fichier. Fonctions sans Electron : testées directement.

const CATS = {
  video: 'mp4 mkv webm avi mov wmv flv m4v 3gp ts mpg mpeg m3u8 mpd',
  audio: 'mp3 m4a aac flac wav ogg opus wma',
  image: 'jpg jpeg png gif webp avif bmp svg tif tiff ico heic',
  document: 'pdf doc docx xls xlsx ppt pptx odt ods odp txt rtf epub mobi cbz cbr csv',
  archive: 'zip rar 7z tar gz tgz bz2 xz iso',
  program: 'exe msi apk appx msix dmg deb rpm bat cmd',
  torrent: 'torrent',
  subtitle: 'srt vtt ass ssa',
};
const EXT2CAT = {}; for (const [c, l] of Object.entries(CATS)) for (const e of l.split(' ')) EXT2CAT[e] = c;
// pages web (à suivre pour le niveau suivant, jamais proposées comme fichiers)
const PAGE_EXT = new Set(['', 'html', 'htm', 'php', 'asp', 'aspx', 'jsp', 'cfm', 'shtml']);

function extOf(u) {
  try { const p = new URL(u).pathname; const m = p.match(/\.([a-z0-9]{1,5})$/i); return m ? m[1].toLowerCase() : ''; } catch { return ''; }
}
function classify(u) {
  if (/^magnet:/i.test(u)) return 'torrent';
  const e = extOf(u);
  if (EXT2CAT[e]) return EXT2CAT[e];
  // adresse qui cache le fichier dans ses paramètres (…/get?file=film.mp4)
  try { const q = decodeURIComponent(new URL(u).search); const m = q.match(/\.([a-z0-9]{2,5})(?:&|$|\b)/i); if (m && EXT2CAT[m[1].toLowerCase()]) return EXT2CAT[m[1].toLowerCase()]; } catch {}
  return PAGE_EXT.has(e) ? 'page' : 'other';
}
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// même site : même nom de domaine principal (cdn.exemple.com et www.exemple.com vont ensemble)
function siteOf(u) { const h = hostOf(u); const p = h.split('.'); return p.length > 2 && !/^\d+$/.test(p[p.length - 1]) ? p.slice(-2).join('.') : h; }

const decodeEnt = s => s.replace(/&amp;/g, '&').replace(/&#38;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// liens d'une page HTML (sans l'exécuter) : liens, images, vidéos, sons, sources, srcset, data-src, og:video, styles
function extractLinks(html, base) {
  const out = new Map();
  const add = (raw, text, from) => {
    if (!raw) return; raw = decodeEnt(String(raw).trim());
    if (!raw || /^(javascript|mailto|tel|data|blob|about):/i.test(raw) || raw.startsWith('#')) return;
    let u; try { u = new URL(raw, base).href.replace(/#.*$/, ''); } catch { return; }
    if (!/^(https?:|magnet:)/i.test(u)) return;
    const o = out.get(u); if (o) { if (!o.text && text) o.text = text; return; }
    out.set(u, { url: u, text: (text || '').replace(/\s+/g, ' ').trim().slice(0, 120), cat: classify(u), from });
  };
  const s = String(html || '');
  // <base href> de la page
  const bm = s.match(/<base\s[^>]*href\s*=\s*["']([^"']+)["']/i); if (bm) { try { base = new URL(decodeEnt(bm[1]), base).href; } catch {} }
  for (const m of s.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]{0,400}?)<\/a>/gi)) add(m[1] ?? m[2] ?? m[3], m[4].replace(/<[^>]+>/g, ' '), 'lien');
  for (const m of s.matchAll(/<(?:img|video|audio|source|track|embed|iframe)\b[^>]*?\b(?:src|data-src|data-original|data-lazy-src|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) add(m[1] ?? m[2], '', 'média');
  for (const m of s.matchAll(/\b(?:srcset|data-srcset)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) for (const p of (m[1] ?? m[2]).split(',')) add(p.trim().split(/\s+/)[0], '', 'image');
  for (const m of s.matchAll(/<meta\b[^>]*?(?:property|name)\s*=\s*["'](?:og:video(?::url|:secure_url)?|og:audio|og:image|twitter:player:stream)["'][^>]*?content\s*=\s*["']([^"']+)["']/gi)) add(m[1], '', 'média');
  for (const m of s.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/gi)) if (/\.(jpe?g|png|gif|webp|avif|svg)(\?|$)/i.test(m[1])) add(m[1], '', 'image');
  // adresses de fichiers écrites en clair dans le texte ou dans les scripts (lecteurs vidéo)
  for (const m of s.matchAll(/https?:\\?\/\\?\/(?:[^\s"'<>()\\]|\\\/)+?\.(?:mp4|m3u8|mpd|webm|mkv|mp3|m4a|zip|rar|7z|pdf|apk|exe|torrent)(?:\?(?:[^\s"'<>()\\]|\\\/)*)?(?=["'\s<>()\\]|$)/gi)) add(m[0].replace(/\\\//g, '/'), '', 'texte');
  for (const m of s.matchAll(/magnet:\?xt=urn:[a-z0-9]+:[a-z0-9]{20,}[^\s"'<>]*/gi)) add(decodeEnt(m[0]), '', 'lien');
  return [...out.values()];
}

// parcourt le site : niveau 1 = la page, niveau 2 = + les pages liées, niveau 3 = + les pages liées à celles-ci
// fetchPage(url) → texte HTML (ou null) ; s'arrête à maxPages pages lues et peut être interrompu (o.stop())
async function crawl(fetchPage, start, o = {}) {
  const level = Math.max(1, Math.min(3, +o.level || 1));
  const maxPages = Math.max(1, Math.min(200, +o.maxPages || (level === 1 ? 1 : level === 2 ? 30 : 80)));
  const same = o.sameSite !== false, site = siteOf(start);
  const found = new Map(), seen = new Set([start.replace(/#.*$/, '')]);
  let wave = [{ url: start, html: o.firstHtml }], pages = 0;
  for (let lv = 1; lv <= level && wave.length; lv++) {
    const next = [];
    for (const p of wave) {
      if (o.stop?.() || pages >= maxPages) break;
      let html = p.html; if (html == null) { try { html = await fetchPage(p.url); } catch { html = null; } }
      pages++; o.progress?.(pages, maxPages);
      if (!html) continue;
      for (const l of extractLinks(html, p.url)) {
        if (l.cat === 'page') {
          if (lv < level && !seen.has(l.url) && /^https?:/.test(l.url) && (!same || siteOf(l.url) === site) && !/\/(login|logout|signin|signup|register|cart|account)\b/i.test(l.url)) { seen.add(l.url); next.push({ url: l.url }); }
          continue;
        }
        if (same && o.filesSameSite && siteOf(l.url) !== site) continue;
        if (!found.has(l.url)) found.set(l.url, { ...l, level: lv, page: p.url });
      }
    }
    wave = next;
  }
  return { links: [...found.values()], pages };
}

// 1.7.5 (perso) : nom du fichier tiré du texte du lien (« Cours de physique chapitre 3.pdf »)
// null si le texte ne dit rien (« Télécharger », « ici », adresse…) : le nom vient alors de l'adresse comme avant
const GENERIC = /^(t[ée]l[ée]charger|download|dl|get|ici|here|lien|link|cliquez ici|click here|voir|view|open|ouvrir|fichier|file|pdf|mp4|mp3|zip|miroir|mirror|serveur \d+|server \d+|\d+)$/i;
function nameFromText(text, url) {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  // extension connue (dans l'adresse ou ses paramètres) ; sinon DrYAE l'ajoute d'après le type envoyé par le serveur
  let e = extOf(url); if (!EXT2CAT[e]) { e = ''; try { const m = decodeURIComponent(new URL(url).search).match(/\.([a-z0-9]{2,5})(?:&|$|\b)/i); if (m && EXT2CAT[m[1].toLowerCase()]) e = m[1].toLowerCase(); } catch {} }
  if (/^magnet:/i.test(url) || t.length < 3 || GENERIC.test(t) || /^(https?:|www\.)/i.test(t)) return null;
  t = t.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 150);
  if (t.length < 3) return null;
  if (!e) return t;
  return new RegExp('\\.' + e + '$', 'i').test(t) ? t : t + '.' + e;
}
// 1.7.5 (perso) : liens contenus dans un texte copié (un par ligne ou mélangés au texte)
function linksInText(s) {
  const out = []; const seen = new Set();
  for (const m of String(s || '').matchAll(/(https?:\/\/[^\s"'<>]+|magnet:\?[^\s"'<>]+)/gi)) {
    const u = m[1].replace(/[),.;:!?\]]+$/, ''); if (seen.has(u)) continue; seen.add(u); out.push(u);
  }
  return out;
}

module.exports = { CATS, classify, extOf, siteOf, extractLinks, crawl, nameFromText, linksInText };
