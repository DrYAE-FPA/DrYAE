// DrYAE 1.7.3 — lecteur de livres EPUB (texte) : un chapitre à la fois, sans script du livre (page sans accès à DrYAE).
// Taille du texte, police, couleurs (clair, sépia, sombre), largeur ; la position est gardée (chapitre et endroit).
const $ = s => document.querySelector(s);
const id = (location.hash.slice(1).match(/^[a-f0-9]+/) || [''])[0];
let B = null, ch = 0;
const st = (() => { try { return localStorage; } catch { return null; } })();
const get = (k, d) => { try { return st?.getItem(k) ?? d; } catch { return d; } };
const set = (k, v) => { try { st?.setItem(k, v); } catch {} };
const T = window.DRYAE_T || {};
const tr = s => T[s] || s;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fr = $('#page');
const THEMES = { light: ['#ffffff', '#1d1d1f'], sepia: ['#f4ecd8', '#3b3024'], dark: ['#15171c', '#d9dce3'] };
async function load() {
  const r = await fetch('_book?id=' + id); if (!r.ok) { $('#title').textContent = tr('Fichier introuvable : rouvrez-le depuis le menu de DrYAE.'); return; }
  B = await r.json(); document.title = B.name + ' — DrYAE'; $('#title').textContent = B.name + (B.author ? ' — ' + B.author : '');
  $('#toc').innerHTML = (B.toc.length ? B.toc : B.spine.map((h, i) => ({ t: tr('Chapitre') + ' ' + (i + 1), h }))).map(x => `<option value="${esc(x.h)}">${esc(x.t)}</option>`).join('');
  $('#font').value = get('book.font', 'serif'); $('#theme').value = get('book.theme', 'sepia'); $('#width').value = get('book.width', '46em');
  const pos = (get('book.pos:' + B.key, '0:0') || '0:0').split(':');
  open(+pos[0] || 0, +pos[1] || 0);
}
const src = h => '_res/' + id + '/' + h.split('/').map(encodeURIComponent).join('/');
let wantY = 0;
function open(i, y = 0) { ch = Math.max(0, Math.min(B.spine.length - 1, i)); wantY = y; fr.src = src(B.spine[ch]); }
const doc = () => { try { return fr.contentDocument; } catch { return null; } };
function style() {
  const d = doc(); if (!d || !d.documentElement) return;
  const [bg, fg] = THEMES[$('#theme').value] || THEMES.sepia, size = +get('book.size', '112'), font = $('#font').value;
  let el = d.getElementById('dryae-book'); if (!el) { el = d.createElement('style'); el.id = 'dryae-book'; (d.head || d.documentElement).appendChild(el); }
  el.textContent = `html{background:${bg}!important}body{background:${bg}!important;color:${fg}!important;max-width:${$('#width').value};margin:0 auto!important;padding:28px 22px 80px!important;font-size:${size}%!important;line-height:1.6!important;${font === 'orig' ? '' : `font-family:${font === 'serif' ? 'Georgia,Cambria,"Times New Roman",serif' : '"Segoe UI",system-ui,sans-serif'}!important;`}}
  body *{color:inherit!important;background-color:transparent!important;max-width:100%}img,svg{max-width:100%!important;height:auto!important}a{color:#7c5cff!important}p{text-align:justify}`;
  fr.style.background = bg;
}
fr.addEventListener('load', () => {
  const d = doc(); if (!d) return;
  // lien vers un autre chapitre du livre : le chapitre affiché suit
  const m = /\/_res\/[a-f0-9]+\/(.+)$/.exec(decodeURIComponent(fr.contentWindow.location.pathname)); if (m) { const k = B.spine.indexOf(m[1]); if (k >= 0) ch = k; }
  style();
  const w = fr.contentWindow;
  requestAnimationFrame(() => { w.scrollTo(0, wantY * (d.documentElement.scrollHeight - w.innerHeight)); wantY = 0; upd(); });
  w.addEventListener('scroll', () => { clearTimeout(w._t); w._t = setTimeout(upd, 200); }, { passive: true });
  w.addEventListener('keydown', key);
  const sel = [...$('#toc').options].find(o => o.value.split('#')[0] === B.spine[ch]); if (sel) $('#toc').value = sel.value;
});
let progT = 0;
function upd() {
  const d = doc(), w = fr.contentWindow; if (!d || !w) return;
  const y = Math.max(0, Math.min(1, w.scrollY / Math.max(1, d.documentElement.scrollHeight - w.innerHeight)));
  set('book.pos:' + B.key, ch + ':' + y.toFixed(4));
  const total = (ch + y) / B.spine.length; $('#pbar i').style.width = (total * 100).toFixed(1) + '%'; $('#pct').textContent = Math.round(total * 100) + ' %';
  $('#num').textContent = `${ch + 1} / ${B.spine.length}`;
  clearTimeout(progT); progT = setTimeout(() => fetch(`_progress?id=${id}&i=${ch + (y > 0.97 ? 1 : 0)}&n=${B.spine.length + 1}`).catch(() => {}), 800);
}
function page(dir) {
  const d = doc(), w = fr.contentWindow; if (!d) return;
  const max = d.documentElement.scrollHeight - w.innerHeight;
  if (dir > 0 && w.scrollY >= max - 4) return ch + 1 < B.spine.length && open(ch + 1, 0);
  if (dir < 0 && w.scrollY <= 2) return ch > 0 && open(ch - 1, 1);
  w.scrollBy({ top: dir * w.innerHeight * 0.9, behavior: 'smooth' });
}
function key(e) {
  if (e.target && e.target.closest && e.target.closest('select')) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) { e.preventDefault(); page(1); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) { e.preventDefault(); page(-1); }
  else if (e.key === 'f' || e.key === 'F') full();
  else if (e.key === '+' || e.key === '=') size(8); else if (e.key === '-') size(-8);
}
addEventListener('keydown', key);
function size(d) { set('book.size', Math.max(70, Math.min(220, +get('book.size', '112') + d))); style(); }
$('#smaller').onclick = () => size(-8); $('#bigger').onclick = () => size(8);
['#font', '#theme', '#width'].forEach(s => ($(s).onchange = () => { set('book.' + s.slice(1), $(s).value); style(); $(s).blur(); }));
$('#prev').onclick = () => ch > 0 && open(ch - 1, 0); $('#next').onclick = () => ch + 1 < B.spine.length && open(ch + 1, 0);
$('#toc').onchange = () => { const h = $('#toc').value; const k = B.spine.indexOf(h.split('#')[0]); if (k >= 0) { ch = k; wantY = 0; fr.src = src(B.spine[k]) + (h.includes('#') ? '#' + h.split('#')[1] : ''); } $('#toc').blur(); };
function full() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen().catch(() => {}); }
document.addEventListener('fullscreenchange', () => document.body.classList.toggle('clean', !!document.fullscreenElement));
$('#bFull').onclick = full;
load();
