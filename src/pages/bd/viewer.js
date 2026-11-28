// DrYAE — lecteur de BD et de mangas (page sans accès à DrYAE : les images viennent de dryae://bd/_img)
// 1.7.3 : PDF lu comme une BD, chapitres, miniatures, chapitre suivant, double page intelligente, espace intelligent,
// loupe, réglages de l'image, défilement automatique, plein écran sans barre, marque-pages, ComicInfo (sens manga).
const $ = s => document.querySelector(s);
const hp = new URLSearchParams(location.hash.slice(1).replace(/^([a-f0-9]+)/, 'id=$1'));
const id = (hp.get('id') || '').replace(/[^a-f0-9]/g, ''), startAt = hp.has('p') ? +hp.get('p') : null; // 1.7.1 : p = image ouverte
let info = null, cur = 0, pdf = null;
const st = (() => { try { return localStorage; } catch { return null; } })();
const get = (k, d) => { try { return st?.getItem(k) ?? d; } catch { return d; } };
const set = (k, v) => { try { st?.setItem(k, v); } catch {} };
const T = window.DRYAE_T || {};
const tr = s => T[s] || s;
const imgs = () => [...document.querySelectorAll('#pages img')];
const mode = () => $('#mode').value, rtl = () => $('#dir').value === 'rtl';

async function load() {
  const r = await fetch('_list?id=' + id); if (!r.ok) { $('#title').textContent = tr('Fichier introuvable : rouvrez-le depuis le menu de DrYAE.'); return; }
  info = await r.json(); document.title = info.name + ' — DrYAE'; $('#title').textContent = info.name;
  let count = info.count;
  if (info.pdf) {
    // PDF : pages dessinées ici par pdf.js (déjà fourni avec DrYAE), une à une quand elles approchent
    const lib = await import('./_pdfjs/pdf.mjs');
    lib.GlobalWorkerOptions.workerSrc = './_pdfjs/pdf.worker.mjs';
    pdf = await lib.getDocument({ url: '_file?id=' + id, isEvalSupported: false }).promise;
    count = pdf.numPages; info.pages = Array.from({ length: count }, (_, i) => String(i + 1));
  }
  const box = $('#pages');
  for (let i = 0; i < count; i++) { const im = document.createElement('img'); im.alt = info.pages[i] || String(i + 1); im.dataset.i = i; im.decoding = 'async'; if (!pdf) { im.loading = i < 3 ? 'eager' : 'lazy'; im.src = '_img?id=' + id + '&i=' + i; } im.onload = () => { if (mode() === 'double') show(); }; box.appendChild(im); }
  if (pdf) { const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && drawPdf(+e.target.dataset.i)), { rootMargin: '150% 0px' }); imgs().forEach(im => io.observe(im)); }
  // chapitres (dossiers ou archives dans l'archive)
  if (info.chapters?.length) { const c = $('#chap'); c.hidden = false; c.innerHTML = info.chapters.map((x, k) => `<option value="${x.start}">${esc(x.name || tr('Chapitre') + ' ' + (k + 1))}</option>`).join(''); c.onchange = () => { go(+c.value, true); c.blur(); }; }
  // 1.7.1 : images ouvertes depuis l'ordinateur : une image à la fois, à la hauteur de l'écran (réglages gardés à part de ceux des BD)
  const K = info.image ? 'img.' : 'bd.';
  $('#mode').value = get(K + 'mode', info.image ? 'page' : 'scroll');
  $('#dir').value = get('bd.dir:' + info.key, info.meta?.rtl ? 'rtl' : get('bd.dir', 'ltr'));
  $('#fit').value = get(K + 'fit', info.image ? 'height' : 'width');
  look(); apply(); go(startAt != null ? startAt : +get('bd.pos:' + info.key, 0), true);
  drawMarks(); nextInfo();
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const drawing = new Set();
async function drawPdf(i) {
  const im = imgs()[i]; if (!pdf || !im || im.src || drawing.has(i)) return; drawing.add(i);
  try {
    const p = await pdf.getPage(i + 1), v1 = p.getViewport({ scale: 1 });
    const w = Math.min(2000, Math.max(900, (innerWidth || 1200) * (devicePixelRatio || 1))), v = p.getViewport({ scale: w / v1.width });
    const cv = document.createElement('canvas'); cv.width = Math.round(v.width); cv.height = Math.round(v.height);
    await p.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
    const b = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.9)); im.src = URL.createObjectURL(b);
  } catch { im.alt = tr('Page illisible'); } finally { drawing.delete(i); }
}
function apply() {
  const m = mode(), d = $('#dir').value, f = $('#fit').value;
  document.body.classList.remove(...[...document.body.classList].filter(c => /^(mode-|fit-|ltr$|rtl$)/.test(c)));
  document.body.classList.add('mode-' + m, 'fit-' + f, d);
  const K = info?.image ? 'img.' : 'bd.'; set(K + 'mode', m); set(K + 'fit', f); if (info) set('bd.dir:' + info.key, d);
  $('#bAuto').hidden = m !== 'scroll'; if (m !== 'scroll') autoStop();
  show();
}
// ---------- double page intelligente : couverture seule, pages larges (double page déjà dessinée) seules ----------
const wide = i => { const im = imgs()[i]; return !!(im && im.naturalWidth && im.naturalWidth > im.naturalHeight * 1.1); };
const spreadAt = i => (mode() !== 'double' ? 1 : (i === 0 || wide(i) || wide(i + 1) || i + 1 >= imgs().length) ? 1 : 2);
const step = () => spreadAt(cur);
function show() {
  const m = mode(), L = imgs(), n = spreadAt(cur);
  L.forEach((im, i) => { const on = m === 'scroll' || (i >= cur && i < cur + n); im.classList.toggle('on', on); im.classList.toggle('solo', n === 1); const ah = m !== 'scroll' && i >= cur + n && i < cur + n + 3; im.classList.toggle('ahead', ah); if (ah && !pdf) im.loading = 'eager'; if ((on || ah) && pdf) drawPdf(i); });
  $('#num').textContent = `${cur + 1} / ${L.length}`;
  if (info?.chapters?.length) { const c = info.chapters.filter(x => x.start <= cur).pop(); if (c) $('#chap').value = String(c.start); }
  $('#bMark').classList.toggle('on', marks().includes(cur));
  if (info) { set('bd.pos:' + info.key, cur); progress(); }
  const last = cur + n >= L.length;
  $('#end').classList.toggle('show', m !== 'scroll' && last && L.length > 0);
  if (m !== 'scroll' && last) endArm(); else if (m !== 'scroll') endDisarm();
  thumbsCur();
}
function go(i, jump) {
  const L = imgs(); if (!L.length) return;
  cur = Math.max(0, Math.min(L.length - 1, i));
  if (mode() === 'scroll') { if (jump) L[cur].scrollIntoView({ block: 'start' }); }
  else scrollTo(0, 0);
  show();
}
const fwd = () => { if (mode() !== 'scroll' && cur + step() >= imgs().length) return endGo(true); go(cur + step(), true); };
const back = () => { if (mode() !== 'double') return go(cur - 1, true); let j = cur - 1; if (j > 0 && spreadAt(j - 1) === 2) j--; go(j, true); };
$('#next').onclick = () => (rtl() ? back() : fwd());
$('#prev').onclick = () => (rtl() ? fwd() : back());
['#mode', '#dir', '#fit'].forEach(s => $(s).onchange = () => { if (s === '#dir') set('bd.dir', $('#dir').value); apply(); go(cur, true); $(s).blur(); });

// ---------- espace intelligent : descend d'un écran, puis passe à la page suivante quand on est en bas ----------
function space(backward) {
  const m = mode(), H = innerHeight * 0.85;
  if (m === 'scroll') { scrollBy({ top: backward ? -H : H, behavior: 'smooth' }); return; }
  const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 4, atTop = scrollY <= 2;
  if (!backward) { if (atBottom) fwd(); else scrollBy({ top: H, behavior: 'smooth' }); }
  else { if (atTop) { back(); requestAnimationFrame(() => scrollTo(0, document.documentElement.scrollHeight)); } else scrollBy({ top: -H, behavior: 'smooth' }); }
}
addEventListener('keydown', e => {
  if (e.target && e.target.closest && e.target.closest('select,input')) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key;
  if (k === 'ArrowRight') { e.preventDefault(); rtl() ? back() : fwd(); }
  else if (k === 'ArrowLeft') { e.preventDefault(); rtl() ? fwd() : back(); }
  else if (k === ' ') { e.preventDefault(); space(e.shiftKey); }
  else if (mode() !== 'scroll' && k === 'PageDown') { e.preventDefault(); fwd(); }
  else if (mode() !== 'scroll' && k === 'PageUp') { e.preventDefault(); back(); }
  else if (k === 'Home') { e.preventDefault(); go(0, true); }
  else if (k === 'End') { e.preventDefault(); go(1e9, true); }
  else if (k === 'm' || k === 'M') toggleThumbs();
  else if (k === 'b' || k === 'B') toggleMark();
  else if (k === 'z' || k === 'Z') lensToggle();
  else if (k === 'a' || k === 'A') autoToggle();
  else if (k === '+' || k === '=') autoSpeed(1);
  else if (k === '-') autoSpeed(-1);
  else if (k === 'f' || k === 'F') full();
  else if (k === 'Escape') { if (!$('#thumbs').hidden) toggleThumbs(false); ['#look', '#marks'].forEach(s => ($(s).hidden = true)); if (lensOn) lensToggle(); }
});
// en défilement continu : la page affichée est celle qui occupe le haut de l'écran
let tick = 0;
addEventListener('scroll', () => { if (mode() !== 'scroll') return; cancelAnimationFrame(tick); tick = requestAnimationFrame(() => { const L = imgs(); const k = L.findIndex(im => im.getBoundingClientRect().bottom > 80); if (k >= 0 && k !== cur) { cur = k; show(); } const e = $('#end'); if (!e.hidden && e.getBoundingClientRect().top < innerHeight - 40) endArm(); }); }, { passive: true });
// clic sur la moitié gauche / droite de la page : précédente / suivante (page par page)
$('#pages').addEventListener('click', e => { if (lensOn || mode() === 'scroll' || e.target.tagName !== 'IMG') return; const r = e.target.getBoundingClientRect(); const right = e.clientX > r.left + r.width / 2; rtl() !== right ? fwd() : back(); });

// ---------- progression (bibliothèque : « Continuer la lecture », lu / non lu) ----------
let progT = 0;
function progress() { clearTimeout(progT); progT = setTimeout(() => fetch(`_progress?id=${id}&i=${cur}&n=${imgs().length}`).catch(() => {}), 800); }

// ---------- fin du fichier : chapitre suivant (fichier suivant du même dossier) ----------
let nxt = null, endT = 0, endN = 0;
async function nextInfo() {
  try { nxt = await (await fetch('_next?id=' + id)).json(); } catch { nxt = null; }
  $('#end').hidden = false;
  if (nxt && nxt.name) { $('#endNext').textContent = tr('Suivant :') + ' ' + nxt.name; $('#endGo').hidden = false; }
  else $('#endNext').textContent = tr('Dernier fichier de ce dossier');
}
$('#endGo').onclick = () => endGo(true);
function endGo(now) { if (!nxt?.id) return; if (!now) return; location.replace((nxt.book ? 'book.html#' : 'viewer.html#') + nxt.id); location.reload(); }
function endArm() {
  if (!nxt?.id || endT || get('bd.autoNext', '1') !== '1') return;
  endN = 6; $('#endCount').textContent = '';
  endT = setInterval(() => { endN--; $('#endCount').textContent = tr('Ouverture automatique dans {0} s (Échap ou défiler vers le haut pour rester)').replace('{0}', endN); if (endN <= 0) { endDisarm(); endGo(true); } }, 1000);
}
function endDisarm() { clearInterval(endT); endT = 0; $('#endCount').textContent = ''; }
addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'ArrowUp' || e.key === 'PageUp') endDisarm(); }, true);
addEventListener('wheel', e => { if (e.deltaY < 0) endDisarm(); }, { passive: true });

// ---------- miniatures ----------
function toggleThumbs(on) {
  const t = $('#thumbs'); on = on === undefined ? t.hidden : on; t.hidden = !on; $('#bThumbs').classList.toggle('on', on);
  if (!on || t.dataset.done) return thumbsCur();
  t.dataset.done = 1;
  const ch = info.chapters || []; let html = '';
  imgs().forEach((im, i) => { const c = ch.find(x => x.start === i); if (c) html += `<h5>${esc(c.name)}</h5>`; html += `<button data-i="${i}"><img loading="lazy" alt="" ${pdf ? '' : `src="_img?id=${id}&i=${i}"`}><small>${i + 1}</small></button>`; });
  t.innerHTML = html;
  if (pdf) t.querySelectorAll('button').forEach(b => { const i = +b.dataset.i, src = imgs()[i].src; if (src) b.querySelector('img').src = src; });
  t.onclick = e => { const b = e.target.closest('button'); if (!b) return; toggleThumbs(false); go(+b.dataset.i, true); };
  thumbsCur();
}
function thumbsCur() { const t = $('#thumbs'); if (t.hidden) return; t.querySelectorAll('button.cur').forEach(b => b.classList.remove('cur')); const b = t.querySelector(`button[data-i="${cur}"]`); if (b) { b.classList.add('cur'); b.scrollIntoView({ block: 'nearest' }); } }
$('#bThumbs').onclick = () => toggleThumbs();

// ---------- marque-pages ----------
const marks = () => { try { return JSON.parse(get('bd.marks:' + info?.key, '[]')); } catch { return []; } };
function toggleMark() { const L = marks(), k = L.indexOf(cur); if (k >= 0) L.splice(k, 1); else L.push(cur); L.sort((a, b) => a - b); set('bd.marks:' + info.key, JSON.stringify(L)); fetch(`_mark?id=${id}&i=${cur}&on=${k < 0 ? 1 : 0}`).catch(() => {}); show(); drawMarks(); }
function drawMarks() {
  const L = marks(), p = $('#marks');
  p.innerHTML = `<b>${esc(tr('Marque-pages'))}</b><p><small>${esc(tr('Clic droit sur 🔖 ou touche B : ajouter ou retirer la page affichée.'))}</small></p>` + (L.length ? L.map(i => `<button class="mk" data-i="${i}"><span>${esc(tr('Page'))} ${i + 1}</span><small>✕</small></button>`).join('') : `<small>${esc(tr('Aucun marque-page pour ce fichier.'))}</small>`);
  p.onclick = e => { const b = e.target.closest('.mk'); if (!b) return; if (e.target.tagName === 'SMALL') { cur = +b.dataset.i; toggleMark(); return; } p.hidden = true; go(+b.dataset.i, true); };
}
$('#bMark').onclick = () => { const p = $('#marks'); $('#look').hidden = true; p.hidden = !p.hidden; drawMarks(); };
$('#bMark').oncontextmenu = e => { e.preventDefault(); toggleMark(); };

// ---------- réglages de l'image ----------
function look() {
  let L = {}; try { L = JSON.parse(get('bd.look', '{}')); } catch {}
  const v = (k, d) => (L[k] ?? d);
  $('#lkB').value = v('b', 100); $('#lkC').value = v('c', 100); $('#lkS').value = v('s', 100); $('#lkW').value = v('w', 0); $('#lkI').checked = !!L.i;
  const f = `brightness(${v('b', 100)}%) contrast(${v('c', 100)}%) saturate(${v('s', 100)}%) sepia(${v('w', 0)}%)${L.i ? ' invert(1) hue-rotate(180deg)' : ''}`;
  let el = $('#lookCss'); if (!el) { el = document.createElement('style'); el.id = 'lookCss'; document.head.appendChild(el); }
  el.textContent = f.replace(/brightness\(100%\) contrast\(100%\) saturate\(100%\) sepia\(0%\)/, '').trim() ? `#pages img{filter:${f}}` : '';
  $('#bLook').classList.toggle('on', !!el.textContent);
}
const saveLook = () => { set('bd.look', JSON.stringify({ b: +$('#lkB').value, c: +$('#lkC').value, s: +$('#lkS').value, w: +$('#lkW').value, i: $('#lkI').checked })); look(); };
['#lkB', '#lkC', '#lkS', '#lkW', '#lkI'].forEach(s => ($(s).oninput = saveLook));
$('#lkReset').onclick = () => { set('bd.look', '{}'); look(); };
$('#bLook').onclick = () => { $('#marks').hidden = true; $('#look').hidden = !$('#look').hidden; };

// ---------- loupe ----------
let lensOn = false;
function lensToggle() { lensOn = !lensOn; $('#bZoom').classList.toggle('on', lensOn); if (!lensOn) $('#lens').hidden = true; document.body.style.cursor = lensOn ? 'crosshair' : ''; }
$('#bZoom').onclick = lensToggle;
addEventListener('mousemove', e => {
  const bar = $('#bar'); if (document.body.classList.contains('clean')) bar.classList.toggle('peek', e.clientY < 40 || bar.matches(':hover'));
  if (!lensOn) return;
  const im = e.target.tagName === 'IMG' && e.target.closest('#pages') ? e.target : null, L = $('#lens');
  if (!im || !im.src) { L.hidden = true; return; }
  const r = im.getBoundingClientRect(), z = 2.5, x = e.clientX - r.left, y = e.clientY - r.top;
  L.hidden = false; L.style.left = e.clientX - 130 + 'px'; L.style.top = e.clientY - 130 + 'px';
  L.style.backgroundImage = `url("${im.src}")`; L.style.backgroundSize = `${r.width * z}px ${r.height * z}px`;
  L.style.backgroundPosition = `${-(x * z - 130)}px ${-(y * z - 130)}px`;
});

// ---------- défilement automatique (webtoons) ----------
let autoRaf = 0, autoLast = 0;
const autoPx = () => +get('bd.autoSpeed', '60');
function autoFrame(t) { if (!autoRaf) return; const dt = autoLast ? (t - autoLast) / 1000 : 0; autoLast = t; scrollBy(0, autoPx() * dt); if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) { autoStop(); endArm(); return; } autoRaf = requestAnimationFrame(autoFrame); }
function autoToggle() { if (mode() !== 'scroll') return; if (autoRaf) return autoStop(); autoLast = 0; autoRaf = requestAnimationFrame(autoFrame); $('#bAuto').classList.add('on'); $('#bAuto').textContent = '⏸'; }
function autoStop() { cancelAnimationFrame(autoRaf); autoRaf = 0; $('#bAuto').classList.remove('on'); $('#bAuto').textContent = '▶'; }
function autoSpeed(d) { const v = Math.max(15, Math.min(600, Math.round(autoPx() * (d > 0 ? 1.25 : 0.8)))); set('bd.autoSpeed', v); $('#bAuto').title = tr('Défilement automatique') + ' : ' + v + ' px/s'; }
$('#bAuto').onclick = autoToggle;
addEventListener('wheel', () => { if (autoRaf) { autoLast = 0; } }, { passive: true });

// ---------- plein écran sans barre ----------
function full() {
  if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
  document.documentElement.requestFullscreen().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; document.body.classList.toggle('clean', on); $('#bFull').classList.toggle('on', on); $('#bar').classList.remove('peek'); });
$('#bFull').onclick = full;
load();
