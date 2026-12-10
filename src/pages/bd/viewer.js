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
    // 1.7.4 : revenir au lecteur PDF (DrYAE retient ce choix pour ce fichier)
    const bd = $('#bDoc'); bd.hidden = false; bd.title = tr('Lire comme un document (lecteur PDF, même page)'); bd.onclick = () => fetch('_asdoc?id=' + id + '&p=' + (cur + 1)).catch(() => {});
    // PDF : pages dessinées ici par pdf.js (déjà fourni avec DrYAE), une à une quand elles approchent
    const lib = await import('./_pdfjs/pdf.mjs');
    lib.GlobalWorkerOptions.workerSrc = './_pdfjs/pdf.worker.mjs';
    pdf = await lib.getDocument({ url: '_file?id=' + id, isEvalSupported: false }).promise;
    count = pdf.numPages; info.pages = Array.from({ length: count }, (_, i) => String(i + 1));
  }
  if (!info.pdf && !info.book) { $('#bExport').hidden = false; $('#bExport').onclick = exportMenu; }   // 1.7.5 : export BD → PDF / images
  const box = $('#pages');
  for (let i = 0; i < count; i++) { const im = document.createElement('img'); im.alt = info.pages[i] || String(i + 1); im.dataset.i = i; im.decoding = 'async'; if (!pdf) { im.loading = i < 3 ? 'eager' : 'lazy'; im.src = '_img?id=' + id + '&i=' + i; } im.onload = () => { if (mode() === 'double') show(); }; box.appendChild(im); }
  if (pdf) { const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && drawPdf(+e.target.dataset.i)), { rootMargin: '150% 0px' }); imgs().forEach(im => io.observe(im)); }
  // chapitres (dossiers ou archives dans l'archive)
  $('#chap').hidden = !info.chapters?.length;
  if (info.chapters?.length) { const c = $('#chap'); c.hidden = false; c.innerHTML = info.chapters.map((x, k) => `<option value="${x.start}">${esc(x.name || tr('Chapitre') + ' ' + (k + 1))}</option>`).join(''); c.onchange = () => { go(+c.value, true); c.blur(); }; }
  // 1.7.1 : images ouvertes depuis l'ordinateur : une image à la fois, à la hauteur de l'écran (réglages gardés à part de ceux des BD)
  const K = info.image ? 'img.' : 'bd.';
  $('#mode').value = get(K + 'mode', info.image ? 'page' : 'scroll');
  $('#dir').value = get('bd.dir:' + info.key, info.meta?.rtl ? 'rtl' : get('bd.dir', 'ltr'));
  const fv = get(K + 'fit', info.image ? 'height' : '100'); $('#fit').value = fv === 'width' ? '100' : fv; if (!$('#fit').value) $('#fit').value = '100';
  $('#autoSpd').value = get('bd.autoMul', '1');
  cfgApply(); drawProg();
  look(); apply(); go(startAt != null ? startAt : +get('bd.pos:' + info.key, 0), true);
  drawMarks(); nextInfo(); chapUi();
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
  const fk = /^\d+$/.test(f) ? 'width' : f; $('#pages').style.setProperty('--w', /^\d+$/.test(f) ? f : 100);
  document.body.classList.add('mode-' + m, 'fit-' + fk, d);
  // listes « Affichage » et « Sens »
  const ML = { scroll: ['▤', tr('Défilement')], page: ['▯', tr('Page par page')], double: ['▯▯', tr('Deux pages')] };
  $('#icMode').textContent = ML[m][0]; $('#lbMode').textContent = ML[m][1]; $('#lbDir').textContent = d === 'rtl' ? tr('← Manga') : tr('BD →');
  document.querySelectorAll('#ddlMode button').forEach(b => b.classList.toggle('on', b.dataset.v === m));
  document.querySelectorAll('#ddlDir button').forEach(b => b.classList.toggle('on', b.dataset.v === d));
  cfgMarks();
  const K = info?.image ? 'img.' : 'bd.'; set(K + 'mode', m); set(K + 'fit', f); if (info) set('bd.dir:' + info.key, d);
  autoStop(); $('#bAuto').disabled = false;   // le diaporama marche aussi en « page par page » / « deux pages »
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
  chapUi();
  $('#bMark').classList.toggle('on', marks().includes(cur));
  if (info) { set('bd.pos:' + info.key, cur); progress(); }
  const last = cur + n >= L.length;
  $('#end').classList.toggle('show', m !== 'scroll' && last && L.length > 0);
  if (m !== 'scroll' && last) endArm(); else if (m !== 'scroll') endDisarm();
  thumbsCur(); progUpd();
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
// listes « Affichage » et « Sens » : une fenêtre qui glisse sous le bouton
function ddClose() { document.querySelectorAll('.dd.open').forEach(d => d.classList.remove('open')); }
[['#ddMode', '#ddlMode', '#mode'], ['#ddDir', '#ddlDir', '#dir']].forEach(([b, l, sel]) => {
  $(b).onclick = e => { e.stopPropagation(); const d = $(b).parentElement, o = !d.classList.contains('open'); ddClose(); d.classList.toggle('open', o); };
  $(l).onclick = e => { const x = e.target.closest('[data-v]'); if (!x) return; ddClose(); $(sel).value = x.dataset.v; $(sel).onchange(); };
});
document.addEventListener('click', e => { if (!e.target.closest('.dd')) ddClose(); });
// ---------- chapitres : précédent / suivant (chapitre dans le fichier, sinon fichier voisin du dossier) ----------
let prv = null;
const chapIdx = () => { const C = info?.chapters || []; let k = -1; C.forEach((c, i) => { if (c.start <= cur) k = i; }); return k; };
function chapUi() {
  if (!info) return;
  const C = info.chapters || [], k = chapIdx();
  const name = C.length && k >= 0 ? (C[k].name || tr('Chapitre') + ' ' + (k + 1)) : info.name;
  document.querySelectorAll('.navb .chn').forEach(e => (e.textContent = name));
  document.querySelectorAll('.chp[data-ch="-1"]').forEach(b => (b.disabled = !(C.length && k > 0) && !prv?.id));
  document.querySelectorAll('.chp[data-ch="1"]').forEach(b => (b.disabled = !(C.length && k < C.length - 1) && !nxt?.id));
  $('#endTitle').textContent = tr('Fin du chapitre') + ' ' + name;
}
function chapGo(d) {
  const C = info.chapters || [], k = chapIdx();
  if (C.length && C[k + d]) return go(C[k + d].start, true);
  const o = d > 0 ? nxt : prv; if (!o?.id) return;
  location.replace((o.book ? 'book.html#' : 'viewer.html#') + o.id); location.reload();
}
document.querySelectorAll('.chp').forEach(b => (b.onclick = () => chapGo(+b.dataset.ch)));
$('#up').onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
addEventListener('scroll', () => { $('#up').hidden = scrollY < 500; }, { passive: true });
// double-clic sur les pages : défilement automatique (ou plein écran, selon les paramètres)
$('#pages').addEventListener('dblclick', e => { if (lensOn || C.dbl === 'off') return; e.preventDefault(); getSelection()?.removeAllRanges?.(); if (C.dbl === 'full') return full(); autoToggle(); });

// ---------- espace intelligent : descend d'un écran, puis passe à la page suivante quand on est en bas ----------
function space(backward) {
  const m = mode(), H = innerHeight * 0.85;
  if (m === 'scroll') { scrollBy({ top: backward ? -H : H, behavior: 'smooth' }); return; }
  const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 4, atTop = scrollY <= 2;
  if (!backward) { if (atBottom) fwd(); else scrollBy({ top: H, behavior: 'smooth' }); }
  else { if (atTop) { back(); requestAnimationFrame(() => scrollTo(0, document.documentElement.scrollHeight)); } else scrollBy({ top: -H, behavior: 'smooth' }); }
}
// ---------- raccourcis (modifiables dans les paramètres de BD) ----------
const ACTIONS = [['header', 'Afficher ou cacher la barre du lecteur', ['m']], ['next', 'Page suivante (à droite)', ['ArrowRight', 'd', 'Numpad6']], ['prev', 'Page précédente (à gauche)', ['ArrowLeft', 'a', 'Numpad4']],
  ['up', 'Monter', ['w', 'Numpad8']], ['down', 'Descendre', ['s', 'Numpad2']], ['chapNext', 'Chapitre suivant', ['.']], ['chapPrev', 'Chapitre précédent', [',']],
  ['full', 'Plein écran', ['f']], ['fit', 'Changer la taille des pages', ['i']], ['thumbs', 'Miniatures', ['t']], ['mark', 'Marque-page', ['b']], ['zoom', 'Loupe', ['z']], ['auto', 'Défilement automatique', ['q']], ['settings', 'Paramètres de BD', ['p']]];
const keyOf = e => (/^Numpad\d$/.test(e.code) ? e.code : e.key.length === 1 ? e.key.toLowerCase() : e.key);
const keysNow = () => { const k = {}; for (const [a, , d] of ACTIONS) k[a] = (C.keys && C.keys[a]) || d; return k; };
const keyName = k => ({ ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', ' ': tr('Espace'), '.': tr('Point'), ',': tr('Virgule') }[k] || (/^Numpad(\d)$/.test(k) ? tr('Pavé') + ' ' + k.slice(6) : k.length === 1 ? k.toUpperCase() : k));
function doAct(a) {
  if (a === 'next') return rtl() ? back() : fwd();
  if (a === 'prev') return rtl() ? fwd() : back();
  if (a === 'up') return scrollBy({ top: -innerHeight * 0.3, behavior: 'smooth' });
  if (a === 'down') return scrollBy({ top: innerHeight * 0.3, behavior: 'smooth' });
  if (a === 'chapNext') return chapGo(1); if (a === 'chapPrev') return chapGo(-1);
  if (a === 'full') return full(); if (a === 'thumbs') return toggleThumbs(); if (a === 'mark') return toggleMark(); if (a === 'zoom') return lensToggle(); if (a === 'auto') return autoToggle();
  if (a === 'header') { C.header = C.header === '0' ? '1' : '0'; cfgSave(); return cfgApply(); }
  if (a === 'settings') return openBdSettings();
  if (a === 'fit') { const o = ['100', 'height', 'orig'], k = o.indexOf($('#fit').value); $('#fit').value = o[(k + 1) % o.length]; return $('#fit').onchange(); }
}
let keyWait = null;
addEventListener('keydown', e => {
  if (keyWait) { e.preventDefault(); e.stopPropagation(); const a = keyWait; keyWait = null; if (e.key !== 'Escape') { const k = keyOf(e), K = keysNow(); for (const x in K) K[x] = K[x].filter(y => y !== k); K[a] = [...K[a], k]; C.keys = K; cfgSave(); } drawKeys(); return; }
  if (e.key === 'Escape') { if (!$('#cfg').hidden) return closeBdSettings(); if (!$('#thumbs').hidden) toggleThumbs(false); $('#marks').hidden = true; ddClose(); if (lensOn) lensToggle(); return; }
  if (!$('#cfg').hidden) return;
  if (e.target && e.target.closest && e.target.closest('select,input')) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key;
  if (k === ' ') { e.preventDefault(); return space(e.shiftKey); }
  if (mode() !== 'scroll' && k === 'PageDown') { e.preventDefault(); return fwd(); }
  if (mode() !== 'scroll' && k === 'PageUp') { e.preventDefault(); return back(); }
  if (k === 'Home') { e.preventDefault(); return go(0, true); }
  if (k === 'End') { e.preventDefault(); return go(1e9, true); }
  if (k === '+' || k === '=') return autoSpeed(1);
  if (k === '-') return autoSpeed(-1);
  const K = keysNow(), kk = keyOf(e);
  for (const [a] of ACTIONS) if (K[a].includes(kk)) { e.preventDefault(); return doAct(a); }
});
// en défilement continu : la page affichée est celle qui occupe le haut de l'écran
let tick = 0;
addEventListener('scroll', () => { if (mode() !== 'scroll') return; cancelAnimationFrame(tick); tick = requestAnimationFrame(() => { const L = imgs(); const k = L.findIndex(im => im.getBoundingClientRect().bottom > 80); if (k >= 0 && k !== cur) { cur = k; show(); } const e = $('#end'); if (!e.hidden && e.getBoundingClientRect().top < innerHeight - 40) endArm(); }); }, { passive: true });
// clic sur la moitié gauche / droite de la page : précédente / suivante (page par page)
$('#pages').addEventListener('click', e => { if (lensOn || mode() === 'scroll' || e.target.tagName !== 'IMG' || C.tap === 'never') return; if (C.tap === 'fwd') return fwd(); const r = e.target.getBoundingClientRect(); const right = e.clientX > r.left + r.width / 2; rtl() !== right ? fwd() : back(); });
// molette en page par page : en bas de la page, la suivante ; en haut, la précédente
let wheelT = 0;
addEventListener('wheel', e => { if (C.wheel !== 'on' || mode() === 'scroll' || !$('#cfg').hidden || Date.now() - wheelT < 450) return; const bot = innerHeight + scrollY >= document.documentElement.scrollHeight - 4, topp = scrollY <= 2; if (e.deltaY > 0 && bot) { wheelT = Date.now(); doAct('next'); } else if (e.deltaY < 0 && topp) { wheelT = Date.now(); doAct('prev'); } }, { passive: true });
// indication au passage de la souris : zone de gauche / de droite, ou curseur en flèche
const zh = document.createElement('div'); zh.id = 'zoneHint'; document.body.appendChild(zh);
addEventListener('mousemove', e => { if (C.hints === 'none' || mode() === 'scroll') { zh.classList.remove('on'); return; } const left = e.clientX < innerWidth / 2, onImg = e.target.tagName === 'IMG' && e.target.closest('#pages'); $('#pages').classList.toggle('lft', left); if (C.hints === 'overlay') { zh.className = (left ? 'l' : 'r') + (onImg ? ' on' : ''); } });

// ---------- progression (bibliothèque : « Continuer la lecture », lu / non lu) ----------
let progT = 0;
function progress() { clearTimeout(progT); progT = setTimeout(() => fetch(`_progress?id=${id}&i=${cur}&n=${imgs().length}`).catch(() => {}), 800); }

// ---------- fin du fichier : chapitre suivant (fichier suivant du même dossier) ----------
let nxt = null, endT = 0, endN = 0;
async function nextInfo() {
  try { nxt = await (await fetch('_next?id=' + id)).json(); } catch { nxt = null; }
  try { prv = await (await fetch('_prev?id=' + id)).json(); } catch { prv = null; }
  $('#end').hidden = false;
  if (nxt && nxt.name) { $('#endNext').textContent = tr('Suivant :') + ' ' + nxt.name; $('#endGo').hidden = false; }
  else $('#endNext').textContent = tr('C’est le dernier chapitre disponible pour l’instant.');
  chapUi();
}
$('#endGo').onclick = () => endGo(true);
function endGo(now) { if (!nxt?.id) return; if (!now) return; location.replace((nxt.book ? 'book.html#' : 'viewer.html#') + nxt.id); location.reload(); }
function endArm() {
  if (!nxt?.id || endT || C.autoNext === '0') return;
  endN = 6; $('#endCount').textContent = '';
  endT = setInterval(() => { endN--; $('#endCount').textContent = tr('Ouverture automatique dans {0} s (Échap ou défiler vers le haut pour rester)').replace('{0}', endN); if (endN <= 0) { endDisarm(); endGo(true); } }, 1000);
}
function endDisarm() { clearInterval(endT); endT = 0; $('#endCount').textContent = ''; }
addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'ArrowUp' || e.key === 'PageUp') endDisarm(); }, true);
addEventListener('wheel', e => { if (e.deltaY < 0) endDisarm(); }, { passive: true });

// ---------- miniatures ----------
function toggleThumbs(on) {
  const t = $('#thumbs'); on = on === undefined ? t.hidden : on; t.hidden = !on;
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

// ---------- marque-pages ----------
const marks = () => { try { return JSON.parse(get('bd.marks:' + info?.key, '[]')); } catch { return []; } };
function toggleMark() { const L = marks(), k = L.indexOf(cur); if (k >= 0) L.splice(k, 1); else L.push(cur); L.sort((a, b) => a - b); set('bd.marks:' + info.key, JSON.stringify(L)); fetch(`_mark?id=${id}&i=${cur}&on=${k < 0 ? 1 : 0}`).catch(() => {}); show(); drawMarks(); }
function drawMarks() {
  const L = marks(), p = $('#marks');
  p.innerHTML = `<b>${esc(tr('Marque-pages'))}</b><p><small>${esc(tr('Clic droit sur 🔖 ou touche B : ajouter ou retirer la page affichée.'))}</small></p>` + (L.length ? L.map(i => `<button class="mk" data-i="${i}"><span>${esc(tr('Page'))} ${i + 1}</span><small>✕</small></button>`).join('') : `<small>${esc(tr('Aucun marque-page pour ce fichier.'))}</small>`);
  p.onclick = e => { const b = e.target.closest('.mk'); if (!b) return; if (e.target.tagName === 'SMALL') { cur = +b.dataset.i; toggleMark(); return; } p.hidden = true; go(+b.dataset.i, true); };
}
$('#bMark').onclick = () => { const p = $('#marks'); p.hidden = !p.hidden; drawMarks(); };
$('#bMark').oncontextmenu = e => { e.preventDefault(); toggleMark(); };

// ---------- réglages de l'image ----------
function look() {
  let L = {}; try { L = JSON.parse(get('bd.look', '{}')); } catch {}
  const v = (k, d) => (L[k] ?? d);
  $('#lkB').value = v('b', 100); $('#lkC').value = v('c', 100); $('#lkS').value = v('s', 100); $('#lkW').value = v('w', 0); $('#lkI').checked = !!L.i;
  const f = `brightness(${v('b', 100)}%) contrast(${v('c', 100)}%) saturate(${v('s', 100)}%) sepia(${v('w', 0)}%)${L.i ? ' invert(1) hue-rotate(180deg)' : ''}`;
  let el = $('#lookCss'); if (!el) { el = document.createElement('style'); el.id = 'lookCss'; document.head.appendChild(el); }
  el.textContent = f.replace(/brightness\(100%\) contrast\(100%\) saturate\(100%\) sepia\(0%\)/, '').trim() ? `#pages img{filter:${f}}` : '';
}
const saveLook = () => { set('bd.look', JSON.stringify({ b: +$('#lkB').value, c: +$('#lkC').value, s: +$('#lkS').value, w: +$('#lkW').value, i: $('#lkI').checked })); look(); };
['#lkB', '#lkC', '#lkS', '#lkW', '#lkI'].forEach(s => ($(s).oninput = saveLook));
$('#lkReset').onclick = () => { set('bd.look', '{}'); look(); };

// ---------- loupe ----------
let lensOn = false;
function lensToggle() { lensOn = !lensOn; $('#bZoom').classList.toggle('on', lensOn); if (!lensOn) $('#lens').hidden = true; document.body.style.cursor = lensOn ? 'crosshair' : ''; }
$('#bZoom').onclick = lensToggle;
addEventListener('mousemove', e => {
  if (!lensOn) return;
  const im = e.target.tagName === 'IMG' && e.target.closest('#pages') ? e.target : null, L = $('#lens');
  if (!im || !im.src) { L.hidden = true; return; }
  const r = im.getBoundingClientRect(), z = 2.5, x = e.clientX - r.left, y = e.clientY - r.top;
  L.hidden = false; L.style.left = e.clientX - 130 + 'px'; L.style.top = e.clientY - 130 + 'px';
  L.style.backgroundImage = `url("${im.src}")`; L.style.backgroundSize = `${r.width * z}px ${r.height * z}px`;
  L.style.backgroundPosition = `${-(x * z - 130)}px ${-(y * z - 130)}px`;
});

// ---------- défilement automatique (webtoons) et diaporama (page par page) ----------
// En défilement continu : la page descend toute seule. En « page par page » / « deux pages » : un diaporama
// tourne les pages après un délai réglable (proposition n° 5, d'après CDisplayEx), différent du défilement.
let autoRaf = 0, autoLast = 0, slideT = 0;
const autoPx = () => 60 * (+$('#autoSpd').value || 1);
function autoFrame(t) { if (!autoRaf) return; const dt = autoLast ? (t - autoLast) / 1000 : 0; autoLast = t; scrollBy(0, autoPx() * dt); if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) { autoStop(); endArm(); return; } autoRaf = requestAnimationFrame(autoFrame); }
// diaporama : le multiplicateur de vitesse sert ici de délai (×1 ≈ 6 s par page, plus rapide quand on monte)
const slideSec = () => Math.max(2, Math.round(6 / (+$('#autoSpd').value || 1)));
function slideTick() {
  if (!slideT) return;
  if (cur + step() >= imgs().length) { autoStop(); endArm(); return; }
  fwd(); slideT = setTimeout(slideTick, slideSec() * 1000);
}
function autoToggle() {
  if (autoRaf || slideT) return autoStop();
  if (mode() === 'scroll') { autoLast = 0; autoRaf = requestAnimationFrame(autoFrame); }
  else { slideT = setTimeout(slideTick, slideSec() * 1000); }
  $('#bAuto').classList.add('on'); $('#bAuto').textContent = '⏸';
}
function autoStop() { cancelAnimationFrame(autoRaf); autoRaf = 0; clearTimeout(slideT); slideT = 0; $('#bAuto').classList.remove('on'); $('#bAuto').textContent = '▶'; }
function autoSpeed(d) { const o = [...$('#autoSpd').options], k = o.findIndex(x => x.selected); const n = Math.max(0, Math.min(o.length - 1, k + (d > 0 ? 1 : -1))); $('#autoSpd').value = o[n].value; set('bd.autoMul', o[n].value); }
$('#autoSpd').onchange = () => { set('bd.autoMul', $('#autoSpd').value); $('#autoSpd').blur(); };
$('#bAuto').onclick = autoToggle;
addEventListener('wheel', () => { if (autoRaf) { autoLast = 0; } }, { passive: true });

// ---------- exporter la BD (PDF ou dossier d'images) — proposition n° 8 ----------
function miniToast(msg, ms = 3000) {
  const t = document.createElement('div'); t.textContent = msg;
  t.style.cssText = 'position:fixed;left:50%;bottom:72px;transform:translateX(-50%);background:#000c;color:#fff;padding:8px 14px;border-radius:8px;z-index:9999;font-size:14px;max-width:80vw;text-align:center';
  document.body.appendChild(t); if (ms) setTimeout(() => t.remove(), ms); return t;
}
function exportMenu() {
  const old = document.getElementById('expMenu'); if (old) { old.remove(); return; }
  const be = $('#bExport'), r = be.getBoundingClientRect();
  const m = document.createElement('div'); m.id = 'expMenu';
  m.style.cssText = `position:fixed;top:${Math.round(r.bottom + 6)}px;right:${Math.round(innerWidth - r.right)}px;background:var(--card,#222);color:var(--text,#fff);border:1px solid #0004;border-radius:10px;padding:6px;z-index:9999;display:flex;flex-direction:column;gap:4px;box-shadow:0 6px 24px #0007`;
  m.innerHTML = `<button data-f="pdf">${esc(tr('Exporter en PDF'))}</button><button data-f="images">${esc(tr('Exporter en images (dossier)'))}</button>`;
  m.querySelectorAll('button').forEach(b => (b.style.cssText = 'padding:8px 12px;text-align:left;white-space:nowrap;background:none;border:0;color:inherit;cursor:pointer;border-radius:6px'));
  document.body.appendChild(m);
  const close = () => { m.remove(); removeEventListener('click', onDoc, true); };
  const onDoc = e => { if (!m.contains(e.target) && e.target !== be) close(); };
  setTimeout(() => addEventListener('click', onDoc, true), 0);
  m.onclick = async e => {
    const b = e.target.closest('[data-f]'); if (!b) return; const fmt = b.dataset.f; close();
    const t = miniToast(tr('Préparation…'), 0);
    try {
      const res = await (await fetch('_export?id=' + id + '&fmt=' + fmt)).json(); t.remove();
      if (res.canceled) return;
      if (!res.ok) return void miniToast(tr('Export impossible :') + ' ' + (res.error || ''), 6000);
      miniToast((fmt === 'pdf' ? tr('PDF enregistré') : tr('Images enregistrées')) + ' (' + (res.n || 0) + ')', 4000);
    } catch { t.remove(); miniToast(tr('Export impossible'), 6000); }
  };
}

// ---------- plein écran sans barre ----------
function full() {
  if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
  document.documentElement.requestFullscreen().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; $('#bFull').classList.toggle('on', on); });
$('#bFull').onclick = full;

// ---------- paramètres de BD (fenêtre au-dessus de la BD) ----------
let C = {}; try { C = JSON.parse(get('bd.cfg', '{}')) || {}; } catch { C = {}; }
C = { header: '1', prog: 'light', progPos: 'bottom', progSize: 4, hints: 'none', pageNum: false, grey: false, dim: false, bg: 'theme', stretch: false, maxOn: true, maxW: 100, autoNext: get('bd.autoNext', '1'), tap: 'dir', wheel: 'off', dbl: 'auto', keys: null, ...C };
function cfgSave() { set('bd.cfg', JSON.stringify(C)); }
function cfgApply() {
  const B = document.body.classList;
  B.toggle('nohead', C.header === '0'); $('#showHead').hidden = C.header !== '0';
  B.toggle('grey', !!C.grey); B.toggle('dim', !!C.dim); B.toggle('stretch', !!C.stretch); B.toggle('nomax', !C.maxOn);
  B.remove('bg-white', 'bg-black'); if (C.bg !== 'theme') B.add('bg-' + C.bg);
  B.toggle('hint-cursor', C.hints === 'cursor');
  const f = $('#fit').value; if (/^\d+$/.test(f) && String(C.maxW) !== f && C.maxOn) { /* largeur : réglée par le curseur */ }
  progUpd(); cfgMarks();
}
function cfgMarks() {
  const vals = { mode: mode(), dir: $('#dir').value, fitk: /^\d+$/.test($('#fit').value) ? 'width' : $('#fit').value, ...Object.fromEntries(Object.entries(C).map(([k, v]) => [k, String(v)])) };
  document.querySelectorAll('#cfg .opts').forEach(o => o.querySelectorAll('button').forEach(b => b.classList.toggle('on', vals[o.dataset.k] === b.dataset.v)));
  document.querySelectorAll('#cfg [data-c]').forEach(c => (c.checked = !!C[c.dataset.c]));
  $('#progSize').value = C.progSize; $('#psz').textContent = C.progSize; $('#maxW').value = C.maxW; $('#mwv').textContent = C.maxW;
}
document.querySelectorAll('#cfg .opts').forEach(o => (o.onclick = e => {
  const b = e.target.closest('[data-v]'); if (!b) return; const k = o.dataset.k, v = b.dataset.v;
  if (k === 'mode') { $('#mode').value = v; $('#mode').onchange(); }
  else if (k === 'dir') { $('#dir').value = v; $('#dir').onchange(); }
  else if (k === 'fitk') { $('#fit').value = v === 'width' ? String(C.maxOn ? C.maxW : 100) : v; $('#fit').onchange(); }
  else { C[k] = v; cfgSave(); cfgApply(); }
  cfgMarks();
}));
document.querySelectorAll('#cfg [data-c]').forEach(c => (c.onchange = () => { C[c.dataset.c] = c.checked; cfgSave(); cfgApply(); if (c.dataset.c === 'maxOn' && /^\d+$/.test($('#fit').value)) { $('#fit').value = c.checked ? String(C.maxW) : '100'; $('#fit').onchange(); } }));
$('#progSize').oninput = () => { C.progSize = +$('#progSize').value; cfgSave(); cfgApply(); };
$('#maxW').oninput = () => { C.maxW = +$('#maxW').value; cfgSave(); cfgMarks(); if (/^\d+$/.test($('#fit').value) || $('#fit').value === 'width') { const o = $('#fit'); let op = [...o.options].find(x => x.value === String(C.maxW)); if (!op) { op = new Option(C.maxW + ' %', String(C.maxW)); o.add(op); } o.value = String(C.maxW); o.onchange(); } };
document.querySelectorAll('#cfg .tabs button').forEach(b => (b.onclick = () => { document.querySelectorAll('#cfg .tabs button').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('#cfg .pane').forEach(p => (p.hidden = p.dataset.pane !== b.dataset.tab)); if (b.dataset.tab === 'keys') drawKeys(); }));
function drawKeys() {
  const K = keysNow();
  $('#keys').innerHTML = ACTIONS.map(([a, l]) => `<div class="kr"><span>${esc(tr(l))}</span>${K[a].map(k => `<kbd data-a="${a}" data-k="${esc(k)}" title="${esc(tr('Retirer cette touche'))}">${esc(keyName(k))}</kbd>`).join('')}<button data-add="${a}" class="${keyWait === a ? 'wait' : ''}" title="${esc(tr('Ajouter une touche'))}">+</button><button data-rs="${a}" title="${esc(tr('Touches de départ'))}">↺</button></div>`).join('');
}
$('#keys').onclick = e => {
  const kb = e.target.closest('kbd'), ad = e.target.closest('[data-add]'), rs = e.target.closest('[data-rs]'); const K = keysNow();
  if (kb) { K[kb.dataset.a] = K[kb.dataset.a].filter(x => x !== kb.dataset.k); C.keys = K; cfgSave(); drawKeys(); }
  else if (ad) { keyWait = ad.dataset.add; drawKeys(); }
  else if (rs) { const d = ACTIONS.find(x => x[0] === rs.dataset.rs)[2]; for (const x in K) K[x] = K[x].filter(y => !d.includes(y)); K[rs.dataset.rs] = d; C.keys = K; cfgSave(); drawKeys(); }
};
$('#keysReset').onclick = () => { C.keys = null; cfgSave(); drawKeys(); };
function openBdSettings(tab) { $('#cfg').hidden = false; cfgMarks(); if (tab) document.querySelector(`#cfg .tabs [data-tab="${tab}"]`)?.click(); }
function closeBdSettings() { $('#cfg').hidden = true; keyWait = null; }
window.openBdSettings = openBdSettings;
$('#cfgX').onclick = closeBdSettings;
$('#cfg').onclick = e => { if (e.target.id === 'cfg') closeBdSettings(); };
$('#showHead').onclick = () => { C.header = '1'; cfgSave(); cfgApply(); };

// ---------- barre de progression (page par page, deux pages) ----------
function drawProg() { const n = imgs().length; $('#segs').innerHTML = Array.from({ length: n }, (_, i) => `<i data-i="${i}"></i>`).join(''); $('#prog .pn.b').textContent = n; progUpd(); }
function progUpd() {
  const P = $('#prog'); if (!P) return;
  const on = info && mode() !== 'scroll' && C.prog !== 'hidden';
  P.hidden = !on; P.style.setProperty('--ps', C.progSize + 'px');
  P.classList.toggle('big', C.prog === 'normal'); P.classList.toggle('side', C.progPos !== 'bottom'); P.classList.toggle('right', C.progPos === 'right');
  if (rtl() && C.progPos === 'bottom') P.style.flexDirection = 'row-reverse'; else P.style.flexDirection = '';
  const n = spreadAt(cur); P.querySelectorAll('.segs i').forEach((s, i) => s.classList.toggle('done', i < cur + n));
  $('#prog .pn.a').textContent = cur + 1;
  let pn = $('#pageNum'); if (!pn) { pn = document.createElement('div'); pn.id = 'pageNum'; document.body.appendChild(pn); }
  pn.hidden = !(info && mode() !== 'scroll' && C.prog === 'hidden' && C.pageNum); pn.textContent = `${cur + 1} / ${imgs().length}`;
}
let pvT = 0;
$('#segs').addEventListener('mouseover', e => { const s = e.target.closest('i'); clearTimeout(pvT); if (!s) return; pvT = setTimeout(() => { const i = +s.dataset.i, r = s.getBoundingClientRect(), p = $('#prev1'), im = imgs()[i]; p.querySelector('img').src = im?.src || ''; p.querySelector('small').textContent = `${tr('Page')} ${i + 1}`; p.hidden = false; p.style.left = Math.max(70, Math.min(innerWidth - 70, r.left + r.width / 2)) + 'px'; if (C.progPos !== 'bottom') { p.style.left = (C.progPos === 'left' ? 90 : innerWidth - 90) + 'px'; p.style.top = Math.max(10, r.top - 90) + 'px'; p.style.bottom = 'auto'; } else { p.style.top = ''; p.style.bottom = '34px'; } if (pdf) drawPdf(i); }, 450); });
$('#prog').addEventListener('mouseleave', () => { clearTimeout(pvT); $('#prev1').hidden = true; });
$('#segs').addEventListener('click', e => { const s = e.target.closest('i'); if (s) { $('#prev1').hidden = true; go(+s.dataset.i, true); } });

// ---------- couleurs du thème de DrYAE ----------
async function theme() { try { const t = await (await fetch('_theme')).json(); let m = t.mode || 'dark'; if (m === 'system') m = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; document.body.classList.toggle('th-light', m === 'light'); if (t.accent && /^#[0-9a-f]{6}$/i.test(t.accent)) { document.documentElement.style.setProperty('--ac', t.accent); document.documentElement.style.setProperty('--acs', t.accent + '26'); } } catch {} }
theme(); document.addEventListener('visibilitychange', () => { if (!document.hidden) theme(); });
load();
