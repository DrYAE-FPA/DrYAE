// DrYAE : réglages et outils du lecteur PDF (pdf.js, Mozilla, Apache-2.0).
// Tout se passe sur l'ordinateur. Les actions qui enregistrent un fichier passent par DrYAE (pont du lecteur PDF, demandes limitées).
(() => {
  const ST_KEY = 'dryae.pdf';
  const load = () => { try { return JSON.parse(localStorage.getItem(ST_KEY) || '{}') || {}; } catch { return {}; } };
  const S = load();
  const saveS = () => { try { localStorage.setItem(ST_KEY, JSON.stringify(S)); } catch {} };
  // 1.7.4 : pas de fenêtre « Quitter la page ? » de pdf.js (elle bloquait la fermeture de l'onglet) :
  // DrYAE demande lui-même avant de fermer un PDF annoté, et garde une copie de secours des annotations
  addEventListener('beforeunload', e => { e.stopImmediatePropagation(); }, true);
  globalThis.DRYAE_KEEP_IMAGES = S.keepImages !== false; // couleurs des pages : les images gardent leurs couleurs (comme Word)
  const COL = { dark: ['#1e1e1e', '#e8e8e8'], sepia: ['#f4ecd8', '#5b4636'], theme: ['#0f172a', '#e2e8f0'] };

  document.addEventListener('webviewerloaded', () => {
    try {
      const O = window.PDFViewerApplicationOptions;
      O.set('disablePreferences', true); // nos réglages ne sont pas remplacés par ceux gardés par pdf.js
      O.set('enableSignatureEditor', true);
      O.set('enableHighlightFloatingButton', true);
      O.set('enableComment', true);
      O.set('enableSplitMerge', true);
      O.set('enableMerge', true);
      O.set('enableSignatureVerification', true);
      O.set('isEvalSupported', false);
      if (COL[S.colors]) { O.set('forcePageColors', true); O.set('pageColorsBackground', COL[S.colors][0]); O.set('pageColorsForeground', COL[S.colors][1]); }
      const lang = new URLSearchParams(location.search).get('lang');
      if (lang) O.set('localeProperties', { lang });
    } catch (e) { console.error('DrYAE pdf', e); }
  });

  // ---------- pont vers DrYAE (le script de la page relaie, seulement pour ce lecteur) ----------
  let seq = 0; const waits = new Map();
  const ask = (op, arg) => new Promise((ok, no) => { const id = ++seq; waits.set(id, { ok, no }); window.postMessage({ dryaePdfReq: id, op, arg }, '*'); });
  addEventListener('message', ev => {
    const d = ev.data; if (ev.source !== window || !d || d.dryaePdfRes == null) return;
    const w = waits.get(d.dryaePdfRes); if (!w) return; waits.delete(d.dryaePdfRes);
    d.ok ? w.ok(d.val) : w.no(new Error(d.err || 'erreur'));
  });
  // traducteur de scans de DrYAE : il demande l'image d'une page (dessinée nette ici, à 2×)
  addEventListener('message', async ev => {
    const d = ev.data; if (ev.source !== window || !d || typeof d.dryaePdfPage !== 'number') return;
    let out = { dryaePdfPageRes: d.dryaePdfPage, data: null };
    try { const c = await renderPage(+d.n, 2); const b = await pngOf(c); out = { ...out, data: b.buffer, w: c.width, h: c.height }; } catch {}
    window.postMessage(out, '*');
  });
  let STR = {}; const T = s => STR[s] || s;
  const TF = (s, ...a) => T(s).replace(/\{(\d+)\}/g, (_m, n) => a[+n] ?? '');
  const APP = () => window.PDFViewerApplication;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  function toast(s, ms = 3500) { const t = h(`<div class="dy-toast">${esc(s)}</div>`); document.body.append(t); setTimeout(() => t.remove(), ms); return t; }
  const curPage = () => APP()?.page || 1;
  const nPages = () => APP()?.pagesCount || 0;

  // page rendue dans une image (pour la lecture du texte, les images, la couleur du fond)
  async function renderPage(n, scale = 2) {
    const p = await APP().pdfDocument.getPage(n);
    const vp = p.getViewport({ scale });
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await p.render({ canvasContext: g, viewport: vp }).promise;
    return c;
  }
  const pngOf = async (c, type = 'image/png', q) => { const b = await new Promise(r => c.toBlob(r, type, q)); return new Uint8Array(await b.arrayBuffer()); };
  function crop(c, z) {
    const x = Math.round(z.x0 * c.width), y = Math.round(z.y0 * c.height), w = Math.max(1, Math.round((z.x1 - z.x0) * c.width)), hh = Math.max(1, Math.round((z.y1 - z.y0) * c.height));
    const o = document.createElement('canvas'); o.width = w; o.height = hh; o.getContext('2d').drawImage(c, x, y, w, hh, 0, 0, w, hh); return o;
  }

  // texte d'une page, en lignes puis en paragraphes (mode lecture, voix, copie d'une zone)
  async function pageLines(n) {
    const p = await APP().pdfDocument.getPage(n); const vp = p.getViewport({ scale: 1 });
    const tc = await p.getTextContent(); const U = globalThis.pdfjsLib?.Util;
    const items = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) { if (it.hasEOL && items.length) items[items.length - 1].eol = true; continue; }
      const m = U ? U.transform(vp.transform, it.transform) : [1, 0, 0, 1, it.transform[4], vp.height - it.transform[5]];
      const fh = Math.hypot(m[2], m[3]) || 10;
      items.push({ s: it.str, x: m[4], y: m[5], w: it.width * vp.scale, h: fh, eol: it.hasEOL });
    }
    // lignes : mêmes hauteurs de ligne
    const lines = [];
    for (const it of items) {
      const L = lines[lines.length - 1];
      if (L && Math.abs(L.y - it.y) < Math.max(2, it.h * 0.5) && !L.done) { L.s += (it.x - L.r > it.h * 0.15 && !/\s$/.test(L.s) ? ' ' : '') + it.s; L.r = it.x + it.w; L.h = Math.max(L.h, it.h); }
      else lines.push({ s: it.s, x: it.x, y: it.y, r: it.x + it.w, h: it.h });
      if (it.eol) lines[lines.length - 1].done = true;
    }
    return { lines, W: vp.width, H: vp.height };
  }
  function paragraphs(lines) {
    const P = []; let cur = null, prev = null;
    for (const L of lines) {
      const gap = prev ? L.y - prev.y : 0;
      const newPara = !cur || gap > prev.h * 1.8 || gap < -prev.h || /[.!?:»"]$/.test(prev.s.trim()) && L.x - cur.x > prev.h * 0.8;
      if (newPara) { cur = { s: L.s.trim(), x: L.x }; P.push(cur); }
      else cur.s = cur.s.endsWith('-') && !cur.s.endsWith(' -') ? cur.s.slice(0, -1) + L.s.trim() : cur.s + ' ' + L.s.trim();
      prev = L;
    }
    return P.map(p => p.s).filter(Boolean);
  }

  // ---------- choisir une zone sur une page ----------
  function pickZone(tip) {
    return new Promise(done => {
      const z = h(`<div class="dy-zone"><div class="tip">${esc(tip)}</div><div class="r" hidden></div></div>`);
      document.body.append(z); const r = z.querySelector('.r'); let a = null;
      const end = v => { z.remove(); removeEventListener('keydown', key, true); done(v); };
      const key = e => { if (e.key === 'Escape') { e.preventDefault(); end(null); } };
      addEventListener('keydown', key, true);
      z.onmousedown = e => { a = { x: e.clientX, y: e.clientY }; r.hidden = false; Object.assign(r.style, { left: a.x + 'px', top: a.y + 'px', width: '0px', height: '0px' }); };
      z.onmousemove = e => { if (!a) return; Object.assign(r.style, { left: Math.min(a.x, e.clientX) + 'px', top: Math.min(a.y, e.clientY) + 'px', width: Math.abs(e.clientX - a.x) + 'px', height: Math.abs(e.clientY - a.y) + 'px' }); };
      z.onmouseup = e => {
        if (!a) return; const x0 = Math.min(a.x, e.clientX), x1 = Math.max(a.x, e.clientX), y0 = Math.min(a.y, e.clientY), y1 = Math.max(a.y, e.clientY);
        if (x1 - x0 < 6 || y1 - y0 < 6) return end(null);
        z.style.pointerEvents = 'none';
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const pg = document.elementsFromPoint(cx, cy).map(x => x.closest?.('.page[data-page-number]')).find(Boolean) || [...document.querySelectorAll('.page[data-page-number]')].find(p => { const b = p.getBoundingClientRect(); return cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom; });
        if (!pg) return end(null);
        const b = (pg.querySelector('.canvasWrapper') || pg).getBoundingClientRect();
        const cl = v => Math.max(0, Math.min(1, v));
        end({ n: +pg.dataset.pageNumber, x0: cl((x0 - b.left) / b.width), x1: cl((x1 - b.left) / b.width), y0: cl((y0 - b.top) / b.height), y1: cl((y1 - b.top) / b.height) });
      };
    });
  }
  async function zoneText(z) {
    const { lines, W, H } = await pageLines(z.n);
    const inZ = L => { const cx = (L.x + L.r) / 2 / W, cy = (L.y - L.h / 2) / H; return cx >= z.x0 && cx <= z.x1 && cy >= z.y0 && cy <= z.y1; };
    let t = lines.filter(inZ).map(L => L.s.trim()).join('\n');
    if (!t.trim()) { // page scannée : le texte est lu dans l'image
      const c = crop(await renderPage(z.n, 3), z);
      const r = await ask('ocr', await pngOf(c));
      t = (r.groups || []).map(g => g.text).join('\n');
    }
    return t.trim();
  }

  // ---------- fenêtres ----------
  function dialog(title, body, buttons) {
    return new Promise(done => {
      const d = h(`<div class="dy-dlg"><div class="box"><h3>${esc(title)}</h3><div class="bd"></div><div class="btns"></div></div></div>`);
      const bd = d.querySelector('.bd'); if (typeof body === 'string') bd.innerHTML = body; else if (body) bd.append(body);
      const bs = d.querySelector('.btns');
      for (const [v, label, pri] of buttons) { const b = h(`<button type="button" class="${pri ? 'pri' : ''}">${esc(label)}</button>`); b.onclick = () => { d.remove(); done({ v, d }); }; bs.append(b); }
      d.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); d.remove(); done({ v: null, d }); } });
      document.body.append(d); (d.querySelector('textarea, input, select') || bs.querySelector('.pri') || bs.lastChild)?.focus();
      d._bd = bd;
    });
  }
  // un dialog dont on lit les champs avant qu'il disparaisse
  function form(title, html, okLabel) {
    return new Promise(done => {
      const d = h(`<div class="dy-dlg"><div class="box"><h3>${esc(title)}</h3><div class="bd">${html}</div><div class="btns"><button type="button" data-v="0">${esc(T('Annuler'))}</button><button type="button" class="pri" data-v="1">${esc(okLabel)}</button></div></div></div>`);
      const fin = ok => { const vals = {}; d.querySelectorAll('[name]').forEach(x => { vals[x.name] = x.type === 'checkbox' ? x.checked : x.value; }); d.remove(); done(ok ? vals : null); };
      d.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => fin(b.dataset.v === '1'); });
      d.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); fin(false); } else if (e.key === 'Enter' && e.target.tagName === 'INPUT') fin(true); });
      document.body.append(d); d.querySelector('[name]')?.focus();
    });
  }
  const fail = e => toast(TF('Impossible : {0}', String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '').slice(0, 120)), 6000);

  // ---------- couleurs des pages ----------
  async function setColors(c) {
    if ((S.colors || 'normal') === c) return;
    S.colors = c; saveS();
    if (APP()?._annotationStorageModified) { await autosaveTick(true); } // le lecteur se recharge : copie de secours des annotations d'abord
    try { APP().pdfViewer && sessionStorage.setItem('dryae.pdf.back', String(curPage())); } catch {}
    location.reload(); // les couleurs des pages sont choisies à l'ouverture du lecteur
  }
  function setInvert(on) { S.invert = !!on; saveS(); document.body.classList.toggle('dy-invert', S.invert); }
  const COL_ORDER = ['normal', 'dark', 'sepia', 'theme'];

  // ---------- marges blanches : agrandir jusqu'au texte ----------
  async function trim(on) {
    S.trim = on === undefined ? !S.trim : !!on; saveS();
    const A = APP(); if (!A?.pdfDocument) return;
    if (!S.trim) { A.pdfViewer.currentScaleValue = 'page-width'; toast(T('Marges blanches affichées')); return; }
    const n = curPage(); const c = await renderPage(n, 0.6);
    const g = c.getContext('2d'), { data } = g.getImageData(0, 0, c.width, c.height);
    let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) { const i = (y * c.width + x) * 4; if (data[i] < 235 || data[i + 1] < 235 || data[i + 2] < 235) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 <= x0) return toast(T('Page vide'));
    const pad = c.width * 0.02, fx0 = Math.max(0, x0 - pad) / c.width, fx1 = Math.min(c.width, x1 + pad) / c.width;
    const box = document.getElementById('viewerContainer');
    const pv = A.pdfViewer.getPageView(n - 1), base = pv.viewport.width / A.pdfViewer.currentScale; // largeur de la page à 100 %
    A.pdfViewer.currentScale = Math.max(0.25, Math.min(6, (box.clientWidth - 30) / (base * (fx1 - fx0))));
    S.trimX = fx0; saveS();
    requestAnimationFrame(() => setTimeout(trimScroll, 60));
    toast(T('Marges blanches coupées (cliquez encore pour les remettre)'));
  }
  function trimScroll() {
    if (!S.trim) return; const A = APP(); const pv = A?.pdfViewer?.getPageView(curPage() - 1); if (!pv?.div) return;
    const box = document.getElementById('viewerContainer'), b = pv.div.getBoundingClientRect(), cb = box.getBoundingClientRect();
    box.scrollLeft += (b.left + (S.trimX || 0) * b.width) - cb.left - 10;
  }

  // ---------- mode lecture : le texte remis en paragraphes, à la taille voulue ----------
  let reader = null;
  async function readMode(on) {
    if (on === undefined) on = !reader;
    if (!on) { reader?.remove(); reader = null; return; }
    if (reader) return;
    reader = h(`<div class="dy-read c-${esc(S.colors || 'normal')}"><div class="tools"><button type="button" data-a="-">A−</button><button type="button" data-a="+">A+</button><button type="button" data-a="say">🔊 ${esc(T('Lire à voix haute'))}</button><button type="button" data-a="x">✕ ${esc(T('Fermer le mode lecture'))}</button></div><div class="in"></div></div>`);
    const inn = reader.querySelector('.in'); inn.style.fontSize = (S.readSize || 19) + 'px';
    reader.querySelector('.tools').onclick = e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'x') return readMode(false);
      if (a === 'say') return speakStart(curPage());
      S.readSize = Math.max(12, Math.min(34, (S.readSize || 19) + (a === '+' ? 2 : -2))); saveS(); inn.style.fontSize = S.readSize + 'px';
    };
    document.body.append(reader);
    const start = curPage(), N = nPages();
    let empty = true;
    for (let n = start; n <= N && reader; n++) {
      const P = paragraphs((await pageLines(n)).lines);
      if (!reader) break;
      const sec = document.createElement('section'); sec.dataset.page = n;
      sec.append(h(`<div class="pg">${esc(TF('Page {0}', n))}</div>`));
      for (const t of P) { const p = document.createElement('p'); p.textContent = t; sec.append(p); empty = false; }
      inn.append(sec);
      if (n - start > 200) break;
    }
    if (reader && empty) inn.append(h(`<p>${esc(T('Ce PDF ne contient pas de texte (pages scannées). Utilisez « Rendre le texte cherchable » d\'abord.'))}</p>`));
  }

  // ---------- lire à voix haute (voix de Windows) ----------
  let say = null;
  const voices = () => { try { return speechSynthesis.getVoices(); } catch { return []; } };
  function sentences(t) { return (t.match(/[^.!?…]+[.!?…]+["»”)]*\s*|[^.!?…]+$/g) || []).map(s => s.trim()).filter(s => s.length > 1); }
  function sayBar() {
    if (say?.bar) return say.bar;
    const vs = voices();
    const lang = (document.documentElement.lang || 'fr').slice(0, 2);
    const opts = vs.map((v, i) => `<option value="${i}" ${(S.voice ? v.name === S.voice : v.lang.startsWith(lang) && v.localService) ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
    const bar = h(`<div class="dy-bar"><button type="button" data-a="prev" title="${esc(T('Phrase précédente'))}">⏮</button><button type="button" data-a="pause" title="${esc(T('Pause'))}">⏸</button><button type="button" data-a="next" title="${esc(T('Phrase suivante'))}">⏭</button>
      <select data-k="voice" title="${esc(T('Voix'))}">${opts || `<option>${esc(T('Voix de Windows'))}</option>`}</select>
      <select data-k="rate" title="${esc(T('Vitesse'))}">${[0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2].map(r => `<option value="${r}" ${(+S.rate || 1) === r ? 'selected' : ''}>×${r}</option>`).join('')}</select>
      <span class="txt"></span><button type="button" data-a="stop" title="${esc(T('Arrêter'))}">✕</button></div>`);
    bar.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; if (a === 'stop') speakStop(); else if (a === 'pause') speakPause(); else speakJump(a === 'next' ? 1 : -1); };
    bar.onchange = e => { const k = e.target.dataset.k; if (k === 'voice') { S.voice = voices()[+e.target.value]?.name || ''; } else if (k === 'rate') S.rate = +e.target.value; saveS(); if (say) speakJump(0); };
    document.body.append(bar); return bar;
  }
  async function speakStart(n) {
    speakStop(); if (!('speechSynthesis' in window)) return toast(T('Lecture à voix haute indisponible'));
    say = { n: n || curPage(), list: [], i: 0, paused: false };
    if (!voices().length) await new Promise(r => { speechSynthesis.onvoiceschanged = r; setTimeout(r, 1500); });
    say.bar = sayBar();
    await speakLoad();
  }
  async function speakLoad() {
    if (!say) return;
    while (say && say.n <= nPages()) {
      const P = paragraphs((await pageLines(say.n)).lines);
      say.list = P.flatMap((p, pi) => sentences(p).map(s => ({ s, pi })));
      say.i = 0;
      if (say.list.length) break;
      say.n++;
    }
    if (!say || !say.list.length) { toast(T('Plus de texte à lire')); return speakStop(); }
    if (curPage() !== say.n && !reader) APP().page = say.n;
    speakOne();
  }
  function markSentence(s) {
    document.querySelectorAll('.dy-say').forEach(x => x.classList.remove('dy-say'));
    if (!say) return;
    say.bar.querySelector('.txt').textContent = TF('Page {0}', say.n) + ' · ' + s.s;
    if (reader) { const p = reader.querySelectorAll(`section[data-page="${say.n}"] p`)[s.pi]; if (p) { p.classList.add('dy-say'); p.scrollIntoView({ block: 'center', behavior: 'smooth' }); } return; }
    // dans la page : les morceaux de texte qui contiennent les premiers mots de la phrase
    const tl = document.querySelector(`.page[data-page-number="${say.n}"] .textLayer`); if (!tl) return;
    const spans = [...tl.querySelectorAll('span[role=presentation], span:not(:has(span))')];
    const norm = t => t.replace(/\s+/g, ' ').toLowerCase();
    let all = '', map = [];
    for (const sp of spans) { const t = sp.textContent; map.push([all.length, all.length + t.length, sp]); all += norm(t) + ' '; }
    const key = norm(s.s).slice(0, 40), at = all.indexOf(key.slice(0, Math.min(25, key.length)));
    if (at < 0) return;
    const endAt = at + norm(s.s).length;
    let first = null;
    for (const [a, b, sp] of map) if (b > at && a < endAt) { sp.classList.add('dy-say'); first ||= sp; }
    first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function speakOne() {
    if (!say) return;
    if (say.i >= say.list.length) { say.n++; return speakLoad(); }
    if (say.i < 0) say.i = 0;
    const s = say.list[say.i];
    const u = new SpeechSynthesisUtterance(s.s);
    const v = voices().find(x => x.name === S.voice); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = document.documentElement.lang || 'fr';
    u.rate = +S.rate || 1;
    const me = say;
    u.onend = () => { if (say === me && !say.jump) { say.i++; speakOne(); } };
    u.onerror = () => {};
    markSentence(s);
    say.jump = false; speechSynthesis.speak(u);
  }
  function speakJump(d) { if (!say) return; say.jump = true; speechSynthesis.cancel(); say.i += d; say.paused = false; setTimeout(speakOne, 30); }
  function speakPause() { if (!say) return; if (say.paused) { speechSynthesis.resume(); say.paused = false; } else { speechSynthesis.pause(); say.paused = true; } }
  function speakStop() { if (say) { say.jump = true; say.bar?.remove(); } say = null; try { speechSynthesis.cancel(); } catch {} document.querySelectorAll('.dy-say').forEach(x => x.classList.remove('dy-say')); }

  // ---------- copier / exporter une zone ----------
  async function zoneAct() {
    const z = await pickZone(T('Tracez un rectangle sur la page (Échap pour annuler)')); if (!z) return;
    const r = await dialog(T('Zone choisie'), `<p class="note">${esc(TF('Page {0}', z.n))}</p>`, [[null, T('Annuler')], ['save', T('Enregistrer l\'image')], ['img', T('Copier comme image')], ['txt', T('Copier le texte'), true]]);
    try {
      if (r.v === 'txt') { const t = await zoneText(z); if (!t) return toast(T('Aucun texte trouvé dans cette zone')); await copyText(t); toast(T('Texte copié')); }
      else if (r.v === 'img' || r.v === 'save') {
        const c = crop(await renderPage(z.n, 3), z), bytes = await pngOf(c);
        if (r.v === 'img') { await ask('clipImage', bytes); toast(T('Image copiée')); }
        else await ask('saveImages', { pages: [{ n: z.n, data: bytes }], fmt: 'png', zone: true });
      }
    } catch (e) { fail(e); }
  }
  async function copyText(t) { try { await navigator.clipboard.writeText(t); } catch { await ask('clipText', t); } }

  // ---------- PDF → images ----------
  async function exportImages() {
    const N = nPages();
    const v = await form(T('Enregistrer en images'), `<p>${esc(T('Pages'))}</p><select name="which"><option value="cur">${esc(TF('Page {0}', curPage()))}</option><option value="all">${esc(TF('Toutes les pages ({0})', N))}</option></select>
      <p>${esc(T('Format'))}</p><select name="fmt"><option value="png">PNG</option><option value="jpg">JPEG</option></select>
      <p>${esc(T('Qualité'))}</p><select name="dpi"><option value="1.5">${esc(T('Écran'))}</option><option value="2.5" selected>${esc(T('Bonne'))}</option><option value="4">${esc(T('Impression'))}</option></select>`, T('Enregistrer'));
    if (!v) return;
    const list = v.which === 'all' ? Array.from({ length: N }, (_, i) => i + 1) : [curPage()];
    const t = toast(T('Préparation des images…'), 600000); const pages = [];
    try {
      for (const n of list) { t.textContent = TF('Préparation des images… {0}/{1}', pages.length + 1, list.length); const c = await renderPage(n, +v.dpi); pages.push({ n, data: await pngOf(c, v.fmt === 'jpg' ? 'image/jpeg' : 'image/png', 0.9) }); }
      t.remove(); const r = await ask('saveImages', { pages, fmt: v.fmt, total: N });
      if (r) toast(TF('{0} image(s) enregistrée(s)', r.n || pages.length));
    } catch (e) { t.remove(); fail(e); }
  }

  // ---------- modifier un texte (cacher l'ancien passage, écrire le nouveau) ----------
  async function editText() {
    const z = await pickZone(T('Tracez un rectangle autour du texte à remplacer (Échap pour annuler)')); if (!z) return;
    let old = ''; try { old = await zoneText(z); } catch {}
    // couleur du fond : celle qui revient le plus sur le bord de la zone
    let bg = [1, 1, 1];
    try {
      const c = await renderPage(z.n, 1.5), g = c.getContext('2d'); const cnt = new Map();
      const X0 = Math.floor(z.x0 * c.width), X1 = Math.ceil(z.x1 * c.width) - 1, Y0 = Math.floor(z.y0 * c.height), Y1 = Math.ceil(z.y1 * c.height) - 1;
      const pts = []; for (let x = X0; x <= X1; x += 2) pts.push([x, Y0], [x, Y1]); for (let y = Y0; y <= Y1; y += 2) pts.push([X0, y], [X1, y]);
      for (const [x, y] of pts) { const d = g.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data; const k = (d[0] >> 3) + ',' + (d[1] >> 3) + ',' + (d[2] >> 3); cnt.set(k, (cnt.get(k) || 0) + 1); }
      const best = [...cnt].sort((a, b) => b[1] - a[1])[0]; if (best) bg = best[0].split(',').map(v => Math.min(1, (+v * 8 + 4) / 255));
    } catch {}
    const v = await form(T('Modifier le texte'), `<p>${esc(T('Nouveau texte'))}</p><textarea name="text">${esc(old)}</textarea>
      <p>${esc(T('Couleur du texte'))} <input type="color" name="color" value="#000000"></p>
      <p class="note">${esc(T('L\'ancien passage est caché sous un rectangle de la couleur du fond et le nouveau texte est écrit dessus. L\'ancien texte reste dans le fichier : ne vous en servez pas pour effacer une information secrète. Un nouveau PDF est enregistré.'))}</p>`, T('Enregistrer le PDF modifié'));
    if (!v) return;
    const col = (v.color || '#000000').match(/\w\w/g).map(x => parseInt(x, 16) / 255);
    try { await runV('edit', { edits: [{ ...z, text: v.text, bg, color: col }] }, 'Texte modifié'); } catch (e) { fail(e); }
  }

  // ---------- réduire, protéger ----------
  const mb = n => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' Mo';
  async function compress() {
    const v = await form(T('Réduire la taille du PDF'), `<p>${esc(T('Les photos du PDF sont réenregistrées plus légères. Le texte ne change pas. Un nouveau PDF est enregistré.'))}</p><select name="level"><option value="normal">${esc(T('Normal (bonne qualité)'))}</option><option value="strong">${esc(T('Fort (fichier plus petit)'))}</option></select>`, T('Réduire'));
    if (!v) return; const t = toast(T('Réduction…'), 600000);
    try { const r = await runV('compress', { level: v.level }, 'Réduit'); t.remove(); if (r?.nothing) return toast(T('Aucune photo à alléger dans ce PDF : il est déjà léger'), 5000); if (r?.file) toast(TF('{0} → {1} ({2} image(s) allégée(s))', mb(r.before), mb(r.after), r.images), 6000); } catch (e) { t.remove(); fail(e); }
  }
  async function protect() {
    const v = await form(T('Protéger par un mot de passe'), `<p>${esc(T('Il faudra ce mot de passe pour ouvrir le nouveau PDF (chiffrement AES-256). Notez-le bien : DrYAE ne pourra pas le retrouver.'))}</p>
      <p><input type="password" name="pw" placeholder="${esc(T('Mot de passe (4 caractères ou plus)'))}"></p><p><input type="password" name="pw2" placeholder="${esc(T('Encore une fois'))}"></p>`, T('Protéger'));
    if (!v) return; if (v.pw !== v.pw2) return toast(T('Les deux mots de passe sont différents')); if ((v.pw || '').length < 4) return toast(T('Mot de passe trop court'));
    try { const r = await run('protect', { newPassword: v.pw }); if (r?.file) toast(T('PDF protégé enregistré')); } catch (e) { fail(e); }
  }

  // ======================================================================================================
  // 1.7.4 (propositions n° 12) : outils de plus
  // ======================================================================================================
  // ---------- PDF protégé : le mot de passe est demandé une fois, puis gardé le temps de la page ----------
  let PW = null;
  async function run(op, arg = {}) {
    for (let i = 0; i < 4; i++) {
      try { return await ask(op, PW != null ? { ...arg, password: PW } : arg); }
      catch (e) {
        const m = String(e?.message || e); if (!/PASSWORD/.test(m)) throw e;
        const v = await form(T('PDF protégé'), `<p>${esc(T(/PASSWORD_BAD/.test(m) ? 'Mot de passe incorrect. Réessayez :' : 'Ce PDF est protégé. Mot de passe pour l\'ouvrir :'))}</p><p><input type="password" name="pw"></p>`, T('OK'));
        if (!v) return null; PW = v.pw;
      }
    }
    return null;
  }
  const docKey = () => { try { return new URL(location.href).searchParams.get('file') || location.href; } catch { return location.href; } };
  // versions enregistrées par les outils (historique de ce document)
  function noteVersion(r, label) {
    if (!r?.file || r.dir) return r;
    const k = docKey(); S.ver = S.ver || {}; const L = (S.ver[k] = S.ver[k] || []);
    L.unshift({ file: r.file, label: T(label), t: Date.now() }); L.length = Math.min(L.length, 30);
    const keys = Object.keys(S.ver); if (keys.length > 200) delete S.ver[keys[0]];
    saveS(); return r;
  }
  const runV = async (op, arg, label) => noteVersion(await run(op, arg), label);

  // ---------- éléments de texte d'une page, en points (origine en haut à gauche) ----------
  async function pageItems(pdf, n) {
    const p = await pdf.getPage(n); const vp = p.getViewport({ scale: 1 }); const U = globalThis.pdfjsLib?.Util;
    const tc = await p.getTextContent(); const out = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const m = U ? U.transform(vp.transform, it.transform) : [1, 0, 0, 1, it.transform[4], vp.height - it.transform[5]];
      const fh = Math.hypot(m[2], m[3]) || 10;
      out.push({ s: it.str, x: m[4], y: m[5], w: (it.width || 0) * vp.scale, h: fh });
    }
    return { items: out, W: vp.width, H: vp.height, page: p };
  }
  async function renderOf(pdf, n, scale) {
    const p = await pdf.getPage(n); const vp = p.getViewport({ scale });
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await p.render({ canvasContext: g, viewport: vp }).promise; p.cleanup(); return c;
  }

  // ---------- calques dessinés sur les pages (comparaison, zones à effacer, mesures) ----------
  const LAYERS = {}; // nom → Map(n → [éléments html])
  function layerBox(n) {
    const pg = document.querySelector(`.page[data-page-number="${n}"]`); if (!pg) return null;
    let box = pg.querySelector(':scope > .dy-ov');
    if (!box) { box = document.createElement('div'); box.className = 'dy-ov'; pg.append(box); }
    const cw = pg.querySelector('.canvasWrapper') || pg;
    Object.assign(box.style, { left: cw.offsetLeft + 'px', top: cw.offsetTop + 'px', width: cw.offsetWidth + 'px', height: cw.offsetHeight + 'px' });
    return box;
  }
  function drawLayers(n) {
    const has = Object.values(LAYERS).some(m => m.get(n)?.length);
    const pg = document.querySelector(`.page[data-page-number="${n}"]`); if (!pg) return;
    const old = pg.querySelector(':scope > .dy-ov'); if (!has) { old?.remove(); return; }
    const box = layerBox(n); box.textContent = '';
    for (const [name, m] of Object.entries(LAYERS)) for (const html of m.get(n) || []) { const el = h(html); el.dataset.layer = name; box.append(el); }
  }
  const redrawAll = () => document.querySelectorAll('.page[data-page-number]').forEach(p => drawLayers(+p.dataset.pageNumber));
  function setLayer(name, map) { LAYERS[name] = map; redrawAll(); }
  const pct = v => (v * 100).toFixed(3) + '%';
  const rectHtml = (cls, z, title = '') => `<div class="${cls}" title="${esc(title)}" style="left:${pct(z.x0)};top:${pct(z.y0)};width:${pct(z.x1 - z.x0)};height:${pct(z.y1 - z.y0)}"></div>`;

  // ---------- palette des outils (Ctrl+K) ----------
  const fold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function allCommands() {
    const A = APP();
    const pdfjsCmd = (label, fn) => ['pdfjs', label, '', fn];
    return [
      ...ACTIONS.map(a => [a[0], a[1], keyFor(a[0]), a[3]]),
      ...MORE.filter(m => !ACTIONS.some(a => a[0] === m[0])).map(([id, label, fn]) => [id, label, '', fn]),
      pdfjsCmd('Imprimer', () => A.triggerPrinting?.()),
      pdfjsCmd('Enregistrer le PDF', () => A.eventBus.dispatch('download', { source: window })),
      pdfjsCmd('Chercher dans le document', () => A.eventBus.dispatch('find', { source: window, type: '', query: '' }) || A.findBar?.open()),
      pdfjsCmd('Première page', () => { A.page = 1; }),
      pdfjsCmd('Dernière page', () => { A.page = A.pagesCount; }),
      pdfjsCmd('Tourner la page à droite', () => A.rotatePages?.(90)),
      pdfjsCmd('Mode présentation', () => A.requestPresentationMode?.()),
      pdfjsCmd('Afficher ou cacher la barre latérale', () => A.viewsManager?.toggle?.() ?? A.pdfSidebar?.toggle?.()),
      pdfjsCmd('Propriétés du document (pdf.js)', () => A.pdfDocumentProperties?.open()),
    ];
  }
  async function palette() {
    closeMenu();
    const cmds = allCommands().filter(c => c[1]);
    const d = h(`<div class="dy-dlg dy-pal"><div class="box"><input type="text" class="q" placeholder="${esc(T('Chercher un outil…'))}"><div class="list" role="listbox"></div><p class="note">${esc(T('↑ ↓ pour choisir, Entrée pour lancer, Échap pour fermer'))}</p></div></div>`);
    const q = d.querySelector('.q'), list = d.querySelector('.list'); let sel = 0, shown = [];
    const draw = () => {
      const f = fold(q.value.trim());
      shown = cmds.filter(c => !f || f.split(/\s+/).every(w => fold(T(c[1])).includes(w) || fold(c[1]).includes(w))).slice(0, 40);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      list.innerHTML = shown.map((c, i) => `<button type="button" class="it ${i === sel ? 'sel' : ''}" data-i="${i}"><span>${esc(T(c[1]))}</span><kbd>${esc(c[2] || '')}</kbd></button>`).join('') || `<p class="note">${esc(T('Aucun outil ne correspond'))}</p>`;
      list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
    };
    const go = i => { const c = shown[i]; d.remove(); if (c) Promise.resolve().then(() => c[3]()).catch(fail); };
    q.oninput = () => { sel = 0; draw(); };
    d.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); d.remove(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(sel); }
    });
    list.onclick = e => { const b = e.target.closest('[data-i]'); if (b) go(+b.dataset.i); };
    d.onmousedown = e => { if (e.target === d) d.remove(); };
    document.body.append(d); draw(); q.focus();
  }

  // ---------- mise en page : par défaut pour tous les PDF, et retenue pour chaque PDF ----------
  const LAYOUTS = { cont: [0, 0], page: [3, 0], two: [0, 1], book: [0, 2] };
  const fp = () => APP()?.pdfDocument?.fingerprints?.[0] || '';
  function setLayout(k, asDefault) {
    const A = APP(), L = LAYOUTS[k]; if (!L) return;
    try { A.pdfViewer.scrollMode = L[0]; A.pdfViewer.spreadMode = L[1]; } catch {}
    if (asDefault) { S.layout = k; }
    S.docLayout = S.docLayout || {}; if (fp()) S.docLayout[fp()] = k;
    const ks = Object.keys(S.docLayout); if (ks.length > 300) delete S.docLayout[ks[0]];
    saveS(); buildMenu();
  }
  const layoutNow = () => { const A = APP(); const sc = A?.pdfViewer?.scrollMode, sp = A?.pdfViewer?.spreadMode; return Object.keys(LAYOUTS).find(k => LAYOUTS[k][0] === sc && LAYOUTS[k][1] === sp) || 'cont'; };

  // ---------- sommaire : recherche ; miniatures : taille ----------
  function outlineSearch() {
    const view = document.getElementById('outlinesView'); if (!view || !view.querySelector('.treeItem')) return;
    if (view.querySelector('.dy-osearch')) return;
    const box = h(`<div class="dy-osearch"><input type="search" placeholder="${esc(T('Chercher dans le sommaire…'))}"></div>`);
    view.prepend(box);
    const inp = box.querySelector('input');
    inp.oninput = () => {
      const f = fold(inp.value.trim());
      const items = [...view.querySelectorAll('.treeItem')];
      if (!f) { items.forEach(i => { i.style.display = ''; }); return; }
      const hit = new Set();
      for (const it of items) { const a = it.querySelector(':scope > a'); if (a && fold(a.textContent).includes(f)) { for (let x = it; x && x !== view; x = x.parentElement) if (x.classList?.contains('treeItem')) hit.add(x); for (const sub of it.querySelectorAll('.treeItem')) hit.add(sub); } }
      items.forEach(i => { i.style.display = hit.has(i) ? '' : 'none'; if (hit.has(i)) i.classList.remove('treeItemsHidden'); });
    };
  }
  function thumbSize() {
    const v = document.getElementById('thumbnailsView'); if (!v) return;
    document.documentElement.style.setProperty('--dy-thumb', String(S.thumb || 1));
    if (document.getElementById('dyThumb')) return;
    const box = h(`<div id="dyThumb" class="dy-thumbsize" title="${esc(T('Taille des miniatures'))}"><span>${esc(T('Miniatures'))}</span><input type="range" min="0.5" max="1.5" step="0.1" value="${S.thumb || 1}"></div>`);
    v.parentElement.insertBefore(box, v);
    box.querySelector('input').oninput = e => { S.thumb = +e.target.value; saveS(); document.documentElement.style.setProperty('--dy-thumb', String(S.thumb)); };
  }

  // ---------- historique : actions de dessin/annotation (annuler jusqu'à…), versions enregistrées ----------
  const MODE_NAMES = { 3: 'Texte', 9: 'Surlignage', 13: 'Image', 15: 'Dessin', 101: 'Signature', 102: 'Commentaire' };
  const TYPE_NAMES = { 1: 'taille changée', 2: 'ajout', 11: 'taille du texte', 12: 'couleur', 13: 'opacité', 21: 'couleur', 22: 'épaisseur', 23: 'opacité', 24: 'couleur', 31: 'couleur', 32: 'épaisseur', 41: 'trait' };
  globalThis.DRYAE_CMD_LABEL = type => {
    const mode = APP()?.pdfViewer?.annotationEditorMode;
    const what = TYPE_NAMES[type] || 'modification';
    return `${T(MODE_NAMES[mode] || 'Annotation')} — ${T(what)}`;
  };
  async function historyDlg() {
    const A = APP(), hst = globalThis.DRYAE_CMDS?.dyHistory?.() || { list: [], pos: -1 };
    const vers = (S.ver?.[docKey()] || []);
    const rows = hst.list.map((l, i) => `<button type="button" class="it ${i <= hst.pos ? '' : 'undone'}" data-h="${i}"><span>${i + 1}. ${esc(l || T('Modification'))}</span><kbd>${i === hst.pos ? esc(T('ici')) : ''}</kbd></button>`).join('');
    const vrows = vers.map((v, i) => `<button type="button" class="it" data-v="${i}"><span>${esc(v.label)} — ${esc(v.file.split(/[\\/]/).pop())}</span><kbd>${esc(new Date(v.t).toLocaleString())}</kbd></button>`).join('');
    const box = h(`<div class="dy-hist"><h4>${esc(T('Actions sur ce PDF (annotations)'))}</h4>${rows || `<p class="note">${esc(T('Aucune action pour l\'instant.'))}</p>`}
      <p class="note">${esc(T('Cliquez une action pour revenir à ce moment-là (Ctrl+Z et Ctrl+Y marchent aussi).'))}</p>
      <h4>${esc(T('Versions enregistrées par les outils'))}</h4>${vrows || `<p class="note">${esc(T('Aucune version enregistrée.'))}</p>`}</div>`);
    box.onclick = e => {
      const b = e.target.closest('[data-h]'); if (b) { const want = +b.dataset.h, cur = globalThis.DRYAE_CMDS?.dyHistory?.().pos ?? -1, steps = want - cur; for (let k = 0; k < Math.abs(steps); k++) A.eventBus.dispatch('editingaction', { source: window, name: steps > 0 ? 'redo' : 'undo' }); box.closest('.dy-dlg')?.remove(); return; }
      const v = e.target.closest('[data-v]'); if (v) { ask('openVersion', vers[+v.dataset.v].file).catch(fail); box.closest('.dy-dlg')?.remove(); }
    };
    await dialog(T('Historique'), box, [['undo', T('Annuler (Ctrl+Z)')], ['redo', T('Rétablir (Ctrl+Y)')], [null, T('Fermer'), true]]).then(r => { if (r.v === 'undo' || r.v === 'redo') A.eventBus.dispatch('editingaction', { source: window, name: r.v }); });
  }

  // ---------- organiser les pages, fusionner ----------
  async function organize() {
    const N = nPages(), P = curPage();
    const v = await form(T('Organiser les pages'), `<select name="op">
        <option value="blank">${esc(T('Insérer une page blanche'))}</option><option value="insert">${esc(T('Insérer les pages d\'un autre PDF'))}</option>
        <option value="extract">${esc(T('Extraire des pages dans un nouveau PDF'))}</option><option value="split">${esc(T('Diviser le PDF en plusieurs fichiers'))}</option></select>
      <p>${esc(T('Après la page (0 = au début)'))} <input type="text" name="after" value="${P}"></p>
      <p>${esc(T('Pages à extraire (ex. 1-3, 7)'))} <input type="text" name="pages" value="${P}"></p>
      <p>${esc(T('Diviser : toutes les N pages'))} <input type="text" name="every" value="${Math.max(1, Math.ceil(N / 2))}"> ${esc(T('ou après les pages (ex. 3, 10)'))} <input type="text" name="at" value=""></p>
      <p class="note">${esc(T('Pour déplacer, tourner ou supprimer des pages : barre de gauche → miniatures (outil de pdf.js). Un nouveau PDF est enregistré.'))}</p>`, T('Continuer'));
    if (!v) return;
    try {
      const r = await runV('pages', { op: v.op, after: +v.after || 0, pages: v.pages, every: +v.every || 1, at: v.at.trim() }, v.op === 'extract' ? 'Pages extraites' : v.op === 'split' ? 'Divisé' : 'Pages insérées');
      if (r?.dir) toast(TF('{0} fichier(s) enregistré(s)', r.parts));
    } catch (e) { fail(e); }
  }
  const merge = () => runV('merge', {}, 'Fusionné').then(r => r && toast(TF('PDF fusionné : {0} fichier(s), {1} page(s), avec un signet par fichier', r.files, r.pages), 5000)).catch(fail);

  // ---------- sauvegarde automatique des annotations ----------
  let asT = 0, asLast = 0, inAS = false;
  function watchStorage(A) {
    const st = A.pdfDocument?.annotationStorage; if (!st || st._dyWatch) return; st._dyWatch = true;
    const reset0 = st.onResetModified;
    st.onResetModified = (...a) => { if (inAS) { A._annotationStorageModified = true; return; } return reset0?.apply(st, a); };
  }
  async function autosaveTick(now) {
    const A = APP(), st = A?.pdfDocument?.annotationStorage; if (!st) return;
    if (!A._annotationStorageModified) { if (asLast) { asLast = 0; ask('autosave', {}).catch(() => {}); } return; }
    if (!now && Date.now() - asLast < 55000) return;
    // pdf.js marque le PDF « enregistré » après saveDocument() : ici ce n'est qu'une copie de secours, il reste « modifié »
    inAS = true; let data = null; try { data = await A.pdfDocument.saveDocument(); } catch {} finally { inAS = false; A._annotationStorageModified = true; }
    if (data) try { await ask('autosave', { data, title: document.title }); asLast = Date.now(); } catch {}
  }
  async function autosaveOffer() {
    try {
      const r = await ask('autosaveCheck'); if (!r) return;
      const d = await dialog(T('Annotations non enregistrées'), `<p>${esc(TF('Des annotations faites sur ce PDF le {0} n\'ont pas été enregistrées (DrYAE s\'est fermé ou l\'onglet a été fermé). Les récupérer ?', new Date(r.time).toLocaleString()))}</p>`, [['no', T('Non, les supprimer')], [null, T('Plus tard')], ['yes', T('Récupérer'), true]]);
      if (d.v === 'yes') await ask('autosaveOpen'); else if (d.v === 'no') await ask('autosave', {});
    } catch {}
  }

  // ---------- effacer pour de bon (caviardage) ----------
  async function redact() {
    const zones = []; setLayer('red', new Map());
    const show = () => { const m = new Map(); for (const z of zones) { if (!m.has(z.n)) m.set(z.n, []); m.get(z.n).push(rectHtml('dy-red', z)); } setLayer('red', m); };
    for (;;) {
      const z = await pickZone(T('Tracez une zone à effacer définitivement (Échap pour terminer)'));
      if (z) { zones.push(z); show(); }
      const r = await dialog(T('Effacer définitivement'), `<p>${esc(TF('{0} zone(s) choisie(s).', zones.length))}</p><p class="note">${esc(T('Les pages touchées deviennent des images : ce qui est sous les zones noires disparaît vraiment (texte, images, dessins). Le reste du texte reste cherchable. Les liens et commentaires de ces pages sont retirés. Un nouveau PDF est enregistré, puis vérifié.'))}</p>`,
        [['cancel', T('Annuler')], ['more', T('Ajouter une zone')], ...(zones.length ? [['go', T('Effacer définitivement'), true]] : [])]);
      if (r.v === 'more') continue;
      if (r.v !== 'go') { setLayer('red', new Map()); return; }
      break;
    }
    return redactRun(zones);
  }
  async function redactRun(zones) {
    const t = toast(T('Préparation des pages…'), 600000);
    try {
      const A = APP(), pdf = A.pdfDocument, byPage = new Map();
      for (const z of zones) { if (!byPage.has(z.n)) byPage.set(z.n, []); byPage.get(z.n).push(z); }
      const pages = [];
      for (const [n, zs] of byPage) {
        const c = await renderOf(pdf, n, 3), g = c.getContext('2d'); g.fillStyle = '#000';
        for (const z of zs) g.fillRect(Math.floor(z.x0 * c.width) - 1, Math.floor(z.y0 * c.height) - 1, Math.ceil((z.x1 - z.x0) * c.width) + 2, Math.ceil((z.y1 - z.y0) * c.height) + 2);
        const { items, W, H } = await pageItems(pdf, n);
        const under = it => zs.some(z => { const a = { x0: it.x / W, x1: (it.x + it.w) / W, y0: (it.y - it.h) / H, y1: it.y / H }; return a.x0 < z.x1 && a.x1 > z.x0 && a.y0 < z.y1 && a.y1 > z.y0; });
        const keep = [], removed = [];
        for (const it of items) (under(it) ? removed : keep).push(it);
        pages.push({ n, w: W, h: H, img: await pngOf(c, 'image/jpeg', 0.92), items: keep, removed: removed.map(x => x.s) });
      }
      t.textContent = T('Effacement et vérification…');
      const r = await runV('redact', { pages }, 'Caviardé'); t.remove(); setLayer('red', new Map());
      if (r?.file) toast(T('PDF caviardé enregistré et vérifié : rien ne reste sous les zones'), 6000);
      return r;
    } catch (e) { t.remove(); fail(e); return { error: String(e?.message || e) }; }
  }

  // ---------- nettoyer, propriétés, droits ----------
  async function cleanDoc() {
    const v = await form(T('Nettoyer le document'), `<p>${esc(T('Enlève les informations cachées avant d\'envoyer le PDF : auteur, logiciel et dates, métadonnées, JavaScript, actions automatiques, pièces jointes. Les calques ne sont pas touchés. Un nouveau PDF est enregistré.'))}</p>
      <label class="ck"><input type="checkbox" name="comments"> ${esc(T('Enlever aussi les commentaires et annotations'))}</label>`, T('Nettoyer'));
    if (!v) return;
    try { const r = await runV('clean', { comments: v.comments }, 'Nettoyé'); if (r?.file) toast(r.removed?.length ? TF('Enlevé : {0}', r.removed.join(', ')) : T('Rien de caché trouvé : copie enregistrée'), 6000); } catch (e) { fail(e); }
  }
  async function propsDlg() {
    let info = {}; try { info = (await APP().pdfDocument.getMetadata())?.info || {}; } catch {}
    const lang = document.documentElement.lang || 'fr';
    const v = await form(T('Propriétés du document'), `<p>${esc(T('Titre'))}<input type="text" name="title" value="${esc(info.Title || '')}"></p><p>${esc(T('Auteur'))}<input type="text" name="author" value="${esc(info.Author || '')}"></p>
      <p>${esc(T('Sujet'))}<input type="text" name="subject" value="${esc(info.Subject || '')}"></p><p>${esc(T('Mots-clés (séparés par des virgules)'))}<input type="text" name="keywords" value="${esc(info.Keywords || '')}"></p>
      <p>${esc(T('Langue du texte (ex. fr-FR, en-US)'))}<input type="text" name="lang" value="${esc(info.Language || (lang === 'fr' ? 'fr-FR' : lang))}"></p>`, T('Enregistrer le PDF'));
    if (!v) return;
    try { const r = await runV('props', v, 'Propriétés'); if (r?.file) toast(T('Propriétés enregistrées')); } catch (e) { fail(e); }
  }
  async function rightsDlg() {
    let perms = null; try { const x = await APP().pdfDocument.getPermissions(); perms = x ? [...x] : null; } catch {}
    const F = { 4: 'Imprimer', 2048: 'Imprimer en haute qualité', 8: 'Modifier le contenu', 16: 'Copier le texte et les images', 32: 'Ajouter des commentaires', 256: 'Remplir les formulaires', 512: 'Lecture par les lecteurs d\'écran', 1024: 'Organiser les pages' };
    const rows = Object.entries(F).map(([k, l]) => `<tr><td>${esc(T(l))}</td><td>${!perms || perms.includes(+k) ? '✅ ' + esc(T('autorisé')) : '⛔ ' + esc(T('interdit'))}</td></tr>`).join('');
    const box = h(`<div><p>${esc(perms ? T('Ce PDF a des restrictions fixées par son auteur :') : T('Ce PDF n\'a aucune restriction.'))}</p><table class="keys">${rows}</table>
      ${perms ? `<p class="note">${esc(T('Si vous connaissez le mot de passe du propriétaire, DrYAE peut enregistrer une copie sans restrictions. Sans ce mot de passe, les restrictions restent.'))}</p><p><input type="password" name="owner" placeholder="${esc(T('Mot de passe du propriétaire'))}"></p>` : ''}</div>`);
    const r = await dialog(T('Droits du PDF'), box, perms ? [[null, T('Fermer')], ['unlock', T('Lever les restrictions'), true]] : [[null, T('Fermer'), true]]);
    if (r.v === 'unlock') { const pw = box.querySelector('[name=owner]')?.value || ''; try { const x = await runV('unlock', { owner: pw }, 'Sans restrictions'); if (x?.file) toast(T('Copie sans restrictions enregistrée')); } catch (e) { fail(e); } }
  }

  // ---------- en-tête, pied de page, filigrane, numéros ----------
  async function stampDlg() {
    const v = await form(T('En-tête, pied de page, filigrane, numéros'), `<p>${esc(T('En-tête'))}<input type="text" name="header" placeholder="${esc(T('ex. Rapport de stage — {date}'))}"></p>
      <p>${esc(T('Pied de page'))}<input type="text" name="footer" placeholder="${esc(T('ex. Université — L2'))}"></p>
      <p>${esc(T('Numéros de page'))} <select name="numbers"><option value="">${esc(T('Aucun'))}</option><option value="short">1, 2, 3…</option><option value="long">${esc(T('Page 1 sur 10'))}</option></select>
        <select name="numAlign"><option value="right">${esc(T('à droite'))}</option><option value="center">${esc(T('au centre'))}</option><option value="left">${esc(T('à gauche'))}</option></select>
        <select name="numPos"><option value="bottom">${esc(T('en bas'))}</option><option value="top">${esc(T('en haut'))}</option></select></p>
      <p>${esc(T('Commencer à la page'))} <input type="text" name="start" value="1"></p>
      <p>${esc(T('Filigrane (texte en travers des pages)'))}<input type="text" name="watermark" placeholder="${esc(T('ex. BROUILLON'))}"></p>
      <p class="note">${esc(T('{n} = numéro de la page, {N} = nombre de pages, {date} = date du jour. Un nouveau PDF est enregistré.'))}</p>`, T('Appliquer'));
    if (!v) return;
    if (!v.header && !v.footer && !v.numbers && !v.watermark) return toast(T('Rien à ajouter'));
    try { const r = await runV('stamp', { ...v, start: +v.start || 1 }, 'En-tête / numéros'); if (r?.file) toast(T('PDF enregistré')); } catch (e) { fail(e); }
  }

  // ---------- exporter le texte (Word ou texte simple) ----------
  async function exportText() {
    const v = await form(T('Exporter le texte'), `<select name="fmt"><option value="docx">${esc(T('Word (.docx), avec les titres'))}</option><option value="txt">${esc(T('Texte simple (.txt)'))}</option></select>
      <p class="note">${esc(T('Le texte du PDF est remis en paragraphes ; les lignes écrites plus grand deviennent des titres. Les images et la mise en page exacte ne sont pas reprises. Pages scannées : utilisez d\'abord « Rendre le texte cherchable ».'))}</p>`, T('Exporter'));
    if (!v) return;
    const t = toast(T('Lecture du texte…'), 600000);
    try {
      const all = [];
      for (let n = 1; n <= nPages(); n++) {
        t.textContent = TF('Lecture du texte… page {0}/{1}', n, nPages());
        const { lines } = await pageLines(n); const P = paraBlocks(lines);
        if (n > 1 && P.length) all.push({ pb: true }); all.push(...P);
      }
      // titres : lignes nettement plus grandes que le texte courant
      const hs = all.filter(b => b.t).map(b => b.size).sort((a, b) => a - b), med = hs[Math.floor(hs.length / 2)] || 10;
      const blocks = all.map(b => b.pb ? b : { t: b.t, h: b.size > med * 1.5 && b.t.length < 160 ? 1 : b.size > med * 1.18 && b.t.length < 200 ? 2 : 0 });
      if (!blocks.some(b => b.t)) { t.remove(); return toast(T('Ce PDF ne contient pas de texte (pages scannées). Utilisez « Rendre le texte cherchable » d\'abord.'), 6000); }
      t.textContent = T('Enregistrement…');
      const r = await ask('exportText', { fmt: v.fmt, blocks, lang: document.documentElement.lang === 'fr' ? 'fr-FR' : document.documentElement.lang });
      t.remove(); if (r?.file) toast(T('Texte exporté'));
    } catch (e) { t.remove(); fail(e); }
  }
  function paraBlocks(lines) {
    const P = []; let cur = null, prev = null;
    for (const L of lines) {
      const gap = prev ? L.y - prev.y : 0;
      const big = prev && Math.abs(L.h - prev.h) > Math.max(1.5, prev.h * 0.15);
      const newPara = !cur || big || gap > prev.h * 1.8 || gap < -prev.h || /[.!?:»"]$/.test(prev.s.trim()) && L.x - cur.x > prev.h * 0.8;
      if (newPara) { cur = { t: L.s.trim(), x: L.x, size: L.h, n: 1 }; P.push(cur); }
      else { cur.t = cur.t.endsWith('-') && !cur.t.endsWith(' -') ? cur.t.slice(0, -1) + L.s.trim() : cur.t + ' ' + L.s.trim(); cur.size = (cur.size * cur.n + L.h) / ++cur.n; }
      prev = L;
    }
    return P.filter(p => p.t);
  }

  // ---------- commentaires : exporter / importer ----------
  async function commentsExport() {
    try {
      const A = APP(), st = A.pdfDocument.annotationStorage;
      const data = st?.size ? await A.pdfDocument.saveDocument() : null;
      const r = await run('commentsExport', data ? { data } : {});
      if (r && !r.count) toast(T('Ce PDF n\'a pas de commentaires')); else if (r?.file) toast(TF('{0} commentaire(s) exporté(s)', r.count));
    } catch (e) { fail(e); }
  }
  const commentsImport = () => runV('commentsImport', {}, 'Commentaires importés').then(r => r?.file && toast(TF('{0} commentaire(s) ajouté(s)', r.count))).catch(fail);

  // ---------- accessibilité ----------
  async function a11y() {
    const t = toast(T('Vérification…'), 120000);
    try {
      const A = APP(); let scanned = 0;
      for (let n = 1; n <= Math.min(nPages(), 300); n++) { const tc = await (await A.pdfDocument.getPage(n)).getTextContent(); if (tc.items.map(x => x.str).join('').trim().length < 15) scanned++; }
      let perms = null; try { const x = await A.pdfDocument.getPermissions(); perms = x ? [...x] : null; } catch {}
      const L = await run('a11y', { scannedPages: scanned, accessDenied: !!(perms && !perms.includes(512)) }); t.remove(); if (!L) return;
      const ic = { ok: '✅', fail: '❌', check: '⚠️' };
      const nOk = L.filter(x => x.status === 'ok').length;
      const box = h(`<div><p>${esc(TF('{0} contrôle(s) réussi(s) sur {1}.', nOk, L.length))}</p><table class="keys">${L.map(x => `<tr><td>${ic[x.status]} <b>${esc(x.label)}</b><br><span class="note">${esc(x.help)}</span></td></tr>`).join('')}</table></div>`);
      const r = await dialog(T('Vérifier l\'accessibilité'), box, [[null, T('Fermer')], ['fix', T('Corriger le titre et la langue…'), true]]);
      if (r.v === 'fix') propsDlg();
    } catch (e) { t.remove(); fail(e); }
  }

  // ---------- comparer avec une autre version ----------
  function words(items, W, H) {
    const out = [];
    for (const it of items) {
      const s = it.s, n = s.length || 1;
      for (const m of s.matchAll(/\S+/g)) {
        const k = fold(m[0]).replace(/[^\p{L}\p{N}]+/gu, ''); if (!k) continue;
        const x0 = it.x + it.w * m.index / n, x1 = it.x + it.w * (m.index + m[0].length) / n;
        out.push({ k, raw: m[0], x0: x0 / W, x1: x1 / W, y0: (it.y - it.h) / H, y1: (it.y + it.h * 0.2) / H });
      }
    }
    return out;
  }
  async function docWords(pdf, onPage) {
    const all = [];
    for (let n = 1; n <= pdf.numPages; n++) { onPage?.(n, pdf.numPages); const { items, W, H } = await pageItems(pdf, n); for (const w of words(items, W, H)) all.push({ ...w, n }); }
    return all;
  }
  // différences mot par mot (algorithme de Myers), après avoir mis de côté le début et la fin identiques
  function diff(a, b, maxD = 4000) {
    let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
    let ea = a.length, eb = b.length; while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
    const A2 = a.slice(s, ea), B2 = b.slice(s, eb), N = A2.length, M = B2.length, max = N + M;
    const ops = [];
    if (!N || !M) { for (let i = 0; i < N; i++) ops.push(['-', s + i]); for (let j = 0; j < M; j++) ops.push(['+', s + j]); return ops; }
    const trace = []; let v = new Map([[1, 0]]), D = -1;
    outer: for (let d = 0; d <= Math.min(max, maxD); d++) {
      const nv = new Map();
      for (let k = -d; k <= d; k += 2) {
        let x = (k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1))) ? (v.get(k + 1) ?? 0) : (v.get(k - 1) ?? 0) + 1;
        let y = x - k; while (x < N && y < M && A2[x] === B2[y]) { x++; y++; }
        nv.set(k, x);
        if (x >= N && y >= M) { trace.push(nv); D = d; break outer; }
      }
      trace.push(nv); v = nv;
    }
    if (D < 0) return null; // trop de différences
    let x = N, y = M;
    for (let d = D; d > 0; d--) {
      const pv = trace[d - 1], k = x - y;
      const pk = (k === -d || (k !== d && (pv.get(k - 1) ?? -1) < (pv.get(k + 1) ?? -1))) ? k + 1 : k - 1;
      const px = pv.get(pk) ?? 0, py = px - pk;
      while (x > px && y > py) { x--; y--; }
      if (x === px) ops.push(['+', s + py]); else ops.push(['-', s + px]);
      x = px; y = py;
    }
    return ops.reverse();
  }
  async function compare() {
    const pick = await ask('pickPdf').catch(e => { fail(e); return null; }); if (!pick) return;
    const t = toast(T('Lecture des deux versions…'), 600000);
    try {
      const A = APP(), other = await globalThis.pdfjsLib.getDocument({ url: 'dryae://pdf/_get?u=' + encodeURIComponent(pick.url), isEvalSupported: false }).promise;
      const nw = await docWords(A.pdfDocument, (n, N) => { t.textContent = TF('Lecture de ce PDF… page {0}/{1}', n, N); });
      const ow = await docWords(other, (n, N) => { t.textContent = TF('Lecture de l\'autre version… page {0}/{1}', n, N); });
      try { await other.destroy(); } catch {}
      t.textContent = T('Comparaison…'); await new Promise(r => setTimeout(r, 20));
      const ops = diff(ow.map(w => w.k), nw.map(w => w.k));
      t.remove();
      if (!ops) return toast(T('Trop de différences : ces deux PDF semblent être des documents différents.'), 6000);
      // regroupement : suites de mots ajoutés / supprimés ; une suppression est repérée au mot de ce PDF qui la suit
      const changes = []; let last = null, io = 0, inw = 0;
      for (const [op, i] of ops) {
        // mots identiques avant cette différence : on avance des deux côtés
        while ((op === '-' ? io < i : inw < i) && io < ow.length && inw < nw.length) { io++; inw++; last = null; }
        const w = op === '+' ? nw[i] : ow[i];
        if (last && last.op === op && i === last.end + 1) { last.words.push(w); last.end = i; }
        else { last = { op, start: i, end: i, words: [w], at: op === '-' ? Math.min(inw, nw.length - 1) : i }; changes.push(last); }
        if (op === '-') io++; else inw++;
      }
      const m = new Map();
      const addR = (n, html) => { if (!m.has(n)) m.set(n, []); m.get(n).push(html); };
      for (const c of changes) {
        if (c.op === '+') { c.n = c.words[0].n; for (const w of c.words) addR(w.n, rectHtml('dy-ins', w, T('Ajouté'))); continue; }
        const w = nw[c.at] || nw[nw.length - 1]; c.n = w?.n || 1;
        if (w) addR(c.n, `<div class="dy-del" title="${esc(T('Supprimé') + ' : ' + c.words.map(x => x.raw).join(' ').slice(0, 300))}" style="left:${pct(w.x0)};top:${pct(w.y0)};height:${pct(w.y1 - w.y0)}"></div>`);
      }
      setLayer('cmp', m);
      const nAdd = changes.filter(c => c.op === '+').reduce((a, c) => a + c.words.length, 0), nDel = changes.filter(c => c.op === '-').reduce((a, c) => a + c.words.length, 0);
      const list = changes.slice(0, 400).map((c, i) => `<button type="button" class="it ${c.op === '+' ? 'add' : 'del'}" data-i="${i}"><span>${c.op === '+' ? '＋' : '－'} ${esc(c.words.map(w => w.raw).join(' ').slice(0, 140))}</span><kbd>${esc(T('p.'))} ${c.n}</kbd></button>`).join('');
      const panel = h(`<div class="dy-cmp-panel"><div class="hd"><b>${esc(T('Comparaison'))}</b> · ${esc(pick.name)}<br><span class="note">${esc(TF('{0} mot(s) ajouté(s) en vert, {1} supprimé(s) en rouge', nAdd, nDel))}</span><button type="button" class="x" title="${esc(T('Fermer'))}">✕</button></div><div class="ls">${list || `<p class="note">${esc(T('Aucune différence de texte.'))}</p>`}</div></div>`);
      document.querySelector('.dy-cmp-panel')?.remove(); document.body.append(panel);
      panel.querySelector('.x').onclick = () => { panel.remove(); setLayer('cmp', new Map()); };
      panel.querySelector('.ls').onclick = e => { const b = e.target.closest('[data-i]'); if (b) APP().page = changes[+b.dataset.i].n; };
    } catch (e) { t.remove(); fail(e); }
  }

  // ---------- mesurer (distances et surfaces, avec une échelle) ----------
  let meas = null;
  const UNITS = { mm: 1, cm: 10, m: 1000, km: 1e6, in: 25.4, ft: 304.8 };
  function measureFmt(mmPaper, sq) {
    const sc = S.scaleBy?.[fp()] || { paper: 10, real: 10, unit: 'mm' }; // par défaut : taille réelle du papier
    const f = (sc.real * UNITS[sc.unit]) / sc.paper; // mm réels par mm de papier
    const u = sc.unit === 'mm' && !sq && mmPaper * f >= 100 ? 'cm' : sc.unit;
    const k = UNITS[u];
    return sq ? (mmPaper * f * f / (k * k)).toFixed(2) + ' ' + u + '²' : (mmPaper * f / k).toFixed(u === 'mm' ? 1 : 2) + ' ' + u;
  }
  async function measureStart(kind) {
    measureStop(true);
    meas = { kind, pts: [], n: 0 };
    const tip = h(`<div class="dy-mtip">${esc(kind === 'area' ? T('Cliquez les coins de la surface, double-clic pour finir. Échap pour arrêter.') : T('Cliquez le début puis la fin de la distance. Échap pour arrêter.'))} <button type="button" data-a="scale">${esc(T('Échelle…'))}</button> <button type="button" data-a="clear">${esc(T('Effacer les mesures'))}</button> <button type="button" data-a="x">✕</button></div>`);
    document.body.append(tip); meas.tip = tip;
    tip.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'x') measureStop(); else if (a === 'clear') { setLayer('meas', new Map()); S.meas = {}; } else if (a === 'scale') scaleDlg(); };
    const vc = document.getElementById('viewerContainer'); vc.classList.add('dy-measuring');
    meas.click = e => {
      const pg = e.target.closest?.('.page[data-page-number]'); if (!pg) return;
      const b = (pg.querySelector('.canvasWrapper') || pg).getBoundingClientRect();
      const p = { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }, n = +pg.dataset.pageNumber;
      if (meas.n && meas.n !== n) meas.pts = [];
      meas.n = n; meas.pts.push(p); e.preventDefault(); e.stopPropagation();
      if (meas.kind === 'dist' && meas.pts.length === 2) { addMeasure(n, meas.pts); meas.pts = []; } else drawMeasureDraft();
    };
    meas.dbl = e => { if (meas.kind === 'area' && meas.pts.length >= 3) { e.preventDefault(); addMeasure(meas.n, meas.pts); meas.pts = []; } };
    meas.key = e => { if (e.key === 'Escape') measureStop(); };
    vc.addEventListener('click', meas.click, true); vc.addEventListener('dblclick', meas.dbl, true); addEventListener('keydown', meas.key, true);
  }
  function measureStop(keep) {
    if (!meas) return; const vc = document.getElementById('viewerContainer'); vc.classList.remove('dy-measuring');
    vc.removeEventListener('click', meas.click, true); vc.removeEventListener('dblclick', meas.dbl, true); removeEventListener('keydown', meas.key, true);
    meas.tip?.remove(); meas = null; if (!keep) drawMeasures();
  }
  const MEAS = new Map(); // n → [{pts, kind}]
  async function pageMm(n) { const pv = APP().pdfViewer.getPageView(n - 1); const vp = pv.pdfPage.getViewport({ scale: 1 }); return { W: vp.width * 25.4 / 72, H: vp.height * 25.4 / 72 }; }
  async function addMeasure(n, pts) { if (!MEAS.has(n)) MEAS.set(n, []); const { W, H } = await pageMm(n); MEAS.get(n).push({ kind: meas.kind, pts: pts.slice(), W, H }); drawMeasures(); }
  function measureHtml(m) {
    const P = m.pts.map(p => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`).join(' ');
    let label, at;
    if (m.kind === 'dist') { const [a, b] = m.pts; label = measureFmt(Math.hypot((b.x - a.x) * m.W, (b.y - a.y) * m.H)); at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    else { let s = 0; m.pts.forEach((p, i) => { const q = m.pts[(i + 1) % m.pts.length]; s += p.x * m.W * q.y * m.H - q.x * m.W * p.y * m.H; }); label = measureFmt(Math.abs(s) / 2, true); at = { x: m.pts.reduce((a, p) => a + p.x, 0) / m.pts.length, y: m.pts.reduce((a, p) => a + p.y, 0) / m.pts.length }; }
    const shape = m.kind === 'dist' ? `<polyline points="${P}" />` : `<polygon points="${P}" />`;
    return `<div class="dy-meas"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">${shape}</svg><span style="left:${pct(at.x)};top:${pct(at.y)}">${esc(label)}</span></div>`;
  }
  function drawMeasures() { const m = new Map(); for (const [n, L] of MEAS) m.set(n, L.map(measureHtml)); setLayer('meas', m); }
  function drawMeasureDraft() { if (!meas) return; const m = new Map(); for (const [n, L] of MEAS) m.set(n, L.map(measureHtml)); if (meas.pts.length) { const P = meas.pts.map(p => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`).join(' '); const arr = m.get(meas.n) || []; arr.push(`<div class="dy-meas draft"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none"><polyline points="${P}" /></svg></div>`); m.set(meas.n, arr); } setLayer('meas', m); }
  async function scaleDlg() {
    const sc = S.scaleBy?.[fp()] || { paper: 10, real: 10, unit: 'mm' };
    const v = await form(T('Échelle du plan'), `<p>${esc(T('Sur le papier (taille réelle, en mm)'))} <input type="text" name="paper" value="${sc.paper}"></p><p>${esc(T('correspond en vrai à'))} <input type="text" name="real" value="${sc.real}"> <select name="unit">${Object.keys(UNITS).map(u => `<option ${u === sc.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></p><p class="note">${esc(T('Exemple pour un plan au 1/100 : 10 mm sur le papier = 1 m en vrai. Sans échelle, DrYAE mesure la taille réelle du papier.'))}</p>`, T('Enregistrer'));
    if (!v) return; S.scaleBy = S.scaleBy || {}; S.scaleBy[fp()] = { paper: Math.max(0.001, parseFloat(String(v.paper).replace(',', '.')) || 10), real: Math.max(0.000001, parseFloat(String(v.real).replace(',', '.')) || 10), unit: UNITS[v.unit] ? v.unit : 'mm' }; saveS(); drawMeasures();
  }

  // ---------- rendre le texte cherchable : plage, dossier entier, image nettoyée, vérification ----------
  // image nettoyée avant la lecture : gris, contraste, noir et blanc (seuil d'Otsu) ; redressée si penchée
  function cleanCanvas(c, bw) {
    const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data, hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) { const y = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = d[i + 1] = d[i + 2] = y; hist[y]++; }
    let lo = 0, hi = 255, tot = d.length / 4, acc = 0; for (; lo < 255 && (acc += hist[lo]) < tot * 0.01; lo++); acc = 0; for (; hi > 0 && (acc += hist[hi]) < tot * 0.01; hi--);
    const span = Math.max(1, hi - lo);
    let thr = 128;
    if (bw) { let sum = 0, sumB = 0, wB = 0, best = 0; for (let t = 0; t < 256; t++) sum += t * hist[t]; for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sumB += t * hist[t]; const mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; thr = t; } } }
    for (let i = 0; i < d.length; i += 4) { let y = (d[i] - lo) * 255 / span; y = y < 0 ? 0 : y > 255 ? 255 : y; if (bw) y = d[i] > thr ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = y; }
    g.putImageData(im, 0, 0); return c;
  }
  function skewOf(c) {
    // angle qui rend les lignes de texte les plus nettes (profil horizontal le plus contrasté), de -5° à +5°
    const w = 500, k = w / c.width, s = document.createElement('canvas'); s.width = w; s.height = Math.round(c.height * k);
    const g = s.getContext('2d'); g.drawImage(c, 0, 0, s.width, s.height); const d = g.getImageData(0, 0, s.width, s.height).data;
    const dark = []; for (let y = 0; y < s.height; y += 2) for (let x = 0; x < s.width; x += 2) { const i = (y * s.width + x) * 4; if (d[i] < 110) dark.push([x, y]); }
    if (dark.length < 200) return 0;
    let best = 0, bestV = -1;
    for (let a = -5; a <= 5.001; a += 0.25) {
      const r = a * Math.PI / 180, sn = Math.sin(r), cs = Math.cos(r), bins = new Float32Array(s.height * 2);
      for (const [x, y] of dark) { const yy = Math.round(y * cs - x * sn + s.height * 0.5); if (yy >= 0 && yy < bins.length) bins[yy]++; }
      let v = 0; for (const b of bins) v += b * b; if (v > bestV) { bestV = v; best = a; }
    }
    return Math.abs(best) < 0.3 ? 0 : best;
  }
  function rotated(c, deg) {
    const r = deg * Math.PI / 180, o = document.createElement('canvas'); o.width = c.width; o.height = c.height;
    const g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height);
    g.translate(o.width / 2, o.height / 2); g.rotate(-r); g.drawImage(c, -c.width / 2, -c.height / 2); return o;
  }
  const unrotBox = (b, deg, W, H) => { // boîte lue sur l'image redressée → place sur la page d'origine
    if (!deg) return b; const r = deg * Math.PI / 180, cx = W / 2, cy = H / 2;
    const P = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(([x, y]) => { const dx = x - cx, dy = y - cy; return [cx + dx * Math.cos(r) - dy * Math.sin(r), cy + dx * Math.sin(r) + dy * Math.cos(r)]; });
    return [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))];
  };
  const fixWords = t => { const D = S.ocrDict || {}; return t.split(/(\s+)/).map(w => D[w] ?? w).join(''); };
  async function ocrDoc(pdf, list, o, t, label) {
    const pages = [];
    for (const n of list) {
      if (o.stop?.()) break;
      t.textContent = TF('{0} — page {1}/{2} (cliquez pour arrêter)', label, pages.length + 1, list.length);
      if (o.skipText) { const tc = await (await pdf.getPage(n)).getTextContent(); if (tc.items.map(x => x.str).join('').trim().length > 40) continue; }
      let c = await renderOf(pdf, n, 2.5); const W = c.width, H = c.height;
      if (o.clean) c = cleanCanvas(c, true);
      const deg = o.deskew ? skewOf(c) : 0; if (deg) c = rotated(c, deg);
      const r = await ask('ocr', { data: await pngOf(c), doc: true });
      const groups = (r.groups || []).map(g => { const b = unrotBox([g.x0, g.y0, g.x1, g.y1], deg, W, H); const text = fixWords(g.text); return { ...g, text, parts: [text], x0: b[0], y0: b[1], x1: b[2], y1: b[3], boxes: [b] }; });
      pages.push({ n, w: W, h: H, groups });
    }
    return pages;
  }
  async function verifyDlg(pages) {
    const low = []; pages.forEach(p => p.groups.forEach((g, i) => { if ((g.score ?? 1) < 0.9) low.push({ p, i, g }); }));
    if (!low.length) return true;
    const rows = low.slice(0, 300).map((x, k) => `<tr><td class="note">${esc(T('p.'))} ${x.p.n}</td><td><input type="text" data-k="${k}" class="${x.g.score < 0.7 ? 'bad' : 'meh'}" value="${esc(x.g.text)}"></td></tr>`).join('');
    const box = h(`<div><p>${esc(TF('{0} ligne(s) lue(s) avec un doute (en orange, les plus douteuses en rouge). Corrigez-les si besoin : DrYAE retient vos corrections de mots pour les prochaines fois.', low.length))}</p><div class="dy-verif"><table class="keys">${rows}</table></div></div>`);
    const r = await dialog(T('Vérifier le texte lu'), box, [[null, T('Annuler')], ['ok', T('Enregistrer le PDF'), true]]);
    if (r.v !== 'ok') return false;
    S.ocrDict = S.ocrDict || {};
    box.querySelectorAll('input[data-k]').forEach(inp => {
      const x = low[+inp.dataset.k], nv = inp.value.trim(); if (nv === x.g.text) return;
      const a = x.g.text.split(/\s+/), b = nv.split(/\s+/); if (a.length === b.length) a.forEach((w, i) => { if (w !== b[i] && w.length > 1) S.ocrDict[w] = b[i]; });
      x.g.text = nv; x.g.parts = [nv];
    });
    const ks = Object.keys(S.ocrDict); if (ks.length > 2000) for (const k of ks.slice(0, ks.length - 2000)) delete S.ocrDict[k];
    saveS(); return true;
  }
  async function ocrAll() {
    const N = nPages(), P = curPage();
    const v = await form(T('Rendre le texte cherchable'), `<p>${esc(T('DrYAE lit le texte des pages scannées (sur cet ordinateur) et l\'ajoute, invisible, sous les pages : vous pourrez chercher (Ctrl+F), sélectionner et copier. Les pages ne changent pas à l\'œil. Un nouveau PDF est enregistré.'))}</p>
      <select name="which"><option value="all">${esc(TF('Toutes les pages ({0})', N))}</option><option value="cur">${esc(TF('Page {0}', P))}</option><option value="range">${esc(T('Pages choisies'))}</option><option value="folder">${esc(T('Tous les PDF d\'un dossier…'))}</option></select>
      <p>${esc(T('Pages choisies (ex. 5-20)'))} <input type="text" name="range" value="${P}-${N}"></p>
      <label class="ck"><input type="checkbox" name="skipText" checked> ${esc(T('Passer les pages qui ont déjà du texte'))}</label>
      <label class="ck"><input type="checkbox" name="clean" checked> ${esc(T('Nettoyer l\'image avant de lire (noir et blanc, contraste)'))}</label>
      <label class="ck"><input type="checkbox" name="deskew" checked> ${esc(T('Redresser les pages penchées'))}</label>
      <label class="ck"><input type="checkbox" name="verify"> ${esc(T('Vérifier les mots douteux avant d\'enregistrer'))}</label>`, T('Commencer'));
    if (!v) return;
    let stop = false; const t = toast(T('Lecture du texte…'), 7200000); t.onclick = () => { stop = true; t.textContent = T('Arrêt…'); };
    const o = { ...v, stop: () => stop };
    try {
      if (v.which === 'folder') {
        const files = await ask('pickFolderPdfs'); if (!files) { t.remove(); return; }
        let done = 0, lines = 0;
        for (const f of files) {
          if (stop) break;
          let pdf; try { pdf = await globalThis.pdfjsLib.getDocument({ url: 'dryae://pdf/_get?u=' + encodeURIComponent(f.url), isEvalSupported: false }).promise; } catch { continue; }
          const pages = await ocrDoc(pdf, Array.from({ length: pdf.numPages }, (_, i) => i + 1), o, t, `${f.name} (${done + 1}/${files.length})`);
          try { await pdf.destroy(); } catch {}
          if (pages.some(p => p.groups.length)) { const r = await ask('searchable', { pages, src: f.url, silent: true }); if (r?.file) { done++; lines += r.lines; } }
        }
        t.remove(); return toast(TF('{0} PDF rendu(s) cherchable(s) dans le dossier ({1} ligne(s) de texte)', done, lines), 7000);
      }
      const list = v.which === 'all' ? Array.from({ length: N }, (_, i) => i + 1) : v.which === 'cur' ? [P] : (() => { const out = []; for (const part of String(v.range).split(/[,;]/)) { const m = part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/); if (m) for (let i = +m[1]; i <= Math.min(N, +(m[2] || m[1])); i++) out.push(i); } return [...new Set(out)]; })();
      const pages = await ocrDoc(APP().pdfDocument, list, o, t, T('Lecture du texte'));
      t.remove(); if (!pages.length) return toast(T('Toutes ces pages ont déjà du texte : rien à faire'), 5000);
      if (v.verify && !(await verifyDlg(pages))) return;
      const r = await runV('searchable', { pages }, 'Texte cherchable');
      if (r?.file) toast(TF('PDF enregistré : {0} ligne(s) de texte ajoutée(s)', r.lines));
    } catch (e) { t.remove(); fail(e); }
  }

  // outils sans raccourci (menu et palette)
  const MORE = [
    ['images', 'Enregistrer en images', () => exportImages()],
    ['fromImages', 'Créer un PDF avec des images', () => ask('fromImages').catch(fail)],
    ['compress', 'Réduire la taille', () => compress()],
    ['protect', 'Protéger par un mot de passe', () => protect()],
    ['organize', 'Organiser les pages (insérer, extraire, diviser)', () => organize()],
    ['merge', 'Fusionner avec d\'autres PDF', () => merge()],
    ['redact', 'Effacer définitivement (caviarder)', () => redact()],
    ['clean', 'Nettoyer le document', () => cleanDoc()],
    ['props', 'Propriétés du document', () => propsDlg()],
    ['rights', 'Droits du PDF', () => rightsDlg()],
    ['stamp', 'En-tête, pied de page, filigrane, numéros', () => stampDlg()],
    ['export', 'Exporter le texte (Word ou texte)', () => exportText()],
    ['compare', 'Comparer avec une autre version', () => compare()],
    ['measureD', 'Mesurer une distance', () => measureStart('dist')],
    ['measureA', 'Mesurer une surface', () => measureStart('area')],
    ['cExport', 'Exporter les commentaires', () => commentsExport()],
    ['cImport', 'Importer des commentaires', () => commentsImport()],
    ['a11y', 'Vérifier l\'accessibilité', () => a11y()],
    ['history', 'Historique (annuler, versions)', () => historyDlg()],
    ['keys', 'Raccourcis clavier…', () => keysDlg()],
    ['palette', 'Chercher un outil (Ctrl+K)', () => palette()],
  ];

  // ---------- raccourcis ----------
  const ACTIONS = [
    ['read', 'Mode lecture', 'Alt+R', () => readMode()],
    ['say', 'Lire à voix haute', 'Alt+V', () => (say ? speakStop() : speakStart(curPage()))],
    ['translate', 'Traduire la page', 'Alt+T', () => ask('scan').catch(fail)],
    ['zone', 'Copier une zone', 'Alt+Z', () => zoneAct()],
    ['colors', 'Couleurs suivantes', 'Alt+C', () => setColors(COL_ORDER[(COL_ORDER.indexOf(S.colors || 'normal') + 1) % COL_ORDER.length])],
    ['invert', 'Inverser les couleurs', 'Alt+I', () => setInvert(!S.invert)],
    ['trim', 'Couper les marges blanches', 'Alt+M', () => trim()],
    ['edit', 'Modifier un texte', 'Alt+X', () => editText()],
    ['redact', 'Effacer définitivement (caviarder)', '', () => redact()],
    ['compare', 'Comparer avec une autre version', '', () => compare()],
    ['history', 'Historique (annuler, versions)', 'Alt+H', () => historyDlg()],
    ['ocr', 'Rendre le texte cherchable', '', () => ocrAll()],
    ['comic', 'Lire comme une BD', '', () => ask('asComic', curPage()).catch(fail)],
  ];
  const keyOf = e => { if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return ''; const k = e.key.length === 1 ? e.key.toUpperCase() : e.key; return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Maj', k].filter(Boolean).join('+'); };
  const keyFor = id => (S.keys && id in S.keys ? S.keys[id] : (ACTIONS.find(a => a[0] === id) || [])[2]) || '';
  // raccourcis déjà pris par DrYAE (même règle que le programme : ils n'arriveraient jamais au lecteur)
  let TAKEN = [];
  function takenBy(k) {
    const p = k.toLowerCase().split('+'), key = p[p.length - 1], c = p.includes('ctrl'), sh = p.includes('maj'), al = p.includes('alt');
    const plain = ['t', 'n', 'w', 'p', 'l', 'e', 'f', 'g', 'j', 'h', 'd', 'r', 's', 'u', 'm', 'tab', 'pageup', 'pagedown', 'f4', 'f5', '+', '=', '-', '0', '/'];
    const withShift = ['t', 'n', 'p', 'o', 'a', 'x', 'y', 'i', 'q', 'r', 'g', 'b', 'd', 'e', 's', 'l', 'u', 'delete', 'tab', 'pageup', 'pagedown'];
    if (/^f(1|3|5|6|8|9|11|12)$/.test(key)) return true;
    if (al && !c && ['arrowleft', 'arrowright', 'home', 'd', 'f', 'e'].includes(key)) return true;
    if (al && sh && !c && key === 'i') return true;
    if (c && !al && (sh ? withShift.includes(key) : (plain.includes(key) || /^[1-9]$/.test(key)))) return true;
    if (c && !sh && !al && key === 'k') return true; // palette des outils
    const combo = [c && 'ctrl', al && 'alt', sh && 'maj', key].filter(Boolean).join('+');
    return TAKEN.some(x => String(x).toLowerCase().replace(/\s/g, '').replace('shift', 'maj') === combo);
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'K') && !e.target.closest?.('.dy-dlg')) { e.preventDefault(); e.stopPropagation(); palette(); return; }
    if (e.target.closest?.('input, textarea, select, [contenteditable], .dy-dlg')) return;
    const k = keyOf(e); if (!k || !/^(Ctrl|Alt)/.test(k)) return;
    const a = ACTIONS.find(x => keyFor(x[0]) === k); if (!a) return;
    e.preventDefault(); e.stopPropagation(); closeMenu(); a[3]();
  }, true);
  async function keysDlg() {
    const rows = ACTIONS.map(a => `<tr><td>${esc(T(a[1]))}</td><td><input type="text" readonly data-id="${a[0]}" value="${esc(keyFor(a[0]))}" placeholder="—"></td></tr>`).join('');
    const box = h(`<div><p class="note">${esc(T('Cliquez dans une case puis appuyez sur la combinaison voulue (avec Ctrl ou Alt). Retour arrière : aucun raccourci.'))}</p><p class="dy-warn"></p><table class="keys">${rows}</table></div>`);
    const warn = box.querySelector('.dy-warn');
    box.addEventListener('keydown', e => {
      const i = e.target.closest('input[data-id]'); if (!i) return;
      if (e.key === 'Tab' || e.key === 'Escape' || e.key === 'Enter') return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Backspace' || e.key === 'Delete') { i.value = ''; return; }
      const k = keyOf(e); if (!k || !/^(Ctrl|Alt)/.test(k)) return;
      // 1.7.4 : combinaison déjà utilisée par DrYAE (ex. Ctrl+Maj+L = Lumières tamisées) ou par un autre outil du lecteur : refusée
      const other = [...box.querySelectorAll('input[data-id]')].find(x => x !== i && x.value === k);
      if (takenBy(k)) { warn.textContent = TF('{0} est déjà utilisé par DrYAE. Choisissez une autre combinaison (par exemple avec Alt).', k); return; }
      if (other) { warn.textContent = TF('{0} est déjà utilisé par « {1} ».', k, other.closest('tr').firstChild.textContent); return; }
      warn.textContent = ''; i.value = k;
    });
    const r = await dialog(T('Raccourcis du lecteur PDF'), box, [['reset', T('Remettre par défaut')], [null, T('Annuler')], ['ok', T('Enregistrer'), true]]);
    if (r.v === 'reset') { delete S.keys; saveS(); }
    else if (r.v === 'ok') { S.keys = {}; box.querySelectorAll('input[data-id]').forEach(i => { S.keys[i.dataset.id] = i.value; }); saveS(); }
    buildMenu();
  }

  // ---------- menu « DrYAE » dans la barre du lecteur ----------
  let menu = null;
  const closeMenu = () => { if (menu) menu.hidden = true; };
  function buildMenu() {
    const it = (id, label, extra = '') => `<button type="button" class="it" data-a="${id}"><span>${esc(T(label))}${extra}</span><kbd>${esc(id === 'palette' ? 'Ctrl+K' : keyFor(id))}</kbd></button>`;
    const cur = S.colors || 'normal';
    const lay = layoutNow();
    const html = `<div class="dy-menu" hidden role="menu">
      <h4>${esc(T('Affichage'))}</h4>
      <div class="row">${[['normal', 'Normal'], ['dark', 'Sombre'], ['sepia', 'Sépia'], ['theme', 'Thème']].map(([k, l]) => `<button type="button" data-c="${k}" class="${cur === k ? 'on' : ''}"><span class="sw dy-sw-${k}"></span>${esc(T(l))}</button>`).join('')}</div>
      <label class="ck"><input type="checkbox" data-k="invert" ${S.invert ? 'checked' : ''}> ${esc(T('Inverser les couleurs (négatif)'))}</label>
      <div class="row" title="${esc(T('Mise en page (retenue pour ce PDF et pour les prochains)'))}">${[['cont', 'Continu'], ['page', 'Une page'], ['two', 'Deux pages'], ['book', 'Livre']].map(([k, l]) => `<button type="button" data-l="${k}" class="${lay === k ? 'on' : ''}">${esc(T(l))}</button>`).join('')}</div>
      ${it('trim', S.trim ? 'Remettre les marges blanches' : 'Couper les marges blanches')}${it('read', 'Mode lecture')}${it('say', 'Lire à voix haute')}
      <h4>${esc(T('Traduire, lire, comparer'))}</h4>
      ${it('translate', 'Traduire la page')}${it('ocr', 'Rendre le texte cherchable')}${it('zone', 'Copier une zone')}${it('compare', 'Comparer avec une autre version')}${it('measureD', 'Mesurer une distance')}${it('measureA', 'Mesurer une surface')}
      <h4>${esc(T('Modifier et enregistrer'))}</h4>
      ${it('edit', 'Modifier un texte')}${it('redact', 'Effacer définitivement (caviarder)')}${it('organize', 'Organiser les pages (insérer, extraire, diviser)')}${it('merge', 'Fusionner avec d\'autres PDF')}${it('stamp', 'En-tête, pied de page, filigrane, numéros')}
      ${it('images', 'Enregistrer en images')}${it('fromImages', 'Créer un PDF avec des images')}${it('export', 'Exporter le texte (Word ou texte)')}${it('compress', 'Réduire la taille')}${it('protect', 'Protéger par un mot de passe')}
      <h4>${esc(T('Document'))}</h4>
      ${it('props', 'Propriétés du document')}${it('rights', 'Droits du PDF')}${it('clean', 'Nettoyer le document')}${it('cExport', 'Exporter les commentaires')}${it('cImport', 'Importer des commentaires')}${it('a11y', 'Vérifier l\'accessibilité')}
      <h4>${esc(T('Lecteur'))}</h4>
      ${it('history', 'Historique (annuler, versions)')}${it('comic', 'Lire comme une BD')}${it('keys', 'Raccourcis clavier…')}${it('palette', 'Chercher un outil (Ctrl+K)')}
    </div>`;
    const fresh = h(html);
    if (menu) { fresh.hidden = menu.hidden; menu.replaceWith(fresh); } else document.body.append(fresh);
    menu = fresh;
    menu.onclick = e => {
      const c = e.target.closest('[data-c]')?.dataset.c; if (c) { closeMenu(); return setColors(c); }
      const l = e.target.closest('[data-l]')?.dataset.l; if (l) { closeMenu(); return setLayout(l, true); }
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      closeMenu();
      const act = ACTIONS.find(x => x[0] === a) || MORE.find(x => x[0] === a);
      if (act) return (act.length === 4 ? act[3] : act[2])();
    };
    menu.onchange = e => { if (e.target.dataset.k === 'invert') setInvert(e.target.checked); };
  }
  function addButton() {
    const right = document.getElementById('toolbarViewerRight'); if (!right || document.getElementById('dryaeBtn')) return;
    const b = h(`<button id="dryaeBtn" class="toolbarButton" type="button" title="${esc(T('Outils DrYAE'))}" aria-haspopup="menu">${esc(T('Outils'))} ▾</button>`);
    right.prepend(b);
    b.onclick = e => { e.stopPropagation(); if (!menu) buildMenu(); menu.hidden = !menu.hidden; if (!menu.hidden) { const r = b.getBoundingClientRect(); menu.style.top = (r.bottom + 4) + 'px'; menu.style.right = Math.max(8, innerWidth - r.right) + 'px'; menu.querySelector('button')?.focus(); } };
    addEventListener('mousedown', e => { if (menu && !menu.hidden && !menu.contains(e.target) && e.target !== b) closeMenu(); }, true);
    addEventListener('keydown', e => { if (e.key === 'Escape' && menu && !menu.hidden) closeMenu(); });
  }

  // ---------- démarrage ----------
  async function start() {
    const A = APP(); if (!A) return;
    await A.initializedPromise;
    try { const r = await ask('strings'); STR = r || {}; } catch {}
    try { TAKEN = (await ask('taken')) || []; } catch {}
    document.body.classList.toggle('dy-invert', !!S.invert);
    addButton();
    let posT = 0, lastPos = 0;
    A.eventBus.on('documentloaded', async () => {
      try {
        const back = +sessionStorage.getItem('dryae.pdf.back') || 0; sessionStorage.removeItem('dryae.pdf.back');
        if (back) setTimeout(() => { A.page = back; }, 300);
        let title = ''; try { const m = await A.pdfDocument.getMetadata(); title = m?.info?.Title || ''; } catch {}
        watchStorage(A);
        ask('opened', { title: title || A._title || document.title, pages: A.pagesCount, page: back || A.page }).catch(() => {});
      } catch {}
    });
    A.eventBus.on('pagesinit', () => {
      thumbSize();
      const k = S.docLayout?.[fp()] || S.layout; if (k && LAYOUTS[k]) try { A.pdfViewer.scrollMode = LAYOUTS[k][0]; A.pdfViewer.spreadMode = LAYOUTS[k][1]; } catch {}
      setTimeout(autosaveOffer, 1200);
    });
    A.eventBus.on('outlineloaded', () => setTimeout(outlineSearch, 30));
    A.eventBus.on('pagerendered', ({ pageNumber }) => drawLayers(pageNumber));
    A.eventBus.on('scrollmodechanged', () => { if (fp()) { (S.docLayout = S.docLayout || {})[fp()] = layoutNow(); saveS(); } });
    A.eventBus.on('spreadmodechanged', () => { if (fp()) { (S.docLayout = S.docLayout || {})[fp()] = layoutNow(); saveS(); } });
    setInterval(autosaveTick, 15000);
    A.eventBus.on('pagechanging', ({ pageNumber }) => {
      if (pageNumber === lastPos) return; lastPos = pageNumber;
      clearTimeout(posT); posT = setTimeout(() => ask('pos', pageNumber).catch(() => {}), 1500);
      if (S.trim) setTimeout(trimScroll, 80);
    });
    window.dryaePdf = { readMode, speakStart, speakStop, trim, setInvert, keyFor, zoneText, pageLines, paragraphs, takenBy, diff, palette, setLayout, layoutNow, ocrDoc, cleanCanvas, skewOf, paraBlocks, MEAS, measureFmt, autosaveTick, historyDlg, setLayer, redactRun, compare, docWords, LAYERS };  // pour les tests
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0)); else setTimeout(start, 0);
})();
