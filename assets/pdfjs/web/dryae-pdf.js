// DrYAE : réglages et outils du lecteur PDF (pdf.js, Mozilla, Apache-2.0).
// Tout se passe sur l'ordinateur. Les actions qui enregistrent un fichier passent par DrYAE (pont du lecteur PDF, demandes limitées).
(() => {
  const ST_KEY = 'dryae.pdf';
  const load = () => { try { return JSON.parse(localStorage.getItem(ST_KEY) || '{}') || {}; } catch { return {}; } };
  const S = load();
  const saveS = () => { try { localStorage.setItem(ST_KEY, JSON.stringify(S)); } catch {} };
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
  function setColors(c) {
    if ((S.colors || 'normal') === c) return;
    S.colors = c; saveS();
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

  // ---------- rendre le texte cherchable (lecture du texte des pages scannées) ----------
  async function ocrAll() {
    const N = nPages();
    const v = await form(T('Rendre le texte cherchable'), `<p>${esc(T('DrYAE lit le texte des pages scannées (sur cet ordinateur) et l\'ajoute, invisible, sous les pages : vous pourrez chercher (Ctrl+F), sélectionner et copier. Les pages ne changent pas à l\'œil. Un nouveau PDF est enregistré.'))}</p>
      <select name="which"><option value="all">${esc(TF('Toutes les pages ({0})', N))}</option><option value="cur">${esc(TF('Page {0}', curPage()))}</option></select>`, T('Commencer'));
    if (!v) return;
    const list = v.which === 'all' ? Array.from({ length: N }, (_, i) => i + 1) : [curPage()];
    const t = toast(T('Lecture du texte…'), 3600000); const pages = []; let stop = false;
    t.onclick = () => { stop = true; t.textContent = T('Arrêt…'); };
    try {
      for (const n of list) {
        if (stop) break;
        t.textContent = TF('Lecture du texte… page {0}/{1} (cliquez pour arrêter)', pages.length + 1, list.length);
        const c = await renderPage(n, 2.5); const r = await ask('ocr', await pngOf(c));
        pages.push({ n, w: r.w, h: r.h, groups: r.groups || [] });
      }
      t.remove(); if (stop && !pages.length) return;
      const r = await ask('searchable', { pages });
      if (r?.file) toast(TF('PDF enregistré : {0} ligne(s) de texte ajoutée(s)', r.lines));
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
    try { await ask('edit', { edits: [{ ...z, text: v.text, bg, color: col }] }); } catch (e) { fail(e); }
  }

  // ---------- réduire, protéger ----------
  const mb = n => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' Mo';
  async function compress() {
    const v = await form(T('Réduire la taille du PDF'), `<p>${esc(T('Les photos du PDF sont réenregistrées plus légères. Le texte ne change pas. Un nouveau PDF est enregistré.'))}</p><select name="level"><option value="normal">${esc(T('Normal (bonne qualité)'))}</option><option value="strong">${esc(T('Fort (fichier plus petit)'))}</option></select>`, T('Réduire'));
    if (!v) return; const t = toast(T('Réduction…'), 600000);
    try { const r = await ask('compress', { level: v.level }); t.remove(); if (r?.nothing) return toast(T('Aucune photo à alléger dans ce PDF : il est déjà léger'), 5000); if (r?.file) toast(TF('{0} → {1} ({2} image(s) allégée(s))', mb(r.before), mb(r.after), r.images), 6000); } catch (e) { t.remove(); fail(e); }
  }
  async function protect() {
    const v = await form(T('Protéger par un mot de passe'), `<p>${esc(T('Il faudra ce mot de passe pour ouvrir le nouveau PDF (chiffrement AES-256). Notez-le bien : DrYAE ne pourra pas le retrouver.'))}</p>
      <p><input type="password" name="pw" placeholder="${esc(T('Mot de passe (4 caractères ou plus)'))}"></p><p><input type="password" name="pw2" placeholder="${esc(T('Encore une fois'))}"></p>`, T('Protéger'));
    if (!v) return; if (v.pw !== v.pw2) return toast(T('Les deux mots de passe sont différents')); if ((v.pw || '').length < 4) return toast(T('Mot de passe trop court'));
    try { const r = await ask('protect', { password: v.pw }); if (r?.file) toast(T('PDF protégé enregistré')); } catch (e) { fail(e); }
  }

  // ---------- raccourcis ----------
  const ACTIONS = [
    ['read', 'Mode lecture', 'Alt+R', () => readMode()],
    ['say', 'Lire à voix haute', 'Alt+V', () => (say ? speakStop() : speakStart(curPage()))],
    ['translate', 'Traduire la page', 'Alt+T', () => ask('scan').catch(fail)],
    ['zone', 'Copier une zone', 'Alt+Z', () => zoneAct()],
    ['colors', 'Couleurs suivantes', 'Alt+C', () => setColors(COL_ORDER[(COL_ORDER.indexOf(S.colors || 'normal') + 1) % COL_ORDER.length])],
    ['invert', 'Inverser les couleurs', 'Alt+I', () => setInvert(!S.invert)],
    ['trim', 'Couper les marges blanches', 'Alt+M', () => trim()],
    ['edit', 'Modifier un texte', 'Alt+E', () => editText()],
    ['ocr', 'Rendre le texte cherchable', '', () => ocrAll()],
    ['comic', 'Lire comme une BD', '', () => ask('asComic', curPage()).catch(fail)],
  ];
  const keyOf = e => { if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return ''; const k = e.key.length === 1 ? e.key.toUpperCase() : e.key; return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Maj', k].filter(Boolean).join('+'); };
  const keyFor = id => (S.keys && id in S.keys ? S.keys[id] : (ACTIONS.find(a => a[0] === id) || [])[2]) || '';
  addEventListener('keydown', e => {
    if (e.target.closest?.('input, textarea, select, [contenteditable], .dy-dlg')) return;
    const k = keyOf(e); if (!k || !/^(Ctrl|Alt)/.test(k)) return;
    const a = ACTIONS.find(x => keyFor(x[0]) === k); if (!a) return;
    e.preventDefault(); e.stopPropagation(); closeMenu(); a[3]();
  }, true);
  async function keysDlg() {
    const rows = ACTIONS.map(a => `<tr><td>${esc(T(a[1]))}</td><td><input type="text" readonly data-id="${a[0]}" value="${esc(keyFor(a[0]))}" placeholder="—"></td></tr>`).join('');
    const box = h(`<div><p class="note">${esc(T('Cliquez dans une case puis appuyez sur la combinaison voulue (avec Ctrl ou Alt). Retour arrière : aucun raccourci.'))}</p><table class="keys">${rows}</table></div>`);
    box.addEventListener('keydown', e => {
      const i = e.target.closest('input[data-id]'); if (!i) return;
      if (e.key === 'Tab' || e.key === 'Escape' || e.key === 'Enter') return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Backspace' || e.key === 'Delete') { i.value = ''; return; }
      const k = keyOf(e); if (k && /^(Ctrl|Alt)/.test(k)) i.value = k;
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
    const it = (id, label, extra = '') => `<button type="button" class="it" data-a="${id}"><span>${esc(T(label))}${extra}</span><kbd>${esc(keyFor(id))}</kbd></button>`;
    const cur = S.colors || 'normal';
    const html = `<div class="dy-menu" hidden role="menu">
      <h4>${esc(T('Affichage'))}</h4>
      <div class="row">${[['normal', 'Normal'], ['dark', 'Sombre'], ['sepia', 'Sépia'], ['theme', 'Thème']].map(([k, l]) => `<button type="button" data-c="${k}" class="${cur === k ? 'on' : ''}"><span class="sw dy-sw-${k}"></span>${esc(T(l))}</button>`).join('')}</div>
      <label class="ck"><input type="checkbox" data-k="invert" ${S.invert ? 'checked' : ''}> ${esc(T('Inverser les couleurs (négatif)'))}</label>
      ${it('trim', S.trim ? 'Remettre les marges blanches' : 'Couper les marges blanches')}${it('read', 'Mode lecture')}${it('say', 'Lire à voix haute')}
      <h4>${esc(T('Traduire et lire le texte'))}</h4>
      ${it('translate', 'Traduire la page')}${it('ocr', 'Rendre le texte cherchable')}${it('zone', 'Copier une zone')}
      <h4>${esc(T('Modifier et enregistrer'))}</h4>
      ${it('edit', 'Modifier un texte')}${it('images', 'Enregistrer en images')}${it('fromImages', 'Créer un PDF avec des images')}${it('compress', 'Réduire la taille')}${it('protect', 'Protéger par un mot de passe')}
      <h4>${esc(T('Lecteur'))}</h4>
      ${it('comic', 'Lire comme une BD')}${it('keys', 'Raccourcis clavier…')}
    </div>`;
    const fresh = h(html);
    if (menu) { fresh.hidden = menu.hidden; menu.replaceWith(fresh); } else document.body.append(fresh);
    menu = fresh;
    menu.onclick = e => {
      const c = e.target.closest('[data-c]')?.dataset.c; if (c) { closeMenu(); return setColors(c); }
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      closeMenu();
      const act = ACTIONS.find(x => x[0] === a);
      if (act) return act[3]();
      if (a === 'keys') return keysDlg();
      if (a === 'images') return exportImages();
      if (a === 'fromImages') return ask('fromImages').catch(fail);
      if (a === 'compress') return compress();
      if (a === 'protect') return protect();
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
    document.body.classList.toggle('dy-invert', !!S.invert);
    addButton();
    let posT = 0, lastPos = 0;
    A.eventBus.on('documentloaded', async () => {
      try {
        const back = +sessionStorage.getItem('dryae.pdf.back') || 0; sessionStorage.removeItem('dryae.pdf.back');
        if (back) setTimeout(() => { A.page = back; }, 300);
        let title = ''; try { const m = await A.pdfDocument.getMetadata(); title = m?.info?.Title || ''; } catch {}
        ask('opened', { title: title || A._title || document.title, pages: A.pagesCount, page: back || A.page }).catch(() => {});
      } catch {}
    });
    A.eventBus.on('pagechanging', ({ pageNumber }) => {
      if (pageNumber === lastPos) return; lastPos = pageNumber;
      clearTimeout(posT); posT = setTimeout(() => ask('pos', pageNumber).catch(() => {}), 1500);
      if (S.trim) setTimeout(trimScroll, 80);
    });
    window.dryaePdf = { readMode, speakStart, speakStop, trim, setInvert, keyFor, zoneText, pageLines, paragraphs }; // pour les tests
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0)); else setTimeout(start, 0);
})();
