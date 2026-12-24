/* DrYAE — navigateur, 1.6.9 : menu des onglets, groupes, vue côte à côte, recherche dans les onglets,
   aperçu au survol, économiseurs de mémoire et d'énergie, contrôle des médias, panneau latéral (favoris,
   historique, pages hors ligne, notes, traducteur), page « Nouvel onglet » personnalisable, onglets verticaux. */
'use strict';
const XS = () => CFG.tabsx || {};
const setX = async patch => { CFG = { ...CFG, ...(await B.call('br:setSettings', { tabsx: { ...XS(), ...patch } })) }; };

// ---------------------------------------------------------------- menu des onglets (clic droit)
$('#tabs').addEventListener('contextmenu', e => {
  const el = e.target.closest('.tab'); if (!el) return;
  e.preventDefault();
  const t = tabs.find(x => x.el === el); if (!t) return;
  const i = tabs.indexOf(t);
  const gs = Object.entries(GROUPS);
  menu(e.clientX, e.clientY, [
    { label: 'Nouvel onglet à droite', icon: 'plus', fn: () => { const n = newTab('', { background: false }); moveTab(n, t, true); drawGroups(); } },
    { label: 'Actualiser', icon: 'reload', fn: () => t.wv?.reload(), disabled: !t.wv },
    { label: 'Dupliquer', icon: 'copy', fn: () => { const n = newTab(t.url, { background: true }); moveTab(n, t, true); if (t.group) { n.group = t.group; drawGroups(); } }, disabled: !t.url },
    { label: t.wv?.isAudioMuted?.() ? 'Réactiver le son' : 'Couper le son', icon: 'sound', fn: () => { t.wv?.setAudioMuted(!t.wv.isAudioMuted()); updTab(t); }, disabled: !t.wv },
    '-',
    t.split ? { label: 'Séparer la vue côte à côte', icon: 'swap', fn: () => unsplit(t) }
      : { label: 'Afficher côte à côte avec l\'onglet actuel', icon: 'swap', fn: () => splitWith(cur, t), disabled: t === cur || !t.url || !cur?.url },
    { label: 'Ajouter à un groupe', icon: 'folder', sub: () => [
      { label: 'Nouveau groupe…', icon: 'plus', fn: () => newGroup(t) },
      ...(gs.length ? ['-', ...gs.map(([g, x]) => ({ label: x.name || T('Sans nom'), icon: 'folder', check: t.group === g, fn: () => addToGroup(t, g) }))] : []),
    ] },
    t.group ? { label: 'Retirer du groupe', icon: 'x', fn: () => { t.group = null; drawGroups(); saveGroups(); } } : null,
    { label: 'Regrouper les onglets par site', icon: 'list', fn: groupBySite },
    window.WORK && !t.incognito ? { label: 'Rouvrir dans un conteneur', icon: 'box', sub: () => WORK.ctnMenu(t) } : null,
    t.url ? { label: 'Déplacer vers une nouvelle fenêtre', icon: 'newwin', disabled: tabs.length < 2, fn: () => { B.call('br:newWindow', t.url, t.incognito); closeTab(t); } } : null,
    t.url ? { label: 'Déplacer vers une autre fenêtre', icon: 'newwin', sub: async () => { const ws = await B.call('br:windows').catch(() => []); return ws.length ? ws.map(w => ({ label: w.title, icon: 'newwin', fn: async () => { if (await B.call('br:moveTo', w.id, t.url, t.incognito)) closeTab(t); } })) : [{ label: 'Aucune autre fenêtre ouverte', icon: 'newwin', disabled: true }]; } } : null,
    '-',
    { label: 'Fermer', icon: 'x', key: 'Ctrl+W', fn: () => closeTab(t) },
    { label: 'Fermer les autres onglets', icon: 'x', fn: () => tabs.filter(x => x !== t).forEach(closeTab), disabled: tabs.length < 2 },
    { label: 'Fermer les onglets à droite', icon: 'x', fn: () => tabs.slice(i + 1).forEach(closeTab), disabled: i === tabs.length - 1 },
  ]);
});

// ---------------------------------------------------------------- groupes d'onglets
const GCOLORS = { gris: '#8a91a3', bleu: '#3b82f6', rouge: '#ef4444', jaune: '#eab308', vert: '#22c55e', rose: '#ec4899', violet: '#8b5cf6', cyan: '#06b6d4', orange: '#f97316' };
let GROUPS = {};
try { GROUPS = JSON.parse(localStorage.getItem('dryae-groups') || '{}'); } catch {}
const saveGroups = () => { try { localStorage.setItem('dryae-groups', JSON.stringify(GROUPS)); } catch {} saveSession(); };
function newGroup(t, name) {
  const g = 'g' + Date.now().toString(36);
  const used = new Set(Object.values(GROUPS).map(x => x.color));
  GROUPS[g] = { name: name || '', color: Object.keys(GCOLORS).find(c => !used.has(c)) || 'bleu', collapsed: false };
  addToGroup(t, g);
  if (!name) setTimeout(() => renameGroup(g), 50);
  return g;
}
function addToGroup(t, g) {
  t.group = g;
  // les onglets d'un groupe restent côte à côte
  const last = tabs.filter(x => x.group === g && x !== t).pop();
  if (last) moveTab(t, last, true);
  drawGroups(); saveGroups();
}
function renameGroup(g) {
  const chip = document.querySelector(`.tgrp[data-g="${g}"]`); if (!chip) return;
  const inp = document.createElement('input'); inp.value = GROUPS[g].name || ''; inp.className = 'tgin'; inp.placeholder = T('Nom du groupe');
  chip.replaceChildren(inp); inp.focus(); inp.select();
  const done = () => { GROUPS[g].name = inp.value.trim().slice(0, 40); drawGroups(); saveGroups(); };
  inp.onblur = done; inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = GROUPS[g].name || ''; inp.blur(); } e.stopPropagation(); };
}
function drawGroups() {
  $$('#tabs .tgrp').forEach(x => x.remove());
  for (const g of Object.keys(GROUPS)) if (!tabs.some(t => t.group === g)) delete GROUPS[g];
  for (const t of tabs) {
    const G = t.group && GROUPS[t.group];
    t.el.classList.toggle('ingrp', !!G);
    t.el.style.setProperty('--gc', G ? GCOLORS[G.color] || G.color : 'transparent');
    t.el.classList.toggle('gcol', !!(G && G.collapsed && t !== cur));
  }
  for (const [g, G] of Object.entries(GROUPS)) {
    const first = tabs.find(t => t.group === g); if (!first) continue;
    const chip = document.createElement('button');
    chip.className = 'tgrp' + (G.collapsed ? ' col' : ''); chip.dataset.g = g;
    chip.style.setProperty('--gc', GCOLORS[G.color] || G.color);
    chip.title = T(G.collapsed ? 'Afficher les onglets du groupe' : 'Replier le groupe') + ' · ' + T('clic droit : options');
    chip.textContent = G.name || (G.collapsed ? tabs.filter(t => t.group === g).length : '');
    chip.onclick = () => { G.collapsed = !G.collapsed; drawGroups(); saveGroups(); };
    chip.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); menu(e.clientX, e.clientY, [
      { label: 'Renommer le groupe', icon: 'star', fn: () => renameGroup(g) },
      { title: 'Couleur' }, ...Object.keys(GCOLORS).map(c => ({ label: T(c.charAt(0).toUpperCase() + c.slice(1)), icon: 'check', check: G.color === c, fn: () => { G.color = c; drawGroups(); saveGroups(); } })),
      '-', { label: 'Nouvel onglet dans le groupe', icon: 'plus', fn: () => { const n = newTab(); addToGroup(n, g); select(n); } },
      { label: 'Dissocier le groupe', icon: 'list', fn: () => { tabs.forEach(t => { if (t.group === g) t.group = null; }); delete GROUPS[g]; drawGroups(); saveGroups(); } },
      { label: 'Fermer le groupe', icon: 'x', fn: () => tabs.filter(t => t.group === g).forEach(closeTab) },
    ]); };
    $('#tabs').insertBefore(chip, first.el);
  }
}
// rangement en un clic : un groupe par site (2 onglets ou plus), sans intelligence artificielle
function groupBySite() {
  const by = new Map();
  for (const t of tabs) { const h = hostOf(t.url).replace(/^www\./, ''); if (!h) continue; if (!by.has(h)) by.set(h, []); by.get(h).push(t); }
  let n = 0;
  for (const [h, list] of by) {
    if (list.length < 2) continue;
    const g = list[0].group && list.every(t => t.group === list[0].group) ? list[0].group : null;
    const gid = g || newGroup(list[0], h);
    for (const t of list.slice(1)) addToGroup(t, gid);
    n++;
  }
  toast(n ? T('{0} groupe(s) créé(s)').replace('{0}', n) : T('Rien à regrouper : il faut au moins 2 onglets du même site'));
}

// ---------------------------------------------------------------- vue côte à côte
let splitRatio = +localStorage.getItem('dryae-split') || 50;
function splitWith(a, b) {
  if (!a || !b || a === b) return;
  unsplit(a); unsplit(b);
  a.split = b; b.split = a; a.splitSide = 'l'; b.splitSide = 'r';
  if (!b.wv && b.url) { ensureWebview(b); navigate(b, b.url); }
  b.lazy = false;
  // les deux onglets se suivent dans la barre
  moveTab(b, a, true);
  layoutSplit(); updTab(a); updTab(b); drawGroups();
}
function unsplit(t) {
  const o = t?.split; if (!o) return;
  t.split = null; o.split = null; t.splitSide = o.splitSide = null;
  [t, o].forEach(x => { if (x.wv) { x.wv.style.left = ''; x.wv.style.width = ''; } x.el.classList.remove('split'); });
  $('#splitBar')?.remove();
  showView(cur);
}
function layoutSplit() {
  const t = cur; if (!t || !t.split) { $('#splitBar')?.remove(); return; }
  const L = t.splitSide === 'l' ? t : t.split, R = L.split;
  for (const [x, left, w] of [[L, 0, splitRatio], [R, splitRatio, 100 - splitRatio]]) {
    if (!x.wv) continue;
    x.wv.classList.add('on'); x.wv.style.left = left + '%'; x.wv.style.width = w + '%';
    x.el.classList.add('split');
  }
  $('#start').classList.remove('on');
  let bar = $('#splitBar');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'splitBar'; bar.className = 'splitbar'; bar.title = T('Glisser pour régler la largeur · double-clic : moitié-moitié');
    bar.setAttribute('role', 'separator'); bar.tabIndex = 0;
    bar.onmousedown = e => {
      e.preventDefault(); const r = $('#views').getBoundingClientRect();
      const cover = document.createElement('div'); cover.style.cssText = 'position:fixed;inset:0;z-index:50;cursor:col-resize'; document.body.appendChild(cover);
      const mv = ev => { splitRatio = Math.max(20, Math.min(80, (ev.clientX - r.left) / r.width * 100)); layoutSplit(); };
      const up = () => { cover.remove(); removeEventListener('mousemove', mv); removeEventListener('mouseup', up); localStorage.setItem('dryae-split', splitRatio); };
      addEventListener('mousemove', mv); addEventListener('mouseup', up);
    };
    bar.ondblclick = () => { splitRatio = 50; layoutSplit(); localStorage.setItem('dryae-split', 50); };
    bar.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { splitRatio = Math.max(20, Math.min(80, splitRatio + (e.key === 'ArrowRight' ? 5 : -5))); layoutSplit(); e.preventDefault(); } };
    // menu de la vue côte à côte : bouton au milieu de la barre (ou clic droit sur la barre)
    const mb = document.createElement('button'); mb.className = 'splitmenu'; mb.id = 'splitMenu'; mb.innerHTML = ic('more'); mb.title = T('Organiser la vue côte à côte');
    mb.setAttribute('aria-haspopup', 'menu');
    mb.onmousedown = e => e.stopPropagation();
    mb.onclick = e => { e.stopPropagation(); const r = mb.getBoundingClientRect(); splitMenu(r.right + 4, r.top); };
    bar.appendChild(mb);
    bar.oncontextmenu = e => { e.preventDefault(); splitMenu(e.clientX, e.clientY); };
    $('#views').appendChild(bar);
  }
  bar.style.left = `calc(${splitRatio}% - 3px)`;
  // côté actif bien visible
  for (const x of [L, R]) x.wv?.classList.toggle('sideon', x === t);
}
function setRatio(v) { splitRatio = v; layoutSplit(); localStorage.setItem('dryae-split', v); }
// défilement lié : les deux pages défilent ensemble (à la même proportion)
let linkScroll = localStorage.getItem('dryae-split-link') === '1', linkT = 0, linkLast = null;
function linkTick() {
  clearTimeout(linkT);
  if (!linkScroll || !cur?.split || !cur.wv || !cur.split.wv) { linkLast = null; return; }
  const a = cur, b = cur.split;
  a.wv.executeJavaScript('(() => { const h = document.documentElement.scrollHeight - innerHeight; return h > 0 ? scrollY / h : 0; })()', false).then(r => {
    if (linkLast === null || Math.abs(r - linkLast) > 0.002) { linkLast = r; b.wv.executeJavaScript(`(() => { const h = document.documentElement.scrollHeight - innerHeight; if (h > 0) scrollTo(scrollX, ${+r || 0} * h); })()`, false).catch(() => {}); }
  }).catch(() => {}).finally(() => { linkT = setTimeout(linkTick, 150); });
}
function splitMenu(x, y) {
  const t = cur; if (!t || !t.split) return;
  const L = t.splitSide === 'l' ? t : t.split, R = L.split;
  menu(x, y, [
    { title: 'Vue côte à côte' },
    { label: T('Inverser les côtés'), icon: 'swap', fn: () => { L.splitSide = 'r'; R.splitSide = 'l'; layoutSplit(); } },
    { label: T('Séparer les onglets'), icon: 'swap', fn: () => unsplit(t) },
    '-',
    { label: T('Moitié-moitié'), check: Math.abs(splitRatio - 50) < 1, fn: () => setRatio(50) },
    { label: T('Gauche plus large (2/3)'), check: Math.abs(splitRatio - 66.7) < 1, fn: () => setRatio(66.7) },
    { label: T('Droite plus large (2/3)'), check: Math.abs(splitRatio - 33.3) < 1, fn: () => setRatio(33.3) },
    '-',
    { label: T('Faire défiler les deux côtés ensemble'), check: linkScroll, icon: 'link', fn: () => { linkScroll = !linkScroll; localStorage.setItem('dryae-split-link', linkScroll ? '1' : '0'); linkLast = null; linkTick(); } },
    '-',
    { label: T('Fermer la vue de gauche'), icon: 'x', fn: () => closeTab(L) },
    { label: T('Fermer la vue de droite'), icon: 'x', fn: () => closeTab(R) },
  ]);
}
// l'affichage normal, puis la vue côte à côte si l'onglet en fait partie
const _showView = showView;
showView = function (tab) {
  $$('webview').forEach(w => { if (!tab.split || (w !== tab.wv && w !== tab.split.wv)) { w.style.left = ''; w.style.width = ''; w.classList.remove('sideon'); } });
  _showView(tab);
  if (tab.split) { layoutSplit(); if (linkScroll) { linkLast = null; linkTick(); } } else $('#splitBar')?.remove();
};
// clic dans l'une des deux pages : elle devient l'onglet actif (barre d'adresse, boutons…)
document.addEventListener('focusin', e => {
  if (e.target.tagName !== 'WEBVIEW' || !cur?.split) return;
  const t = tabs.find(x => x.wv === e.target);
  if (t && t !== cur && t === cur.split) select(t);
});
const _closeTab = closeTab;
closeTab = function (tab, force) { if (tab.split) unsplit(tab); _closeTab(tab, force); drawGroups(); };

// ---------------------------------------------------------------- recherche dans les onglets (Ctrl+Maj+A)
function tabSearch() {
  const box = $('#tsDlg');
  let sel = 0;
  box.classList.add('on');
  const inp = $('#tsQ'); inp.value = '';
  setTimeout(() => inp.focus(), 20);
  function items() {
    const q = inp.value.trim().toLowerCase();
    const open = tabs.filter(t => !q || (t.title + ' ' + t.url).toLowerCase().includes(q)).map(t => ({ t, title: t.title || t.url || T('Nouvel onglet'), url: t.url, fav: t.fav }));
    const closed = closedTabs.slice().reverse().filter(c => !q || (c.title + ' ' + c.url).toLowerCase().includes(q)).slice(0, 8).map(c => ({ c, title: c.title || c.url, url: c.url, fav: c.fav }));
    return { open, closed };
  }
  function draw() {
    const { open, closed } = items(); sel = Math.min(sel, open.length + closed.length - 1);
    let k = 0;
    const row = x => `<button class="tsr ${k === sel ? 'on' : ''}" data-k="${k++}">${x.fav ? `<img src="${esc(x.fav)}" alt="">` : `<span class="fav">•</span>`}<span class="tt"><b class="notr">${esc(x.title)}</b><small class="notr">${esc(x.url ? hostOf(x.url) : '')}</small></span>${x.t ? `<span class="x" data-close="${x.t.id}" title="${esc(T('Fermer'))}">${ic('x')}</span>` : ''}</button>`;
    $('#tsList').innerHTML = (open.length ? `<div class="tsh">${esc(T('Onglets ouverts'))} (${open.length})</div>` + open.map(row).join('') : '') + (closed.length ? `<div class="tsh">${esc(T('Fermés récemment'))}</div>` + closed.map(row).join('') : '') || `<p class="hint" style="padding:12px">${esc(T('Aucun onglet trouvé'))}</p>`;
    $('#tsList')._items = [...open, ...closed];
  }
  const go = k => { const x = $('#tsList')._items[k]; if (!x) return; close(); if (x.t) select(x.t); else newTab(x.url); };
  const close = () => { box.classList.remove('on'); inp.oninput = inp.onkeydown = null; };
  inp.oninput = () => { sel = 0; draw(); };
  inp.onkeydown = e => {
    const n = ($('#tsList')._items || []).length;
    if (e.key === 'ArrowDown') { sel = (sel + 1) % n; draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = (sel - 1 + n) % n; draw(); e.preventDefault(); }
    else if (e.key === 'Enter') { go(sel); e.preventDefault(); }
    else if (e.key === 'Escape') { close(); e.stopPropagation(); }
  };
  $('#tsList').onclick = e => {
    const c = e.target.closest('[data-close]'); if (c) { e.stopPropagation(); const t = tabs.find(x => x.id === +c.dataset.close); if (t) closeTab(t); return draw(); }
    const b = e.target.closest('[data-k]'); if (b) go(+b.dataset.k);
  };
  box.onmousedown = e => { if (e.target === box) close(); };
  draw();
}

// ---------------------------------------------------------------- aperçu au survol (image, adresse, mémoire)
let hovT = 0, hovTab = null, MET = {};
$('#tabs').addEventListener('mouseover', e => {
  const el = e.target.closest('.tab'); const t = el && tabs.find(x => x.el === el);
  if (t === hovTab) return;
  hovTab = t; clearTimeout(hovT); $('#tabPrev').classList.remove('on');
  if (!t || XS().preview === false) return;
  hovT = setTimeout(async () => {
    if (hovTab !== t) return;
    const r = el.getBoundingClientRect(); const P = $('#tabPrev');
    MET = await B.call('br:metrics').catch(() => ({}));
    const m = t.wcId && MET[t.wcId];
    const img = t !== cur && t.thumb ? `<img src="${t.thumb}" alt="">` : '';
    P.innerHTML = `<b class="notr">${esc(t.title || T('Nouvel onglet'))}</b><small class="notr">${esc(t.url ? hostOf(t.url) : '')}</small>${img}<small>${t.sleeping ? esc(T('Onglet en veille (mémoire libérée)')) : m ? esc(T('Mémoire : {0} Mo').replace('{0}', Math.round(m.mem / 1024))) : ''}</small>`;
    P.style.left = Math.max(6, Math.min(innerWidth - 270, r.left)) + 'px'; P.style.top = (r.bottom + 4) + 'px';
    P.classList.add('on');
  }, 550);
});
$('#tabs').addEventListener('mouseleave', () => { hovTab = null; clearTimeout(hovT); $('#tabPrev').classList.remove('on'); });
// image de l'onglet gardée au moment où on le quitte
const _select = select;
select = function (tab) {
  const prev = cur;
  if (prev && prev !== tab && prev.wcId && prev.url && !prev.sleeping) B.call('br:thumb', prev.wcId).then(d => { if (d) prev.thumb = d; }).catch(() => {});
  if (tab.sleeping) wake(tab);
  tab.lastSeen = Date.now();
  if (prev && prev.split && prev.split !== tab) { /* on quitte une vue côte à côte */ prev.wv?.classList.remove('sideon'); }
  _select(tab);
  drawGroups();
};

// ---------------------------------------------------------------- économiseur de mémoire (onglets en veille)
const SLEEP_MIN = { light: 60, balanced: 20, max: 5 };
function sleepTab(t) {
  if (!t.wv || t === cur || t.split === cur) return;
  t.url = t.wv.getURL?.() || t.url;
  t.wv.remove(); t.wv = null; t.wcId = null; t.lazy = true; t.sleeping = true;
  t.el.classList.add('sleep'); updTab(t);
}
function wake(t) { t.sleeping = false; t.el.classList.remove('sleep'); }
async function saverTick() {
  const lv = XS().memSaver || 'balanced';
  let min = SLEEP_MIN[lv]; if (!min) return;
  if (ENERGY.on) min = Math.max(3, min / 2);
  const keep = (XS().keepActive || []).map(h => h.replace(/^www\./, ''));
  const now = Date.now();
  for (const t of tabs) {
    if (!t.wv || t === cur || t.incognito || t.split === cur || t.sleeping) continue;
    if (!t.lastSeen) { t.lastSeen = now; continue; }
    if (now - t.lastSeen < min * 60000) continue;
    const h = hostOf(t.url).replace(/^www\./, '');
    if (keep.some(k => h === k || h.endsWith('.' + k))) continue;
    // jamais en veille : son ou vidéo en cours, page qui télécharge, formulaire en cours de saisie
    let busy = false;
    try { busy = t.wv.isCurrentlyAudible() || await t.wv.executeJavaScript(`(() => { const f = [...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea')].some(x => x.value && x.value !== x.defaultValue); return f || !!document.pictureInPictureElement; })()`); } catch {}
    if (!busy) sleepTab(t);
  }
}
setInterval(saverTick, 60000);

// ---------------------------------------------------------------- économiseur d'énergie
const ENERGY = { on: false };
async function energyTick() {
  const mode = XS().energy || 'battery';
  let on = mode === 'always';
  if (mode === 'battery') { const p = await B.call('br:power').catch(() => ({})); on = !!p.battery; }
  if (on === ENERGY.on) return;
  ENERGY.on = on;
  // pages en arrière-plan : 30 images par seconde au plus ; animations de DrYAE réduites
  B.call('br:frameRate', tabs.filter(t => t.wcId).map(t => t.wcId), on ? 30 : 60);
  document.documentElement.classList.toggle('a-rm', on || !!CFG.a11y?.rm);
}
setInterval(energyTick, 30000); setTimeout(energyTick, 3000);

// ---------------------------------------------------------------- contrôle des médias
// 1.7.2 : Contrôle multimédia (comme la commande multimédia de Chrome) : chaque onglet qui a une vidéo ou un son
// en cours (ou mis en pause) est suivi ; le bouton de la barre et son panneau permettent de le commander de loin
// 1.7.3 : tous les sites : aussi les lecteurs dans un cadre, les vidéos dont la durée n'est pas encore connue (flux),
// et celles qui n'ont pas les boutons du navigateur ; les petites vidéos muettes de décor restent ignorées
const MJS = act => `(() => { const all = [...document.querySelectorAll('video,audio')]; try { document.querySelectorAll('*').forEach(e => { if (e.shadowRoot) all.push(...e.shadowRoot.querySelectorAll('video,audio')); }); } catch {}
  const L = all.filter(m => (m.duration > 2 || m.duration === Infinity || (isNaN(m.duration) && !m.paused && m.readyState > 0)) && (m.currentTime > 0 || !m.paused) && !(m.muted && m.loop && m.tagName === 'VIDEO' && !m.controls) && !(m.muted && !m.paused && m.autoplay && m.tagName === 'VIDEO' && !m.controls && m.currentTime < 1) && !(m.tagName === 'VIDEO' && m.clientWidth > 0 && m.clientWidth < 60));
  const m = L.sort((a, b) => (b.paused ? 0 : 2) - (a.paused ? 0 : 2) || (b.currentTime > 0) - (a.currentTime > 0) || (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight))[0]; if (!m) return null;
  const H = window[Symbol.for('dryae.ms')] || {}, ms = navigator.mediaSession, md = ms && ms.metadata, yt = /(^|\\.)youtube\\.com$/.test(location.hostname);
  const nx = H.nexttrack || (yt && document.querySelector('.ytp-next-button:not([aria-disabled=true])') ? () => document.querySelector('.ytp-next-button').click() : null);
  const pv = H.previoustrack || (yt && document.querySelector('.ytp-prev-button[style*="display: block"], .ytp-prev-button:not([aria-disabled=true]):not([style*="display: none"])') ? () => document.querySelector('.ytp-prev-button').click() : null);
  ${act}
  const art = md && md.artwork && md.artwork.length ? md.artwork[md.artwork.length - 1].src : (m.poster || '');
  return { paused: m.paused, muted: m.muted, t: m.currentTime, d: isFinite(m.duration) ? m.duration : 0, live: m.duration === Infinity, video: m.tagName === 'VIDEO', rate: m.playbackRate,
    area: m.clientWidth * m.clientHeight, cc: window[Symbol.for('dryae.cc')] || '', mt: !!(md && md.title), title: (md && md.title) || document.title || '', artist: (md && md.artist) || '', art: /^(https?:|data:image)/.test(art) ? art : '', next: !!nx, prev: !!pv, pip: document.pictureInPictureElement === m };
})()`;
async function mediaTick() {
  const audible = tabs.filter(t => { try { return t.wv && t.wv.isCurrentlyAudible(); } catch { return false; } });
  tabs.forEach(t => t.el.classList.toggle('audible', audible.includes(t)));
  // pages suivies : celles qui font du son, l'onglet affiché, et celles où une vidéo a déjà été vue
  if (!modOn('pip')) { if (tabs.some(t => t.ms)) { tabs.forEach(t => (t.ms = null)); drawMods(); } return; }
  const watch = tabs.filter(t => t.wv && t.wcId && /^https?:/.test(t.url || '') && (audible.includes(t) || t === cur || t.ms)).slice(0, 14);
  let changed = false;
  await Promise.all(watch.map(async t => {
    const s = await B.call('br:media', t.wcId, MJS(''), null).catch(() => null);
    if (!!s !== !!t.ms || (s && t.ms && s.paused !== t.ms.paused)) changed = true;
    t.ms = s;
  }));
  tabs.forEach(t => { if (t.ms && !watch.includes(t)) { t.ms = null; changed = true; } });
  // 1.7.3 : sous-titres instantanés pour toutes les vidéos (réglage commun, comme Chrome) : appliqués aux nouvelles pages
  const want = ccWant();
  for (const t of tabs) if (t.ms && (t.ms.cc || '') !== want && Date.now() - (t.ccAt || 0) > 3000) { t.ccAt = Date.now(); ccSend(t); }
  if (changed) drawMods();
  if (POP.kind === 'media') drawMediaPop(true);
}
setInterval(mediaTick, 1200);
const LC = () => CFG.liveCaption || {};
B.on('cfg', c => { if (c && c.liveCaption) setTimeout(() => tabs.forEach(t => { if (t.ms) { t.ccAt = Date.now(); ccSend(t); } }), 50); });
const ccWant = () => (LC().on ? (LC().tr ? 'tr' : 'cc') : '');
const ccSend = t => B.call('br:frameCmd', t.wcId, { cmd: 'cc', on: !!LC().on, tr: !!LC().tr, to: LC().to || (CFG.lang || 'fr').slice(0, 2), look: { size: LC().size, bg: LC().bg, model: LC().model || 'tiny' } }).catch(() => {});
// action sur la vidéo / le son d'un onglet (sans y aller)
async function mediaAct(t, act) {
  const A = {
    pp: 'm.paused ? m.play() : m.pause();', b10: 'm.currentTime = Math.max(0, m.currentTime - 10);', f10: 'm.currentTime = Math.min(m.duration || 1e9, m.currentTime + 10);',
    next: 'nx && nx({ action: "nexttrack" });', prev: 'pv && pv({ action: "previoustrack" });',
    speed: 'm.playbackRate = [1, 1.25, 1.5, 2, 0.5, 0.75][([1, 1.25, 1.5, 2, 0.5, 0.75].indexOf(m.playbackRate) + 1) % 6];',
  };
  if (act === 'mute') { t.muted = await B.call('br:mute', t.wcId); updMute(t); updTab(t); }
  else if (act === 'pip') { await B.call('br:pip', t.wcId); }
  else if (act === 'go') { select(t); popClose(); return; }
  else if (act === 'shot') {
    // image de la vidéo à l'instant affiché, enregistrée dans Images\DrYAE (et copiée)
    const f = await B.call('br:frameShot', t.wcId, MJS('')).catch(() => '');
    toast(f ? T('Image de la vidéo enregistrée dans Images › DrYAE (et copiée)') : T('Impossible de prendre l\'image de cette vidéo'), f ? { label: T('Ouvrir'), fn: () => B.call('br:showItem', f) } : undefined); return;
  }
  else if (act === 'cc' || act === 'cctr' || act === 'cclang') {
    // réglage commun à toutes les vidéos ; la traduction allume les sous-titres, les éteindre arrête aussi la traduction
    const L = { ...LC() };
    if (act === 'cc') { L.on = !L.on; if (!L.on) L.tr = false; }
    else if (act === 'cctr') { L.tr = !L.tr; if (L.tr) L.on = true; }
    await setB({ liveCaption: L });
    for (const x of tabs) if (x.ms) { x.ccAt = Date.now(); ccSend(x); if (x.ms) x.ms.cc = ccWant(); }
    drawMediaPop(); setTimeout(mediaTick, 400); return;
  }
  else if (/^seek:/.test(act)) { const f = +act.slice(5); await B.call('br:media', t.wcId, MJS(''), MJS(`if (isFinite(m.duration)) m.currentTime = m.duration * ${Math.max(0, Math.min(1, f))};`)).catch(() => null); }
  else if (A[act]) await B.call('br:media', t.wcId, MJS(''), MJS(A[act])).catch(() => null);
  setTimeout(mediaTick, act === 'next' || act === 'prev' ? 900 : 150);
}
// ---------------------------------------------------------------- panneau latéral
// 1.7.3 : comme Firefox : une barre d'icônes toujours visible tout à droite ; Favoris en premier, Historique ensuite,
// « Ma bibliothèque » (« Mes BD » avant la 1.7.4) en dernier (le traducteur n'y est plus : bouton de la barre d'outils)
const SIDE_TABS = [['bm', 'star', 'Favoris'], ['hist', 'clock', 'Historique'], ['ws', 'spaces', 'Espaces de travail'], ['col', 'col', 'Collections'], ['off', 'save', 'Hors ligne'], ['notes', 'file', 'Notes'], ['pw', 'key', 'Mots de passe'], ['lib', 'book', 'Ma bibliothèque']];
let sideTab = localStorage.getItem('dryae-side') || 'bm';
if (!SIDE_TABS.some(x => x[0] === sideTab)) sideTab = 'bm';
const SIDEQ = { bm: '', hist: '', histSort: localStorage.getItem('dryae-hsort') || 'date', shut: new Set() };
// 1.7.5 : le panneau latéral (colonne d'icônes + contenu) est CACHÉ par défaut et coulisse.
// Le bouton de la barre des marque-pages l'affiche/le masque en entier (railOn). En bas de la colonne,
// un engrenage ouvre « Personnaliser le panneau latéral » (outils à afficher, côté gauche/droite).
let railOn = localStorage.getItem('dryae-rail-on') === '1';
let railLeft = localStorage.getItem('dryae-rail-left') === '1';
const sideHidden = new Set((localStorage.getItem('dryae-side-hidden') || '').split(',').filter(Boolean));
document.body.classList.toggle('rail-on', railOn);
document.body.classList.toggle('rail-left', railLeft);
function drawSideBar() {
  const on = $('#side').classList.contains('on');
  const custom = on && sideTab === '__custom';
  const tabs = SIDE_TABS.filter(t => !sideHidden.has(t[0])).map(([k, i, l]) => `<button data-st="${k}" class="${on && !custom && k === sideTab ? 'on' : ''}" title="${esc(T(l))}" aria-label="${esc(T(l))}">${ic(i)}${k === 'lib' && window.LIBNEWS ? `<b class="nb">${window.LIBNEWS}</b>` : ''}</button>`).join('');
  const gear = `<button data-st="__custom" class="side-gear${custom ? ' on' : ''}" title="${esc(T('Personnaliser le panneau latéral'))}" aria-label="${esc(T('Personnaliser le panneau latéral'))}">${ic('gear')}</button>`;
  $('#sideBar').innerHTML = tabs + gear;
}
$('#sideBar').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (b) toggleSide(b.dataset.st); });
$('#sideX').onclick = () => toggleSide();
// bouton de la barre des marque-pages : affiche / masque TOUT le panneau latéral en coulissant
function setRail(on) {
  railOn = on; localStorage.setItem('dryae-rail-on', on ? '1' : '0');
  document.body.classList.toggle('rail-on', on);
  // Ouverture : on affiche SEULEMENT la colonne d'icônes (le menu) ; aucun contenu n'est rouvert.
  // Fermeture : tout disparaît (colonne + contenu), largeur 0 et aucune bordure.
  if (!on) $('#side').classList.remove('on');
  drawSideBar();
  const tb = document.getElementById('bSide'); if (tb) tb.classList.toggle('on', on);
}
function toggleRail() { setRail(!railOn); }
function initRail() {   // au démarrage : si la colonne était ouverte, on réaffiche seulement la colonne d'icônes (le menu), pas de contenu
  const S = $('#side'); if (!S) return;
  S.classList.remove('on');
  drawSideBar();
  const tb = document.getElementById('bSide'); if (tb) tb.classList.toggle('on', railOn);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initRail); else setTimeout(initRail, 0);
function toggleSide(tabName) {
  const S = $('#side');
  // clic sur une icône de la colonne : ouvre / ferme le panneau de cet outil (la colonne reste)
  if (S.classList.contains('on') && (!tabName || tabName === sideTab)) { S.classList.remove('on'); drawSideBar(); return; }
  if (tabName) sideTab = tabName;
  S.classList.add('on'); drawSide(); drawSideBar();
}
setTimeout(drawSideBar, 0);
const chev = () => `<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>`;
const sideSearch = (id, ph, v, extra = '') => `<div class="sq"><label>${ic('search')}<input id="${id}" type="search" placeholder="${esc(T(ph))}" value="${esc(v)}"></label>${extra}</div>`;
function bindSideSearch(id, key) {
  const i = $('#' + id); if (!i) return; let tm = 0;
  i.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { SIDEQ[key] = i.value; drawSide().then(() => { const n = $('#' + id); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 220); };
}
async function drawSide() {
  const S = $('#side'); if (!S.classList.contains('on')) return;
  if (sideTab !== '__custom') localStorage.setItem('dryae-side', sideTab);
  $('#sideTitle').textContent = sideTab === '__custom' ? T('Personnaliser le panneau latéral') : T((SIDE_TABS.find(x => x[0] === sideTab) || [])[2] || '');
  const body = $('#sideBody');
  const link = (u, t, f, extra = '') => `<button class="sl" data-u="${esc(u)}" title="${esc(u)}">${f ? `<img src="${esc(f)}" alt="">` : `<span class="fav">•</span>`}<span class="notr">${esc(t || u)}</span>${extra}</button>`;
  // 1.7.5 : « Personnaliser le panneau latéral » (engrenage en bas de la colonne)
  if (sideTab === '__custom') {
    body.innerHTML = `<div class="side-custom">`
      + `<h4>${esc(T('Paramètres'))}</h4>`
      + `<label class="scrow"><input type="checkbox" id="scLeft" ${railLeft ? 'checked' : ''}><span>${esc(T('Déplacer le panneau latéral à gauche'))}</span></label>`
      + `<h4>${esc(T('Outils'))}</h4>`
      + SIDE_TABS.map(([k, i, l]) => `<label class="scrow"><input type="checkbox" class="sctool" data-k="${esc(k)}" ${sideHidden.has(k) ? '' : 'checked'}>${ic(i)}<span>${esc(T(l))}</span></label>`).join('')
      + `<button class="sl scset" id="scSettings">${ic('gear')}<span>${esc(T('Gérer les paramètres'))}</span></button>`
      + `</div>`;
    $('#scLeft').onchange = e => { railLeft = e.target.checked; localStorage.setItem('dryae-rail-left', railLeft ? '1' : '0'); document.body.classList.toggle('rail-left', railLeft); };
    body.querySelectorAll('.sctool').forEach(c => { c.onchange = () => { if (c.checked) sideHidden.delete(c.dataset.k); else sideHidden.add(c.dataset.k); localStorage.setItem('dryae-side-hidden', [...sideHidden].join(',')); drawSideBar(); }; });
    $('#scSettings').onclick = () => { if (typeof openPage === 'function') openPage('settings'); };
    return;
  }
  // 1.7.5 (perso) : le verrou protège aussi les mots de passe et l'historique DANS le panneau latéral (pas seulement la page)
  if (sideTab === 'pw' || sideTab === 'hist') {
    const kind = sideTab === 'pw' ? 'passwords' : 'history';
    const ls = await B.call('br:lockState').catch(() => null);
    if (ls && ls.on && ls[kind]) {
      body.innerHTML = `<div class="pw-empty">${ic('key')}<b>${esc(T(kind === 'passwords' ? 'Mots de passe verrouillés' : 'Historique verrouillé'))}</b><small>${esc(T('Confirmez que c\'est bien vous pour les afficher.'))}</small><button class="btn sm primary" id="sideUnlock">${esc(T('Déverrouiller'))}</button><div id="sidemPin" style="display:none;gap:6px;margin-top:8px"><input type="password" id="sidePin" inputmode="numeric" maxlength="12" autocomplete="off" aria-label="${esc(T('Code de secours'))}" style="width:130px;text-align:center;letter-spacing:4px"><button class="btn sm primary" id="sidePinOk">OK</button></div><small id="sideMsg" style="color:#ef4444;display:block;min-height:16px;margin-top:6px"></small></div>`;
      const res = r => { if (r && r.ok) return drawSide(); if (r && r.needPin) { $('#sidemPin').style.display = 'flex'; $('#sideUnlock').style.display = 'none'; setTimeout(() => $('#sidePin')?.focus(), 30); } $('#sideMsg').textContent = T(r && r.bad ? 'Code incorrect' : r && r.wait ? "Trop d'essais : attendez {0} secondes." : r && r.needPin ? '' : 'Identité non confirmée').replace('{0}', r?.wait || ''); };
      $('#sideUnlock').onclick = async () => res(await B.call('br:unlock', kind).catch(() => null));
      $('#sidePinOk').onclick = async () => { const v = $('#sidePin').value; $('#sidePin').value = ''; res(await B.call('br:unlock', kind, v).catch(() => null)); };
      $('#sidePin')?.addEventListener('keydown', e => { if (e.key === 'Enter') $('#sidePinOk').click(); });
      return;
    }
  }
  if (sideTab === 'bm') {
    const q = SIDEQ.bm.trim().toLowerCase();
    const FN = { bar: 'Barre personnelle', other: 'Autres marque-pages' };
    const walk = (l, d) => l.map(n => n.type === 'folder' || n.children ? `<details ${d > 0 && !q ? '' : q ? 'open' : ''} style="padding-left:${d ? 12 : 0}px"><summary>${chev()}${ic(n.id === 'bar' ? 'star' : 'folder')}<span class="notr">${esc(FN[n.id] ? T(FN[n.id]) : n.title)}</span></summary>${walk(n.children || [], d + 1) || `<p class="hint" style="padding-left:28px">${esc(T('Dossier vide'))}</p>`}</details>` : `<div style="padding-left:${d ? 12 : 0}px">${link(n.url, n.title, n.fav)}</div>`).join('');
    const flat = []; const f = l => l.forEach(n => (n.children ? f(n.children) : flat.push(n))); f([BM.bar, BM.other]);
    body.innerHTML = sideSearch('sbQ', 'Rechercher dans les marque-pages', SIDEQ.bm) + `<div class="tree">` + (q ? (flat.filter(n => ((n.title || '') + ' ' + (n.url || '')).toLowerCase().includes(q)).map(n => link(n.url, n.title, n.fav)).join('') || `<p class="hint">${esc(T('Rien ne correspond.'))}</p>`) : walk([BM.bar, BM.other], 0)) + `</div>`;
    bindSideSearch('sbQ', 'bm');
  } else if (sideTab === 'hist') {
    const h = (await B.call('br:historySide', SIDEQ.hist).catch(() => [])) || [];
    const mode = SIDEQ.histSort;
    const day = t => { const d = new Date(t), n = new Date(); const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()), n0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()); const k = Math.round((n0 - d0) / 864e5); const full = d.toLocaleDateString(CFG.lang || 'fr', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return k === 0 ? T('Aujourd\'hui') + ' – ' + full : k === 1 ? T('Hier') + ' – ' + full : full; };
    const groups = new Map(), add = (g, x) => { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x); };
    let flat = null;
    if (mode === 'site') { for (const x of h) add(hostOf(x.url) || x.url, x); }
    else if (mode === 'datesite') { for (const x of h) add(day(x.t) + '\u0000' + (hostOf(x.url) || ''), x); }
    else if (mode === 'visit') flat = h.slice(0, 300);
    else if (mode === 'most') { const c = new Map(); for (const x of h) { const k = x.url.split('#')[0]; const o = c.get(k) || { ...x, n: 0 }; o.n++; c.set(k, o); } flat = [...c.values()].sort((a, b) => b.n - a.n).slice(0, 200); }
    else for (const x of h) add(day(x.t), x);
    const MODES = [['date', 'Date'], ['site', 'Site'], ['datesite', 'Date et site'], ['visit', 'Date de visite'], ['most', 'Les plus visités']];
    body.innerHTML = sideSearch('shQ', 'Rechercher dans l\'historique', SIDEQ.hist, `<button class="icon-btn" id="shSort" title="${esc(T('Trier par'))}">${ic('more')}</button>`) +
      (flat ? flat.map(x => link(x.url, x.title, x.fav, mode === 'most' && x.n > 1 ? `<small style="margin-left:auto;color:var(--dim)">${x.n}</small>` : '')).join('')
        : [...groups].slice(0, 120).map(([g, L]) => { const [a, b] = g.split('\u0000'); const shut = SIDEQ.shut.has(g); return `<div class="hday ${shut ? 'shut' : ''}" data-hg="${esc(g)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 15l6-6 6 6"/></svg><span class="notr">${esc(b !== undefined ? b + ' — ' + a : a)}</span></div>${shut ? '' : L.slice(0, 80).map(x => link(x.url, x.title, x.fav)).join('')}`; }).join(''))
      + (h.length ? '' : `<p class="hint">${esc(T(SIDEQ.hist ? 'Rien ne correspond.' : 'Aucune page visitée pour l\'instant.'))}</p>`) + `<button class="btn sm" data-page="history" style="margin-top:10px">${esc(T('Tout l\'historique'))}</button>`;
    bindSideSearch('shQ', 'hist');
    $('#shSort').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); menu(r.left - 150, r.bottom + 4, () => [{ title: 'Trier par :' }, ...MODES.map(([k, l]) => ({ label: l, icon: 'clock', check: mode === k, fn: () => { SIDEQ.histSort = k; localStorage.setItem('dryae-hsort', k); drawSide(); } })), '-', { label: 'Effacer l\'historique', icon: 'trash', fn: () => openPage('history') }]); };
    body.querySelectorAll('[data-hg]').forEach(d => { d.onclick = () => { const g = d.dataset.hg; SIDEQ.shut.has(g) ? SIDEQ.shut.delete(g) : SIDEQ.shut.add(g); drawSide(); }; });
  } else if (sideTab === 'off') {
    const l = await B.call('br:offlineList').catch(() => []);
    body.innerHTML = `<h4>${esc(T('Pages hors ligne'))}</h4><p class="hint">${esc(T('Pages gardées sur ce PC, lisibles sans internet.'))}</p>` + (cur?.url && /^https?:/.test(cur.url) ? `<button class="btn sm primary" data-act="saveoff" style="margin:6px 0">${ic('save')}${esc(T('Garder cette page'))}</button>` : '') + (l.map(x => `<div class="slr">${link('off:' + x.id, x.title, x.fav)}<button class="icon-btn" data-deloff="${x.id}" title="${esc(T('Supprimer'))}">${ic('trash')}</button></div>`).join('') || `<p class="hint">${esc(T('Aucune page gardée.'))}</p>`);
  } else if (sideTab === 'notes') {
    const N = await B.call('br:notes').catch(() => ({}));
    const k = (cur?.url || '').split('#')[0];
    body.innerHTML = `<h4>${esc(T('Notes'))}</h4>` + (/^https?:/.test(k) ? `<label class="hint">${esc(T('Note pour cette page'))}</label><textarea id="noteTx" rows="8" style="width:100%;margin:4px 0" placeholder="${esc(T('Écrivez ici… (enregistré automatiquement)'))}">${esc(N[k]?.text || '')}</textarea>` : `<p class="hint">${esc(T('Ouvrez une page web pour y attacher une note.'))}</p>`)
      + `<h4 style="margin-top:12px">${esc(T('Toutes les notes'))}</h4>` + (Object.entries(N).sort((a, b) => b[1].t - a[1].t).map(([u, n]) => link(u, n.title, '', `<small class="notr" style="display:block;color:var(--dim)">${esc(n.text.slice(0, 80))}</small>`)).join('') || `<p class="hint">${esc(T('Aucune note.'))}</p>`);
    if (window.WORK) await WORK.drawMarks(body, k);
    const tx = $('#noteTx'); if (tx) { let tm = 0; tx.oninput = () => { clearTimeout(tm); tm = setTimeout(() => B.call('br:noteSet', k, tx.value), 500); }; }
  } else if ((sideTab === 'ws' || sideTab === 'col') && window.WORK) {
    await WORK.drawSide(sideTab, body);
  } else if (sideTab === 'pw') {
    // 1.7.3 (tests partie 4) : sur le modèle demandé — recherche + menu ⋯, filtre Tout / Alertes, une carte par mot de passe
    // (site web, nom d'utilisateur, mot de passe masqué avec copier et afficher, bouton Modifier). Afficher ou copier
    // le mot de passe passe par la confirmation de Windows Hello si elle est activée dans le gestionnaire.
    const r = await B.call('br:pwList').catch(() => null); const L = (r && r.logins) || []; const q = (SIDEQ.pw || '').toLowerCase();
    const key = x => x.origin + '\u0000' + x.username, ck = r && r.check;
    const why = new Map();
    if (ck) { for (const c of ck.compromised || []) why.set(c.key, 'Trouvé dans une fuite de données'); for (const g of ck.reused || []) for (const k of g) if (!why.has(k)) why.set(k, 'Utilisé sur plusieurs sites'); for (const k of ck.weak || []) if (!why.has(k)) why.set(k, 'Mot de passe faible'); }
    const alerts = L.filter(x => why.has(key(x))).length, flt = SIDEQ.pwF === 'alert' && ck ? 'alert' : 'all';
    const F = L.filter(x => (flt === 'all' || why.has(key(x))) && (!q || (x.host + ' ' + x.username).toLowerCase().includes(q))).sort((a, b) => (b.used || b.t || 0) - (a.used || a.t || 0));
    const name = h => h.replace(/^www\./, '');
    const card = (x, i) => `<div class="pwc${why.has(key(x)) ? ' warn' : ''}" data-pi="${i}">
        <div class="pwl">${esc(T('Site web'))}</div>
        <a class="pws notr" href="#" data-pwgo="${i}" title="${esc(x.origin)}">${ic('globe')}<span>${esc(name(x.host))}</span></a>
        ${why.has(key(x)) ? `<div class="pwa">${ic('shield')}<span>${esc(T(why.get(key(x))))}</span></div>` : ''}
        <div class="pwl">${esc(T('Nom d\'utilisateur'))}</div>
        <div class="pwv"><span class="notr">${esc(x.username || T('(sans identifiant)'))}</span>${x.username ? `<button class="icon-btn" data-pwu="${i}" title="${esc(T('Copier le nom d\'utilisateur'))}">${ic('copy')}</button>` : ''}</div>
        <div class="pwl">${esc(T('Mot de passe'))}</div>
        <div class="pwv"><span class="pwp notr">••••••••</span><button class="icon-btn" data-pwc="${i}" title="${esc(T('Copier le mot de passe'))}">${ic('copy')}</button><button class="icon-btn" data-pwe="${i}" title="${esc(T('Afficher le mot de passe'))}">${ic('eye')}</button></div>
        <div class="pwf"><button class="btn sm pwm" data-pwm="${i}">${esc(T('Modifier'))}</button></div>
      </div>`;
    body.innerHTML = sideSearch('spQ', 'Rechercher des mots de passe', SIDEQ.pw || '', `<button class="icon-btn pwmenu" id="pwMenu" title="${esc(T('Plus d\'actions'))}">${ic('more')}</button>`)
      + (L.length ? `<div class="pwflt"><label><input type="radio" name="pwF" value="all" ${flt === 'all' ? 'checked' : ''}> ${esc(T('Tout'))} (${L.length})</label><label title="${esc(ck ? T('Mots de passe faibles, utilisés sur plusieurs sites ou trouvés dans une fuite') : T('Lancez la vérification pour voir les alertes'))}"><input type="radio" name="pwF" value="alert" ${flt === 'alert' ? 'checked' : ''}> ${esc(T('Alertes'))}${ck ? ` (${alerts})` : ''}</label></div>` : '')
      + (F.length ? F.slice(0, 300).map(card).join('')
        : L.length ? `<p class="hint">${esc(T(flt === 'alert' ? 'Aucune alerte : vos mots de passe sont en bon état.' : 'Rien ne correspond.'))}</p>`
        : `<div class="pw-empty">${ic('key')}<b>${esc(T('Aucun mot de passe enregistré pour l\'instant.'))}</b><small>${esc(T('Quand tu te connectes à un site, DrYAE propose de garder le mot de passe, chiffré sur ton PC.'))}</small><button class="btn sm" data-pwadd>${esc(T('Ajouter un mot de passe'))}</button></div>`);
    bindSideSearch('spQ', 'pw');
    const at = i => F[+i];
    body.querySelectorAll('input[name=pwF]').forEach(x => (x.onchange = () => { if (x.value === 'alert' && !ck) { openPage('passwords', 'check'); return; } SIDEQ.pwF = x.value; drawSide(); }));
    body.querySelectorAll('[data-pwadd]').forEach(x => (x.onclick = () => openPage('passwords', 'add')));
    body.querySelectorAll('[data-pwgo]').forEach(x => (x.onclick = e => { e.preventDefault(); newTab(at(x.dataset.pwgo).origin); }));
    body.querySelectorAll('[data-pwu]').forEach(x => (x.onclick = () => { navigator.clipboard.writeText(at(x.dataset.pwu).username).catch(() => {}); toast(T('Nom d\'utilisateur copié')); }));
    const reveal = async l => { try { return await B.call('br:pwReveal', l.origin, l.username); } catch { return ''; } };
    body.querySelectorAll('[data-pwc]').forEach(x => (x.onclick = async () => { const pw = await reveal(at(x.dataset.pwc)); if (!pw) return; await navigator.clipboard.writeText(pw).catch(() => {}); toast(T('Mot de passe copié')); }));
    body.querySelectorAll('[data-pwe]').forEach(x => (x.onclick = async () => {
      const sp = x.parentElement.querySelector('.pwp');
      if (sp.dataset.on) { sp.textContent = '••••••••'; delete sp.dataset.on; x.classList.remove('on'); x.title = T('Afficher le mot de passe'); return; }
      const pw = await reveal(at(x.dataset.pwe)); if (!pw) return;
      sp.textContent = pw; sp.dataset.on = '1'; x.innerHTML = ic('eye'); x.classList.add('on'); x.title = T('Masquer le mot de passe');
      // remasqué tout seul après 30 secondes
      setTimeout(() => { if (sp.isConnected && sp.dataset.on) { sp.textContent = '••••••••'; delete sp.dataset.on; x.classList.remove('on'); } }, 30000);
    }));
    body.querySelectorAll('[data-pwm]').forEach(x => (x.onclick = async () => {
      const l = at(x.dataset.pwm), c = x.closest('.pwc'); const pw = await reveal(l); if (!pw) return;
      c.classList.add('edit');
      c.innerHTML = `<div class="pwl">${esc(T('Site web'))}</div><div class="pws notr">${ic('globe')}<span>${esc(name(l.host))}</span></div>
        <div class="pwl">${esc(T('Nom d\'utilisateur'))}</div><input class="pwi notr" id="pwEU" value="${esc(l.username)}" autocomplete="off">
        <div class="pwl">${esc(T('Mot de passe'))}</div><input class="pwi notr" id="pwEP" type="text" value="${esc(pw)}" autocomplete="off" spellcheck="false">
        <div class="pwf"><button class="btn sm" data-x>${esc(T('Annuler'))}</button><button class="btn sm pri" data-ok>${esc(T('Enregistrer'))}</button></div>`;
      c.querySelector('[data-x]').onclick = () => drawSide();
      c.querySelector('[data-ok]').onclick = async () => {
        const u = c.querySelector('#pwEU').value.trim(), p2 = c.querySelector('#pwEP').value;
        if (!p2) { toast(T('Le mot de passe ne peut pas être vide')); return; }
        try { await B.call('br:pwUpdate', { origin: l.origin, username: u, password: p2 }, { origin: l.origin, username: l.username }); toast(T('Mot de passe enregistré')); } catch { toast(T('Impossible d\'enregistrer')); }
        drawSide();
      };
      c.querySelector('#pwEP').focus();
    }));
    const mb = $('#pwMenu');
    if (mb) mb.onclick = e => { const rr = e.currentTarget.getBoundingClientRect(); menu(rr.right - 250, rr.bottom + 4, () => [
      { label: T('Ajouter un mot de passe'), icon: 'plus', fn: () => openPage('passwords', 'add') },
      { label: T('Importer depuis un fichier… (CSV de Chrome, Edge, Firefox…)'), icon: 'import', fn: async () => { const x = await B.call('br:pwImport').catch(() => null); if (x) { toast(T('{0} ajouté(s), {1} mis à jour, {2} ignoré(s)').replace('{0}', x.added).replace('{1}', x.updated).replace('{2}', x.skipped)); drawSide(); } } },
      { label: T('Exporter les mots de passe'), icon: 'save', fn: () => openPage('passwords', 'settings') },
      { label: T('Vérifier les mots de passe'), icon: 'shield', fn: () => openPage('passwords', 'check') },
      { label: T('Supprimer tous les mots de passe'), icon: 'trash', fn: () => openPage('passwords', 'settings') },
      '-',
      { label: T('Options'), icon: 'gear', fn: () => openPage('passwords', 'settings') },
      { label: T('Aide'), icon: 'help', fn: () => openPage('guide') },
    ]); };
  } else if (sideTab === 'lib') {
    await drawLib(body);
  }
  if (window.I18N?.translateDom) try { I18N.translateDom(S); } catch {}
}
$('#side').addEventListener('click', async e => {
  if (e.target.closest('[data-w]')) return; // espaces, collections et surlignages : gérés par work.js
  const d = e.target.closest('[data-deloff]'); if (d) { await B.call('br:offlineDel', d.dataset.deloff); return drawSide(); }
  const a = e.target.closest('[data-act]'); if (a && a.dataset.act === 'saveoff') return saveOffline();
  const p = e.target.closest('[data-page]'); if (p) return openPage(p.dataset.page);
  const u = e.target.closest('[data-u]'); if (!u) return;
  const url = u.dataset.u;
  if (url.startsWith('off:')) { const f = await B.call('br:offlineOpen', url.slice(4)); if (f) newTab(f); return; }
  if (e.ctrlKey) newTab(url, { background: true }); else navigate(cur, url);
});
// ---------------------------------------------------------------- 1.7.3 : bibliothèque « Ma bibliothèque » (BD, mangas, livres ; 1.7.4 : documents PDF)
let LIB = null; const LIBF = { q: '', f: 'all', dq: '', hits: null, open: {}, more: {} }; const libCovers = new Map();
async function libCount() { try { LIB = await B.call('br:lib'); window.LIBN = LIB.items.length + LIB.follows.length; window.LIBNEWS = LIB.follows.reduce((n, f) => n + (f.news || 0), 0); drawBmBar(); drawSideBar(); } catch {} }
B.on('lib-changed', async () => { await libCount(); if ($('#side').classList.contains('on') && sideTab === 'lib' && !$('#side').contains(document.activeElement?.matches?.('input') ? document.activeElement : null)) drawSide(); });
setTimeout(libCount, 1500);
async function drawLib(body) {
  LIB = await B.call('br:lib').catch(() => null) || { items: [], cont: [], follows: [], folders: [] };
  // 1.7.5 (perso) : pages gardées pour la lecture hors ligne, listées aussi dans la bibliothèque
  LIB.off = await B.call('br:offlineList').catch(() => []) || [];
  window.LIBN = LIB.items.length + LIB.follows.length;
  const web = cur && /^https?:/.test(cur.url || ''), followed = web && LIB.follows.find(f => f.url === cur.url.split('#')[0]);
  const card = x => { const p = x.pages && x.pos > 0 ? Math.round(Math.min(1, (x.pos + 1) / x.pages) * 100) : 0;
    return `<button class="lib-card ${x.read ? 'read' : ''} ${x.missing ? 'miss' : ''}" data-lk="${esc(x.k)}" title="${esc(x.name + '\n' + x.file)}"><span class="cv" data-cover="${esc(x.k)}">${ic(x.book ? 'book' : x.pdf ? 'file' : 'scan')}</span>${x.read ? `<b class="tag">${esc(T('Lu'))}</b>` : p && p < 100 ? `<b class="tag">${p} %</b>` : ''}<span class="notr">${esc(x.name)}</span>${p && !x.read ? `<span class="pr"><i style="width:${p}%"></i></span>` : ''}</button>`; };
  const F = LIBF, q = F.q.toLowerCase();
  const items = LIB.items.filter(x => (!q || (x.name + ' ' + x.series).toLowerCase().includes(q)) && (F.f === 'all' || (F.f === 'unread' && !x.read && !x.pos) || (F.f === 'reading' && !x.read && x.pos > 0) || (F.f === 'read' && x.read)));
  const groups = new Map(); for (const x of items) { const g = x.series || T('Sans série'); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x); }
  const onBd = /^dryae:\/\/bd\/viewer\.html/.test(cur?.url || '');
  // 1.7.4 : sections repliables (le choix ouvert / fermé est gardé) : moins chargé quand il y a beaucoup de livres
  const sec = (id, title, n, def, extra = '') => `<details class="lib-sec" data-sec="${id}" ${(F.open[id] ?? def) ? 'open' : ''}><summary><b>${esc(title)}</b> <small>(${n})</small>${extra}</summary>`;
  body.innerHTML = `<div class="lib-tools"><button class="btn sm primary" data-la="open">${esc(T('Ouvrir un fichier…'))}</button><button class="btn sm" data-la="folder">${esc(T('Ajouter un dossier'))}</button>${LIB.folders.length ? `<button class="btn sm" data-la="refresh" title="${esc(T('Chercher les nouveaux fichiers dans les dossiers'))}">${ic('reload')}</button>` : ''}<button class="btn sm ${onBd ? 'primary' : ''}" data-la="bdcfg" title="${esc(T('Paramètres de BD') + ' : ' + T('Mise en page, taille des pages, image, raccourcis et comportement du lecteur'))}">${ic('gear')}</button></div>
    ${web ? `<div class="lib-tools">${followed ? `<button class="btn sm" data-la="unfollow" data-fid="${esc(followed.id)}">${esc(T('Ne plus suivre cette série'))}</button>` : `<button class="btn sm" data-la="follow" title="${esc(T('DrYAE vérifie cette page toutes les 6 heures et vous signale les nouveaux chapitres'))}">${esc(T('Suivre cette série'))}</button>`}<button class="btn sm" data-la="cbz" title="${esc(T('Les images de cette page dans un fichier .cbz (seulement ce que vous avez le droit de copier)'))}">${esc(T('Télécharger ce chapitre (.cbz)'))}</button></div>` : ''}
    ${LIB.cont.length ? `${sec('cont', T('Continuer la lecture'), LIB.cont.length, true)}<div class="lib-grid">${LIB.cont.slice(0, 6).map(card).join('')}</div></details>` : ''}
    ${sec('docs', T('Documents'), (LIB.docs || []).length, true)}
    <div class="lib-tools"><input id="docQ" type="search" placeholder="${esc(T('Chercher un mot dans mes PDF…'))}" value="${esc(F.dq)}" title="${esc(T('Cherche dans le texte des PDF récents et de ceux de vos dossiers (sur cet ordinateur)'))}"><button class="btn sm" data-la="fromImages" title="${esc(T('Choisir des images (photos, scans) et en faire un PDF'))}">${esc(T('Images → PDF'))}</button></div>
    ${F.hits ? (F.hits.length ? F.hits.map((r, i) => `<div class="lib-row"><button class="sl grow" data-hit="${i}" title="${esc(r.file)}"><span class="notr"><b>${esc(r.title)}</b> · ${esc(T('p.'))} ${r.page}<br><small style="color:var(--dim)">${esc(r.snippet)}</small></span></button></div>`).join('') : `<p class="hint">${esc(T('Rien ne correspond.'))}</p>`) : ''}
    ${(LIB.docs || []).length ? (LIB.docs || []).slice(0, F.more.docs ? 30 : 5).map(d => `<div class="lib-row"><button class="sl grow" data-dopen="${esc(d.u)}" title="${esc(d.u)}">${ic('file')} <span class="notr">${esc(d.title || d.u.split(/[\\/]/).pop())}</span> <small style="color:var(--dim)">${d.pages ? esc(T('p.')) + ' ' + (d.page || 1) + '/' + d.pages : ''}</small></button><button class="icon-btn" data-la="docforget" data-u="${esc(d.u)}" title="${esc(T('Retirer de la liste (le fichier n\'est pas supprimé)'))}">${ic('x')}</button></div>`).join('') : `<p class="hint">${esc(T('Les PDF que vous ouvrez apparaissent ici : DrYAE les rouvre à la bonne page.'))}</p>`}
    ${(LIB.docs || []).length > 5 ? `<button class="btn sm lib-more" data-la="more" data-s="docs">${esc(T(F.more.docs ? 'Voir moins' : 'Voir tout'))}</button>` : ''}</details>
    ${sec('off', T('Pages à lire hors ligne'), LIB.off.length, LIB.off.length > 0)}
    ${web ? `<div class="lib-tools"><button class="btn sm" data-la="saveoff" title="${esc(T('La page est gardée sur ce PC (un seul fichier) : vous pourrez la lire sans internet'))}">${ic('save')} ${esc(T('Lire plus tard hors ligne'))}</button></div>` : ''}
    ${LIB.off.length ? LIB.off.slice(0, F.more.off ? 100 : 6).map(o => `<div class="lib-row"><button class="sl grow" data-offopen="${esc(o.id)}" title="${esc(o.url)}"><span class="notr">${esc(o.title || o.url)}</span> <small style="color:var(--dim)">${esc(new Date(o.t).toLocaleDateString(window.I18N?.locale || 'fr-FR'))}</small></button><button class="icon-btn" data-la="offdel" data-oid="${esc(o.id)}" title="${esc(T('Supprimer'))}">${ic('x')}</button></div>`).join('') : `<p class="hint">${esc(T('Gardez un cours ou un article pour le lire sans connexion : bouton ci-dessus, ou menu ⋮ → Outils supplémentaires.'))}</p>`}
    ${LIB.off.length > 6 ? `<button class="btn sm lib-more" data-la="more" data-s="off">${esc(T(F.more.off ? 'Voir moins' : 'Voir tout'))}</button>` : ''}</details>
    ${LIB.follows.length ? `${sec('fol', T('Séries suivies'), LIB.follows.length, LIB.follows.some(f => f.news), `<button class="icon-btn" data-la="check" title="${esc(T('Vérifier maintenant'))}">${ic('reload')}</button>`)}${LIB.follows.map(f => `<div class="lib-row"><button class="sl grow" data-fopen="${esc(f.id)}" title="${esc(f.url)}"><span class="notr">${esc(f.title || f.url)}</span></button>${f.news ? `<b class="nb" title="${esc(T('Nouveaux chapitres'))}">+${f.news}</b>` : f.err ? `<small style="color:var(--dim)" title="${esc(T('La page n\'a pas pu être lue : ouvrez-la une fois (vérification du site ?)'))}">?</small>` : ''}<button class="icon-btn" data-la="unfollow" data-fid="${esc(f.id)}" title="${esc(T('Ne plus suivre cette série'))}">${ic('x')}</button></div>`).join('')}</details>` : ''}
    ${LIB.items.length ? `${sec('lib', T('Bibliothèque'), LIB.items.length, true)}<div class="lib-tools"><input id="libQ" type="search" placeholder="${esc(T('Chercher…'))}" value="${esc(F.q)}"><select id="libF"><option value="all">${esc(T('Tout'))}</option><option value="unread">${esc(T('Non lus'))}</option><option value="reading">${esc(T('En cours'))}</option><option value="read">${esc(T('Lus'))}</option></select></div>
      ${[...groups].map(([g, L]) => `<details class="lib-s" data-g="${esc(g)}" ${q || groups.size <= 2 || F.open['g:' + g] ? 'open' : ''}><summary class="notr">${esc(g)} <small style="color:var(--dim)">(${L.length})</small></summary><div class="lib-grid">${L.map(card).join('')}</div></details>`).join('') || `<p class="hint">${esc(T('Rien ne correspond.'))}</p>`}</details>`
    : `<p class="hint">${esc(T('Ouvrez une BD, un manga ou un livre, ou ajoutez le dossier où vous les rangez : ils apparaîtront ici avec leur couverture, et DrYAE retiendra où vous vous êtes arrêté.'))}</p>`}
    ${LIB.folders.length ? `${sec('dirs', T('Dossiers'), LIB.folders.length, false)}${LIB.folders.map(p => `<div class="lib-row"><span class="grow notr" title="${esc(p)}">${esc(p)}</span><button class="icon-btn" data-la="rmfolder" data-p="${esc(p)}" title="${esc(T('Retirer ce dossier de la bibliothèque (les fichiers ne sont pas supprimés)'))}">${ic('x')}</button></div>`).join('')}</details>` : ''}`;
  body.querySelectorAll('details.lib-sec, details.lib-s').forEach(d => d.addEventListener('toggle', () => { F.open[d.dataset.sec || 'g:' + d.dataset.g] = d.open; }));
  const sel = body.querySelector('#libF'); if (sel) { sel.value = F.f; sel.onchange = () => { F.f = sel.value; drawSide(); }; }
  const dq = body.querySelector('#docQ');
  // 1.7.4 : le mot effacé ne revient plus (gardé seulement tant qu'il est dans la case)
  if (dq) dq.oninput = () => { F.dq = dq.value; if (!dq.value.trim() && F.hits) { F.hits = null; drawSide(); setTimeout(() => body.querySelector('#docQ')?.focus(), 0); } };
  if (dq) dq.onkeydown = async ev => {
    if (ev.key !== 'Enter') return; F.dq = dq.value.trim(); if (F.dq.length < 2) { F.hits = null; return drawSide(); }
    toast(T('Recherche dans vos PDF…')); F.hits = await B.call('br:docSearch', F.dq).catch(() => []); drawSide();
  };
  const qi = body.querySelector('#libQ'); if (qi) { let t = 0; qi.oninput = () => { clearTimeout(t); t = setTimeout(() => { F.q = qi.value; drawSide().then(() => { const n = $('#libQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 250); }; }
  // couvertures : chargées petit à petit (gardées en mémoire pendant la session)
  const todo = [...body.querySelectorAll('[data-cover]')];
  const put = (el, u) => { if (u) el.outerHTML = `<img class="cv" src="${u}" alt="">`; };
  for (const el of todo) if (libCovers.has(el.dataset.cover)) put(el, libCovers.get(el.dataset.cover));
  (async () => { for (const el of todo) { if (!el.isConnected || libCovers.has(el.dataset.cover)) continue; const u = await B.call('br:libCover', el.dataset.cover).catch(() => ''); libCovers.set(el.dataset.cover, u); body.querySelectorAll(`[data-cover="${el.dataset.cover}"]`).forEach(e => put(e, u)); } })();
}
$('#side').addEventListener('click', async e => {
  if (sideTab !== 'lib') return;
  const c = e.target.closest('[data-lk]'); if (c) { const x = LIB?.items.find(i => i.k === c.dataset.lk); if (x) B.call('br:libOpen', x.file); return; }
  const fo = e.target.closest('[data-fopen]'); if (fo) { const f = LIB.follows.find(x => x.id === fo.dataset.fopen); if (!f) return; newTab(f.url); if (f.news) { const L = await B.call('br:followNews', f.id).catch(() => []); B.call('br:followRead', f.id); toast(T('{0} nouveau(x) chapitre(s) : {1}').replace('{0}', L.length).replace('{1}', L.slice(-3).map(n => n.t || n.h).join(', '))); } return; }
  const oo = e.target.closest('[data-offopen]'); if (oo) { const f = await B.call('br:offlineOpen', oo.dataset.offopen); if (f) newTab(f); return; }
  const dop = e.target.closest('[data-dopen]'); if (dop) { const d = (LIB?.docs || []).find(x => x.u === dop.dataset.dopen); B.call('br:docOpen', dop.dataset.dopen, d?.page || 1); return; }
  const hit = e.target.closest('[data-hit]'); if (hit) { const r = LIBF.hits?.[+hit.dataset.hit]; if (r) B.call('br:docOpen', r.file, r.page); return; }
  const a = e.target.closest('[data-la]'); if (!a) return;
  const k = a.dataset.la;
  if (k === 'more') { LIBF.more[a.dataset.s] = !LIBF.more[a.dataset.s]; drawSide(); return; }
  if (k === 'check') { e.preventDefault(); }
  if (k === 'saveoff') { await saveOffline(); return drawSide(); }
  if (k === 'offdel') { await B.call('br:offlineDel', a.dataset.oid); return drawSide(); }
  if (k === 'docforget') { await B.call('br:docForget', a.dataset.u); drawSide(); }
  else if (k === 'fromImages') B.call('pdf:fromImages').catch(err => toast(String(err?.message || err)));
  else if (k === 'open') B.call('br:openComic', 'file');
  else if (k === 'folder') { await B.call('br:libFolderAdd'); drawSide(); }
  else if (k === 'refresh') { await B.call('br:libRefresh'); drawSide(); }
  else if (k === 'rmfolder') { await B.call('br:libFolderRemove', a.dataset.p); drawSide(); }
  else if (k === 'follow') { const f = await B.call('br:follow', cur.wcId).catch(() => null); toast(f ? T('Série suivie : DrYAE vous signalera les nouveaux chapitres') : T('Impossible de lire cette page')); drawSide(); }
  else if (k === 'unfollow') { await B.call('br:unfollow', a.dataset.fid); drawSide(); }
  else if (k === 'check') { toast(T('Vérification des séries suivies…')); await B.call('br:followCheck'); await libCount(); drawSide(); }
  else if (k === 'bdcfg') { const t = tabs.find(x => /^dryae:\/\/bd\/viewer\.html/.test(x.url || '')); if (!t) return toast(T('Ouvre d\'abord une BD : les paramètres s\'affichent au-dessus d\'elle')); if (t !== cur) select(t); setTimeout(() => t.wv.executeJavaScript('openBdSettings()').catch(() => {}), 150); }
  else if (k === 'cbz') { if (!modOn('scan')) return toast(T('Active d\'abord l\'extension « Traducteur de scans »')); pageCmd('scan-export', { fmt: 'cbz', original: true }); }
});
$('#side').addEventListener('contextmenu', e => {
  if (sideTab !== 'lib') return; const c = e.target.closest('[data-lk]'); if (!c) return; e.preventDefault();
  const x = LIB?.items.find(i => i.k === c.dataset.lk); if (!x) return;
  menu(e.clientX, e.clientY, () => [
    { label: 'Ouvrir', icon: 'book', fn: () => B.call('br:libOpen', x.file) },
    { label: x.read ? 'Marquer comme non lu' : 'Marquer comme lu', icon: 'check', fn: async () => { await B.call('br:libRead', x.k, !x.read); drawSide(); } },
    { label: 'Afficher dans le dossier', icon: 'folder', fn: () => B.call('br:libShow', x.file) },
    '-', { label: 'Retirer de la bibliothèque', icon: 'x', fn: async () => { await B.call('br:libForget', x.k); drawSide(); } },
  ]);
});
async function saveOffline(tab = cur) {
  if (!tab?.wcId || !/^https?:/.test(tab.url || '')) return toast('Ouvre une page web d\'abord');
  const it = await B.call('br:saveOffline', tab.wcId).catch(() => null);
  if (it) toast(T('Page gardée pour la lecture hors ligne'), { label: 'Voir', fn: () => toggleSide('off') }); else toast('Impossible de garder cette page');
  drawSide();
}
async function fullShot(tab = cur) {
  if (!tab?.wcId) return;
  toast(T('Capture de la page entière…'));
  const f = await B.call('br:fullshot', tab.wcId).catch(() => '');
  if (f) toast(T('Capture enregistrée dans Images\\DrYAE (et copiée)'), { label: 'Ouvrir', fn: () => B.call('br:showItem', f) }); else toast('Capture impossible sur cette page');
}
// ---------------------------------------------------------------- page « Nouvel onglet » (1.7.2 : nouvelle présentation)
// Grand logo et nom au centre, barre de recherche claire, une ligne de raccourcis ronds choisis par l'utilisateur
// (avec les icônes des sites), carte des nouveautés, widgets (minuteur, tâches) et panneau « Personnaliser » à droite.
// Plus de favoris ni d'historique affichés tout seuls : les « sites les plus visités » sont désactivés par défaut.
const NT_DEFAULT = [
  { t: 'Google', u: 'https://www.google.com' }, { t: 'YouTube', u: 'https://www.youtube.com' }, { t: 'Wikipédia', u: 'https://fr.wikipedia.org' },
  { t: 'GitHub', u: 'https://github.com' }, { t: 'Archive.org', u: 'https://archive.org' }, { t: 'Gmail', u: 'https://mail.google.com' },
];
const NT_NAMES = { 'youtube.com': 'YouTube', 'github.com': 'GitHub', 'wikipedia.org': 'Wikipédia', 'archive.org': 'Archive.org', 'mail.google.com': 'Gmail', 'gemini.google.com': 'Gemini', 'google.com': 'Google', 'sourceforge.net': 'SourceForge', 'facebook.com': 'Facebook', 'x.com': 'X', 'twitter.com': 'X', 'instagram.com': 'Instagram', 'tiktok.com': 'TikTok', 'whatsapp.com': 'WhatsApp', 'web.whatsapp.com': 'WhatsApp', 'claude.ai': 'Claude', 'chatgpt.com': 'ChatGPT', 'outlook.live.com': 'Outlook', 'netflix.com': 'Netflix', 'amazon.fr': 'Amazon', 'amazon.com': 'Amazon', 'reddit.com': 'Reddit', 'twitch.tv': 'Twitch', 'linkedin.com': 'LinkedIn', 'libgen.is': 'Library Genesis' };
// nom court d'un site : « youtube.com » → YouTube, « exemple.fr » → Exemple
function siteName(u) {
  const h = hostOf(u).replace(/^www\./, ''); if (!h) return u;
  for (const [k, v] of Object.entries(NT_NAMES)) if (h === k || h.endsWith('.' + k) && !NT_NAMES[h]) { if (h === k || !/^(mail|gemini|web)\./.test(h)) return v; }
  const parts = h.split('.'); const core = parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts[parts.length - 3] : parts[parts.length - 2] || parts[0];
  return core ? core[0].toUpperCase() + core.slice(1) : h;
}
const NTP = () => XS().ntp || {};
const setN = async patch => { await setX({ ntp: { ...NTP(), ...patch } }); };
const NEWS = { v: '1.7.5', items: ['Vie privée renforcée et verrou des éléments privés (Windows Hello)', 'Lecteur de BD : diaporama et export ; les PDF rouvrent à la dernière page lue', 'Panneau latéral masquable d\'un clic, historique de l\'onglet par appui long'], url: 'https://github.com/DrYAE-FPA/DrYAE/releases/tag/v1.7.5' };
const NT_BGS = { uni: '', aurore: 'linear-gradient(135deg,#3b1d70 0%,#0f2a4a 100%)', nuit: 'radial-gradient(ellipse at 50% 0%,#2a3358 0%,#0b0e18 70%)', braise: 'linear-gradient(160deg,#4a1420 0%,#160a0b 80%)', lagon: 'linear-gradient(160deg,#0e3b40 0%,#071315 80%)' };
let ntFav = {}, ntThemeImg = { k: '', u: '' };
// 1.7.2 : une seule fois : les favoris actuels deviennent les raccourcis (ou une liste de départ pour un nouvel utilisateur)
async function ntMigrate() {
  const N = NTP(); if (N.v172) return;
  let tiles = N.tiles && N.tiles.length ? N.tiles : (STORE.bookmarks || []).filter(b => /^https?:/.test(b.url || '')).slice(0, 12).map(b => ({ t: siteName(b.url), u: b.url }));
  if (!tiles.length) tiles = NT_DEFAULT.slice();
  await setN({ tiles, v172: true });
}
function ntTiles(priv) {
  const N = NTP(), rows = Math.max(1, Math.min(3, +N.rows || 1)), max = rows * 8;
  let list = (N.tiles && N.tiles.length ? N.tiles : NT_DEFAULT).slice(0, max);
  // sites les plus visités (désactivé par défaut, jamais en navigation privée)
  if (N.topSites && !priv && list.length < max) {
    const seen = new Set(list.map(x => hostOf(x.u))), count = new Map();
    for (const h of STORE.history || []) { const k = hostOf(h.url); if (!k || seen.has(k) || !/^https?:/.test(h.url)) continue; const c = count.get(k) || { n: 0, u: new URL(h.url).origin }; c.n++; count.set(k, c); }
    [...count.values()].sort((a, b) => b.n - a.n).slice(0, max - list.length).forEach(c => list.push({ t: siteName(c.u), u: c.u, auto: true }));
  }
  return list;
}
async function ntIcons(list) {
  for (const x of list) {
    const h = hostOf(x.u); if (!h || h in ntFav) continue; ntFav[h] = '';
    B.call('br:fav', [], x.u, false).then(f => { if (!f) return; ntFav[h] = f; const el = $(`#tiles [data-h="${CSS.escape(h)}"] .ic`); if (el) el.innerHTML = `<img src="${esc(f)}" alt="">`; }).catch(() => {});
  }
}
async function ntBackground(N) {
  const st = $('#start'), th = CFG.theme || {}, ntp = th.ntp || {};
  st.style.removeProperty('--ntbg'); st.style.backgroundImage = ''; st.style.removeProperty('--nttext');
  if (ntp.text) st.style.setProperty('--nttext', ntp.text);
  if (N.bgOn === false) { if (ntp.color) st.style.setProperty('--ntbg', ntp.color); return; }
  if (N.bg && (!N.bgPreset || N.bgPreset === 'mine')) { st.style.backgroundImage = `linear-gradient(#0005,#0005),url("${N.bg}")`; return; }
  if (N.bgPreset && NT_BGS[N.bgPreset]) { st.style.backgroundImage = NT_BGS[N.bgPreset]; return; }
  // pas de choix : l'image du thème choisi, sinon la couleur du thème
  if (ntp.image) {
    if (ntThemeImg.k !== ntp.image) ntThemeImg = { k: ntp.image, u: await B.call('br:themeImage').catch(() => '') };
    if (ntThemeImg.u) { st.style.backgroundImage = `url("${ntThemeImg.u}")`; return; }
  }
  if (ntp.color) st.style.setProperty('--ntbg', ntp.color);
}
drawTiles = async function () {
  await ntMigrate().catch(() => {});
  const N = NTP(), st = $('#start'), priv = !!cur?.incognito;
  // Le logo et le nom DrYAE font partie de la marque de l'application : toujours affichés, pas de réglage pour les cacher.
  st.classList.remove('nologo');
  ntBackground(N);
  const eng = { google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', qwant: 'Qwant', yahoo: 'Yahoo', brave: 'Brave', ecosia: 'Ecosia', startpage: 'Startpage' }[CFG.search || 'google'] || 'Google';
  $('#ntEng').textContent = eng + ' ▾';
  // raccourcis
  if (N.shortcuts === false) $('#tiles').innerHTML = '';
  else {
    const list = ntTiles(priv);
    $('#tiles').innerHTML = list.map((x, i) => { const h = hostOf(x.u), f = ntFav[h]; return `<div class="tile" data-u="${esc(x.u)}" data-h="${esc(h)}" ${x.auto ? '' : `draggable="true" data-ti="${i}"`} title="${esc(x.u)}"><div class="ic">${f ? `<img src="${esc(f)}" alt="">` : esc((x.t || '?')[0].toUpperCase())}</div><span class="notr">${esc(x.t)}</span>${priv ? '' : `<button class="tmore" title="${esc(T('Modifier ou retirer'))}" aria-label="${esc(T('Modifier ou retirer'))}">⋮</button>`}</div>`; }).join('')
      + (priv ? '' : `<div class="tile add" id="ntAdd"><div class="ic">+</div><span>${esc(T('Ajouter'))}</span></div>`);
    ntIcons(list);
  }
  // carte des nouveautés (après CHAQUE mise à jour), jamais en privé, non désactivable.
  // Clé liée au build : elle réapparaît même après une mise à jour corrigée (même numéro de version).
  const news = $('#ntNews');
  const newsKey = (CFG.build || '') + '|' + NEWS.v;
  if (!priv && N.newsSeen !== newsKey) {
    news.style.display = '';
    news.innerHTML = `<div class="nic">${ic('stars')}</div><div class="nt"><b>${esc(T('Nouveautés de DrYAE {0}').replace('{0}', NEWS.v))}</b><span>${NEWS.items.map(x => esc(T(x))).join(' · ')}</span></div><button id="ntNewsGo" title="${esc(T('Voir tout'))}">${esc(T('Voir tout'))} ›</button><button id="ntNewsX" title="${esc(T('Fermer'))}">✕</button>`;
    $('#ntNewsGo').onclick = () => { newTab(NEWS.url); setN({ newsSeen: newsKey }); };
    $('#ntNewsX').onclick = async () => { await setN({ newsSeen: newsKey }); news.style.display = 'none'; };
  } else news.style.display = 'none';
  ntWidgets(N, priv);
  if (!$('#ntpEdit')) { const b = document.createElement('button'); b.id = 'ntpEdit'; b.className = 'btn sm ntpedit'; b.innerHTML = '✎ <span>' + esc(T('Personnaliser')) + '</span>'; b.onclick = () => ntPanel(true); st.appendChild(b); }
  $('#ntpEdit').style.display = priv ? 'none' : '';
  if ($('#ntPanel').classList.contains('on')) ntPanel(true);
};
// ---- widgets : minuteur (concentration / pause) et tâches
const ntTimer = { left: 25 * 60, mode: 'focus', run: false, id: 0, len: { focus: 25, pause: 5 } };
function ntWidgets(N, priv) {
  const box = $('#ntWid'), W = N.widgets || {};
  if (priv || !W.on || (W.timer === false && W.tasks === false)) { box.style.display = 'none'; return; }
  box.style.display = '';
  const mm = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  const todo = N.todo || [];
  box.innerHTML = (W.timer !== false ? `<div class="w tm"><h4 style="text-align:left">${esc(T('Minuteur'))}</h4><div class="row"><button class="btn sm" data-tm="-">−</button><div class="t" id="ntT">${mm(ntTimer.left)}</div><button class="btn sm" data-tm="+">+</button></div><div class="row"><button class="btn sm primary" data-tm="go">${esc(T(ntTimer.run ? 'Pause' : 'Démarrer'))}</button><button class="btn sm" data-tm="reset">${esc(T('Remettre à zéro'))}</button></div><div class="seg"><button class="${ntTimer.mode === 'focus' ? 'on' : ''}" data-tm="focus">${esc(T('Concentration'))}</button><button class="${ntTimer.mode === 'pause' ? 'on' : ''}" data-tm="pause">${esc(T('Pause'))}</button></div></div>` : '')
    + (W.tasks !== false ? `<div class="w todo"><h4>${esc(T('Mes tâches'))}</h4>${todo.map((x, i) => `<label class="${x.d ? 'done' : ''}"><input type="checkbox" data-td="${i}" ${x.d ? 'checked' : ''}><span class="notr" style="flex:1">${esc(x.t)}</span><button class="btn sm" data-tdx="${i}" title="${esc(T('Retirer'))}">✕</button></label>`).join('')}<input type="text" id="ntTodoIn" placeholder="${esc(T('Ajouter une tâche…'))}"></div>` : '');
  const tin = $('#ntTodoIn'); if (tin) tin.onkeydown = async e => { e.stopPropagation(); if (e.key === 'Enter' && tin.value.trim()) { await setN({ todo: [...todo, { t: tin.value.trim().slice(0, 200) }].slice(-30) }); drawTiles(); setTimeout(() => $('#ntTodoIn')?.focus(), 30); } };
}
function ntTick() {
  if (!ntTimer.run) return;
  ntTimer.left = Math.max(0, ntTimer.left - 1);
  const el = $('#ntT'); if (el) el.textContent = String(Math.floor(ntTimer.left / 60)).padStart(2, '0') + ':' + String(ntTimer.left % 60).padStart(2, '0');
  if (!ntTimer.left) { ntTimer.run = false; clearInterval(ntTimer.id); toast(T(ntTimer.mode === 'focus' ? 'Fin de la concentration : place à la pause !' : 'Fin de la pause !')); try { new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=').play(); } catch {} if ($('#start').classList.contains('on')) drawTiles(); }
}
$('#ntWid').addEventListener('click', async e => {
  const a = e.target.closest('[data-tm]')?.dataset.tm;
  if (a) {
    if (a === 'go') { ntTimer.run = !ntTimer.run; clearInterval(ntTimer.id); if (ntTimer.run) ntTimer.id = setInterval(ntTick, 1000); }
    if (a === 'reset') { ntTimer.run = false; clearInterval(ntTimer.id); ntTimer.left = ntTimer.len[ntTimer.mode] * 60; }
    if (a === 'focus' || a === 'pause') { ntTimer.mode = a; ntTimer.run = false; clearInterval(ntTimer.id); ntTimer.left = ntTimer.len[a] * 60; }
    if (a === '+' || a === '-') { const m = Math.max(1, Math.min(120, ntTimer.len[ntTimer.mode] + (a === '+' ? 5 : -5))); ntTimer.len[ntTimer.mode] = m; if (!ntTimer.run) ntTimer.left = m * 60; }
    return drawTiles();
  }
  const x = e.target.closest('[data-tdx]')?.dataset.tdx; if (x != null) { e.preventDefault(); const todo = (NTP().todo || []).slice(); todo.splice(+x, 1); await setN({ todo }); drawTiles(); }
});
$('#ntWid').addEventListener('change', async e => { const i = e.target.dataset.td; if (i == null) return; const todo = (NTP().todo || []).map((x, k) => k === +i ? { ...x, d: e.target.checked } : x); await setN({ todo }); drawTiles(); });
// ---- moteur de recherche (petit menu dans la barre)
$('#ntEng').onclick = e => {
  const r = e.currentTarget.getBoundingClientRect();
  const L = [['google', 'Google'], ['duckduckgo', 'DuckDuckGo'], ['bing', 'Bing'], ['qwant', 'Qwant'], ['ecosia', 'Ecosia'], ['brave', 'Brave'], ['startpage', 'Startpage'], ['yahoo', 'Yahoo']];
  menu(r.left, r.bottom + 6, L.map(([k, l]) => ({ label: l, icon: 'search', check: (CFG.search || 'google') === k, fn: async () => { CFG = { ...CFG, ...(await B.call('br:setSettings', { search: k })) }; drawTiles(); } })));
};
// ---- « + Ajouter » un raccourci
async function ntAddTile(edit) {
  const N = NTP(), list = (N.tiles && N.tiles.length ? N.tiles : NT_DEFAULT).slice();
  const old = edit != null ? list[edit] : null;
  const r = await askBox({ title: old ? 'Modifier le raccourci' : 'Ajouter un raccourci', fields: [{ id: 'n', label: 'Nom', value: old?.t || '' }, { id: 'u', label: 'Adresse', value: old?.u || 'https://' }] }).catch(() => null);
  if (!r) return;
  let u = String(r.u || '').trim(); if (!u) return; if (!/^[a-z]+:\/\//i.test(u)) u = 'https://' + u;
  if (!/^https?:\/\//.test(u)) return toast('Adresse non valable');
  const item = { t: String(r.n || '').trim() || siteName(u), u };
  if (old) list[edit] = item; else list.push(item);
  await setN({ tiles: list.slice(0, 24) }); drawTiles();
}
$('#tiles').addEventListener('click', e => { if (e.target.closest('#ntAdd')) { e.stopPropagation(); ntAddTile(); } }, true);
// raccourcis : clic droit pour modifier ou retirer, glisser pour déplacer
// raccourcis : bouton ⋮ (au survol) ou clic droit pour modifier ou retirer, glisser pour déplacer
function ntTileMenu(t, x, y) {
  const N = NTP(); const list = N.tiles && N.tiles.length ? N.tiles : NT_DEFAULT.slice();
  const i = t.dataset.ti != null ? +t.dataset.ti : -1;
  menu(x, y, [
    i >= 0 ? { label: 'Modifier', icon: 'gear', fn: () => ntAddTile(i) } : { label: 'Ajouter aux raccourcis', icon: 'pin', fn: async () => { await setN({ tiles: [...list, { t: siteName(t.dataset.u), u: t.dataset.u }].slice(0, 24) }); drawTiles(); } },
    i >= 0 ? { label: 'Retirer', icon: 'x', fn: async () => { await setN({ tiles: list.filter((_, k) => k !== i) }); drawTiles(); toast('Raccourci retiré'); } } : null,
    { label: 'Ouvrir dans un nouvel onglet', icon: 'plus', fn: () => newTab(t.dataset.u, { background: true }) },
  ].filter(Boolean));
}
$('#tiles').addEventListener('click', e => { const m = e.target.closest('.tmore'); if (!m) return; e.stopPropagation(); e.preventDefault(); const r = m.getBoundingClientRect(); ntTileMenu(m.closest('[data-u]'), r.left, r.bottom + 4); }, true);
$('#tiles').addEventListener('contextmenu', e => { const t = e.target.closest('[data-u]'); if (!t) return; e.preventDefault(); ntTileMenu(t, e.clientX, e.clientY); });
let tileDrag = null;
$('#tiles').addEventListener('dragstart', e => { const t = e.target.closest('[data-ti]'); if (t) tileDrag = t.dataset.ti; });
$('#tiles').addEventListener('dragover', e => { if (tileDrag) e.preventDefault(); });
$('#tiles').addEventListener('drop', async e => {
  const t = e.target.closest('[data-ti]'); if (!tileDrag || !t) return; e.preventDefault();
  const N = NTP(); const list = (N.tiles && N.tiles.length ? N.tiles : NT_DEFAULT).slice();
  const a = +tileDrag, b = +t.dataset.ti; if (!(a >= 0) || !(b >= 0) || a === b) { tileDrag = null; return; }
  const [m] = list.splice(a, 1); list.splice(b, 0, m); tileDrag = null;
  await setN({ tiles: list }); drawTiles();
});
// ---- panneau « Personnaliser » (à droite)
let ntTH = null;
async function ntPanel(open) {
  const p = $('#ntPanel'); if (!open) { p.classList.remove('on'); return; }
  const N = NTP(), W = N.widgets || {};
  ntTH = await B.call('br:themes').catch(() => ntTH) || { list: [], current: 'default', mode: 'dark' };
  const mode = (CFG.rawTheme || {}).mode || 'dark';
  const sw = (id, on) => `<input type="checkbox" class="ntsw" data-k="${id}" ${on ? 'checked' : ''}>`;
  const bgs = [['uni', 'Uni', ''], ['aurore', 'Aurore', NT_BGS.aurore], ['nuit', 'Nuit', NT_BGS.nuit], ['braise', 'Braise', NT_BGS.braise], ['lagon', 'Lagon', NT_BGS.lagon]];
  const curBg = N.bgPreset || (N.bg ? 'mine' : 'uni');
  p.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><h3>${esc(T('Personnaliser la page d\'accueil'))}</h3><button class="btn sm" id="ntpX" title="${esc(T('Fermer'))}">✕</button></div>
    <h5>${esc(T('Apparence'))}</h5>
    <div class="seg">${[['light', 'Clair'], ['dark', 'Sombre'], ['system', 'Appareil']].map(([k, l]) => `<button data-mode="${k}" class="${mode === k ? 'on' : ''}">${esc(T(l))}</button>`).join('')}</div>
    <div class="sw" style="margin-top:12px">${ntTH.list.filter(t => t.kind !== 'chrome').map(t => `<button data-th="${esc(t.id)}" class="${ntTH.current === t.id ? 'on' : ''}" title="${esc(T(t.name))}" style="background:linear-gradient(135deg,${esc(t.preview[0])} 50%,${esc(t.preview[1])} 50%)"></button>`).join('')}</div>
    <button class="more" id="ntMoreTh"><span>${esc(T('Afficher davantage de thèmes'))}</span><span>›</span></button>
    <div class="tg"><b>${esc(T('Fonds d\'écran'))}</b>${sw('bgOn', N.bgOn !== false)}</div>
    <div class="bgs" style="margin-top:8px;${N.bgOn === false ? 'opacity:.45;pointer-events:none' : ''}"><button class="addimg" id="ntBgAdd">+ ${esc(T('Ajouter une image'))}</button>${N.bg ? `<button data-bg="mine" class="${curBg === 'mine' ? 'on' : ''}" style="background-image:url('${esc(N.bg)}')">${esc(T('Mon image'))}</button>` : ''}${bgs.map(([k, l, g]) => `<button data-bg="${k}" class="${curBg === k ? 'on' : ''}" style="background:${g || 'var(--bg)'};${k === 'uni' ? 'border-color:var(--line2)' : ''}">${esc(T(l))}</button>`).join('')}</div>
    <div class="tg"><b>${esc(T('Raccourcis'))}</b>${sw('shortcuts', N.shortcuts !== false)}</div>
    <div class="sub"><label style="display:flex;justify-content:space-between;align-items:center">${esc(T('Nombre de lignes'))} <select id="ntRows">${[1, 2, 3].map(n => `<option ${(+N.rows || 1) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label style="display:flex;justify-content:space-between;align-items:center">${esc(T('Sites les plus visités'))} ${sw('topSites', !!N.topSites)}</label></div>
    <div class="tg"><b>${esc(T('Widgets'))}</b>${sw('widgets.on', !!W.on)}</div>
    <div class="sub" style="${W.on ? '' : 'opacity:.45;pointer-events:none'}"><label style="display:flex;justify-content:space-between">${esc(T('Minuteur'))} ${sw('widgets.timer', W.timer !== false)}</label><label style="display:flex;justify-content:space-between">${esc(T('Mes tâches'))} ${sw('widgets.tasks', W.tasks !== false)}</label></div>
    <p class="hint" style="margin-top:16px">${esc(T('En navigation privée : jamais de sites visités, seulement vos raccourcis.'))}</p>
    <span class="foot" id="ntMoreSet">⚙ ${esc(T('Gérer plus de paramètres'))}</span>`;
  p.classList.add('on');
}
$('#ntPanel').addEventListener('click', async e => {
  const g = a => e.target.closest('[data-' + a + ']')?.dataset[a];
  let v;
  if (e.target.closest('#ntpX')) return ntPanel(false);
  if (e.target.closest('#ntMoreTh')) return openPage('extensions', 'themes');
  if (e.target.closest('#ntMoreSet')) return openPage('settings');
  if (e.target.closest('#ntBgAdd')) { const d = await B.call('br:pickImage'); if (d) { await setN({ bg: d, bgPreset: 'mine', bgOn: true }); drawTiles(); } return; }
  if ((v = g('mode'))) { CFG = { ...CFG, ...(await B.call('br:setRoot', { theme: { ...(CFG.rawTheme || {}), mode: v } }).catch(() => ({}))) }; return drawTiles(); }
  if ((v = g('th'))) { await B.call('br:themeSet', v); return setTimeout(drawTiles, 150); }
  if ((v = g('bg'))) { await setN({ bgPreset: v }); return drawTiles(); }
});
$('#ntPanel').addEventListener('change', async e => {
  if (e.target.id === 'ntRows') { await setN({ rows: +e.target.value || 1 }); return drawTiles(); }
  const k = e.target.dataset.k; if (!k) return;
  if (k.startsWith('widgets.')) { await setN({ widgets: { ...(NTP().widgets || {}), [k.slice(8)]: e.target.checked } }); }
  else await setN({ [k]: e.target.checked });
  drawTiles();
});

// ---------------------------------------------------------------- onglets verticaux (option)
function applyVertical() { document.body.classList.toggle('vtabs', !!XS().vertical); }

// ---------------------------------------------------------------- boutons, raccourcis, menus
$('#bQr').onclick = () => showQrPop();
async function showQrPop() {
  if (!cur?.url || !/^https?:/.test(cur.url)) return;
  const d = await B.call('br:qr', cur.url);
  const m = $('#qrDlg'); $('#qrImg').src = d; $('#qrUrl').textContent = cur.url; m.classList.add('on');
  m.onmousedown = e => { if (e.target === m || e.target.closest('[data-qx]')) m.classList.remove('on'); };
}
B.on('cfg', () => { applyVertical(); });
setTimeout(() => { applyVertical(); drawGroups(); }, 300);
// premier lancement : importer les favoris et l'historique d'un autre navigateur (avec l'accord de l'utilisateur)
setTimeout(async () => {
  const list = await B.call('br:importOffer').catch(() => []);
  if (!list.length) return;
  const r = await askBox({ title: 'Bienvenue dans DrYAE', text: T('Voulez-vous récupérer vos favoris et votre historique depuis « {0} » ? Rien n\'est supprimé de l\'autre navigateur.').replace('{0}', list[0].name), check: 'Avec l\'historique', checked: true, buttons: [{ v: 'yes', label: 'Importer', primary: true }], cancel: 'Non merci' });
  B.call('br:importAsked');
  if (!r) return;
  try { const d = await B.call('br:importFrom', list[0].key, { history: r.checked }); toast(T('Importé : {0} favori(s), {1} page(s) d\'historique').replace('{0}', d.bookmarks).replace('{1}', d.history)); } catch (e) { toast(T('Import impossible') + ' : ' + (e.message || e)); }
}, 4000);
window.TABSX = { drawSide, sideTab: () => ($('#side').classList.contains('on') ? sideTab : ''), splitMenu, tabSearch, toggleSide, saveOffline, fullShot, showQrPop, splitWith, unsplit, groupBySite, drawGroups, sleepTab, saverTick, GROUPS: () => GROUPS };
