// Script chargé dans chaque page du navigateur DrYAE (toutes les frames).
// 1) Boutons latéraux de la souris (précédent / suivant).
// 2) Pages internes dryae:// : pont vers DrYAE (uniquement pour elles).
// 3) Bouton « Télécharger cette vidéo » et bouton « Image dans l'image » sur les lecteurs vidéo.
// 4) Mots de passe, adresses et cartes (saisie automatique).
// 5) Extensions intégrées : éléments masqués, traducteur, traducteur de scans, lumières tamisées.
// Rien n'est ajouté à une page tant qu'on n'en a pas besoin : les vérifications anti-robot voient un Chromium normal.
const { ipcRenderer, webFrame, contextBridge } = require('electron');
let CFG = {}; try { CFG = ipcRenderer.sendSync('page:init') || {}; } catch {}
const PT = CFG.pt || {};
const pt = s => PT[s] || s;
const ptf = (s, ...a) => pt(s).replace(/\{(\d+)\}/g, (_m, n) => a[+n] ?? '');
const TOP = window.top === window;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toHost = (ch, v) => { try { ipcRenderer.sendToHost(ch, v); } catch {} };

// ---------- 1. souris : boutons latéraux précédent / suivant ----------
try {
  // clic dans la page : le navigateur ferme ses fenêtres (extensions, menus)
  addEventListener('mousedown', () => toHost('dryae-pagedown'), true);
  addEventListener('mouseup', e => { if (e.button === 3 || e.button === 4) { e.preventDefault(); toHost('dryae-nav', e.button === 3 ? -1 : 1); } }, true);
} catch {}

// ---------- 1b. 1.7.2 : Contrôle multimédia : DrYAE retient les boutons « morceau suivant / précédent » que la page
// déclare pour les touches multimédia (comme le fait Chrome pour sa commande multimédia), pour les proposer dans la barre
if (CFG.pip && !CFG.internal) try {
  webFrame.executeJavaScript(`(() => { try { const P = window.MediaSession && MediaSession.prototype; if (!P) return; const o = P.setActionHandler, H = {};
    Object.defineProperty(window, Symbol.for('dryae.ms'), { value: H });
    const f = { setActionHandler(a, h) { try { H[a] = typeof h === 'function' ? h : null; } catch {} return o.call(this, a, h); } }.setActionHandler;
    Object.defineProperty(f, 'toString', { value: () => o.toString() }); Object.defineProperty(P, 'setActionHandler', { value: f, writable: true, configurable: true });
  } catch {} })()`).catch(() => {});
} catch {}

// ---------- 2. pages internes ----------
if (CFG.internal) {
  if (TOP && location.protocol === 'dryae:' && location.hostname !== 'pdf') {
    const listeners = new Map();
    ipcRenderer.on('dp-ev', (_e, name, data) => (listeners.get(name) || []).forEach(fn => { try { fn(data); } catch {} }));
    contextBridge.exposeInMainWorld('DRYAE_LANG', CFG.lang || 'fr');
    contextBridge.exposeInMainWorld('dryae', {
      call: (name, ...args) => ipcRenderer.invoke('dp', name, ...args),
      on: (name, fn) => { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); },
    });
  }
} else {
  pageFeatures();
}

function pageFeatures() {
  // conteneur commun (shadow DOM fermé : invisible pour la page)
  let uiHost = null, uiRoot = null;
  // Pages protégées par « Trusted Types » : le HTML de DrYAE passe par une règle à lui,
  // ou, si la page l'interdit, est construit dans un document à part puis copié.
  let ttPolicy = null;
  try { if (window.trustedTypes) ttPolicy = trustedTypes.createPolicy('dryae-ui', { createHTML: x => x }); } catch {}
  const scratch = document.implementation.createHTMLDocument('');
  const setHTML = (node, html) => {
    try { node.innerHTML = ttPolicy ? ttPolicy.createHTML(html) : html; return; } catch {}
    const box = scratch.createElement('div'); box.innerHTML = html;
    node.textContent = '';
    for (const c of [...box.childNodes]) node.appendChild(document.importNode(c, true));
  };
  const UI_CSS = `:host{all:initial}
    *{box-sizing:border-box;font-family:"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif}
    .scanbar .btn{background:rgba(255,255,255,.07)!important;border-color:rgba(255,255,255,.12)!important;padding:3px 8px!important;font-size:11.5px!important}.scanbar:hover .btn{background:rgba(255,255,255,.12)!important}.card input,.card textarea{cursor:text}.card button,.card a{cursor:pointer}.card{position:fixed;pointer-events:auto;background:#151922;color:#e9ebf1;border:1px solid #2c3242;border-radius:12px;box-shadow:0 14px 40px #0009;font-size:13.5px;line-height:1.45}
    .btn{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:8px;background:#232938;color:#e9ebf1;font-size:12.5px;font-weight:600}
    .btn:hover{background:#2e3546}.btn.pri{background:var(--a,#8b5cf6);color:#fff}
    svg{width:16px;height:16px;flex:none}`;
  const ui = () => {
    if (!uiHost) {
      uiHost = document.createElement('dryae-ui');
      uiHost.style.cssText = 'all:initial;position:fixed;inset:0 auto auto 0;width:0;height:0;z-index:2147483647;pointer-events:none';
      uiRoot = uiHost.attachShadow({ mode: 'closed' });
      setHTML(uiRoot, `<style>${UI_CSS}</style>`);
    }
    // jamais dans « document » lui-même : avant que la page existe, l'élément deviendrait la page entière (page blanche)
    if (!uiHost.isConnected) { if (document.documentElement) document.documentElement.appendChild(uiHost); else document.addEventListener('readystatechange', () => { if (!uiHost.isConnected && document.documentElement) document.documentElement.appendChild(uiHost); }, { once: true }); }
    return uiRoot;
  };
  // 1.7.0 : une fenêtre de DrYAE dans la page (corriger la bulle, lexique, note…) reste toujours entière à l'écran,
  // même en bas de la page : elle remonte (ou se décale) et défile à l'intérieur si elle est plus haute que l'écran
  const fitCard = n => {
    if (!n.isConnected || !n.classList || !n.classList.contains('card')) return;
    const cs = n.style; const M = 8;
    cs.maxHeight = `calc(100vh - ${2 * M}px)`; cs.overflowY = 'auto'; cs.maxWidth = `calc(100vw - ${2 * M}px)`;
    const r = n.getBoundingClientRect();
    if (r.bottom > innerHeight - M) { if (cs.bottom && cs.bottom !== 'auto') cs.bottom = M + 'px'; else cs.top = Math.max(M, innerHeight - r.height - M) + 'px'; }
    if (r.top < M && !(cs.bottom && cs.bottom !== 'auto')) cs.top = M + 'px';
    if (!/translate/.test(cs.transform || '')) {
      if (r.right > innerWidth - M) cs.left = Math.max(M, innerWidth - r.width - M) + 'px';
      if (r.left < M) cs.left = M + 'px';
    }
  };
  // déplaçable : maintenir le clic sur une partie vide de la fenêtre (pas sur un bouton ni un champ) et glisser
  const dragCard = n => {
    n.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('input,textarea,select,button,a,label,[contenteditable],.nodrag')) return;
      const x0 = e.clientX, y0 = e.clientY; let r = null, dx = 0, dy = 0, on = false;
      // le déplacement ne commence qu'après quelques pixels : un simple clic garde son effet (choisir un compte…)
      const mv = ev => {
        if (!on) {
          if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 6) return;
          on = true; r = n.getBoundingClientRect(); dx = x0 - r.left; dy = y0 - r.top;
          Object.assign(n.style, { left: r.left + 'px', top: r.top + 'px', bottom: 'auto', right: 'auto', transform: 'none' });
          try { getSelection().removeAllRanges(); } catch {}
        }
        ev.preventDefault();
        n.style.left = Math.min(innerWidth - 40, Math.max(-r.width + 60, ev.clientX - dx)) + 'px';
        n.style.top = Math.min(innerHeight - 30, Math.max(0, ev.clientY - dy)) + 'px';
      };
      const up = () => { removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); if (on) fitCard(n); };
      addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true);
    });
    n.style.cursor = 'move';
  };
  const fitWatch = n => { if (!n.classList || !n.classList.contains('card')) return; requestAnimationFrame(() => fitCard(n)); try { new ResizeObserver(() => fitCard(n)).observe(n); } catch {} dragCard(n); };
  addEventListener('resize', () => { try { uiRoot?.querySelectorAll('.card').forEach(fitCard); } catch {} });
  const el = (html, parent) => { const d = document.createElement('div'); setHTML(d, html.trim()); const n = d.firstElementChild; (parent || ui()).appendChild(n); fitWatch(n); return n; };
  const ICO = {
    tr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 5h9M8.5 3v2M6 5c.6 3 2.6 5.6 5 7M11 5c-.8 3.6-3.2 6.8-7 8.5"/><path d="M13 20l4-9 4 9M14.5 17h5"/></svg>',
    pip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/></svg>',
    spk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  };

  // ---------- éléments masqués à la main (bloqueur de publicités) ----------
  let hideKey = null;
  const applyHides = list => {
    try { if (hideKey) webFrame.removeInsertedCSS(hideKey); } catch {}
    hideKey = list && list.length ? webFrame.insertCSS(list.map(s => s + '{display:none!important}').join('\n')) : null;
  };
  if (TOP && (CFG.hides || []).length) applyHides(CFG.hides);

  // ---------- 3a. bouton « Télécharger cette vidéo » (page principale uniquement) ----------
  const pickVideo = (min = 240) => {
    let best = null, area = 0;
    for (const v of document.querySelectorAll('video')) {
      const r = v.getBoundingClientRect();
      const visW = Math.min(r.right, innerWidth) - Math.max(r.left, 0), visH = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      if (r.width < min || r.height < min * 0.56 || visW < 160 || visH < 90) continue;
      if (getComputedStyle(v).visibility === 'hidden') continue;
      const a = visW * visH;
      if (a > area) { area = a; best = v; }
    }
    return best;
  };
  // ---------- 3c. 1.7.4 : « Enregistrer la vidéo pendant sa lecture » (réglage avancé, désactivé par défaut) ----------
  // Pour les lecteurs qui n'exposent aucun fichier (vidéo « blob: »). Le lecteur de la page reçoit des morceaux de
  // vidéo et d'audio ; pendant l'enregistrement, DrYAE en garde une copie et les assemble à la fin. Une vidéo
  // protégée (DRM) n'est jamais enregistrée : ses morceaux sont chiffrés et DrYAE s'arrête tout de suite.
  if (CFG.recorder) {
    const TOKEN = '__dyr' + Math.random().toString(36).slice(2);
    const hook = tk => {
      if (window.__dyRecHook) return; window.__dyRecHook = 1;
      const MS = window.MediaSource || window.ManagedMediaSource; if (!MS || !window.SourceBuffer) return;
      const msOf = new Map(), co = URL.createObjectURL;
      URL.createObjectURL = function (o) { const u = co.apply(this, arguments); try { if (o instanceof MS) msOf.set(u, o); } catch {} return u; };
      const add = MS.prototype.addSourceBuffer; let n = 0;
      MS.prototype.addSourceBuffer = function (mime) { const sb = add.apply(this, arguments); try { sb.__dy = { id: ++n, mime: String(mime || ''), ms: this, init: null }; (this.__dySbs || (this.__dySbs = [])).push(sb); if (this.__dyRec) post('init', sb); } catch {} return sb; };
      const send = (sb, u8, init) => { const c = u8.slice(); window.postMessage({ [tk]: 'chunk', sb: sb.__dy.id, mime: sb.__dy.mime, init: !!init, data: c.buffer }, '*', [c.buffer]); };
      const post = (k, sb) => { if (sb.__dy.init) send(sb, sb.__dy.init, true); };
      const app = SourceBuffer.prototype.appendBuffer;
      SourceBuffer.prototype.appendBuffer = function (d) {
        try { const m = this.__dy; if (m) { const u8 = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength); if (!m.init && u8.byteLength < 4e6) m.init = u8.slice(); if (m.ms.__dyRec) send(this, u8); } } catch {}
        return app.apply(this, arguments);
      };
      let cur = null, tick = null;
      const say = o => window.postMessage({ [tk]: 'state', ...o }, '*');
      const stop = why => { if (!cur) return; cur.ms.__dyRec = false; clearInterval(tick); cur.v.removeEventListener('ended', cur.end); try { cur.v.playbackRate = cur.rate; cur.v.muted = cur.muted; } catch {} cur = null; say({ state: why || 'stopped' }); };
      window.addEventListener('message', e => {
        if (e.source !== window || !e.data || e.data[tk] !== 'cmd') return;
        if (e.data.op === 'stop') return stop(e.data.cancel ? 'cancel' : 'stopped');
        const v = document.querySelector('video[data-dryae-rec]'); if (v) v.removeAttribute('data-dryae-rec');
        if (!v) return say({ state: 'novideo' });
        if (v.mediaKeys) return say({ state: 'drm' });
        const ms = msOf.get(v.src || v.currentSrc || '');
        if (!ms || !ms.__dySbs) return say({ state: 'nomse' });
        // 1.7.4 : lecture accélérée (×4 par défaut) et sans le son pendant l'enregistrement : 4 fois moins d'attente.
        // Le son est quand même enregistré (ce sont les morceaux reçus qui sont copiés, pas ce qu'on entend).
        const speed = Math.min(16, Math.max(1, +e.data.speed || 4));
        cur = { v, ms, end: () => stop('ended'), rate: v.playbackRate || 1, muted: v.muted, speed };
        ms.__dyRec = true;
        for (const sb of ms.__dySbs) post('init', sb);
        // on vide ce que le lecteur a déjà en mémoire et on repart du début : il redemande tous les morceaux
        try { for (const sb of ms.__dySbs) if (!sb.updating && sb.buffered.length) sb.remove(0, isFinite(ms.duration) ? ms.duration : 1e9); } catch {}
        setTimeout(() => { try { v.muted = true; v.currentTime = 0; v.playbackRate = speed; v.play().catch(() => {}); } catch {} }, 150);
        v.addEventListener('ended', cur.end);
        tick = setInterval(() => { if (cur) { if (cur.v.mediaKeys) return stop('drm'); try { if (cur.v.playbackRate !== cur.speed) cur.v.playbackRate = cur.speed; if (cur.v.paused && !cur.v.ended && cur.v.readyState > 2) cur.v.play().catch(() => {}); } catch {} say({ state: 'rec', t: cur.v.currentTime || 0, d: isFinite(cur.v.duration) ? cur.v.duration : 0, x: cur.speed }); } }, 1000);
        say({ state: 'rec', t: 0, d: isFinite(v.duration) ? v.duration : 0 });
      });
    };
    try { contextBridge.executeInMainWorld({ func: hook, args: [TOKEN] }); } catch { try { webFrame.executeJavaScript(`(${hook})(${JSON.stringify(TOKEN)})`); } catch {} }
    if (TOP) {
      let recId = null, box = null, startAt = 0;
      const fmtT = x => { x = Math.max(0, Math.round(x || 0)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
      const ui = (txt, done) => {
        if (!box) {
          const h = document.createElement('div'); h.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647';
          const r = h.attachShadow({ mode: 'closed' });
          r.innerHTML = `<style>.b{font:600 13px system-ui,sans-serif;background:#1d1f27;color:#fff;border:1px solid #c62828;border-radius:10px;padding:8px 12px;display:flex;gap:10px;align-items:center;box-shadow:0 6px 24px #0007}.dot{width:10px;height:10px;border-radius:50%;background:#e53935;animation:p 1s infinite}@keyframes p{50%{opacity:.3}}button{font:inherit;border:0;border-radius:7px;padding:5px 10px;cursor:pointer}.s{background:#e53935;color:#fff}.c{background:#3a3d48;color:#ddd}</style><div class="b"><span class="dot"></span><span class="t"></span><button class="s">${esc(pt('Arrêter et enregistrer'))}</button><button class="c">${esc(pt('Annuler'))}</button></div>`;
          r.querySelector('.s').onclick = () => window.postMessage({ [TOKEN]: 'cmd', op: 'stop' }, '*');
          r.querySelector('.c').onclick = () => window.postMessage({ [TOKEN]: 'cmd', op: 'stop', cancel: true }, '*');
          (document.body || document.documentElement).appendChild(h); box = { h, t: r.querySelector('.t'), btns: r.querySelectorAll('button') };
        }
        box.t.textContent = txt; box.btns.forEach(b => { b.style.display = done ? 'none' : ''; });
        if (done) setTimeout(() => { box?.h.remove(); box = null; }, 4000);
      };
      addEventListener('message', e => {
        if (e.source !== window || !e.data || !e.data[TOKEN]) return;
        const m = e.data;
        if (m[TOKEN] === 'chunk' && recId && m.data instanceof ArrayBuffer) ipcRenderer.send('rec:chunk', recId, m.sb, String(m.mime).slice(0, 120), new Uint8Array(m.data), !!m.init);
        else if (m[TOKEN] === 'state') {
          if (m.state === 'rec') return ui(ptf('Enregistrement de la vidéo… {0} / {1}', fmtT(m.t), m.d ? fmtT(m.d) : '?') + (m.x > 1 ? ' (×' + m.x + ')' : '') + ' — ' + pt('laisse-la jouer jusqu\'au bout'));
          const id = recId; recId = null;
          if (m.state === 'drm') { if (id) ipcRenderer.send('rec:end', id, { cancel: true }); return ui(pt('Vidéo protégée (DRM) : elle ne peut pas être enregistrée.'), true); }
          if (m.state === 'novideo' || m.state === 'nomse') { if (id) ipcRenderer.send('rec:end', id, { cancel: true }); return ui(pt('Cette vidéo ne peut pas être enregistrée : recharge la page puis réessaie.'), true); }
          if (!id) return;
          ipcRenderer.send('rec:end', id, { cancel: m.state === 'cancel', title: document.title, page: location.href, secs: (Date.now() - startAt) / 1000 });
          ui(m.state === 'cancel' ? pt('Enregistrement annulé.') : pt('Enregistrement terminé : la vidéo est assemblée dans DrYAE.'), true);
        }
      });
      ipcRenderer.on('dryae-cmd', async (_e, c = {}) => {
        if (c.cmd !== 'rec-start' || recId) return;
        const v = (window.__dyLastVideo && window.__dyLastVideo.isConnected ? window.__dyLastVideo : null) || pickVideo(120);
        if (!v) return ui(pt('Aucune vidéo trouvée sur la page.'), true);
        recId = await ipcRenderer.invoke('rec:begin').catch(() => null);
        if (!recId) return ui(pt('Enregistrement impossible (réglage désactivé).'), true);
        startAt = Date.now();
        v.setAttribute('data-dryae-rec', '1');
        window.postMessage({ [TOKEN]: 'cmd', op: 'start', speed: CFG.recorderSpeed || 4 }, '*');
      });
    }
  }

  // ---------- 3b. 1.7.4 : vidéos annoncées dans la page (même avant la lecture, aussi dans les cadres) ----------
  // <video>/<audio>/<source> (et data-src, data-video-url…), sous-titres <track>, og:video, données JSON-LD
  // « VideoObject », configuration Video.js (data-setup). Rien n'est téléchargé : DrYAE lit juste les adresses.
  if (CFG.capture) {
    const sent = new Set();
    const MEDIA_RE = /\.(mp4|m4v|webm|mov|mkv|m3u8|mpd|mp3|m4a|aac|ogg|oga|opus|wav|flac)(?:$|[?#])/i;
    const abs = raw => { if (!raw || typeof raw !== 'string') return ''; try { const u = new URL(raw.trim(), location.href); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
    const kindOf = (u, audio) => /\.m3u8(?:$|[?#])/i.test(u) ? 'hls' : /\.mpd(?:$|[?#])/i.test(u) ? 'dash' : /\.(vtt|srt|ttml|dfxp)(?:$|[?#])/i.test(u) ? 'subtitle'
      : audio || /\.(mp3|m4a|aac|oga|opus|wav|flac)(?:$|[?#])/i.test(u) ? 'audio' : 'video';
    const emit = (raw, o = {}) => {
      const url = abs(raw); if (!url || sent.has(url) || sent.size > 60) return;
      if (o.needExt && !MEDIA_RE.test(new URL(url).pathname + new URL(url).search)) return;
      const kind = o.kind || kindOf(url, o.audio);
      if (kind === 'subtitle' && !CFG.captureSubtitles) return;
      sent.add(url);
      toHost('dryae-dom-media', { url, kind, page: location.href, title: o.title || document.title || '', how: o.how || 'page' });
    };
    // petites boucles muettes sans commandes (aperçus au survol, animations) : ignorées
    const isPreview = el => el.tagName === 'VIDEO' && el.muted && el.loop && !el.controls || (isFinite(el.duration) && el.duration > 0 && el.duration < 6);
    const DATA = ['src', 'videoSrc', 'videoUrl', 'video', 'stream', 'hls', 'mp4', 'file'];
    const scanRoot = (root, depth = 0) => {
      if (!root || !root.querySelectorAll || depth > 4) return;
      for (const el of root.querySelectorAll('video, audio')) {
        if (isPreview(el)) continue;
        const audio = el.tagName === 'AUDIO';
        const list = [el.currentSrc, el.getAttribute('src'), ...DATA.map(k => el.dataset?.[k])];
        for (const s of el.querySelectorAll('source')) list.push(s.getAttribute('src'), s.dataset?.src);
        for (const c of list) if (c && !/^(blob|data|mediastream):/i.test(c)) emit(c, { audio, how: 'lecteur' });
        for (const tr of el.querySelectorAll('track[src]')) if (!tr.kind || /subtitles|captions/i.test(tr.kind)) emit(tr.getAttribute('src'), { kind: 'subtitle' });
      }
      // configuration Video.js / lecteurs qui mettent leurs sources dans un attribut JSON
      for (const el of root.querySelectorAll('[data-setup],[data-config],[data-player-config]')) {
        const raw = el.getAttribute('data-setup') || el.getAttribute('data-config') || el.getAttribute('data-player-config') || '';
        if (raw.length < 10 || raw.length > 32768) continue;
        for (const m of raw.matchAll(/"(?:src|file|url|hls|dash)"\s*:\s*"([^"]+)"/gi)) emit(m[1].replace(/\\\//g, '/'), { needExt: true, how: 'lecteur' });
      }
      // Shadow DOM ouverts (le parcours complet est limité aux petites pages)
      const all = root.querySelectorAll('*');
      if (all.length < 6000) for (const el of all) if (el.shadowRoot) scanRoot(el.shadowRoot, depth + 1);
    };
    const scanMeta = () => {
      for (const m of document.querySelectorAll('meta[property="og:video"],meta[property="og:video:url"],meta[property="og:video:secure_url"],meta[property="og:audio"],meta[name="twitter:player:stream"]'))
        emit(m.getAttribute('content'), { needExt: true, audio: /audio/.test(m.getAttribute('property') || ''), how: 'infos de la page' });
      for (const sc of document.querySelectorAll('script[type="application/ld+json"]')) {
        const txt = sc.textContent || '';
        if (txt.length > 200000 || !/VideoObject|AudioObject/.test(txt)) continue;
        try {
          const walk = (o, n = 0) => {
            if (!o || typeof o !== 'object' || n > 6) return;
            if (Array.isArray(o)) return o.forEach(x => walk(x, n + 1));
            const t = String(o['@type'] || '');
            if (/VideoObject|AudioObject/.test(t) && typeof o.contentUrl === 'string') emit(o.contentUrl, { needExt: true, audio: /Audio/.test(t), title: o.name, how: 'infos de la page' });
            for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v, n + 1);
          };
          walk(JSON.parse(txt));
        } catch {}
      }
    };
    let timer = null, runs = 0;
    const schedule = () => { if (timer || runs > 40) return; timer = setTimeout(() => { timer = null; runs++; try { scanRoot(document); if (TOP) scanMeta(); } catch {} }, 600); };
    const go = () => {
      schedule();
      try { new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'data-src', 'data-video-url', 'data-setup'] }); } catch {}
      document.addEventListener('play', schedule, true); document.addEventListener('loadedmetadata', schedule, true);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go();
  }

  if (TOP && CFG.capture) {
    let hostEl = null, btn = null, target = null, hiddenFor = '';
    const make = () => {
      hostEl = document.createElement('dryae-video-button');
      hostEl.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;left:0;pointer-events:none';
      const root = hostEl.attachShadow({ mode: 'closed' });
      setHTML(root, `<style>
        .b{pointer-events:auto;display:flex;align-items:center;gap:0;font:600 12.5px "Segoe UI",system-ui,sans-serif;color:#fff;background:rgba(20,16,36,.38);border:1px solid rgba(255,255,255,.22);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border-radius:10px;box-shadow:0 2px 10px #0003;overflow:hidden;opacity:.72;transition:opacity .2s,transform .2s,background .2s;user-select:none;text-shadow:0 1px 2px #0009}
        .b:hover{opacity:1;background:rgba(109,40,217,.88);transform:translateY(-1px)}
        .go{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:pointer}
        .x{padding:8px 9px;cursor:pointer;border-left:1px solid #ffffff33;opacity:.8}.x:hover{opacity:1;background:#0002}
        svg{width:16px;height:16px}
        .b.c .t{display:none}.b.c .go{padding:8px 9px}.b.c:hover .t{display:inline}
      </style><div class="b"><div class="go" title="${esc(pt('Télécharger cette vidéo'))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/></svg><span class="t">${esc(pt('Télécharger cette vidéo'))}</span></div><div class="x" title="${esc(pt('Masquer'))}">✕</div></div>`);
      btn = root.querySelector('.b');
      root.querySelector('.go').addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        const v = target;
        // 1.7.2 : fil d'actualité (Twitter / X, réseaux sociaux) : l'adresse de la publication qui contient la vidéo,
        // pas celle du fil (sinon c'était la page d'accueil qui partait au téléchargement)
        let page = location.href;
        try { const art = v && v.closest('article, [role="article"]'); const a = art && [...art.querySelectorAll('a[href*="/status/"], a[href*="/post/"], a[href*="/reel/"], a[href*="/videos/"]')].find(x => /\/(status|post|reel|videos)\/[\w-]+/.test(x.href)); if (a) page = a.href.replace(/\/(photo|video|analytics)\/\d+$/, ''); } catch {}
        // 1.7.4 : sur un fil de publications (réseaux sociaux), on dit À QUELLE vidéo on pense : le lien de la
        // publication qui la contient (lien autour de sa date) et les numéros présents dans son image d'aperçu.
        // Avant, DrYAE prenait la dernière vidéo chargée, souvent la suivante du fil.
        window.__dyLastVideo = v; // pour « Enregistrer pendant la lecture »
        let post = '', ids = [];
        try {
          const art = v && v.closest('article,[role=article],[data-e2e*=item],[class*=post],[class*=Post]');
          const ln = art && (art.querySelector('a[href] time')?.closest('a') || [...art.querySelectorAll('a[href]')].find(a => /\/\d{8,}(?:[/?#]|$)/.test(a.pathname)));
          if (ln && /^https?:/.test(ln.href) && ln.href !== location.href) post = ln.href;
          ids = [...new Set(((v && v.poster || '') + ' ' + post + ' ' + (v && v.currentSrc || '')).match(/\d{8,}|[0-9a-f]{16,}/gi) || [])].slice(0, 6);
        } catch {}
        toHost('dryae-video', { page, src: v && /^https?:/.test(v.currentSrc || '') ? v.currentSrc : '', title: document.title, duration: v && isFinite(v.duration) ? v.duration : 0, post, ids, playing: !!(v && !v.paused) });
      }, true);
      root.querySelector('.x').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); hiddenFor = location.href; hostEl.style.display = 'none'; }, true);
      (document.documentElement || document).appendChild(hostEl);
    };
    const place = () => {
      if (!document.documentElement) return;
      if (hiddenFor && hiddenFor !== location.href) hiddenFor = '';
      target = document.fullscreenElement ? null : pickVideo();
      if (!target || hiddenFor) { if (hostEl) hostEl.style.display = 'none'; return; }
      if (!hostEl || !hostEl.isConnected) make();
      const r = target.getBoundingClientRect();
      hostEl.style.display = 'block';
      // 1.7.4 : vidéo étroite (Shorts, TikTok, réels…) : petit bouton (juste l'icône) pour ne pas cacher les commandes du site
      btn.classList.toggle('c', r.width < 640 || r.height > r.width);
      const w = btn.offsetWidth || 220, bh = btn.offsetHeight || 34, x = Math.max(4, Math.min(innerWidth - w - 8, r.right - w - 12));
      // 1.7.2 : jamais par-dessus la barre fixe du site (Twitter / X, YouTube…) : sous ce qui recouvre le haut de la vidéo,
      // ou en bas de la vidéo ; caché si la partie visible est trop petite
      let y = Math.max(4, r.top + 12);
      const covered = yy => {
        try {
          let e = document.elementFromPoint(Math.min(innerWidth - 2, x + w / 2), Math.min(innerHeight - 2, Math.max(0, yy + bh / 2)));
          if (!e || e === target || e.contains(target)) return false;
          // 1.7.4 : une commande du site (bouton, lien, curseur) se trouve là : on descend
          if (e.closest && e.closest('button,a[href],[role=button],[role=slider],input,select,[tabindex]:not([tabindex="-1"])')) return true;
          // un bandeau fixe ou collant (barre du haut) qui ne contient pas la vidéo
          for (let n = 0; e && e !== document.body && n < 12; n++, e = e.parentElement) { const ps = getComputedStyle(e).position; if ((ps === 'fixed' || ps === 'sticky') && !e.contains(target)) return true; }
        } catch {}
        return false;
      };
      hostEl.style.visibility = 'hidden';
      for (let n = 0; n < 8 && covered(y); n++) y += 24;
      hostEl.style.visibility = '';
      if (y + bh > Math.min(innerHeight, r.bottom) - 8) { hostEl.style.display = 'none'; return; }
      hostEl.style.transform = `translate(${x}px, ${y}px)`;
    };
    let raf = 0;
    const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(); }); };
    addEventListener('scroll', schedule, true);
    addEventListener('resize', schedule);
    document.addEventListener('fullscreenchange', schedule);
    setInterval(place, 1200);
  }

  // ---------- 3b. bouton « Image dans l'image » (au survol d'une vidéo) ----------
  if (CFG.pip && document.pictureInPictureEnabled !== false) {
    let pipEl = null, pipFor = null, hideT = 0, side = CFG.pip.side || 'left', off = false;
    const make = () => {
      pipEl = el(`<div class="card" style="display:none;padding:0;border-radius:99px;background:#151922e6;--a:#8b5cf6"><style>.p{all:unset;cursor:pointer;display:flex;align-items:center;gap:6px;padding:6px 11px 6px 9px;color:#fff;font:600 12px "Segoe UI",sans-serif}.p:hover{color:#c4b5fd}.m{all:unset;cursor:pointer;padding:6px 8px 6px 2px;color:#aab;font-size:13px}.m:hover{color:#fff}.menu{position:absolute;top:34px;left:0;min-width:240px;padding:4px;display:none}.menu button{all:unset;display:block;width:100%;box-sizing:border-box;padding:7px 10px;border-radius:7px;cursor:pointer;font-size:12.5px}.menu button:hover{background:#262c3b}</style>
        <div style="display:flex;align-items:center"><button class="p">${ICO.pip}<span>${esc(pt("Image dans l'image"))}</span></button><button class="m" title="…">⋮</button></div>
        <div class="card menu"><button data-a="hide">${esc(pt('Masquer le bouton sur ce site'))}</button><button data-a="side">${esc(pt(side === 'left' ? 'Placer le bouton à droite' : 'Placer le bouton à gauche'))}</button></div></div>`);
      const menu = pipEl.querySelector('.menu');
      pipEl.querySelector('.p').addEventListener('click', async e => {
        e.preventDefault(); e.stopPropagation();
        const v = pipFor; if (!v) return;
        try { if (document.pictureInPictureElement === v) await document.exitPictureInPicture(); else { if (v.disablePictureInPicture) v.disablePictureInPicture = false; await v.requestPictureInPicture(); } } catch {}
      }, true);
      pipEl.querySelector('.m').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); menu.style.display = menu.style.display === 'block' ? 'none' : 'block'; }, true);
      menu.addEventListener('click', e => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        e.preventDefault(); e.stopPropagation(); menu.style.display = 'none';
        if (b.dataset.a === 'hide') { off = true; pipEl.style.display = 'none'; ipcRenderer.invoke('pip:pref', { hideHere: true }).catch(() => {}); }
        else { side = side === 'left' ? 'right' : 'left'; b.textContent = pt(side === 'left' ? 'Placer le bouton à droite' : 'Placer le bouton à gauche'); ipcRenderer.invoke('pip:pref', { side }).catch(() => {}); show(pipFor); }
      }, true);
      pipEl.addEventListener('mouseenter', () => clearTimeout(hideT));
      pipEl.addEventListener('mouseleave', () => { hideT = setTimeout(() => { if (pipEl) { pipEl.style.display = 'none'; menu.style.display = 'none'; } }, 1200); });
    };
    const show = v => {
      if (off || !v || document.fullscreenElement) return;
      const r = v.getBoundingClientRect();
      if (r.width < 200 || r.height < 112) return;
      if (!pipEl || !uiHost?.isConnected) make();
      pipFor = v; clearTimeout(hideT);
      pipEl.style.display = 'block';
      const w = pipEl.offsetWidth || 160;
      const top = Math.max(4, r.top + (CFG.capture && TOP ? 56 : 12));
      pipEl.style.left = (side === 'left' ? Math.max(4, r.left + 12) : Math.min(innerWidth - w - 8, r.right - w - 12)) + 'px';
      pipEl.style.top = top + 'px';
      hideT = setTimeout(() => { if (pipEl) pipEl.style.display = 'none'; }, 3000);
    };
    // la souris passe sur une vidéo (même recouverte par les commandes du lecteur)
    let lastMove = 0;
    addEventListener('mousemove', e => {
      const n = Date.now(); if (n - lastMove < 150) return; lastMove = n;
      for (const v of document.querySelectorAll('video')) {
        const r = v.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && r.width >= 200) return show(v);
      }
    }, { passive: true, capture: true });
  }

  // ---------- 4. mots de passe, adresses et cartes ----------
  (() => {
    const isPw = el => el && el.tagName === 'INPUT' && el.type === 'password';
    const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
    const TEXTY = /^(text|email|tel|search|url|number|)$/i;
    const setVal = (el, v) => {
      if (el.tagName === 'SELECT') {
        const o = [...el.options].find(o => o.value === v || o.text.trim() === v || (v.length <= 2 && (+o.value === +v || +o.text === +v)));
        if (o) el.value = o.value;
      } else {
        const proto = Object.getPrototypeOf(el);
        const d = Object.getOwnPropertyDescriptor(proto, 'value') || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        d.set.call(el, v);
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    function userFieldFor(pw) {
      const scope = pw.form || document;
      const ins = [...scope.querySelectorAll('input')].filter(i => !isPw(i) && /^(text|email|tel|)$/i.test(i.type) && visible(i));
      const ac = ins.find(i => /username|email/i.test(i.autocomplete || ''));
      if (ac) return ac;
      const before = ins.filter(i => i.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING);
      return before[before.length - 1] || ins[0] || null;
    }
    // champ de création de mot de passe (inscription, changement)
    const isNewPw = pw => {
      if (/new-password/.test(pw.autocomplete || '')) return true;
      if (/current-password/.test(pw.autocomplete || '')) return false;
      const scope = pw.form || document;
      const n = [...scope.querySelectorAll('input[type=password]')].filter(visible).length;
      const hint = [pw.name, pw.id, pw.placeholder, pw.getAttribute('aria-label')].join(' ');
      return n >= 2 || /new|nouveau|confirm|register|inscri|signup|create|cr[ée]er/i.test(hint);
    };

    // petite liste déroulante
    let dd = null, ddFor = null;
    function showDrop(anchor, items) {
      ui();
      if (!dd) dd = el(`<div class="card" style="padding:4px;min-width:220px;max-width:420px;display:none"><style>.i{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:8px;cursor:pointer}.i:hover{background:#8b5cf62e}.k{width:24px;height:24px;border-radius:7px;background:#8b5cf6;display:grid;place-items:center;color:#fff;font-weight:700;font-size:12px;flex:none}.t{min-width:0}.t b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.t span{color:#8a91a3;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}.f{color:#5b6274;font-size:10px;padding:4px 10px 2px;letter-spacing:.5px}</style><div class="lst"></div><div class="f">DrYAE</div></div>`);
      const r = anchor.getBoundingClientRect();
      ddFor = anchor;
      dd.style.minWidth = Math.max(220, Math.min(r.width, 420)) + 'px';
      setHTML(dd.querySelector('.lst'), items.map((it, i) => `<div class="i" data-i="${i}"><div class="k">${it.icon}</div><div class="t"><b>${esc(it.title)}</b><span>${esc(it.sub || '')}</span></div></div>`).join(''));
      dd.style.display = 'block';
      dd.style.left = Math.max(4, Math.min(r.left, innerWidth - dd.offsetWidth - 8)) + 'px';
      dd.style.top = (r.bottom + 4 + dd.offsetHeight > innerHeight ? Math.max(4, r.top - dd.offsetHeight - 4) : r.bottom + 4) + 'px';
      dd.onmousedown = e => {
        const it = e.composedPath().find(x => x.dataset && x.dataset.i !== undefined);
        if (!it) return;
        e.preventDefault(); e.stopPropagation();
        hideDrop(); items[+it.dataset.i].run();
      };
    }
    function hideDrop() { if (dd) dd.style.display = 'none'; ddFor = null; }
    document.addEventListener('focusout', () => setTimeout(() => { if (ddFor && document.activeElement !== ddFor) hideDrop(); }, 150), true);
    addEventListener('scroll', hideDrop, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hideDrop(); }, true);

    // --- mots de passe enregistrés ---
    let creds = null;
    const getCreds = () => (creds = creds || ipcRenderer.invoke('pw:get').catch(() => []));
    const filled = new WeakSet();
    // champ d'identifiant seul (pas de mot de passe sur la page)
    const isUserOnly = t => {
      if (!(t instanceof HTMLInputElement) || !/^(text|email|tel|)$/i.test(t.type)) return false;
      if ((t.form || document).querySelector('input[type=password]')) return false;
      const ac = (t.autocomplete || '').toLowerCase();
      if (/username|webauthn/.test(ac) || (t.type === 'email' && !/off|new/.test(ac))) return true;
      return /identifier|login|user(name)?|e-?mail|identifiant|account|compte/i.test([t.name, t.id, t.getAttribute('aria-label')].join(' ')) && !/search|recherche|newsletter/i.test([t.name, t.id, t.placeholder].join(' '));
    };
    // l'identifiant saisi est gardé pour la page suivante (mot de passe)
    const keepUser = t => { if (t && isUserOnly(t) && t.value.trim()) ipcRenderer.invoke('pw:user', t.value.trim()).catch(() => {}); };
    document.addEventListener('keydown', e => { if (e.key === 'Enter') keepUser(e.target); }, true);
    document.addEventListener('click', e => { if (e.target.closest && e.target.closest('button, [role=button], input[type=submit]')) { const scope = e.target.closest('form') || document; [...scope.querySelectorAll('input')].filter(i => visible(i) && isUserOnly(i)).forEach(keepUser); } }, true);
    function fillLogin(pw, c) { const u = userFieldFor(pw); if (u && c.username) setVal(u, c.username); setVal(pw, c.password); ipcRenderer.invoke('pw:used', c.username).catch(() => {}); }
    async function scanPw() {
      const pws = [...document.querySelectorAll('input[type=password]')].filter(visible);
      if (!pws.length) return;
      const list = await getCreds();
      if (!list.length) return;
      for (const pw of pws) {
        if (filled.has(pw)) continue;
        filled.add(pw);
        const last = list.find(c => c.last);
        if ((list.length === 1 || (last && !userFieldFor(pw))) && !pw.value && !isNewPw(pw)) fillLogin(pw, last || list[0]);
      }
    }
    document.addEventListener('focusin', async e => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement)) return;
      // carte de paiement
      const ck = cardKind(target);
      if (ck) {
        const cards = await ipcRenderer.invoke('card:list').catch(() => []);
        if (cards.length && document.activeElement === target) {
          return showDrop(target, cards.map(c => ({ icon: '💳', title: `${c.brand} •••• ${c.last4}`, sub: [c.nick || c.holder, c.exp].filter(Boolean).join(' · '), run: () => fillCard(target.form || document, c.id) })));
        }
        return;
      }
      // identifiants
      const pw = isPw(target) ? target : (target.form || document).querySelector('input[type=password]');
      if (pw && (isPw(target) || userFieldFor(pw) === target)) {
        const items = [];
        if (isPw(target) && isNewPw(target)) {
          items.push({ icon: '✨', title: pt('Suggérer un mot de passe fort'), sub: pt('Utiliser ce mot de passe'), run: async () => {
            const g = await ipcRenderer.invoke('pw:gen').catch(() => ''); if (!g) return;
            const scope = target.form || document;
            for (const p of [...scope.querySelectorAll('input[type=password]')].filter(visible)) if (!/current-password/.test(p.autocomplete || '')) setVal(p, g);
          } });
        } else {
          const list = await getCreds();
          list.sort((a, b) => (b.last ? 1 : 0) - (a.last ? 1 : 0)).forEach(c => items.push({ icon: '🔑', title: c.username || pt('(sans identifiant)'), sub: '•'.repeat(Math.min(12, c.password.length)) + '  ' + pt('— mot de passe enregistré'), run: () => fillLogin(pw, c) }));
        }
        if (items.length && document.activeElement === target) return showDrop(target, items);
        return;
      }
      // connexion en deux étapes (adresse d'abord, mot de passe ensuite) : choix parmi les comptes enregistrés
      if (isUserOnly(target)) {
        const list = await getCreds();
        const users = [...new Map(list.filter(c => c.username).map(c => [c.username, c])).values()];
        if (users.length && document.activeElement === target) return showDrop(target, users.map(c => ({ icon: (c.username[0] || '?').toUpperCase(), title: c.username, sub: pt('Compte enregistré'), run: () => { setVal(target, c.username); ipcRenderer.invoke('pw:user', c.username).catch(() => {}); } })));
        return;
      }
      // adresses
      const kind = fieldKind(target);
      if (!kind || target.value) return;
      const list = await ipcRenderer.invoke('af:get').catch(() => []);
      const ok = list.filter(a => a[kind] || (kind === 'fullName' && (a.givenName || a.familyName)));
      if (!ok.length || document.activeElement !== target) return;
      showDrop(target, ok.map(a => {
        const who = [a.givenName, a.familyName].filter(Boolean).join(' ') || a.fullName || a.email || pt('mon profil');
        return { icon: '👤', title: who, sub: [a.address, a.city, a.email].filter(Boolean).join(' · '), run: () => fillProfile(target.form || document, a) };
      }));
    }, true);

    // --- proposition d'enregistrement après connexion ---
    let lastOffer = '';
    function offerFrom(pw) {
      if (!pw || !pw.value) return;
      const u = userFieldFor(pw);
      const pws = [...(pw.form || document).querySelectorAll('input[type=password]')].filter(x => x.value);
      const password = pws.length > 1 ? pws[pws.length - 1].value : pw.value; // création de compte : dernier champ
      const username = u ? u.value : '';
      const key = username + '\u0000' + password;
      if (key === lastOffer) return;
      lastOffer = key;
      ipcRenderer.invoke('pw:offer', { username, password }).catch(() => {});
    }
    document.addEventListener('submit', e => { const pw = e.target.querySelector && e.target.querySelector('input[type=password]'); if (pw) offerFrom(pw); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && isPw(e.target)) offerFrom(e.target); }, true);
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('button, input[type=submit], input[type=button], [role=button], a');
      if (!b) return;
      const scope = b.form || b.closest('form') || document;
      const pw = [...scope.querySelectorAll('input[type=password]')].find(x => x.value);
      if (pw) offerFrom(pw);
    }, true);

    // --- adresses ---
    const MAP = [
      ['email', /e-?mail|courriel|mail/i, ['email']],
      ['tel', /t[ée]l|phone|mobile|portable|gsm/i, ['tel', 'tel-national']],
      ['givenName', /pr[ée]nom|first.?name|given|fname/i, ['given-name']],
      ['familyName', /^nom$|last.?name|family|surname|lname|nom.?de.?famille/i, ['family-name']],
      ['fullName', /full.?name|^name$|nom.?complet|your.?name|^nom.?et.?pr/i, ['name']],
      ['postalCode', /code.?postal|zip|postal|cp$/i, ['postal-code']],
      ['city', /ville|city|town|localit|commune/i, ['address-level2']],
      ['country', /pays|country/i, ['country', 'country-name']],
      ['address', /adresse|address|rue|street|ligne.?1|line.?1/i, ['street-address', 'address-line1']],
      ['company', /soci[ée]t[ée]|entreprise|company|organi[sz]ation/i, ['organization']],
    ];
    const labelOf = el => [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), el.labels && el.labels[0] ? el.labels[0].textContent : ''].filter(Boolean).map(x => String(x).trim());
    function fieldKind(el) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || isPw(el)) return null;
      if (el instanceof HTMLInputElement && !/^(text|email|tel|search|url|)$/i.test(el.type)) return null;
      const ac = (el.autocomplete || '').toLowerCase().split(/\s+/).pop();
      for (const [k, , acs] of MAP) if (acs.includes(ac)) return k;
      if (el.type === 'email') return 'email';
      if (el.type === 'tel') return 'tel';
      const parts = labelOf(el);
      if (!parts.length || parts.some(x => /search|recherche|captcha|code.?promo|coupon|otp/i.test(x))) return null;
      for (const [k, re] of MAP) if (parts.some(x => re.test(x))) return k;
      return null;
    }
    function fillProfile(scope, p) {
      for (const el of scope.querySelectorAll('input, textarea')) {
        if (!visible(el) || el.value) continue;
        const k = fieldKind(el);
        let v = k && p[k];
        if (k === 'fullName' && !v) v = [p.givenName, p.familyName].filter(Boolean).join(' ');
        if (v) setVal(el, v);
      }
    }
    // --- cartes de paiement ---
    function cardKind(el) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) return null;
      const ac = (el.autocomplete || '').toLowerCase().split(/\s+/).pop();
      if (/^cc-(number|name|exp|exp-month|exp-year)$/.test(ac)) return ac;
      if (ac === 'cc-csc') return null;
      const parts = labelOf(el).join(' ');
      if (/cvc|cvv|cryptogramme|security.?code|csc/i.test(parts)) return null;
      if (/card.?num|cardnumber|num[ée]ro.?(de.?)?carte|cc-?num|ccnum|credit.?card|n°.?de.?carte/i.test(parts)) return 'cc-number';
      if (/card.?holder|titulaire|name.?on.?card|nom.?sur.?la.?carte|cc-?name/i.test(parts)) return 'cc-name';
      if (/exp.*(month|mois)|(month|mois).*exp|cc-?month/i.test(parts)) return 'cc-exp-month';
      if (/exp.*(year|ann[ée]e)|(year|ann[ée]e).*exp|cc-?year/i.test(parts)) return 'cc-exp-year';
      if (/expir|exp.?date|mm.?\/?.?yy|validit/i.test(parts)) return 'cc-exp';
      return null;
    }
    async function fillCard(scope, id) {
      const c = await ipcRenderer.invoke('card:fill', id).catch(() => null);
      if (!c) return;
      const [mm, yy] = String(c.exp || '').split('/');
      for (const f of scope.querySelectorAll('input, select')) {
        if (!visible(f)) continue;
        const k = cardKind(f);
        if (k === 'cc-number') setVal(f, c.number);
        else if (k === 'cc-name' && c.holder) setVal(f, c.holder);
        else if (k === 'cc-exp' && mm) setVal(f, mm + '/' + (f.maxLength === 7 || /aaaa|yyyy/i.test(f.placeholder || '') ? (yy.length === 2 ? '20' + yy : yy) : yy.slice(-2)));
        else if (k === 'cc-exp-month' && mm) setVal(f, f.tagName === 'SELECT' ? String(+mm) : mm);
        else if (k === 'cc-exp-year' && yy) setVal(f, f.tagName === 'SELECT' || f.maxLength === 4 ? (yy.length === 2 ? '20' + yy : yy) : yy.slice(-2));
      }
    }

    let t = 0;
    const kick = () => { clearTimeout(t); t = setTimeout(scanPw, 400); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kick); else kick();
    new MutationObserver(kick).observe(document, { childList: true, subtree: true });
  })();

  // ---------- 1.7.3 : sous-titres instantanés et traduction instantanée (Contrôle multimédia) ----------
  // 1) les sous-titres de la vidéo quand il y en a (pistes de la page, sous-titres automatiques des grands sites,
  //    lecteurs courants) ; 2) sinon, la voix est reconnue sur le PC (Whisper, voir src/main/asr.js) à partir du son
  //    de la vidéo, par morceaux de 3 secondes. DrYAE affiche le texte dans une bande sous la vidéo et le traduit si demandé.
  const CC = { on: false, tr: false, to: '', box: null, last: '', shown: '', cache: new Map(), timer: 0, tracks: [], style: null, since: 0, asr: null, asrText: '', asrAt: 0 };
  const ccMark = v => { try { webFrame.executeJavaScript(`try { Object.defineProperty(window, Symbol.for('dryae.cc'), { value: ${JSON.stringify(v)}, configurable: true }); } catch {}`); } catch {} };
  const ccVideo = () => pickVideo(120) || [...document.querySelectorAll('video')].find(v => v.clientWidth > 160 && !v.paused) || null;
  function ccRead(v) {
    let txt = '';
    for (const t of v ? [...v.textTracks] : []) {
      if (!/subtitles|captions/.test(t.kind)) continue;
      if (t.mode !== 'hidden') { CC.tracks.push([t, t.mode]); t.mode = 'hidden'; } // nos sous-titres à la place de ceux de la page
      if (t.activeCues && t.activeCues.length) { txt = [...t.activeCues].map(c => c.text || '').join(' '); break; }
    }
    if (!txt) {
      const yt = document.querySelector('.ytp-subtitles-button[aria-pressed="false"]');
      if (yt && !CC.ytClicked && !yt.closest('[aria-disabled="true"]')) { CC.ytClicked = true; try { yt.click(); } catch {} }
      const segs = document.querySelectorAll('.ytp-caption-segment, .jw-text-track-cue, .vjs-text-track-cue div, .vjs-text-track-cue, .plyr__caption, .shaka-text-container span, .bmpui-ui-subtitle-label, [class*="caption-text"], [class*="subtitle-text"]');
      txt = [...new Set([...segs].map(e => e.textContent.trim()).filter(Boolean))].join(' ');
    }
    return txt.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  }
  // ---- reconnaissance de la voix (vidéo sans sous-titres) ----
  function asrStop() { const a = CC.asr; CC.asr = null; if (!a) return; try { a.pr.disconnect(); a.src.disconnect(); a.ac.close(); } catch {} }
  function asrStart(v) {
    if (CC.asr && CC.asr.v === v) return;
    asrStop();
    let st = null; try { st = v.captureStream ? v.captureStream() : null; } catch {}
    const tr = st && st.getAudioTracks()[0];
    if (!tr) { CC.asrNote = pt('Le son de cette vidéo ne peut pas être lu par DrYAE (protégé par le site)'); return; }
    const ac = new AudioContext({ sampleRate: 16000 }); try { ac.resume(); } catch {}
    const src = ac.createMediaStreamSource(new MediaStream([tr])), pr = ac.createScriptProcessor(4096, 1, 1);
    const a = { v, ac, src, pr, buf: [], n: 0, busy: false };
    pr.onaudioprocess = e => {
      if (v.paused || !CC.on) return;
      const d = e.inputBuffer.getChannelData(0); a.buf.push(new Float32Array(d)); a.n += d.length;
      // 1.7.3 (tests partie 4 : décalage avec la voix) : morceaux de 3 secondes au lieu de 4 ; si le morceau d'avant est
      // encore en cours de lecture, le son est gardé (jusqu'à 8 s) au lieu d'être perdu
      if (a.n < 16000 * 3 || a.busy && a.n < 16000 * 8) return;
      if (a.busy) { const drop = a.n - 16000 * 8; if (drop > 0) { while (a.buf.length && a.n - a.buf[0].length >= 16000 * 8) { a.n -= a.buf[0].length; a.buf.shift(); } } return; }
      const all = new Float32Array(a.n); let o = 0; for (const x of a.buf) { all.set(x, o); o += x.length; } a.buf = []; a.n = 0;
      let e2 = 0; for (let i = 0; i < all.length; i += 4) e2 += all[i] * all[i];
      if (Math.sqrt(e2 / (all.length / 4)) < 0.004) return; // silence
      a.busy = true;
      ipcRenderer.invoke('asr:chunk', all, null, CC.model || 'tiny').then(r => {
        if (!r) return;
        if (r.wait) { const p = r.progress || {}; CC.asrNote = p.state === 'error' ? pt('Modèle de reconnaissance de la voix : téléchargement impossible ({0})').replace('{0}', p.error || '') : pt('Préparation de la reconnaissance de la voix (une seule fois, 45 Mo) : {0} %').replace('{0}', p.total ? Math.round(p.done / p.total * 100) : 0); return; }
        CC.asrNote = '';
        const t = String(r.text || '').replace(/^\s*[\[(][^\])]*[\])]\s*$/, '').trim(); // « [Musique] » seul : rien
        if (t) { CC.asrText = t; CC.asrAt = Date.now(); }
      }).catch(() => {}).finally(() => { a.busy = false; });
    };
    src.connect(pr); pr.connect(ac.destination); // la sortie reste muette (rien n'est écrit dedans)
    CC.asr = a;
  }
  function ccPlace(v) {
    if (!CC.box) return;
    const r = v ? v.getBoundingClientRect() : null;
    if (!r || r.width < 50) { CC.box.style.display = 'none'; return; }
    CC.box.style.display = CC.shown ? '' : 'none';
    CC.box.style.left = Math.max(4, r.left + r.width * 0.08) + 'px'; CC.box.style.width = Math.max(120, r.width * 0.84) + 'px';
    CC.box.style.top = Math.max(4, Math.min(innerHeight, r.bottom) - CC.box.offsetHeight - Math.max(28, r.height * 0.1)) + 'px';
  }
  // 1.7.3 (tests partie 3) : les sous-titres automatiques de YouTube s'écrivent mot par mot ; avant, chaque nouveau mot
  // annulait la traduction en cours et elle ne s'affichait presque jamais. Maintenant : texte d'origine tout de suite,
  // au plus une traduction à la fois (la plus récente attend), et une traduction arrivée est montrée tant que la phrase
  // affichée en est la suite.
  const ccSet2 = (t, o) => { CC.shown = t; const e = CC.box.querySelector('.t'); e.textContent = t; e.style.opacity = o || ''; try { webFrame.executeJavaScript(`try { Object.defineProperty(window, Symbol.for('dryae.cctext'), { value: ${JSON.stringify(t)}, configurable: true }); } catch {}`); } catch {} ccPlace(ccVideo()); };
  const ccNorm = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const ccFollows = (cur, old) => { const a = ccNorm(cur), b = ccNorm(old); return !!b && (a.startsWith(b) || a.includes(b.slice(-40)) || b.startsWith(a)); };
  async function ccTr(txt) {
    if (CC.trBusy) { CC.trNext = txt; return; }
    CC.trBusy = true;
    try {
      const k = CC.to + '|' + txt; let out = CC.cache.get(k);
      if (out === undefined) {
        try { const r = await ipcRenderer.invoke('tr:text', [txt.slice(0, 600)], CC.to ? { to: CC.to } : {}); out = (r.texts && r.texts[0]) || txt; CC.cache.set(k, out); if (CC.cache.size > 300) CC.cache.delete(CC.cache.keys().next().value); }
        catch (e) { out = null; if (CC.box && CC.last === txt) ccSet2(txt + '\n' + pt('Traduction impossible : {0}').replace('{0}', String(e.message || e).replace(/^Error invoking remote method[^:]*:\s*(Error:\s*)?/, '')), '.7'); }
      }
      if (out && CC.box && CC.tr && (CC.last === txt || ccFollows(CC.last, txt))) { CC.trShown = txt; ccSet2(out); CC.box.title = txt; }
    } finally {
      CC.trBusy = false;
      const n = CC.trNext; CC.trNext = '';
      if (n && CC.tr && n === CC.last) ccTr(n);
    }
  }
  async function ccShow(txt, note) {
    if (!CC.box) return;
    if (!txt) { ccSet2(note || ''); CC.box.title = ''; return; }
    // déjà dans la bonne langue (sous-titres traduits par le site) : rien à traduire
    if (!CC.tr || CC.ytLang === CC.to) { ccSet2(txt); CC.box.title = ''; return; }
    const k = CC.to + '|' + txt;
    if (CC.cache.has(k)) { CC.trShown = txt; ccSet2(CC.cache.get(k)); CC.box.title = txt; return; }
    // la traduction d'avant reste affichée tant que la phrase continue ; sinon le texte d'origine, plus clair
    if (!(CC.trShown && ccFollows(txt, CC.trShown))) ccSet2(txt, '.7');
    // sous-titre qui s'écrit mot par mot : on attend un court instant qu'il se stabilise (sauf si rien n'est traduit)
    clearTimeout(CC.trT);
    const go = () => { if (CC.last === txt) ccTr(txt); };
    if (CC.trShown && ccFollows(txt, CC.trShown)) CC.trT = setTimeout(go, 350); else go();
  }
  // YouTube (vidéos et Shorts) : on demande au lecteur de YouTube ses propres sous-titres, traduits par YouTube dans la
  // langue choisie (comme le menu Sous-titres → Traduction automatique). C'est plus rapide et bien calé sur la voix.
  async function ccYt() {
    if (!/(^|\.)youtube\.com$/.test(location.hostname) || !CC.on) return;
    const want = CC.tr ? CC.to : '';
    let r = '';
    try {
      r = await webFrame.executeJavaScript(`(() => { try {
        const ps = [...document.querySelectorAll('.html5-video-player')].filter(p => p.getOption && p.querySelector('video'));
        const p = ps.find(p => { const v = p.querySelector('video'); return v && !v.paused && v.getBoundingClientRect().width > 50; }) || ps.find(p => p.getBoundingClientRect().width > 50);
        if (!p) return 'noplayer';
        try { p.loadModule && p.loadModule('captions'); } catch {}
        const list = p.getOption('captions', 'tracklist') || [];
        if (!list.length) return 'none';
        const want = ${JSON.stringify(want)}, cur = p.getOption('captions', 'track') || {};
        const curLang = (cur.translationLanguage && cur.translationLanguage.languageCode) || cur.languageCode || '';
        if (!want) { if (!cur.languageCode) p.setOption('captions', 'track', list.find(t => !t.kind) || list[0]); return 'on:'; }
        if (curLang.slice(0, 2) === want) return 'on:' + want;
        const own = list.find(t => (t.languageCode || '').slice(0, 2) === want);
        if (own) { p.setOption('captions', 'track', own); return 'on:' + want; }
        const base = list.find(t => !t.kind) || list[0];
        p.setOption('captions', 'track', Object.assign({}, base, { translationLanguage: { languageCode: want } }));
        return 'on:' + want;
      } catch (e) { return 'err'; } })()`);
    } catch {}
    CC.ytHas = r === 'none' ? 0 : /^on:/.test(r) ? 1 : CC.ytHas;
    CC.ytLang = /^on:/.test(r) ? r.slice(3) : '';
  }
  function ccTick() {
    const v = ccVideo(); if (!v) { if (CC.box) CC.box.style.display = 'none'; asrStop(); return; }
    // autre vidéo (vidéo suivante, Shorts, page qui change sans se recharger) : on repart de zéro
    const vk = location.href + '|' + (v.currentSrc || v.src || '');
    if (vk !== CC.vk) { CC.vk = vk; CC.ytClicked = false; CC.subs = 0; CC.started = Date.now(); CC.asrText = ''; CC.asrAt = 0; CC.last = ''; CC.trShown = ''; CC.trNext = ''; CC.ytHas = 0; CC.ytLang = ''; CC.ytAt = 0; CC.tracks = []; asrStop(); if (CC.box) ccSet2(''); }
    // YouTube : on revérifie les sous-titres du lecteur (la liste arrive un peu après le début de la vidéo)
    if (Date.now() - (CC.ytAt || 0) > (CC.ytLang || CC.ytHas === 0 && Date.now() - CC.started > 8000 ? 4000 : 700)) { CC.ytAt = Date.now(); ccYt(); }
    let txt = ccRead(v);
    if (txt) { CC.subs = Date.now(); if (CC.asr) asrStop(); }
    // pas de sous-titres depuis 2,5 s pendant la lecture : la voix est reconnue
    // (sur YouTube, seulement si la vidéo n'a aucun sous-titre : sinon, on attend ceux de YouTube)
    else if (!v.paused && !CC.ytHas && Date.now() - (CC.subs || CC.started) > (/(^|\.)youtube\.com$/.test(location.hostname) ? 3500 : 2500)) {
      asrStart(v);
      txt = Date.now() - CC.asrAt < 7000 ? CC.asrText : '';
    }
    if (txt !== CC.last) { CC.last = txt; ccShow(txt); }
    else if (!txt && CC.asrNote && CC.shown !== CC.asrNote) ccSet2(CC.asrNote);
    else if (!txt && !CC.asrNote && CC.shown && Date.now() - CC.asrAt > 7000 && !ccRead(v)) ccSet2('');
    ccPlace(v);
  }
  function ccLook(k = {}) {
    if (!CC.box) return; const t = CC.box.querySelector('.t');
    t.style.fontSize = { s: 'clamp(12px,1.5vw,18px)', m: 'clamp(15px,2.1vw,26px)', l: 'clamp(18px,2.8vw,34px)', xl: 'clamp(22px,3.6vw,44px)' }[k.size] || 'clamp(15px,2.1vw,26px)';
    t.style.background = { dark: 'rgba(8,8,10,.82)', soft: 'rgba(8,8,10,.5)', none: 'transparent' }[k.bg] || 'rgba(8,8,10,.82)';
    t.style.textShadow = k.bg === 'none' ? '0 0 3px #000,0 0 3px #000,0 1px 2px #000' : '0 1px 2px #000';
  }
  function ccSet(on, tr, to, look) {
    CC.model = (look && look.model) || 'tiny';
    CC.on = !!on; CC.tr = !!(on && tr); CC.to = to || ''; clearInterval(CC.timer);
    if (!CC.on) {
      asrStop(); CC.box?.remove(); CC.box = null; CC.style?.remove(); CC.style = null; CC.tracks.forEach(([t, m]) => { try { t.mode = m; } catch {} }); CC.tracks = []; CC.last = CC.shown = CC.asrText = CC.asrNote = CC.trShown = CC.ytLang = ''; CC.ytHas = 0; CC.ytClicked = false; ccMark(''); return;
    }
    if (!document.querySelector('video')) { ccMark(CC.tr ? 'tr' : 'cc'); CC.timer = setInterval(() => { if (document.querySelector('video')) ccSet(CC.on, CC.tr, CC.to, look); }, 2000); return; }
    if (!CC.box) {
      CC.box = el(`<div class="card dcc" style="position:fixed;z-index:2147483646;pointer-events:none;text-align:center;background:transparent;box-shadow:none;border:0;padding:0"><span class="t" style="display:inline-block;background:rgba(8,8,10,.82);color:#fff;font:600 clamp(15px,2.1vw,26px)/1.35 'Segoe UI',system-ui,sans-serif;padding:4px 12px;border-radius:8px;white-space:pre-wrap;text-shadow:0 1px 2px #000"></span></div>`);
      try { CC.style = document.createElement('style'); CC.style.textContent = '.ytp-caption-window-container,.jw-captions,.vjs-text-track-display,.plyr__captions{visibility:hidden!important}'; (document.head || document.documentElement).appendChild(CC.style); } catch {}
    }
    ccLook(look || {});
    CC.cache.clear(); CC.last = ''; CC.shown = ''; CC.trShown = ''; CC.ytLang = ''; CC.ytAt = 0; CC.started = Date.now(); CC.subs = 0;
    ccMark(CC.tr ? 'tr' : 'cc');
    CC.timer = setInterval(ccTick, 250); ccTick();
  }
  // la vidéo est souvent dans un cadre (lecteur d'un autre site) : les cadres reçoivent cette commande eux aussi
  if (!TOP) ipcRenderer.on('dryae-cmd', (_e, c = {}) => { if (c.cmd === 'cc') ccSet(!!c.on, !!c.tr, c.to, c.look); if (c.cmd === 'hl') hlCreate(c.color || 'yellow', !!c.note); });

  // ---------- 1.7.0 : surlignages et notes dans la page ----------
  // Les surlignages sont gardés sur ce PC (par adresse de page) et retrouvés à la prochaine visite :
  // DrYAE recherche le même passage dans le texte de la page (avec quelques lettres avant et après).
  let hlCss = null;
  const hlHint = t => { try { hint(t, 1800); } catch {} }; // dans un cadre, l'indication n'existe pas

  const HL_CSS = 'mark.dryae-hl{color:#111827!important;-webkit-text-fill-color:#111827!important;border-radius:2px;padding:0 1px;cursor:pointer;-webkit-box-decoration-break:clone;box-decoration-break:clone}mark.dryae-hl[data-c=yellow]{background:#fde68a!important}mark.dryae-hl[data-c=green]{background:#bbf7d0!important}mark.dryae-hl[data-c=blue]{background:#bfdbfe!important}mark.dryae-hl[data-c=pink]{background:#fbcfe8!important}mark.dryae-hl.has-note{border-bottom:2px dotted #b45309!important}';
  const hlStyle = () => { if (hlCss) return; try { hlCss = webFrame.insertCSS(HL_CSS); } catch {} };
  // 1.7.5 : beaucoup de sites affichent leur texte dans des « composants » (shadow DOM) : on y cherche aussi
  const hlRoots = () => { const out = [document.body]; for (let i = 0; i < out.length && out.length < 400; i++) for (const e of out[i]?.querySelectorAll?.('*') || []) { const s = e.shadowRoot; if (s && e !== uiHost) out.push(s); } return out.filter(Boolean); };
  const hlSel = () => { // sélection réelle, même à l'intérieur d'un composant
    const s = getSelection(); if (s && !s.isCollapsed && s.rangeCount && s.getRangeAt(0).toString().trim()) return { r: s.getRangeAt(0), clear: () => s.removeAllRanges() };
    for (const root of hlRoots().slice(1)) { try { const x = root.getSelection?.(); if (x && x.rangeCount && x.toString().trim()) { const a = x.getRangeAt(0); if (a.toString().trim()) return { r: a, root, clear: () => x.removeAllRanges() }; } } catch {} }
    return null;
  };
  const hlInRoot = root => { if (root === document.body || root.querySelector('style.dryae-hls')) return; const st = document.createElement('style'); st.className = 'dryae-hls'; st.textContent = HL_CSS; root.appendChild(st); };
  const txtNodes = root => { const out = []; if (!root) return out; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement && !n.parentElement.closest('script,style,noscript,textarea,select,dryae-ui') ? 1 : 2 }); let n; while ((n = w.nextNode())) out.push(n); return out; };
  const flat = (root = document.body) => { let s = ''; const pos = []; for (const n of txtNodes(root)) { pos.push([n, s.length]); s += n.data; } return { s, pos }; };
  const flatPos = (F, node, off) => { if (node.nodeType !== 3) { const r = document.createRange(); r.setStart(node, off); const n = F.pos.find(([t]) => r.comparePoint(t, 0) >= 0); return n ? n[1] : F.s.length; } const e = F.pos.find(([t]) => t === node); return e ? e[1] + off : -1; };
  const nodeAt = (F, i, end) => { let lo = 0, hi = F.pos.length - 1, k = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (F.pos[m][1] <= i - (end ? 1 : 0)) { k = m; lo = m + 1; } else hi = m - 1; } const [n, b] = F.pos[k] || []; return n ? [n, Math.min(n.data.length, i - b)] : null; };
  function wrapRange(range, m) {
    hlStyle();
    const c = range.commonAncestorContainer; const nodes = txtNodes(c.nodeType === 3 ? c.parentNode : c).filter(n => range.intersectsNode(n));
    const out = [];
    for (const n of nodes) {
      const s = n === range.startContainer ? range.startOffset : 0, e = n === range.endContainer ? range.endOffset : n.data.length;
      if (e <= s || !n.data.slice(s, e).trim()) continue;
      let t = n; if (s > 0) t = t.splitText(s); if (e - s < t.data.length) t.splitText(e - s);
      const mk = document.createElement('mark'); mk.className = 'dryae-hl' + (m.note ? ' has-note' : ''); mk.dataset.id = m.id; mk.dataset.c = m.color || 'yellow'; if (m.note) mk.title = m.note;
      t.parentNode.insertBefore(mk, t); mk.appendChild(t); out.push(mk);
    }
    return out;
  }
  const HL = new Map((CFG.marks || []).map(m => [m.id, m]));
  const marksOf = id => hlRoots().flatMap(r => [...r.querySelectorAll('mark.dryae-hl')]).filter(x => x.dataset.id === id);
  function hlFind(m) {
    if (marksOf(m.id).length) return true;
    for (const root of hlRoots()) if (hlFindIn(m, root)) return true;
    return false;
  }
  function hlFindIn(m, root) {
    const F = flat(root); const t = m.text; if (!t) return false;
    let best = -1, score = -1;
    for (let i = F.s.indexOf(t); i >= 0 && i < F.s.length; i = F.s.indexOf(t, i + 1)) {
      const sc = (m.pre && F.s.slice(Math.max(0, i - m.pre.length), i) === m.pre ? 2 : 0) + (m.post && F.s.slice(i + t.length, i + t.length + m.post.length) === m.post ? 1 : 0);
      if (sc > score) { score = sc; best = i; } if (sc === 3) break;
    }
    if (best < 0) return false;
    const a = nodeAt(F, best), b = nodeAt(F, best + t.length, true); if (!a || !b) return false;
    const r = document.createRange(); try { r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); } catch { return false; }
    hlInRoot(root); return wrapRange(r, m).length > 0;
  }
  function hlApplyAll() { for (const m of HL.values()) try { hlFind(m); } catch {} }
  // 1.7.5 : le texte peut arriver bien après le chargement, ou être réécrit par le site : on remet les surlignages
  // quand la page change (au plus une fois par seconde, et seulement s'il en manque)
  let hlObs = null, hlT = 0, hlFail = 0, hlUrl = location.href.split('#')[0];
  const hlMissing = () => { const have = new Set(hlRoots().flatMap(r => [...r.querySelectorAll('mark.dryae-hl')]).map(x => x.dataset.id)); return [...HL.values()].filter(m => !have.has(m.id)); };
  async function hlTick() {
    hlT = 0; const u = location.href.split('#')[0];
    if (u !== hlUrl) { hlUrl = u; HL.clear(); for (const m of await ipcRenderer.invoke('hl:list').catch(() => []) || []) HL.set(m.id, m); }
    const mis = hlMissing(); let n = 0; for (const m of mis) try { if (hlFind(m)) n++; } catch {}
    hlFail = mis.length && !n ? hlFail + 1 : 0; // passage disparu de la page : on cherche de moins en moins souvent
    hlObs?.takeRecords();
  }
  function hlWatch() { if (hlObs || !document.body) return; hlObs = new MutationObserver(() => { if (!hlT && (HL.size || location.href.split('#')[0] !== hlUrl)) hlT = setTimeout(hlTick, hlFail > 8 ? 8000 : 1000); }); hlObs.observe(document.body, { childList: true, subtree: true, characterData: true }); }
  if (HL.size) { const go = () => { hlApplyAll(); setTimeout(hlApplyAll, 1500); setTimeout(hlApplyAll, 5000); hlWatch(); }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go(); }
  function hlUnwrap(id) { for (const mk of marksOf(id)) { const p = mk.parentNode; while (mk.firstChild) p.insertBefore(mk.firstChild, mk); mk.remove(); p.normalize(); } }
  function hlCreate(color, withNote) {
    const sel = hlSel(); if (!sel) return hlHint(pt('Sélectionnez d\'abord un passage.'));
    const r = sel.r, root = sel.root || document.body; const text = r.toString(); if (!text.trim()) return;
    hlInRoot(root); const F = flat(root); const a = flatPos(F, r.startContainer, r.startOffset), b = a + text.length;
    const m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, pre: a >= 0 ? F.s.slice(Math.max(0, a - 30), a) : '', post: a >= 0 ? F.s.slice(b, b + 30) : '', color, note: '' };
    const mks = wrapRange(r, m); sel.clear(); if (!mks.length) return hlHint(pt('Ce passage ne peut pas être surligné.'));
    HL.set(m.id, m); hlWatch(); ipcRenderer.invoke('hl:save', m).catch(() => {});
    if (withNote) hlPop(mks[0], m, true);
  }
  let hlCard = null;
  const hlClose = () => { hlCard?.remove(); hlCard = null; };
  function hlPop(mk, m, focus) {
    hlClose();
    const r = mk.getBoundingClientRect();
    hlCard = el(`<div class="card" style="left:${Math.min(innerWidth - 300, Math.max(8, r.left))}px;top:${Math.min(innerHeight - 210, r.bottom + 6)}px;width:290px;padding:10px">
      <div style="display:flex;gap:6px;margin-bottom:8px">${['yellow', 'green', 'blue', 'pink'].map(c => `<button class="btn" data-c="${c}" title="${c}" style="width:22px;height:22px;padding:0;border-radius:50%;background:${{ yellow: '#fde68a', green: '#bbf7d0', blue: '#bfdbfe', pink: '#fbcfe8' }[c]};${m.color === c ? 'outline:2px solid #fff' : ''}"></button>`).join('')}<span style="flex:1"></span><button class="btn x" title="${esc(pt('Fermer'))}">${ICO.x}</button></div>
      <textarea rows="4" style="width:100%;resize:vertical;background:#0f131b;color:#e9ebf1;border:1px solid #2c3242;border-radius:8px;padding:6px;font:13px 'Segoe UI',sans-serif" placeholder="${esc(pt('Votre note sur ce passage…'))}"></textarea>
      <div style="display:flex;gap:6px;margin-top:8px;justify-content:space-between"><button class="btn del">${esc(pt('Retirer le surlignage'))}</button><button class="btn pri ok">${esc(pt('Enregistrer'))}</button></div></div>`);
    const ta = hlCard.querySelector('textarea'); ta.value = m.note || '';
    ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') hlClose(); if (e.key === 'Enter' && e.ctrlKey) hlCard.querySelector('.ok').click(); });
    hlCard.querySelector('.x').onclick = hlClose;
    hlCard.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { m.color = b.dataset.c; marksOf(m.id).forEach(x => x.dataset.c = m.color); ipcRenderer.invoke('hl:save', m).catch(() => {}); hlPop(mk, m); });
    hlCard.querySelector('.ok').onclick = () => { m.note = ta.value.trim(); marksOf(m.id).forEach(x => { x.classList.toggle('has-note', !!m.note); x.title = m.note; }); ipcRenderer.invoke('hl:save', m).catch(() => {}); hlClose(); };
    hlCard.querySelector('.del').onclick = () => { hlUnwrap(m.id); HL.delete(m.id); ipcRenderer.invoke('hl:del', m.id).catch(() => {}); hlClose(); };
    if (focus) setTimeout(() => ta.focus(), 30);
  }
  document.addEventListener('click', e => {
    const mk = (e.composedPath()[0] || e.target).closest?.('mark.dryae-hl'); if (!mk) { if (hlCard && !e.composedPath().includes(uiHost)) hlClose(); return; }
    if (mk.closest('a[href]') && !e.altKey) return; // dans un lien : Alt + clic pour la note
    const m = HL.get(mk.dataset.id); if (!m || String(getSelection())) return;
    e.preventDefault(); hlPop(mk, m);
  }, true);

  if (!TOP) return;

  // ---------- 5a. masquer un élément à la main (sélecteur) ----------
  function cssPath(e0) {
    const parts = []; let e = e0;
    const good = c => /^[A-Za-z_][\w-]{1,40}$/.test(c) && !/\d{4,}|^(css|sc|jsx|svelte)-|__/.test(c);
    while (e && e.nodeType === 1 && e !== document.documentElement && e !== document.body) {
      if (e.id && /^[A-Za-z][\w-]{1,40}$/.test(e.id) && !/\d{3,}/.test(e.id) && document.querySelectorAll('#' + CSS.escape(e.id)).length === 1) { parts.unshift('#' + CSS.escape(e.id)); break; }
      let s = e.localName;
      const cls = [...e.classList].filter(good).slice(0, 3);
      if (cls.length) s += '.' + cls.map(c => CSS.escape(c)).join('.');
      const p = e.parentElement;
      if (p && [...p.children].filter(c => c !== e && c.matches(s)).length) s += `:nth-of-type(${[...p.children].filter(c => c.localName === e.localName).indexOf(e) + 1})`;
      parts.unshift(s);
      try { if (document.querySelectorAll(parts.join(' > ')).length === 1) break; } catch {}
      e = p;
    }
    return parts.join(' > ');
  }
  let picking = null;
  function picker(x, y) {
    if (picking) return;
    const R = ui();
    const box = el('<div style="position:fixed;pointer-events:none;border:2px solid #f43f5e;background:#f43f5e2e;border-radius:4px;transition:all .06s;display:none"></div>');
    const bar = el(`<div class="card" style="left:50%;bottom:18px;transform:translateX(-50%);padding:10px 12px;display:flex;align-items:center;gap:10px;max-width:min(760px,92vw)"><span class="msg" style="flex:1;font-size:12.5px">${esc(pt('Cliquez sur un élément à masquer. Molette ou ↑ ↓ : agrandir / réduire. Échap : annuler.'))}</span><code class="sel" style="display:none;font:11px Consolas,monospace;color:#c4b5fd;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></code><button class="btn pri ok" style="display:none">${esc(pt('Masquer cet élément'))}</button><button class="btn no">${esc(pt('Annuler'))}</button></div>`);
    let cur = null, locked = false; const stack = [];
    const draw = () => { if (!cur) { box.style.display = 'none'; return; } const r = cur.getBoundingClientRect(); Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); if (locked) { const s = bar.querySelector('.sel'); s.style.display = ''; s.textContent = cssPath(cur); } };
    const at = (cx, cy) => { const e = document.elementFromPoint(cx, cy); return e && e !== uiHost && e !== document.documentElement && e !== document.body ? e : null; };
    const move = e => { if (locked) return; cur = at(e.clientX, e.clientY); stack.length = 0; draw(); };
    const click = e => { if (e.composedPath().includes(uiHost)) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); if (!cur) return; locked = true; bar.querySelector('.ok').style.display = ''; draw(); };
    const wheel = e => { if (!cur) return; e.preventDefault(); grow(e.deltaY < 0); };
    const grow = up => { if (up) { if (cur.parentElement && cur.parentElement !== document.body && cur.parentElement !== document.documentElement) { stack.push(cur); cur = cur.parentElement; } } else if (stack.length) cur = stack.pop(); draw(); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); stop(); } else if (e.key === 'ArrowUp') { e.preventDefault(); grow(true); } else if (e.key === 'ArrowDown') { e.preventDefault(); grow(false); } else if (e.key === 'Enter' && locked) { e.preventDefault(); bar.querySelector('.ok').click(); } };
    const block = e => { if (!e.composedPath().includes(uiHost)) { e.preventDefault(); e.stopPropagation(); } };
    const stop = () => { removeEventListener('mousemove', move, true); removeEventListener('click', click, true); removeEventListener('wheel', wheel, { capture: true }); removeEventListener('keydown', key, true); removeEventListener('mousedown', block, true); removeEventListener('mouseup', block, true); box.remove(); bar.remove(); picking = null; };
    addEventListener('mousemove', move, true); addEventListener('click', click, true); addEventListener('wheel', wheel, { capture: true, passive: false }); addEventListener('keydown', key, true); addEventListener('mousedown', block, true); addEventListener('mouseup', block, true);
    bar.querySelector('.no').onclick = stop;
    bar.querySelector('.ok').onclick = async () => {
      const sel = cssPath(cur); stop();
      if (!sel) return;
      CFG.hides = [...new Set([...(CFG.hides || []), sel])];
      applyHides(CFG.hides);
      ipcRenderer.invoke('pk:add', sel).catch(() => {});
    };
    picking = { stop };
    if (x != null) { cur = at(x, y); draw(); }
  }

  // ---------- 5b. traducteur (sélection et page entière) ----------
  // Sélection : un petit bouton apparaît à côté du texte choisi ; un clic affiche la traduction tout de suite.
  // Le bouton n'apparaît pas si le texte est déjà dans votre langue (option) ni sur les sites où le traducteur est éteint.
  let bubble = null, trBtn = null, trBtnTimer = 0;
  const TRC = CFG.translate || null;
  const closeTr = () => { bubble?.remove(); bubble = null; trBtn?.remove(); trBtn = null; clearTimeout(trBtnTimer); };
  const selText = () => { const s = getSelection(); return s && !s.isCollapsed ? String(s).trim() : ''; };
  const inField = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); };
  const selRect = () => { try { const r = getSelection().getRangeAt(0).getBoundingClientRect(); return r.width || r.height ? r : null; } catch { return null; } };
  const langName = c => { try { return new Intl.DisplayNames([CFG.lang || 'fr'], { type: 'language' }).of(c || 'und') || c; } catch { return c || '?'; } };
  // détection locale et rapide de l'écriture du texte (sans rien envoyer) : sert à ne pas proposer de traduire un texte déjà dans votre langue
  const SCRIPT = { ar: /[؀-ۿ]/, ru: /[Ѐ-ӿ]/, uk: /[Ѐ-ӿ]/, ja: /[぀-ヿ]/, ko: /[가-힯]/, zh: /[一-鿿]/, he: /[֐-׿]/, el: /[Ͱ-Ͽ]/, th: /[฀-๿]/, hi: /[ऀ-ॿ]/ };
  const STOP = {
    fr: /\b(le|la|les|des|est|et|une|pour|que|qui|dans|pas|vous|avec|sur|ce|il|nous)\b/gi,
    en: /\b(the|and|is|are|of|to|in|that|it|for|you|with|on|this|was|have|be)\b/gi,
    es: /\b(el|los|las|es|y|que|de|en|un|una|por|con|para|del|se|no|lo)\b/gi,
    pt: /\b(o|os|as|é|e|que|de|em|um|uma|para|com|não|do|da|se|por)\b/gi,
    de: /\b(der|die|das|und|ist|nicht|ein|eine|zu|mit|den|ich|sie|es|auf)\b/gi,
    it: /\b(il|lo|gli|è|e|che|di|un|una|per|con|non|del|della|sono)\b/gi,
  };
  function looksLike(text, lang) {
    lang = String(lang || '').split('-')[0];
    const letters = (text.match(/\p{L}/gu) || []).length; if (letters < 4) return false;
    if (SCRIPT[lang]) return (text.match(new RegExp(SCRIPT[lang].source, 'g')) || []).length / letters > 0.5;
    if (Object.values(SCRIPT).some(r => (text.match(new RegExp(r.source, 'g')) || []).length / letters > 0.3)) return false;
    const words = (text.match(/\p{L}+/gu) || []).length; if (words < 4) return false;
    const score = l => (text.match(STOP[l]) || []).length;
    if (!STOP[lang]) return false;
    const mine = score(lang), best = Math.max(...Object.keys(STOP).filter(l => l !== lang).map(score));
    return mine >= 2 && mine > best;
  }
  async function translateSelection(text, rect) {
    text = text || selText(); rect = rect || selRect() || { left: innerWidth / 2 - 180, bottom: 80, top: 60 };
    if (!text) return;
    closeTr();
    bubble = el(`<div class="card" style="width:min(400px,92vw);padding:12px 14px 10px;--a:#8b5cf6"><div class="hd" style="display:flex;align-items:center;gap:6px;color:#8f97aa;font-size:11px;margin-bottom:6px">${ICO.tr}<span class="from" style="flex:1">${esc(pt('Traduction…'))}</span><button class="btn x" style="padding:3px;background:none" title="${esc(pt('Fermer'))}">${ICO.x}</button></div><div class="out" style="white-space:pre-wrap;max-height:42vh;overflow:auto;font-size:14.5px;line-height:1.5"></div><div class="src" style="display:none;margin-top:8px;padding-top:8px;border-top:1px solid #2c3242;color:#8f97aa;font-size:12px;white-space:pre-wrap;max-height:18vh;overflow:auto"></div><div class="ft" style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><button class="btn cp">${ICO.copy}${esc(pt('Copier'))}</button><button class="btn sp">${ICO.spk}${esc(pt('Écouter'))}</button><button class="btn so">${esc(pt('Texte d\'origine'))}</button></div></div>`);
    bubble.style.zIndex = 5;
    const place = () => { if (!bubble) return; const w = bubble.offsetWidth, h = bubble.offsetHeight; bubble.style.left = Math.max(8, Math.min(innerWidth - w - 8, rect.left)) + 'px'; bubble.style.top = (rect.bottom + 8 + h < innerHeight ? rect.bottom + 8 : Math.max(8, rect.top - h - 8)) + 'px'; };
    place();
    bubble.querySelector('.x').onclick = closeTr;
    let out = '', to = 'fr';
    bubble.querySelector('.cp').onclick = () => { try { navigator.clipboard.writeText(out); } catch {} };
    bubble.querySelector('.sp').onclick = () => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(out); u.lang = to; speechSynthesis.speak(u); } catch {} };
    bubble.querySelector('.so').onclick = () => { const s = bubble.querySelector('.src'); s.textContent = text; s.style.display = s.style.display === 'none' ? '' : 'none'; place(); };
    bubble.addEventListener('mousedown', e => e.stopPropagation());
    try {
      // langue détectée automatiquement ; texte déjà dans votre langue → traduit dans la 2e langue (ex. français → anglais)
      const r = await ipcRenderer.invoke('tr:text', [text.slice(0, 5000)], { auto2: true });
      out = r.texts[0] || ''; to = r.to;
      if (!bubble) return;
      bubble.querySelector('.out').textContent = out;
      bubble.querySelector('.from').textContent = ptf('Traduit de {0}', langName(r.from)) + ' → ' + langName(r.to);
    } catch (e) { if (bubble) bubble.querySelector('.out').textContent = ptf('Traduction impossible : {0}', String(e.message || e).replace(/^.*Error: /, '')); }
    place();
  }
  function showTrButton(t, r, x, y) {
    trBtn?.remove();
    trBtn = el(`<button class="card" title="${esc(pt('Traduire'))}" style="all:unset;position:fixed;pointer-events:auto;cursor:pointer;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#8b5cf6;color:#fff;box-shadow:0 6px 18px #0006;opacity:0;transform:scale(.7);transition:opacity .12s,transform .12s">${ICO.tr}</button>`);
    trBtn.style.left = Math.min(innerWidth - 40, x + 8) + 'px'; trBtn.style.top = Math.min(innerHeight - 40, y + 10) + 'px';
    requestAnimationFrame(() => { if (trBtn) { trBtn.style.opacity = 1; trBtn.style.transform = 'none'; } });
    // le bouton réagit dès qu'on appuie dessus (la page ne peut pas effacer la sélection avant)
    trBtn.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); translateSelection(t, r); }, true);
    trBtn.onmousedown = ev => { ev.preventDefault(); ev.stopPropagation(); };
  }
  let trEnabled = !!(TRC && !TRC.off);
  if (TRC) {
    document.addEventListener('mouseup', e => {
      if (!trEnabled || e.button !== 0 || e.composedPath().includes(uiHost)) return;
      clearTimeout(trBtnTimer);
      trBtnTimer = setTimeout(() => {
        const t = selText();
        if (!t || inField() || t.length > 5000) { if (trBtn && !t) { trBtn.remove(); trBtn = null; } return; }
        const mode = TRC.selection;
        if (mode === 'off') return;
        if (TRC.hideSame && looksLike(t, TRC.target)) return;
        const r = selRect(); if (!r) return;
        if (mode === 'auto') return translateSelection(t, r);
        showTrButton(t, r, e.clientX, e.clientY);
      }, 30 + (TRC.delay || 0));
    }, true);
    document.addEventListener('mousedown', e => { if (!e.composedPath().includes(uiHost)) { if (bubble) closeTr(); else if (trBtn) { trBtn.remove(); trBtn = null; } } }, true);
    addEventListener('keydown', e => { if (e.key === 'Escape' && (bubble || trBtn)) closeTr(); }, true);
    addEventListener('scroll', () => { if (trBtn) { trBtn.remove(); trBtn = null; } }, { passive: true, capture: true });
  }
  // traduction de la page : seuls les textes changent, les originaux sont gardés pour « Afficher l'original »
  const SKIP_TR = 'script,style,noscript,code,pre,textarea,input,select,svg,math,kbd,samp,var,[translate=no],.notranslate,[contenteditable=""],[contenteditable=true],dryae-ui,dryae-video-button';
  let trOrig = null, trObs = null, trBusy = false;
  function textNodes(root) {
    const out = []; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (!/[\p{L}]{2}/u.test(n.nodeValue) || !n.parentElement || n.parentElement.closest(SKIP_TR) || (trOrig && trOrig.has(n)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    let n; while ((n = w.nextNode())) out.push(n);
    return out;
  }
  // coupe un long texte en morceaux d'environ 2 500 caractères, entre deux phrases (ou deux mots au pire)
  function cutText(v, max = 2500) {
    const out = []; let rest = v;
    while (rest.length > max) {
      const part = rest.slice(0, max); let k = Math.max(part.lastIndexOf('. '), part.lastIndexOf('! '), part.lastIndexOf('? '), part.lastIndexOf('… '), part.lastIndexOf('。'));
      if (k < max * 0.4) k = part.lastIndexOf(' '); if (k < max * 0.4) k = max - 1;
      out.push(rest.slice(0, k + 1).trim()); rest = rest.slice(k + 1);
    }
    if (rest.trim()) out.push(rest.trim());
    return out;
  }
  async function translateLong(n) {
    const v = n.nodeValue, parts = cutText(v.trim().replace(/\s+/g, ' '));
    const r = await ipcRenderer.invoke('tr:text', parts).catch(() => null);
    if (!r || !trOrig) return;
    const lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
    trOrig.set(n, v); n.nodeValue = lead + parts.map((p, k) => r.texts[k] || p).join(' ') + trail;
    trFrom = r.from; trTo = r.to;
  }
  async function translateNodes(nodes) {
    let i = 0;
    while (i < nodes.length) {
      const batch = []; let size = 0;
      while (i < nodes.length && batch.length < 80 && size < 3500) {
        const n = nodes[i++]; const v = n.nodeValue.trim(); if (!v) continue;
        // 1.7.1 : long paragraphe d'un seul bloc (romans en ligne) : traduit en morceaux de phrases au lieu d'être sauté
        if (v.length > 3000) { if (batch.length) { i--; break; } await translateLong(n); continue; }
        batch.push(n); size += v.length;
      }
      if (!batch.length) continue;
      const r = await ipcRenderer.invoke('tr:text', batch.map(n => n.nodeValue.trim().replace(/\s+/g, ' ')));
      batch.forEach((n, k) => { if (!trOrig) return; const v = n.nodeValue; const lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0]; trOrig.set(n, v); if (r.texts[k]) n.nodeValue = lead + r.texts[k] + trail; });
      toHost('dryae-tr', { state: 'working', from: r.from, to: r.to, done: i, total: nodes.length });
      trFrom = r.from; trTo = r.to;
    }
  }
  let trFrom = '', trTo = '';
  async function translatePage() {
    if (trBusy || !TOP) return;
    trBusy = true; trOrig = trOrig || new Map();
    toHost('dryae-tr', { state: 'working', done: 0 });
    try {
      // d'abord ce qui est visible, puis le reste
      const all = textNodes(document.body);
      const vis = [], rest = [];
      for (const n of all) { const r = n.parentElement.getBoundingClientRect(); (r.bottom > 0 && r.top < innerHeight * 1.5 ? vis : rest).push(n); }
      await translateNodes([...vis, ...rest]);
      document.documentElement.lang = trTo || document.documentElement.lang;
      toHost('dryae-tr', { state: 'done', from: trFrom, to: trTo });
      trObs = trObs || new MutationObserver(ms => { if (!trOrig) return; clearTimeout(trObs.t); trObs.t = setTimeout(() => { const add = []; ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 3 && n.parentElement && !n.parentElement.closest(SKIP_TR) && !trOrig.has(n)) add.push(n); else if (n.nodeType === 1) add.push(...textNodes(n)); })); if (add.length) translateNodes(add).catch(() => {}); }, 600); });
      trObs.observe(document.body, { childList: true, subtree: true });
    } catch (e) { toHost('dryae-tr', { state: 'error', msg: String(e.message || e).replace(/^.*Error: /, '') }); }
    trBusy = false;
  }
  function restorePage() {
    if (trObs) { trObs.disconnect(); }
    if (trOrig) for (const [n, v] of trOrig) { try { n.nodeValue = v; } catch {} }
    trOrig = null;
    toHost('dryae-tr', { state: 'restored' });
  }
  // site traduit automatiquement (choisi dans la fenêtre du traducteur)
  if (TRC && TRC.pageAuto && !TRC.off && TOP) {
    const go = () => setTimeout(() => { if (!looksLike((document.body?.innerText || '').slice(0, 3000), TRC.target)) translatePage(); }, 800);
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  }

  // ---------- bandeaux de cookies : DrYAE clique sur « Refuser » quand c'est possible ----------
  // (boutons connus des outils de consentement les plus courants, sinon un bouton « Tout refuser » dans un bandeau qui parle de cookies)
  if (CFG.cookieRefuse && !CFG.internal) {
    const KNOWN = ['#onetrust-reject-all-handler', '#didomi-notice-disagree-button', '.didomi-continue-without-agreeing', '#CybotCookiebotDialogBodyButtonDecline', '#axeptio_btn_dismiss', '.cky-btn-reject', '.cmplz-deny', '.osano-cm-denyAll', '.iubenda-cs-reject-btn', '[data-testid="uc-deny-all-button"]', '#truste-consent-required', '.sp_choice_type_13', 'button[data-cookiebanner="reject_button"]', '.fc-cta-do-not-consent', '#tarteaucitronAllDenied2', '.cc-deny', '#cookie-reject', '#reject-all', '[aria-label="Tout refuser"]', '[aria-label="Reject all"]'];
    const WORDS = /^(tout refuser|refuser tout|refuser|je refuse|continuer sans accepter|refuser les cookies|reject all|reject|decline all|decline|deny all|only necessary|only essential|necessary only|use necessary cookies only|rechazar todo|rechazar|rejeitar tudo|rejeitar|recusar|отклонить все|отклонить|رفض الكل|رفض|alle ablehnen|nur notwendige|rifiuta tutto|rifiuta)$/i;
    let done = false, tries = 0;
    const look = () => {
      if (done || ++tries > 40) return;
      let b = null;
      for (const s of KNOWN) { const x = document.querySelector(s); if (x && x.offsetParent !== null) { b = x; break; } }
      if (!b) for (const x of document.querySelectorAll('button,[role=button],a[role=button],input[type=button]')) {
        const t = (x.innerText || x.value || x.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
        if (t.length > 40 || !WORDS.test(t) || x.offsetParent === null) continue;
        let p = x, ok = false; for (let i = 0; i < 8 && p; i++, p = p.parentElement) if (/cookie|consent|gdpr|rgpd|privacy|confidentialit/i.test((p.id || '') + ' ' + (p.className || '') + ' ' + (i > 2 ? (p.innerText || '').slice(0, 600) : ''))) { ok = true; break; }
        if (ok) { b = x; break; }
      }
      if (b) { done = true; try { b.click(); } catch {} toHost('dryae-cookie', location.hostname); }
    };
    const start = () => { look(); const mo = new MutationObserver(() => { clearTimeout(mo.t); mo.t = setTimeout(look, 250); }); mo.observe(document.documentElement, { childList: true, subtree: true }); setTimeout(() => mo.disconnect(), 15000); };
    if (TOP) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start(); }
  }

  // ---------- mode lecture : seulement le texte de l'article (préparé par Readability, Mozilla, Apache-2.0) ----------
  let reader = null;
  const RD = { size: 19, theme: 'light', width: 720, font: 'sans', ...(CFG.reader || {}) };
  const RTH = { light: ['#ffffff', '#1d1d1f', '#0b57d0'], sepia: ['#f4ecd8', '#3b2f1e', '#8a4b08'], dark: ['#15171c', '#e3e5ea', '#8ab4f8'] };
  // le contenu vient de la page : on garde le texte et les images, sans scripts ni attributs d'événements
  function cleanNode(html) {
    const doc = new DOMParser().parseFromString('<!doctype html><body>' + (html || ''), 'text/html');
    doc.querySelectorAll('script,style,iframe,object,embed,form,input,button,link,meta,noscript').forEach(n => n.remove());
    doc.querySelectorAll('*').forEach(n => { for (const a of [...n.attributes]) { const k = a.name.toLowerCase(); if (k.startsWith('on') || k === 'style' || k === 'class' || k === 'id' || ((k === 'href' || k === 'src') && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name); } if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener'); } if (n.tagName === 'IMG') n.setAttribute('loading', 'lazy'); });
    return doc.body;
  }
  function readerOpen(a) {
    if (!a || !a.html) return hint(pt('Pas d\'article à afficher sur cette page'));
    const [bg, fg, ln] = RTH[RD.theme] || RTH.light;
    const box = el(`<div class="card rd" role="dialog" aria-modal="true" aria-label="${esc(pt('Mode lecture'))}" tabindex="-1" style="inset:0;border-radius:0;border:0;overflow:auto;background:${bg};color:${fg};z-index:2147483647">
      <style>.rd .bar{position:sticky;top:0;display:flex;gap:6px;align-items:center;justify-content:center;flex-wrap:wrap;padding:8px;background:${bg}ee;border-bottom:1px solid #8884;backdrop-filter:blur(6px)}.rd .bar button{all:unset;cursor:pointer;padding:6px 10px;border-radius:8px;background:#8882;font:600 13px "Segoe UI",sans-serif;color:${fg}}.rd .bar button:focus-visible{outline:2px solid ${ln}}.rd article{margin:0 auto;padding:28px 22px 80px;max-width:${RD.width}px;font:${RD.size}px/1.7 ${RD.font === 'serif' ? 'Georgia,"Times New Roman",serif' : RD.font === 'easy' ? 'Verdana,Tahoma,sans-serif' : '"Segoe UI",Arial,sans-serif'};${RD.font === 'easy' ? 'letter-spacing:.04em;word-spacing:.14em;' : ''}}.rd article h1{font-size:1.7em;line-height:1.25;margin:.2em 0 .3em}.rd .by{opacity:.7;font-size:.85em;margin-bottom:1.4em}.rd article img,.rd article video,.rd article figure{max-width:100%;height:auto}.rd article a{color:${ln}}.rd article pre{white-space:pre-wrap;background:#8881;padding:10px;border-radius:8px}.rd article table{border-collapse:collapse;max-width:100%}.rd article td,.rd article th{border:1px solid #8885;padding:4px 6px}</style>
      <div class="bar">
        <button data-r="minus" aria-label="${esc(pt('Texte plus petit'))}">A−</button><button data-r="plus" aria-label="${esc(pt('Texte plus grand'))}">A+</button>
        <button data-r="theme">${esc(pt('Couleurs'))}</button><button data-r="font">${esc(pt('Police'))}</button><button data-r="width">${esc(pt('Largeur'))}</button>
        <button data-r="speak">🔊 ${esc(pt('Lire à voix haute'))}</button><button data-r="close" aria-label="${esc(pt('Fermer le mode lecture (Échap)'))}">✕ ${esc(pt('Fermer'))}</button>
      </div>
      <article lang="${esc(a.lang || '')}" dir="${esc(a.dir || 'auto')}"><h1></h1><div class="by"></div><div class="ct"></div></article></div>`);
    box.querySelector('h1').textContent = a.title || document.title;
    box.querySelector('.by').textContent = [a.byline, a.site].filter(Boolean).join(' · ');
    box.querySelector('.ct').append(...cleanNode(a.html).childNodes);
    const save = () => ipcRenderer.invoke('reader:pref', RD).catch(() => {});
    box.querySelector('.bar').onclick = e => {
      const k = e.target.closest('[data-r]')?.dataset.r; if (!k) return;
      if (k === 'close') return readerClose();
      if (k === 'speak') return speaking ? speakStop() : speak(box.querySelector('article').innerText, a.lang);
      if (k === 'plus') RD.size = Math.min(34, RD.size + 2); if (k === 'minus') RD.size = Math.max(13, RD.size - 2);
      if (k === 'theme') RD.theme = { light: 'sepia', sepia: 'dark', dark: 'light' }[RD.theme] || 'light';
      if (k === 'font') RD.font = { sans: 'serif', serif: 'easy', easy: 'sans' }[RD.font] || 'sans';
      if (k === 'width') RD.width = RD.width >= 900 ? 560 : RD.width + 170;
      save(); readerClose(true); readerOpen(a);
    };
    box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); readerClose(); } }, true);
    reader = { box, a, overflow: document.documentElement.style.overflow };
    document.documentElement.style.overflow = 'hidden';
    setTimeout(() => box.focus(), 30);
    toHost('dryae-reader', true);
  }
  function readerClose(keep) { if (!reader) return; reader.box.remove(); document.documentElement.style.overflow = reader.overflow || ''; reader = null; if (!keep) { speakStop(); toHost('dryae-reader', false); } }

  // ---------- lecture à voix haute (voix installées dans Windows) ----------
  let speaking = null;
  function speakStop() { try { speechSynthesis.cancel(); } catch {} speaking?.card?.remove(); speaking = null; }
  function speak(text, lang) {
    speakStop();
    text = String(text || '').replace(/\s+/g, ' ').trim(); if (!text) return hint(pt('Rien à lire sur cette page'));
    // phrases d'au plus 220 caractères (les longues phrases coupent certaines voix)
    const parts = (text.match(/[^.!?。！？]+[.!?。！？]*\s*/g) || [text]).flatMap(s => s.length <= 220 ? [s] : s.match(/.{1,220}(\s|$)/g));
    const L = (lang || document.documentElement.lang || navigator.language || 'fr').toLowerCase();
    const voice = () => { const v = speechSynthesis.getVoices(); return v.find(x => x.lang.toLowerCase() === L) || v.find(x => x.lang.toLowerCase().startsWith(L.split('-')[0])) || null; };
    const card = el(`<div class="card" role="region" aria-label="${esc(pt('Lecture à voix haute'))}" style="left:50%;bottom:18px;transform:translateX(-50%);padding:8px 10px;display:flex;gap:6px;align-items:center;font-size:12.5px;z-index:2147483647"><b>🔊 ${esc(pt('Lecture à voix haute'))}</b><span class="pg" style="color:#8f97aa;min-width:54px"></span><button class="btn" data-s="slow" aria-label="${esc(pt('Plus lent'))}">−</button><span class="rt">1×</span><button class="btn" data-s="fast" aria-label="${esc(pt('Plus rapide'))}">+</button><button class="btn" data-s="pause">${esc(pt('Pause'))}</button><button class="btn" data-s="stop">${esc(pt('Arrêter'))}</button></div>`);
    speaking = { card, i: 0, rate: +(CFG.reader?.rate) || 1, paused: false };
    const S = speaking;
    const next = () => {
      if (speaking !== S) return;
      if (S.i >= parts.length) return speakStop();
      card.querySelector('.pg').textContent = Math.round(S.i / parts.length * 100) + ' %';
      const u = new SpeechSynthesisUtterance(parts[S.i]); u.lang = L; const v = voice(); if (v) u.voice = v; u.rate = S.rate;
      u.onend = () => { S.i++; next(); }; u.onerror = () => { S.i++; next(); };
      speechSynthesis.speak(u);
    };
    card.onclick = e => {
      const k = e.target.closest('[data-s]')?.dataset.s; if (!k) return;
      if (k === 'stop') return speakStop();
      if (k === 'pause') { S.paused = !S.paused; S.paused ? speechSynthesis.pause() : speechSynthesis.resume(); e.target.textContent = pt(S.paused ? 'Reprendre' : 'Pause'); return; }
      S.rate = Math.max(0.5, Math.min(2.5, S.rate + (k === 'fast' ? 0.25 : -0.25))); card.querySelector('.rt').textContent = S.rate + '×';
      ipcRenderer.invoke('reader:pref', { ...RD, rate: S.rate }).catch(() => {});
      speechSynthesis.cancel(); next();
    };
    if (!speechSynthesis.getVoices().length) speechSynthesis.onvoiceschanged = () => { speechSynthesis.onvoiceschanged = null; };
    next();
  }

  // ---------- accessibilité dans les pages web : lecture facilitée, animations réduites ----------
  let a11yKeys = [];
  function a11yPage(e = {}) {
    if (!TOP && !e.frames) { /* aussi dans les cadres : même réglage */ }
    for (const k of a11yKeys) try { webFrame.removeInsertedCSS(k); } catch {}
    a11yKeys = [];
    try {
      if (e.easy) a11yKeys.push(webFrame.insertCSS('body,body *:not(code):not(pre):not(kbd):not([class*=icon]):not(i){font-family:Verdana,Tahoma,"Segoe UI",sans-serif!important;letter-spacing:.04em!important;word-spacing:.14em!important}p,li,dd,td{line-height:1.6!important}'));
      if (e.rm) a11yKeys.push(webFrame.insertCSS('*,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}'));
    } catch {}
  }
  if (CFG.a11y && !CFG.internal) a11yPage(CFG.a11y);
  // économiseur de données sans le module des lumières : pas de vidéo lancée toute seule non plus
  if (CFG.dataSaver && !CFG.lights && !CFG.internal) document.addEventListener('play', e => { const v = e.target; if (v.tagName === 'VIDEO' && !(navigator.userActivation && navigator.userActivation.hasBeenActive)) { try { v.pause(); } catch {} } }, true);

  // ---------- 5c. lumières tamisées, protection des yeux, mode nuit, outils vidéo ----------
  let lights = null, autoLit = false;
  const L = CFG.lights || {};
  const LC = { opacity: +L.opacity || 85, color: /^#[0-9a-f]{6}$/i.test(L.color || '') ? L.color : '#000000' };
  function lightsTarget() {
    const v = pickVideo(200); if (v) return v;
    let best = null, area = 0;
    for (const f of document.querySelectorAll('iframe')) { const r = f.getBoundingClientRect(); const a = r.width * r.height; if (r.width >= 300 && r.height >= 160 && /youtube|vimeo|dailymotion|player|embed|video|stream|twitch/i.test(f.src || '') && a > area) { area = a; best = f; } }
    return best;
  }
  const opNow = () => Math.max(0.3, Math.min(0.97, LC.opacity / 100));
  // 1.7.0 : voile posé sur la page (lumières tamisées, protection des yeux) : le traducteur de scans le retire de la photo
  // de la page, pour lire l'image normale — l'écran, lui, reste tamisé
  var veilInfo = () => ({ lights: lights || earlyKey ? { op: opNow(), color: LC.color } : null, eye: eyeEl ? eyeA : 0 });
  // 1.7.1 : « Lumières éteintes » toujours actif → voile posé dès le tout début du chargement (comme le mode nuit),
  // pour ne jamais voir la page claire ; il laisse la place au vrai voile (avec le trou de la vidéo) dès qu'il est prêt
  let earlyKey = null;
  const earlyOff = () => { if (earlyKey) { try { webFrame.removeInsertedCSS(earlyKey); } catch {} earlyKey = null; } };
  function lightsOn(auto, quiet) {
    if (lights) return;
    const t = lightsTarget();
    const fade = L.fade !== false ? 'opacity .45s ease' : 'none';
    // 1.7.3 : un seul voile qui couvre toujours toute la fenêtre (inset: 0), avec un trou à la place de la vidéo :
    // il suit tout seul les changements de taille (fenêtre réduite, plein écran…)
    const panes = [el(`<div style="position:fixed;inset:0;pointer-events:${L.clickOff === false ? 'none' : 'auto'};background:${LC.color};opacity:0;transition:${fade};cursor:pointer"></div>`)];
    const glow = el('<div style="position:fixed;pointer-events:none;border-radius:6px;opacity:0;transition:opacity .6s,box-shadow 1s"></div>');
    const tip = el(`<div class="card" style="left:50%;top:14px;transform:translateX(-50%);padding:6px 12px;font-size:12px;opacity:.85">${esc(pt(L.clickOff === false ? 'Échap pour rallumer' : 'Cliquez à côté pour rallumer'))}</div>`);
    setTimeout(() => tip.remove(), 2200);
    let raf = 0;
    let t2 = 0, lastKey = '';
    const lay = () => {
      // la vidéo arrive après coup (nouvelle page) : on la retrouve
      if ((!t || !t.isConnected) && ++t2 % 30 === 0) t = lightsTarget();
      const W = document.documentElement.clientWidth || innerWidth, H = document.documentElement.clientHeight || innerHeight;
      let r = t && t.isConnected ? t.getBoundingClientRect() : null;
      // pas de trou si la « vidéo » est cachée, minuscule ou couvre presque toute la page
      if (r && (r.width < 120 || r.height < 70 || r.right <= 0 || r.bottom <= 0 || r.left >= W || r.top >= H || (r.width * r.height) > W * H * 0.9)) r = null;
      const fs = !!document.fullscreenElement;
      const k = r ? [r.left, r.top, r.right, r.bottom].map(Math.round).join(',') + fs : 'none' + fs;
      if (k !== lastKey) {
        lastKey = k;
        if (r) { const l = Math.max(0, r.left), rt = Math.min(W, r.right), tp = Math.max(0, r.top), bt = Math.min(H, r.bottom);
          panes[0].style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}px ${tp}px, ${rt}px ${tp}px, ${rt}px ${bt}px, ${l}px ${bt}px, ${l}px ${tp}px)`;
          Object.assign(glow.style, { left: l + 'px', top: tp + 'px', width: Math.max(0, rt - l) + 'px', height: Math.max(0, bt - tp) + 'px', display: fs ? 'none' : '' });
        } else { panes[0].style.clipPath = 'none'; glow.style.display = 'none'; }
        panes[0].style.display = fs ? 'none' : '';
      }
      raf = requestAnimationFrame(lay);
    };
    const relay = () => { lastKey = ''; };
    addEventListener('resize', relay); document.addEventListener('fullscreenchange', relay);
    lay();
    // voile du début du chargement déjà là : le vrai voile apparaît d'un coup, sans clignoter
    if (earlyKey) { panes.forEach(p => { p.style.transition = 'none'; p.style.opacity = opNow(); }); requestAnimationFrame(() => requestAnimationFrame(() => { earlyOff(); panes.forEach(p => { p.style.transition = fade; }); })); }
    else requestAnimationFrame(() => panes.forEach(p => { p.style.opacity = opNow(); }));
    panes.forEach(p => { p.onclick = e => { e.preventDefault(); e.stopPropagation(); lightsOff(true); }; });
    // lueur : couleur moyenne de l'image (si la vidéo le permet), sinon violet doux
    let gt = 0; const cv = document.createElement('canvas'); cv.width = cv.height = 4;
    const tint = () => {
      if (!lights) return;
      if (!L.glow || !t || t.tagName !== 'VIDEO') { glow.style.opacity = 0; } else {
        let c = '139,92,246';
        try { const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(t, 0, 0, 4, 4); const d = x.getImageData(0, 0, 4, 4).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } c = `${r / 16 | 0},${g / 16 | 0},${b / 16 | 0}`; } catch {}
        glow.style.boxShadow = `0 0 90px 30px rgba(${c},.55)`; glow.style.opacity = 1;
      }
      gt = setTimeout(tint, 700);
    };
    lights = { panes, glow, off: () => { cancelAnimationFrame(raf); clearTimeout(gt); removeEventListener('resize', relay); document.removeEventListener('fullscreenchange', relay); panes.concat(glow).forEach(p => { p.style.opacity = 0; setTimeout(() => p.remove(), L.fade !== false ? 450 : 0); }); tip.remove(); }, tint };
    tint();
    autoLit = !!auto;
    toHost('dryae-lights', true);
    // allumé à la main : reste éteint sur toutes les pages et tous les onglets jusqu'à ce qu'on rallume
    if (!auto && !quiet) ipcRenderer.invoke('lights:global', true).catch(() => {});
  }
  function lightsOff(user) { if (!lights && earlyKey) { earlyOff(); toHost('dryae-lights', false); if (user !== false) ipcRenderer.invoke('lights:global', false).catch(() => {}); return; } if (!lights) return; lights.off(); lights = null; autoLit = false; toHost('dryae-lights', false); if (user !== false) ipcRenderer.invoke('lights:global', false).catch(() => {}); }
  function lightsLook(o) {
    if (o.opacity) LC.opacity = Math.max(30, Math.min(97, +o.opacity));
    if (o.color && /^#[0-9a-f]{6}$/i.test(o.color)) LC.color = o.color;
    for (const k of ['glow', 'wheelVolume', 'stopAutoplay', 'auto']) if (k in o) L[k] = !!o[k];
    if (lights) { lights.panes.forEach(p => { p.style.opacity = opNow(); p.style.background = LC.color; }); lights.tint(); }
  }
  // bulle d'information (opacité, volume…)
  let hintEl = null, hintT = 0;
  const hint = (txt, ms = 900) => { if (!hintEl || !hintEl.isConnected) hintEl = el('<div class="card" style="left:50%;top:50%;transform:translate(-50%,-50%);padding:8px 16px;font-size:16px;font-weight:700"></div>'); hintEl.textContent = txt; clearTimeout(hintT); hintT = setTimeout(() => { hintEl?.remove(); hintEl = null; }, ms); };
  // protection des yeux : filtre orangé au-dessus de la page (ne bloque pas les clics)
  // (feuille de style ajoutée par le navigateur : ne touche pas à la page, fonctionne dès le début du chargement)
  let eyeEl = null, eyeA = 0;
  function eye(on, level) {
    if (!TOP) return;
    if (eyeEl) { try { webFrame.removeInsertedCSS(eyeEl); } catch {} eyeEl = null; }
    eyeA = 0;
    if (on) { const a = Math.max(5, Math.min(60, +level || 30)) / 100; eyeA = a; try { eyeEl = webFrame.insertCSS(`html::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:2147483646;background:rgba(255,150,40,${a});mix-blend-mode:multiply}`); } catch {} }
  }
  if (CFG.lights && L.eye) eye(true, L.eyeLevel);
  // outils vidéo
  const VS = { rate: 1, loop: false, zoom: 1, filter: '', full: false };
  const SPEEDS = [1, 1.25, 1.5, 2, 2.5, 3, 0.5, 0.75], ZOOMS = [1, 1.25, 1.5, 2], FILTERS = ['', 'grayscale(1)', 'sepia(.8)', 'contrast(1.35)', 'saturate(1.8)', 'brightness(1.3)'];
  let fullSave = null;
  function videoAct(act) {
    const v = pickVideo(120); if (!v) return hint(pt('Aucune vidéo sur cette page'));
    const next = (arr, x) => arr[(arr.indexOf(x) + 1) % arr.length];
    if (act === 'speed') { setRate(next(SPEEDS, VS.rate), true); return; }
    else if (act === 'loop') { VS.loop = !VS.loop; v.loop = VS.loop; hint(pt(VS.loop ? 'Boucle activée' : 'Boucle désactivée')); }
    else if (act === 'zoom') { VS.zoom = next(ZOOMS, VS.zoom); v.style.transform = VS.zoom === 1 ? '' : `scale(${VS.zoom})`; hint('× ' + VS.zoom); }
    else if (act === 'filter') { VS.filter = next(FILTERS, VS.filter); v.style.filter = VS.filter; hint(VS.filter ? VS.filter.replace(/\(.*/, '') : pt('Sans filtre')); }
    else if (act === 'full') {
      VS.full = !VS.full;
      if (VS.full) { fullSave = v.getAttribute('style') || ''; v.style.cssText += ';position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;z-index:2147483646!important;background:#000!important;object-fit:contain!important'; }
      else { v.setAttribute('style', fullSave || ''); fullSave = null; }
    }
    else if (act === 'shot') { const r = v.getBoundingClientRect(); let z = 1; try { z = webFrame.getZoomFactor() || 1; } catch {} const x = Math.max(0, r.left), y = Math.max(0, r.top); toHost('dryae-shot', { x: x * z, y: y * z, w: (Math.min(innerWidth, r.right) - x) * z, h: (Math.min(innerHeight, r.bottom) - y) * z }); }
    else if (act === 'reset') { VS.rate = 1; VS.loop = false; VS.zoom = 1; VS.filter = ''; v.playbackRate = 1; v.loop = false; v.style.transform = ''; v.style.filter = ''; if (VS.full) videoAct('full'); }
    toHost('dryae-vstate', { ...VS });
  }
  if (CFG.lights) {
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && (lights || earlyKey)) return lightsOff();
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      // Alt+↑ / Alt+↓ : opacité ; Alt+F8 : opacité par défaut ; Alt+F9 : garder l'opacité actuelle ; Alt+F10 : protection des yeux
      if (lights && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); lightsLook({ opacity: LC.opacity + (e.key === 'ArrowUp' ? 5 : -5) }); hint(LC.opacity + ' %'); }
      else if (e.key === 'F8') { e.preventDefault(); lightsLook({ opacity: 85 }); hint('85 %'); }
      else if (e.key === 'F9') { e.preventDefault(); ipcRenderer.invoke('lights:pref', { opacity: LC.opacity }).catch(() => {}); hint(ptf('Opacité gardée : {0} %', LC.opacity)); }
      else if (e.key === 'F10') { e.preventDefault(); const on = !eyeEl; eye(on, L.eyeLevel); ipcRenderer.invoke('lights:pref', { eye: on }).catch(() => {}); hint(pt(on ? 'Protection des yeux activée' : 'Protection des yeux désactivée')); }
    }, true);
    document.addEventListener('play', e => { const v = e.target; if (L.auto && v.tagName === 'VIDEO' && !lights) { const r = v.getBoundingClientRect(); if (r.width >= 320 && r.height >= 180) setTimeout(() => lightsOn(true), 300); } }, true);
    // une pause (clic sur la vidéo) ne rallume pas : seule la fin de la vidéo rallume (mode automatique)
    document.addEventListener('ended', e => { if (e.target.tagName === 'VIDEO' && autoLit) lightsOff(false); }, true);
    // « Lumières éteintes » toujours actif : la nouvelle page s'assombrit aussi
    if (L.global && TOP) {
      try { earlyKey = webFrame.insertCSS(`html::before{content:""!important;display:block!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483645!important;background:${LC.color}!important;opacity:${opNow()}!important}`); } catch {}
      const go = () => setTimeout(() => lightsOn(false, true), 0); if (document.readyState !== 'loading') go(); else document.addEventListener('DOMContentLoaded', go, { once: true }); }
    // pas de lecture automatique tant qu'on n'a pas touché à la page
    document.addEventListener('play', e => { const v = e.target; if ((L.stopAutoplay || CFG.dataSaver) && v.tagName === 'VIDEO' && !(navigator.userActivation && navigator.userActivation.hasBeenActive)) { try { v.pause(); } catch {} } }, true);
    // molette sur une vidéo : volume
    addEventListener('wheel', e => {
      if (!L.wheelVolume || e.ctrlKey) return;
      const v = e.target && e.target.closest ? (e.target.closest('video') || (pickVideo(200) && pickVideo(200).contains?.(e.target) ? pickVideo(200) : null)) : null;
      const vv = v || (() => { const p = pickVideo(200); if (!p) return null; const r = p.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ? p : null; })();
      if (!vv) return;
      e.preventDefault();
      vv.volume = Math.max(0, Math.min(1, Math.round((vv.volume + (e.deltaY < 0 ? 0.05 : -0.05)) * 100) / 100)); if (vv.volume > 0) vv.muted = false;
      hint('🔊 ' + Math.round(vv.volume * 100) + ' %');
    }, { passive: false, capture: true });
  }
  let nightKey = null;
  const NIGHT = 'html{filter:invert(.9) hue-rotate(180deg)!important;background:#fff!important}img,video,picture,canvas,iframe,embed,object,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}';
  // 1.7.1 : PDF (lecteur de DrYAE ou PDF de l'ordinateur) : les pages sont des images qu'il faut aussi foncer, sinon elles restent blanches
  const NIGHT_PDF = 'html{filter:invert(.9) hue-rotate(180deg)!important;background:#fff!important}';
  const night = on => { try { if (on && !nightKey) nightKey = webFrame.insertCSS(CFG.doc === 'pdf' || document.contentType === 'application/pdf' ? NIGHT_PDF : NIGHT); else if (!on && nightKey) { webFrame.removeInsertedCSS(nightKey); nightKey = null; } } catch {} toHost('dryae-night', !!nightKey); };
  if (CFG.lights && L.night) night(true);

  // ---------- 5d. traducteur de scans ----------
  // Lecture du texte des images puis traduction affichée dans des bulles propres, au-dessus de chaque bulle d'origine.
  // Icônes d'action au survol d'une image traduite : original / traduction, comparer (glisser), relire, retirer.
  let scan = null;
  const SC = CFG.scan || {};
  let scIcons = SC.icons !== false;
  function scanInit() {
    if (scan) return;
    const layer = el('<div style="position:fixed;inset:0;pointer-events:none;z-index:0"></div>');
    // 1.7.1 : barre transparente (on voit la page à travers) ; elle redevient pleine quand la souris passe dessus
    const bar = el(`<div class="card scanbar" style="right:16px;bottom:16px;padding:5px 7px;display:flex;align-items:center;gap:6px;font-size:11.5px;background:rgba(22,26,34,.45);backdrop-filter:blur(3px);text-shadow:0 1px 2px #000;transition:background .2s,opacity .2s;opacity:.7""><span style="color:#c4b5fd;display:flex" title="${esc(pt('Traducteur de scans'))}">${ICO.tr}</span><span title="${esc(pt('Traduit sur votre PC : rien n\'est envoyé'))}" style="color:#8f97aa;cursor:default">🔒</span><span class="st" style="color:#8f97aa"></span><button class="btn sel" title="${esc(pt('Affiche le texte lu dans les bulles : sélectionnez un mot pour le corriger ou l\'ajouter au lexique'))}">${esc(pt('Texte lu'))}</button><button class="btn tg">${esc(pt('Afficher l\'original'))}</button><button class="btn st2">${esc(pt('Arrêter'))}</button></div>`);
    bar.addEventListener('mouseenter', () => { bar.style.background = 'rgba(22,26,34,.96)'; bar.style.opacity = 1; });
    bar.addEventListener('mouseleave', () => { bar.style.background = 'rgba(22,26,34,.45)'; bar.style.opacity = .7; });
    scan = { layer, bar, items: new Map(), queue: [], busy: false, shown: true, n: 0, io: null, tools: null, hover: null };
    bar.querySelector('.tg').onclick = () => { scan.shown = !scan.shown; layer.style.display = scan.shown ? '' : 'none'; bar.querySelector('.tg').textContent = pt(scan.shown ? 'Afficher l\'original' : 'Afficher la traduction'); };
    bar.querySelector('.st2').onclick = scanStop;
    // 1.7.0 : toutes les bulles montrent le texte lu (sélectionnable), ou de nouveau la traduction
    bar.querySelector('.sel').onclick = () => {
      scan.orig = !scan.orig;
      for (const it of scan.items.values()) if (it.box) for (const d of it.box.children) if (d._b) { d.textContent = scan.orig ? d._b.text : (d._b.tr || d._b.text); d._w = 0; }
      bar.querySelector('.sel').textContent = pt(scan.orig ? 'Traduction' : 'Texte lu');
      if (scan.orig) status(pt('Sélectionnez un mot du texte lu : corriger, ajouter au lexique, ne jamais traduire'));
    };
    // 1.7.1 : les bulles ne sont replacées que si la page a bougé (défilement, taille, nouvelles images) ou toutes les 0,5 s :
    // avant, tout était recalculé 60 fois par seconde, même page immobile (processeur et batterie)
    let lastSig = '', lastT = 0;
    const loop = () => {
      if (!scan) return;
      const now = performance.now(), de = document.scrollingElement || document.documentElement;
      const sig = scrollX + ',' + scrollY + ',' + innerWidth + ',' + innerHeight + ',' + (de ? de.scrollHeight + ',' + de.scrollTop : '') + ',' + scan.items.size;
      if (sig !== lastSig || now - lastT > 500) { lastSig = sig; lastT = now; for (const [img, it] of scan.items) placeScan(img, it); placeTools(); }
      scan.raf = requestAnimationFrame(loop);
    };
    addEventListener('scroll', () => { lastSig = ''; }, { passive: true, capture: true });
    loop();
    // 1.7.0 : les images qui arrivent sont traduites plus tôt (traduction à l'avance pendant la lecture)
    scan.io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { scanQueue(e.target); scan.io.unobserve(e.target); } }), { rootMargin: '3200px 3200px' });
    // 1.7.3 : webtoon (longues tranches qui se touchent) : traduction préparée encore plus loin à l'avance
    scan.ioFar = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { scanQueue(e.target); scan.ioFar.unobserve(e.target); } }), { rootMargin: '7000px 3200px' });
    scan.sideQ = [];
    // survol : quelle image traduite est sous la souris
    scan.move = e => { if (!scan) return; hoverCand(e); if (!scIcons) return; let hit = null; for (const [img, it] of scan.items) { if (!it.box) continue; const r = img.getBoundingClientRect(); if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { hit = img; break; } } if (hit !== scan.hover) { scan.hover = hit; drawTools(); } };
    addEventListener('mousemove', scan.move, { passive: true, capture: true });
  }
  // ---------- 1.7.3 : quelles images traduire ----------
  // 1. la « colonne de lecture » (images empilées, même centre, largeur proche) ; les images à part (marge, bas de page)
  //    sont traduites après, et laissées telles quelles si ce sont des crédits ; 2. une galerie (presque chaque image est un
  //    lien vers une autre page) n'est pas traduite toute seule ; 3. les images pas encore chargées sont prises à leur
  //    vraie adresse (data-src, srcset…) ; 4. pages affichées comme fond ou dessinées dans un « canvas ».
  const absU = u => { try { return new URL(u, location.href).href; } catch { return ''; } };
  const lazyUrl = i => { for (const a of ['data-src', 'data-original', 'data-lazy-src', 'data-url', 'data-lazy']) { const v = i.getAttribute && i.getAttribute(a); if (v && !/^\s*(data:|javascript:)/i.test(v) && !/\.svg(\?|$)/i.test(v)) return absU(v.trim()); } return ''; };
  const bigSet = i => { const ss = (i.getAttribute && (i.getAttribute('srcset') || i.getAttribute('data-srcset'))) || ''; let u = '', w = 0; for (const part of ss.split(/,\s+/)) { const m = /^(\S+)(?:\s+(\d+)w|\s+([\d.]+)x)?$/.exec(part.trim()); if (!m) continue; const n = m[2] ? +m[2] : m[3] ? parseFloat(m[3]) * 1000 : 1; if (n > w) { w = n; u = absU(m[1]); } } return { u, w: /\d+w/.test(ss) ? w : 0 }; };
  const placeholder = i => i.tagName === 'IMG' && (!(i.naturalWidth > 1) || (i.naturalWidth < 40 && i.naturalHeight < 40));
  function pageSrc(i) {
    if (i.tagName !== 'IMG') return i._bg || '';
    const cur = i.currentSrc || i.src || '';
    if (placeholder(i)) return lazyUrl(i) || bigSet(i).u || cur;
    const b = bigSet(i); if (b.u && b.w > i.naturalWidth * 1.3) return b.u; // version plus grande proposée par le site
    return cur;
  }
  function isCand(e, min) {
    if (e.closest && e.closest('[data-dryae-zone]')) return false;
    if (e.tagName === 'IMG') {
      if (!placeholder(e)) return e.naturalWidth >= min && e.naturalHeight >= min * 0.6;
      if (!lazyUrl(e) && !bigSet(e).u) return false;
      const r = e.getBoundingClientRect(); return r.width >= Math.min(min, 200);
    }
    if (e.tagName === 'CANVAS') return e.width >= min && e.height >= min * 0.6 && e.clientWidth >= 150;
    return !!e._bg && e._bw >= min;
  }
  async function bgCands(min) {
    const out = []; let n = 0;
    for (const e of document.querySelectorAll('div,figure,section,span,a,li')) {
      if (++n > 5000) break;
      if (e._bgSeen) { if (e._bg) out.push(e); continue; }
      if (e.clientWidth < min * 0.8 || e.clientHeight < min * 0.5) continue;
      e._bgSeen = true;
      let m = null; try { m = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(e).backgroundImage || ''); } catch {}
      if (!m || /\.svg(\?|$)|^data:image\/svg/i.test(m[1]) || e.querySelector('img,canvas')) continue;
      const u = absU(m[1]); if (!u) continue;
      const im = new Image(); im.src = u; try { await im.decode(); } catch { continue; }
      if (im.naturalWidth < min || im.naturalHeight < min * 0.6) continue;
      const ar = e.clientWidth / e.clientHeight; if (Math.abs(im.naturalWidth / im.naturalHeight - ar) > ar * 0.04) continue; // fond rogné ou répété : pas une page
      e._bg = u; e._bw = im.naturalWidth; e._bh = im.naturalHeight; out.push(e);
    }
    return out;
  }
  function scanPick(els) {
    const R = els.map(e => { const r = e.getBoundingClientRect(); return { e, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }).filter(q => q.w > 20 && q.h > 20);
    const none = { main: [], side: [], gallery: false, webtoon: false };
    if (!R.length) return none;
    const here = location.href.split('#')[0];
    const links = R.map(q => { const a = q.e.closest && q.e.closest('a[href]'); const h = a ? absU(a.getAttribute('href')).split('#')[0] : ''; return h && h !== here && /^https?:/.test(h) ? h : ''; });
    const L = links.filter(Boolean);
    if (R.length >= 4 && L.length >= Math.ceil(R.length * 0.6) && new Set(L).size >= Math.max(3, Math.ceil(R.length * 0.5))) return { ...none, gallery: true };
    const same = (a, b) => Math.max(a.w, b.w) / Math.min(a.w, b.w) <= 1.35 && Math.abs((a.x + a.w / 2) - (b.x + b.w / 2)) <= Math.max(36, 0.18 * Math.min(a.w, b.w));
    const cols = [];
    for (const q of R) { let best = null; for (const c of cols) if (c.every(z => same(z, q)) && (!best || c.length > best.length)) best = c; best ? best.push(q) : cols.push([q]); }
    const area = c => c.reduce((t, q) => t + q.w * q.h, 0);
    cols.sort((a, b) => area(b) - area(a));
    const main = cols[0];
    for (const q of R) q.e._prevS = q.e._nextS = null;
    if (!(main.length >= 2 || area(main) >= area(R) * 0.4)) return { ...none, main: R.map(q => q.e) }; // pas de colonne nette : comme avant
    main.sort((a, b) => a.y - b.y);
    let touch = 0;
    for (let i = 1; i < main.length; i++) { const g = main[i].y - (main[i - 1].y + main[i - 1].h); if (g >= -3 && g <= 6) { touch++; main[i].e._prevS = main[i - 1].e; main[i - 1].e._nextS = main[i].e; } }
    const webtoon = main.length >= 3 && touch >= (main.length - 1) * 0.6;
    if (!webtoon) for (const q of main) q.e._prevS = q.e._nextS = null;
    const ms = new Set(main.map(q => q.e));
    return { main: main.map(q => q.e), side: R.filter(q => !ms.has(q.e)).map(q => q.e), gallery: false, webtoon };
  }
  // crédits d'une équipe (image à part) : pas traduits ; une note du traducteur (N.B., T/N) l'est
  const looksCredits = t => { if (/\b(N\.?\s?B\.?|T\/?N|TL\s?note|note)\b/i.test(t)) return false; const k = new Set((t.match(/\b(scan\w*|team|translat\w*|clean\w*|typeset\w*|proofread\w*|redraw\w*|raws?|discord|patreon|ko-?fi|credits?|join us|support|staff|qc)\b|www\.|https?:/gi) || []).map(x => x.toLowerCase())); return k.size >= 2; };
  async function scanScan(first) {
    if (!scan) return;
    const min = SC.minSize || 250;
    const imgs = [...document.querySelectorAll('img, canvas')].filter(e => isCand(e, min));
    let els = imgs;
    if (first || !imgs.length) { const bg = await bgCands(min).catch(() => []); els = [...imgs, ...bg.filter(x => !imgs.some(i => x.contains(i)))]; }
    if (!scan) return;
    scan.cands = new Set(els);
    if (!els.length) { if (first) setTimeout(async () => { if (!scan) return; await scanScan(false); if (scan && !scan.cands.size && !scan.items.size) noImages(); }, 2500); return; }
    const P = scanPick(els);
    scan.webtoon = P.webtoon;
    if (P.gallery) { if (first || !scan.gallery) status(pt('Page de galerie : rien n\'est traduit tout seul. Passez la souris sur une image puis « Traduire cette image ».')); scan.gallery = true; return; }
    scan.gallery = false;
    for (const e of P.main) e._side = false;
    for (const e of P.side) e._side = true;
    // colonne de lecture (ou webtoon) : toutes ses pages sont mises en file tout de suite, traduites une par une dans l'ordre
    // de lecture (voir scanPickNext) ; les images à part attendent d'être près de l'écran
    const seq = P.main.length >= 2;
    scan.order = seq ? P.main : [];
    scan.hold = true; // toutes les pages en file d'abord, puis on choisit la première (sinon la 1re de la liste partirait)
    for (const e of P.main) if (!scan.items.has(e) && !(scan.obs || (scan.obs = new WeakSet())).has(e)) { scan.obs.add(e); if (seq) scanQueue(e); else (P.webtoon ? scan.ioFar : scan.io).observe(e); }
    scan.hold = false; scanNext();
    for (const e of P.side) if (!scan.items.has(e) && !(scan.obs || (scan.obs = new WeakSet())).has(e)) { scan.obs.add(e); scan.io.observe(e); }
  }
  function noImages() {
    status(pt('Aucune image à traduire sur cette page'));
    scan?.nobar?.remove();
    const b = el(`<div class="card" style="left:50%;top:16px;transform:translateX(-50%);padding:7px 9px;display:flex;gap:8px;align-items:center;font-size:12.5px"><span>${esc(pt('Aucune image à traduire sur cette page'))}</span><button class="btn" data-a="zone">${esc(pt('Traduire une zone'))}</button><button class="btn" data-a="rep" title="${esc(pt('Prépare un signalement que vous relisez avant l\'envoi'))}">${esc(pt('Signaler'))}</button><button class="btn" data-a="x" aria-label="${esc(pt('Fermer'))}">✕</button></div>`);
    if (scan) { scan.nobar = b; scanMark(); }
    b.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; b.remove(); if (a === 'zone') scanRegion(); else if (a === 'rep') ipcRenderer.invoke('scan:noImages').catch(() => {}); };
    setTimeout(() => b.remove(), 20000);
  }
  // bouton « Traduire cette image » au survol d'une image pas encore traduite (traducteur allumé)
  let hvT = 0;
  function placeHv() { if (!scan?.hvBtn || !scan.hvEl) return; const r = scan.hvEl.getBoundingClientRect(); scan.hvBtn.style.left = Math.max(4, Math.min(innerWidth - 190, r.right - 186)) + 'px'; scan.hvBtn.style.top = Math.max(4, Math.min(innerHeight - 40, r.top + 8)) + 'px'; }
  function hoverCand(e) {
    if (!scan || performance.now() - hvT < 100) return; hvT = performance.now();
    let t = null;
    try { for (const x of document.elementsFromPoint(e.clientX, e.clientY)) { if ((scan.cands && scan.cands.has(x)) || (x.tagName === 'IMG' && isCand(x, 150))) { t = x; break; } } } catch {}
    const it = t && scan.items.get(t);
    if (it) t = null; // déjà traduite, ou en cours
    if (t === scan.hvEl) return placeHv();
    scan.hvEl = t; scan.hvBtn?.remove(); scan.hvBtn = null;
    if (!t) return;
    scan.hvBtn = el(`<button class="btn pri" style="position:fixed;pointer-events:auto;padding:4px 10px;font-size:12px;display:flex;gap:5px;align-items:center">${ICO.tr}<span>${esc(pt('Traduire cette image'))}</span></button>`);
    scan.hvBtn.onclick = ev => { ev.stopPropagation(); const x = scan.hvEl; scan.hvBtn.remove(); scan.hvBtn = null; scan.hvEl = null; if (x) { x._side = false; scanQueue(x, true); } };
    placeHv(); scanMark();
  }
  async function scanStart(onlySrc) {
    scanInit(); loadFont();
    if (onlySrc) { for (const i of document.querySelectorAll('img')) if ((i.currentSrc || i.src) === onlySrc) scanQueue(i, true); return; }
    await scanScan(true);
    // images ajoutées plus tard (défilement infini des webtoons) ou chargées plus tard (adresse remplie au défilement)
    if (scan && !scan.mo) {
      const again = () => { clearTimeout(scan.mt); scan.mt = setTimeout(() => scanScan(false), 700); };
      scan.mo = new MutationObserver(again);
      scan.mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'data-src'] });
      scan.load = e => { if (scan && e.target && e.target.tagName === 'IMG') again(); };
      document.addEventListener('load', scan.load, true);
    }
  }
  // état du traducteur visible par la page (lu par les tests ; rien de privé : messages et boutons affichés)
  // (pas dans le lecteur PDF : y écrire cette valeur bloque la page)
  const scanMark = () => { if (CFG.doc === 'pdf') return; try { const r = scan?.hvBtn?.getBoundingClientRect(); const v = { st: scan ? scan.bar.querySelector('.st').textContent : '', hv: r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null, nobar: !!(scan?.nobar?.isConnected) }; webFrame.executeJavaScript(`try { Object.defineProperty(window, Symbol.for('dryae.scan'), { value: ${JSON.stringify(v)}, configurable: true }); } catch {}`); } catch {} };
  const status = s => { if (scan) { scan.bar.querySelector('.st').textContent = s; scanMark(); } };
  function scanQueue(img, first, fresh) { if (!scan) return; if (scan.items.has(img)) { const it = scan.items.get(img); if (!first || it.blocks) return; } scan.items.set(img, { blocks: null, box: null, fresh: !!fresh }); if (scan.hvEl === img) { scan.hvBtn?.remove(); scan.hvBtn = null; scan.hvEl = null; } if (img._side && !first) (scan.sideQ || (scan.sideQ = [])).push(img); else { if (first) img._first = true; first ? scan.queue.unshift(img) : scan.queue.push(img); } scanNext(); }
  const retry = new WeakMap();
  async function imgBytes(img) {
    try {
      const c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      const b = await new Promise(r => c.toBlob(r, 'image/png'));
      return b ? new Uint8Array(await b.arrayBuffer()) : null;
    } catch { return null; }
  }
  // adresse et contenu à envoyer pour une image, un « canvas » ou une page affichée comme fond
  // 1.7.4 : lecteur PDF : la page est redessinée nette par le lecteur lui-même (pas de copie de l'écran)
  let pdfPgSeq = 0;
  const pdfPage = n => new Promise(ok => {
    const id = ++pdfPgSeq, t = setTimeout(() => { removeEventListener('message', f); ok(null); }, 30000);
    const f = ev => { const d = ev.data; if (ev.source !== window || !d || d.dryaePdfPageRes !== id) return; removeEventListener('message', f); clearTimeout(t); ok(d.data ? { data: new Uint8Array(d.data), w: d.w, h: d.h } : null); };
    addEventListener('message', f); window.postMessage({ dryaePdfPage: id, n }, '*');
  });
  async function scanSrc(e) {
    if (CFG.doc === 'pdf' && e.tagName === 'CANVAS') {
      const n = +(e.closest('.page[data-page-number]')?.dataset.pageNumber || 0);
      const P = n ? await pdfPage(n) : null;
      if (P) return { src: '', data: P.data, natural: { w: P.w, h: P.h } };
    }
    let src = pageSrc(e), data = null;
    if (e.tagName === 'CANVAS') { try { const b = await new Promise(r => e.toBlob(r, 'image/png')); data = b ? new Uint8Array(await b.arrayBuffer()) : null; } catch { data = null; } src = ''; }
    else {
      if (/^(blob|data):/.test(src)) { try { data = new Uint8Array(await (await fetch(src)).arrayBuffer()); } catch {} }
      // image déjà affichée mais dont l'adresse n'est plus lisible (adresse « blob: » retirée par le site) :
      // on la recopie depuis la page elle-même (possible quand elle vient du même site ou autorise le partage)
      if (!data && !/^https?:/.test(src) && e.tagName === 'IMG') data = await imgBytes(e);
    }
    const nw = e.tagName === 'IMG' ? e.naturalWidth : e.tagName === 'CANVAS' ? e.width : e._bw || 0, nh = e.tagName === 'IMG' ? e.naturalHeight : e.tagName === 'CANVAS' ? e.height : e._bh || 0;
    return { src: /^https?:/.test(src) ? src : '', data, natural: { w: nw, h: nh } };
  }
  // 1.7.3 : un message simple pour chaque problème
  function scanWhy(m) {
    m = String(m || '');
    if (/inaccessible/i.test(m)) return pt('Le site ne laisse pas DrYAE prendre cette image : utilisez « Zone » (Ctrl+Maj+S) pour la traduire à l\'écran');
    if (/délai|timeout|timed out/i.test(m)) return pt('Cette image met trop de temps à être lue : elle est passée');
    if (/désactivé/i.test(m)) return pt('Le Traducteur de scans est désactivé');
    if (/ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|net::ERR|fetch failed|network|Failed to fetch/i.test(m)) return pt('Pas de connexion au service de traduction : vérifiez Internet, puis réessayez');
    if (/decode|unsupported|format|invalid image/i.test(m)) return pt('Format d\'image non pris en charge');
    return ptf('Traduction impossible : {0}', m.replace(/^.*Error: /, '').slice(0, 80));
  }
  // 1.7.3 (tests partie 4 : « en défilement, tout n'est pas traduit ») : page par page — on finit une page, puis on passe à
  // celle d'en dessous. D'abord une image demandée par un clic, puis la page en cours de lecture, puis les suivantes vers
  // le bas, puis celles du dessus ; une page qui a pris trop de temps est réessayée une fois, à la fin.
  function scanPickNext() {
    const q = scan.queue;
    for (let i = q.length - 1; i >= 0; i--) if (!q[i].isConnected) { scan.items.delete(q[i]); q.splice(i, 1); }
    if (!q.length) return scan.sideQ.shift();
    const f = q.findIndex(e => e._first); if (f >= 0) { const e = q.splice(f, 1)[0]; e._first = false; return e; }
    let best = 0, bs = Infinity;
    q.forEach((e, i) => { const r = e.getBoundingClientRect(); const v = (e._late ? 1e9 : 0) + (r.bottom > 0 ? r.top : 1e8 - r.bottom); if (v < bs) { bs = v; best = i; } });
    return q.splice(best, 1)[0];
  }
  async function scanNext() {
    if (!scan || scan.busy || scan.hold || (!scan.queue.length && !(scan.sideQ || []).length)) return;
    scan.busy = true;
    // images à part (marge, bas de page) : après toutes celles de la colonne de lecture
    const img = scanPickNext();
    if (!img) { scan.busy = false; return; }
    { const k = (scan.order || []).indexOf(img); status(k >= 0 && scan.order.length > 1 ? ptf('Traduction de la page {0} sur {1}…', k + 1, scan.order.length) : pt('Lecture des images…')); }
    try {
      if (img.tagName === 'IMG' && !img.complete && !lazyUrl(img)) await new Promise(r => { img.addEventListener('load', r, { once: true }); setTimeout(r, 8000); });
      const r = img.getBoundingClientRect(); let dpr = 1; try { dpr = webFrame.getZoomFactor() || 1; } catch {}
      const S0 = await scanSrc(img), src = S0.src, data = S0.data;
      // 1.7.3 : tranches de webtoon qui se touchent : lues avec le bord des tranches voisines (bulles coupées)
      const join = img._prevS || img._nextS ? { prev: img._prevS ? await scanSrc(img._prevS) : null, next: img._nextS ? await scanSrc(img._nextS) : null } : null;
      const vis = { x: Math.max(0, r.left) * dpr, y: Math.max(0, r.top) * dpr, w: (Math.min(innerWidth, r.right) - Math.max(0, r.left)) * dpr, h: (Math.min(innerHeight, r.bottom) - Math.max(0, r.top)) * dpr };
      // 1.7.0 : une image qui ne revient pas (service lent) ne bloque plus les suivantes
      const slow = setTimeout(() => status(pt('Traduction en cours (cela peut prendre quelques secondes)…')), 8000);
      let res;
      try {
        res = await Promise.race([ipcRenderer.invoke('scan:image', { src, data, join, page: location.href, veil: typeof veilInfo === 'function' ? veilInfo() : null, fresh: !!scan?.items.get(img)?.fresh, rect: r.top >= 0 && r.bottom <= innerHeight ? vis : (vis.h > 60 ? vis : null), natural: S0.natural }),
          new Promise((_, no) => setTimeout(() => no(new Error(pt('délai dépassé, image passée'))), 150000))]);
      } finally { clearTimeout(slow); }
      const it = scan?.items.get(img);
      // image à part qui contient les crédits de l'équipe : laissée telle quelle
      if (it && img._side && res.blocks?.length && looksCredits(res.blocks.map(b => b.text).join(' '))) res = { ...res, blocks: [] };
      if (it) {
        it.join = res.join || null;
        it.blocks = res.blocks; it.w = res.w; it.key = res.key; it.to = res.to; it.captured = res.captured ? { left: Math.max(0, r.left) - r.left, top: Math.max(0, r.top) - r.top, w: vis.w / dpr } : null;
        it.box?.remove(); it.box = drawScan(it); it.cmp = 100;
        scan.n += res.blocks.length;
        if (res.from) toHost('dryae-scanlang', { from: res.from, to: res.to });
        if ((res.needModel || res.unreadable) && !scan.askedModel) { scan.askedModel = true; toHost('dryae-scanmodel', res.needModel || '?'); }
      }
      // 1.7.0 : l'utilisateur sait pourquoi l'IA n'a pas servi (la traduction habituelle a pris le relais)
      const why = { quota: pt('IA : limite gratuite du jour atteinte, traduction habituelle'), minute: pt('IA : trop de pages d\'un coup, traduction habituelle pour cette page'), badkey: pt('IA : clé refusée, traduction habituelle'), busy: pt('IA : service surchargé chez Google, traduction habituelle (nouvel essai dans 2 min)'), error: pt('IA indisponible pour cette page, traduction habituelle') + (res.aiWhy ? ' (' + res.aiWhy + ')' : '') }[res.ai];
      status(ptf('{0} bulle(s) traduite(s)', scan?.n || 0) + (why ? ' · ' + why : '') + (!res.blocks?.length && res.unreadable ? ' · ' + pt('texte illisible sur cette image (trop petit ou trop flou)') : ''));
    } catch (e) {
      // image pas encore lisible (hors de l'écran, protégée) : on réessaie quand elle sera bien visible (3 fois au plus)
      const n = (retry.get(img) || 0) + 1;
      if (scan && /inaccessible/i.test(String(e.message || e)) && n <= 3) { retry.set(img, n); scan.items.delete(img); setTimeout(() => scan && scan.io.observe(img), 1500); }
      else if (scan && /délai|timeout/i.test(String(e.message || e)) && !img._late) { img._late = true; scan.items.delete(img); setTimeout(() => scan && scanQueue(img), 500); }
      else status(scanWhy(e.message || e));
    }
    if (scan) { scan.busy = false; scanNext(); }
  }
  // 1.7.0 : enregistrer les pages traduites (.cbz ou PDF) — la traduction est dessinée sur chaque image.
  // Possible quand les images viennent du PC (lecteur de BD) ou du même site ; sinon l'image ne peut pas être recopiée.
  // 1.7.1 : toutes les pages du chapitre, dans l'ordre. Si la page ne montre qu'une partie des images (lecteur page par page,
  // chargement au défilement), on cherche dans la page la liste des adresses d'images du même dossier que l'image affichée.
  const sameOrigin = u => { if (!u || /^(data|blob):/.test(u)) return true; try { return new URL(u, location.href).origin === location.origin; } catch { return false; } };
  function chapterPages(imgs) {
    const src = i => i.currentSrc || i.src || '';
    const dir = u => { try { const x = new URL(u, location.href); return x.origin + x.pathname.replace(/[^/]*$/, ''); } catch { return ''; } };
    const lazy = [...document.querySelectorAll('img')].map(i => !i.naturalWidth && (i.dataset.src || i.dataset.lazySrc || i.dataset.original || '')).filter(Boolean);
    const dirs = new Set([...imgs.map(i => dir(src(i))), ...lazy.map(dir)].filter(Boolean));
    if (!dirs.size) return imgs;
    const text = [...document.scripts].filter(x => !x.src).map(x => x.textContent).join('\n').replace(/\\\//g, '/') + '\n' + lazy.join('\n');
    const by = new Map();
    for (const m of text.matchAll(/(?:https?:)?\/\/[^\s"'<>()\\,]+?\.(?:jpe?g|png|webp|avif)(?:\?[^\s"'<>()\\,]*)?/gi)) {
      let u = m[0]; if (u.startsWith('//')) u = location.protocol + u;
      const d = dir(u); if (!dirs.has(d)) continue;
      if (!by.has(d)) by.set(d, new Set()); by.get(d).add(u);
    }
    // le dossier des pages = celui (parmi les images de la page) qui a le plus d'adresses dans la liste du lecteur
    let d = '', found = [];
    for (const [k, v] of by) if (v.size > found.length) { d = k; found = [...v]; }
    const shown = imgs.filter(i => dir(src(i)) === d);
    if (found.length < 3 || found.length <= shown.length) return imgs;
    // pages du lecteur dans l'ordre de la liste ; les autres images (bannière, logo…) sont laissées de côté
    return found.slice(0, 2000).map(u => shown.find(i => src(i) === u) || u);
  }

  // 1.7.1 : orig = pages dans leur langue d'origine (sans traduction), même sans lancer le traducteur
  async function scanExport(fmt, orig) {
    if (!scan && !orig) { scanStart(); return hint(pt('Traduction des images en cours : enregistrez quand la page est traduite')); }
    if (!orig) await loadFont();
    const min = SC.minSize || 250;
    let imgs = [...document.querySelectorAll('img')].filter(i => i.naturalWidth >= min && i.naturalHeight >= min * 0.6);
    // bandeaux très larges (logo, bannière du site) : pas des pages, laissés de côté s'il y a d'autres images
    const pages = imgs.filter(i => i.naturalWidth <= i.naturalHeight * 3); if (pages.length) imgs = pages;
    // 1.7.3 : colonne de lecture repérée : seules ses pages sont enregistrées (pas l'image à part, ni la galerie)
    { const P = scanPick(imgs); if (P.main.length >= 2 && !P.gallery) imgs = P.main; }
    // 1.7.1 : lecteurs « page par page » : une seule image est affichée, la liste complète des pages est dans la page
    // (script du lecteur ou images pas encore chargées) → on prend toutes les pages, dans l'ordre
    const list = chapterPages(imgs);
    const out = []; let done = 0, blocked = 0, k = 0;
    status(pt('Enregistrement des pages…'));
    for (let entry of list) {
      k++; if (list.length > 3) status(ptf('Enregistrement des pages… {0}/{1}', k, list.length));
      let img = entry instanceof HTMLImageElement ? entry : imgs.find(i => (i.currentSrc || i.src) === entry), url = null, fetched = null;
      let it = img && scan?.items.get(img); const w0 = img?.naturalWidth;
      // image venue d'un autre serveur (souvent le cas des lecteurs en ligne) : elle ne peut pas être recopiée telle quelle
      // depuis la page → on la récupère comme le lecteur l'a fait (même session), puis on la recopie
      if (img && !sameOrigin(img.currentSrc || img.src)) entry = img.currentSrc || img.src, img = null;
      if (!img) {
        // page pas affichée : on la télécharge comme le lecteur l'aurait fait (même session, même page d'origine)
        try {
          const b = await ipcRenderer.invoke('scan:page', { src: entry, page: location.href });
          if (!b) throw 0; fetched = b; url = URL.createObjectURL(new Blob([b]));
          img = new Image(); img.src = url; await img.decode();
        } catch { if (url) URL.revokeObjectURL(url); blocked++; continue; }
      }
      // 1.7.2 (signalement de l'utilisateur : « 34 pages, dont 10 traduites ») : les pages pas encore traduites à l'écran
      // (pas encore atteintes en lisant, ou chargées seulement pour l'enregistrement) sont traduites maintenant
      if (!orig && !it?.blocks) {
        status(ptf('Traduction des pages… {0}/{1}', k, list.length));
        try {
          const src0 = typeof entry === 'string' ? entry : (img.currentSrc || img.src || '');
          let data = fetched; if (!data && !/^https?:/.test(src0)) data = await imgBytes(img);
          const res = await Promise.race([ipcRenderer.invoke('scan:image', { src: data ? '' : (/^https?:/.test(src0) ? src0 : ''), data, page: location.href, veil: typeof veilInfo === 'function' ? veilInfo() : null, natural: { w: img.naturalWidth, h: img.naturalHeight } }),
            new Promise((_, no) => setTimeout(() => no(new Error('délai')), 150000))]);
          if (res?.blocks) it = { blocks: res.blocks, w: res.w, to: res.to, key: res.key };
        } catch {}
      }
      // 1.7.2 : écriture identique à l'écran (mêmes zones, mêmes tailles, mêmes coupures) ; une image très haute (webtoon)
      // est coupée en plusieurs pages du fichier, entre deux bulles (au-delà de ~16 000 points, elle ne peut pas être recopiée)
      const W = img.naturalWidth, H = img.naturalHeight, MAXH = 12000;
      const tr = !orig && it?.blocks?.length;
      const kx = W / (it?.w || w0 || W);
      const Z = tr ? scanZones(it) : [];
      const cuts = [0];
      while (H - cuts[cuts.length - 1] > MAXH) {
        let y = cuts[cuts.length - 1] + MAXH;
        // remonter la coupure tant qu'elle traverse une bulle (au plus d'un quart de page)
        for (let n = 0; n < 40 && tr && Z.some(z => z[1] * kx - 6 < y && z[3] * kx + 6 > y); n++) y -= MAXH / 160;
        cuts.push(Math.round(y));
      }
      cuts.push(H);
      if (tr) done++;
      // 1.7.2 : fonds reconstruits des pages de texte (« mise en page fidèle ») chargés avant le dessin
      const pimg = new Map();
      if (tr) for (const b of it.blocks) for (const q of [...((b.layout === 'lines' && b.slots) || []).map(sl => sl.patch), ...(b.patches || [])]) if (q && !pimg.has(q.src)) { const im = new Image(); im.src = q.src; try { await im.decode(); pimg.set(q.src, im); } catch {} }
      let ok = true;
      for (let p = 0; p + 1 < cuts.length; p++) {
        const sy = cuts[p], sh = cuts[p + 1] - sy;
        const c = document.createElement('canvas'); c.width = W; c.height = sh;
        const ctx = c.getContext('2d'); ctx.drawImage(img, 0, sy, W, sh, 0, 0, W, sh);
        if (tr) {
          ctx.save(); ctx.translate(0, -sy);
          it.blocks.forEach((b, i) => {
            const t0 = b.tr || ''; if (b.skip || !t0 || t0 === b.text) return;
            if (b.layout === 'lines' && Array.isArray(b.slots) && b.slots.length) {
              for (const sl of b.slots) { const q = sl.patch; const im = q && pimg.get(q.src); if (im) ctx.drawImage(im, q.x0 * kx, q.y0 * kx, (q.x1 - q.x0) * kx, (q.y1 - q.y0) * kx); }
              const L = Math.min(...b.slots.map(q => q.x0)), R = Math.max(...b.slots.map(q => q.x1));
              for (const o of flowSlots(b.caps ? t0.toUpperCase() : t0, b.slots, kx, b.align)) {
                if (!o.text) continue;
                ctx.font = `700 ${o.fs}px ${LFONT}`; ctx.fillStyle = o.s.ink; ctx.textBaseline = 'middle';
                const yy = (o.s.y0 + o.s.h / 2) * kx;
                if (b.align === 'center') { ctx.textAlign = 'center'; ctx.fillText(o.text, (L + R) / 2 * kx, yy); } else { ctx.textAlign = 'left'; ctx.fillText(o.text, o.s.x0 * kx, yy); }
              }
              return;
            }
            const [X0, Y0, X1, Y1] = Z[i]; if (Y1 * kx < sy - 10 || Y0 * kx > sy + sh + 10) return;
            const bg = b.bg || '#fff', pad = 4 * kx;
            // gomme : sur le texte d'origine seulement (comme à l'écran)
            // 1.7.2 : texte hors bulle sur plusieurs lignes : gomme ligne par ligne (comme à l'écran)
            // 1.7.3 : texte écrit sur le dessin : le dessin refait sous les lettres (pas de gomme de couleur)
            const pat = Array.isArray(b.patches) && b.patches.length && b.patches.every(q => pimg.get(q.src));
            const lined = (!b.bubble && !b.prose && Array.isArray(b.boxes) && b.boxes.length > 1) || pat;
            if (pat) for (const q of b.patches) ctx.drawImage(pimg.get(q.src), q.x0 * kx, q.y0 * kx, (q.x1 - q.x0) * kx, (q.y1 - q.y0) * kx);
            else { ctx.fillStyle = bg; ctx.beginPath();
            for (const q of lined ? b.boxes : [[b.x0, b.y0, b.x1, b.y1]]) {
              const ex = q[0] * kx - 4, ey = q[1] * kx - 4, ew = (q[2] - q[0]) * kx + 8, eh = (q[3] - q[1]) * kx + 8;
              (ctx.roundRect ? ctx.roundRect(ex, ey, ew, eh, 6) : ctx.rect(ex, ey, ew, eh));
            }
            ctx.fill(); }
            let x = X0 * kx - pad, y = Y0 * kx - pad, w = (X1 - X0) * kx + pad * 2, h = (Y1 - Y0) * kx + pad * 2;
            if (b.vertical && !b.bubble) { const ww = Math.max(w, h * 0.55); x -= (ww - w) / 2; w = ww; }
            // pas de bulle repérée : la zone entière prend la couleur du fond (comme à l'écran)
            if ((!b.bubble || b.prose) && !lined) { ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); }
            const prose = !!b.prose, font = prose ? 'Georgia, "Times New Roman", serif' : FONT;
            const orig0 = b.lh ? b.lh * kx * (b.vertical ? 0.75 : prose ? 0.95 : 1.08) : h * 0.5;
            const max = Math.max(5 * kx, Math.min(24 * kx, Math.max(8 * kx, orig0)));
            const txt = b.caps ? t0.toUpperCase() : t0, lg = String(it.to || '').split('-')[0];
            const f = fitCanvas(ctx, txt, w - 4, h - 2, font, max, 5 * kx, lg, prose ? 400 : 700, prose ? 1.25 : 1.12);
            ctx.fillStyle = inkOn(bg); ctx.textBaseline = 'middle'; ctx.font = `${prose ? 400 : 700} ${f.size}px ${font}`;
            const rtl = RTL.test(lg); ctx.direction = rtl ? 'rtl' : 'ltr';
            const lh = f.size * (prose ? 1.25 : 1.12), yy = y + h / 2 - (f.lines.length - 1) * lh / 2;
            if (prose) { ctx.textAlign = rtl ? 'right' : 'left'; f.lines.forEach((l, j) => ctx.fillText(l, rtl ? x + w - 2 : x + 2, yy + j * lh)); }
            else {
              ctx.textAlign = 'center';
              // contour de la couleur du fond (texte lisible sur le dessin, sans rectangle)
              if (lined) { ctx.save(); ctx.strokeStyle = bg; ctx.lineWidth = Math.max(2, f.size * 0.22); ctx.lineJoin = 'round'; f.lines.forEach((l, j) => ctx.strokeText(l, x + w / 2, yy + j * lh)); ctx.restore(); ctx.fillStyle = inkOn(bg); }
              f.lines.forEach((l, j) => ctx.fillText(l, x + w / 2, yy + j * lh));
            }
          });
          ctx.restore();
        }
        // 1.7.2 : qualité JPEG 0,97 (avant 0,92 : le dessin perdait un peu de netteté à chaque enregistrement)
        try { const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.97)); if (!bl) throw 0; out.push(new Uint8Array(await bl.arrayBuffer())); }
        catch { ok = false; }
        c.width = c.height = 0;
      }
      if (url) URL.revokeObjectURL(url);
      if (!ok) blocked++;
    }
    if (!out.length) return hint(pt('Ces images ne peuvent pas être recopiées (elles viennent d\'un autre site)'));
    const name = (document.title || 'chapitre').replace(/ — DrYAE$/, '');
    const r = await ipcRenderer.invoke('scan:export', { fmt, name, pages: out, original: !!orig }).catch(e => ({ error: e.message }));
    if (scan) status(ptf('{0} bulle(s) traduite(s)', scan?.n || 0));
    if (r?.file) hint((orig ? ptf('Enregistré : {0} ({1} pages originales)', r.file, out.length) : ptf('Enregistré : {0} ({1} pages, dont {2} traduites)', r.file, out.length, done)) + (blocked ? ' · ' + ptf('{0} image(s) impossibles à recopier', blocked) : ''));
    else if (r?.error) hint(r.error);
  }
  // police et mise en forme des bulles : texte noir sur fond blanc, coins arrondis, centré, sans bordure visible
  // 1.6.9 : police « bande dessinée » par défaut (fournie avec DrYAE), sinon standard ou avec empattements
  const FONT = SC.font === 'sans' ? '"Segoe UI","Arial",sans-serif' : SC.font === 'serif' ? 'Georgia,serif' : '"DrYAE Comic","Comic Neue","Comic Sans MS","Segoe UI",sans-serif';
  let fontLoaded = false;
  async function loadFont() {
    if (fontLoaded || SC.font === 'sans' || SC.font === 'serif') return; fontLoaded = true;
    try { const b = await ipcRenderer.invoke('scan:font'); if (b) { const f = new FontFace('DrYAE Comic', b, { weight: '100 900' }); await f.load(); document.fonts.add(f); } } catch {}
  }
  // 1.7.2 : une seule règle de placement pour l'écran et pour l'enregistrement (PDF, .cbz).
  // Zone d'écriture de chaque bulle (en points de l'image) : le texte d'origine, agrandi dans la bulle repérée ;
  // deux zones agrandies qui se chevauchent (plusieurs bulles dans une case) sont partagées entre elles.
  function scanZones(it) {
    if (it._z && it._zb === it.blocks) return it._z;
    const B = it.blocks || [];
    const Z = B.map(b => {
      let z = [b.x0, b.y0, b.x1, b.y1];
      if (b.bubble && !b.skip) {
        const bb = b.bubble, ix = (bb.x1 - bb.x0) * 0.16, iy = (bb.y1 - bb.y0) * 0.16;
        const E = [Math.min(b.x0, Math.max(bb.x0, bb.x0 + ix)), Math.min(b.y0, bb.y0 + iy), Math.max(b.x1, bb.x1 - ix), Math.max(b.y1, bb.y1 - iy)];
        // jamais par-dessus le texte d'une autre bulle ou d'une case voisine : alors on reste sur le texte d'origine
        const hit = B.some(o => o !== b && !o.skip && o.x0 < E[2] && o.x1 > E[0] && o.y0 < E[3] && o.y1 > E[1] && !(o.x0 < b.x1 && o.x1 > b.x0 && o.y0 < b.y1 && o.y1 > b.y0));
        if (!hit) z = E;
      }
      return z;
    });
    const over = (a, c) => a[0] < c[2] && a[2] > c[0] && a[1] < c[3] && a[3] > c[1];
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      if (B[i].skip || B[j].skip || !over(Z[i], Z[j])) continue;
      const a = B[i], c = B[j];
      // le texte d'origine des deux bulles se touche déjà : rien à partager
      if (a.x0 < c.x1 && a.x1 > c.x0 && a.y0 < c.y1 && a.y1 > c.y0) continue;
      const gx = Math.max(c.x0 - a.x1, a.x0 - c.x1), gy = Math.max(c.y0 - a.y1, a.y0 - c.y1);
      // on coupe au milieu de l'espace entre les deux textes, dans le sens où ils sont le plus écartés
      const [lo, hi, A, C, k0, k1] = gx >= gy ? (a.x1 <= c.x0 ? [a.x1, c.x0, i, j, 2, 0] : [c.x1, a.x0, j, i, 2, 0]) : (a.y1 <= c.y0 ? [a.y1, c.y0, i, j, 3, 1] : [c.y1, a.y0, j, i, 3, 1]);
      const m = (lo + hi) / 2;
      Z[A][k0] = Math.min(Z[A][k0], m); Z[C][k1] = Math.max(Z[C][k1], m);
    }
    it._zb = it.blocks; it._z = Z;
    return Z;
  }
  // 1.7.2 : points de coupure possibles dans les longs mots (« main-tenant »), utilisés seulement en dernier recours,
  // quand le texte deviendrait trop petit sans eux. Règle simple des syllabes pour les langues en lettres latines.
  const SHY = '­', HY_LANG = /^(fr|en|es|it|pt|de|nl|ro|ca|pl|cs|sk|sv|da|no|nb|fi|id|ms|tr|vi|hu|hr|sl)$/;
  const HY_KEEP = /^(bl|br|cl|cr|dr|fl|fr|gl|gr|pl|pr|tr|vr|ch|ph|gn|th|qu|gu)$/i;
  function hyphenate(text, lang) {
    if (!HY_LANG.test(String(lang || '').split('-')[0])) return text;
    const V = 'aeiouyàâäéèêëîïôöùûüÿæœáíóúãõ';
    const isV = ch => V.includes(ch.toLowerCase());
    return String(text).replace(/[A-Za-zÀ-ÖØ-öø-ÿŒœ]{8,}/g, w => {
      const cut = [];
      for (let i = 1; i < w.length - 1; i++) {
        if (!isV(w[i - 1])) continue;
        let j = i; while (j < w.length && !isV(w[j])) j++;
        if (j >= w.length || j === i) continue;
        const cons = w.slice(i, j); let at;
        if (cons.length === 1) at = i;
        else if (HY_KEEP.test(cons.slice(-2))) at = j - 2;
        else at = j - 1;
        if (at >= 3 && w.length - at >= 3 && !cut.includes(at)) cut.push(at);
        i = j - 1;
      }
      let o = '', p = 0; for (const c of cut) { o += w.slice(p, c) + SHY; p = c; }
      return o + w.slice(p);
    });
  }
  const RTL = /^(ar|fa|ur|he|ps|yi)$/;
  // texte à écrire dans une zone (canevas) : la plus grande taille qui tient sans couper un mot, puis avec les coupures
  // de syllabes, et un mot coupé n'importe où seulement si rien d'autre ne tient (même règle qu'à l'écran)
  function fitCanvas(ctx, text, w, h, font, max, min, lang, weight = 700, lhK = 1.12) {
    const wrap = (t, size, any) => {
      ctx.font = `${weight} ${size}px ${font}`;
      const lines = []; let line = '';
      const width = x => ctx.measureText(x.replace(/­/g, '')).width;
      // coupe un mot aux syllabes : le plus long début qui tient (avec un tiret) sur la ligne en cours
      const split = (pre, word) => { const ps = word.split(SHY); for (let k = ps.length - 1; k >= 1; k--) { const hd = ps.slice(0, k).join('') + '-', t3 = pre ? pre + ' ' + hd : hd; if (width(t3) <= w) return [t3, ps.slice(k).join(SHY)]; } return null; };
      for (const raw of String(t).split(/\s+/).filter(Boolean)) {
        const t2 = line ? line + ' ' + raw : raw;
        if (width(t2) <= w) { line = t2; continue; }
        let rest = raw, r = raw.includes(SHY) ? split(line, rest) : null;
        if (!r && line) { lines.push(line); line = ''; if (width(rest) <= w) { line = rest; continue; } r = rest.includes(SHY) ? split('', rest) : null; }
        while (r) { lines.push(r[0]); rest = r[1]; if (width(rest) <= w) break; r = split('', rest); }
        line = rest;
        if (any) while (width(line) > w && line.length > 1) { let n = line.length - 1; while (n > 1 && width(line.slice(0, n)) > w) n--; lines.push(line.slice(0, n)); line = line.slice(n); }
      }
      if (line) lines.push(line);
      const clean = lines.map(l => l.replace(/­/g, ''));
      return { size, lines: clean, ok: clean.length * size * lhK <= h + 1 && clean.every(l => ctx.measureText(l).width <= w + 1) };
    };
    const search = (t, any) => { let lo = min, hi = Math.max(min + 0.5, max), best = null; for (let n = 0; n < 9; n++) { const mid = (lo + hi) / 2, r = wrap(t, mid, any); if (r.ok) { best = r; lo = mid; } else hi = mid; } return best; };
    const plain = search(String(text).replace(/­/g, ''), false);
    if (plain && plain.size >= Math.min(max * 0.75, 10 * (min / 5))) return plain;
    const hy = search(hyphenate(text, lang), false);
    const best = [plain, hy].filter(Boolean).sort((a, b) => b.size - a.size)[0];
    return best || wrap(text, min, true);
  }
  // couleur du texte lisible sur le fond de la bulle
  const inkOn = bg => { const m = /(\d+),\s*(\d+),\s*(\d+)/.exec(bg || ''); if (!m) return '#111'; return (+m[1] * 0.3 + +m[2] * 0.59 + +m[3] * 0.11) > 140 ? '#111' : '#fff'; };
  // 1.7.2 : « mise en page fidèle » d'une page de texte : la traduction est écrite ligne après ligne dans les
  // emplacements des lignes d'origine (même place, même hauteur, même couleur), le texte d'origine effacé par le fond
  // reconstruit. La taille baisse un peu pour toutes les lignes à la fois si la traduction est plus longue.
  const LFONT = '"Arial","Segoe UI",sans-serif';
  let lctx = null;
  const lmeasure = (t, fs) => { lctx = lctx || document.createElement('canvas').getContext('2d'); lctx.font = `700 ${fs}px ${LFONT}`; return lctx.measureText(t).width; };
  function flowSlots(text, slots, k, align) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const L = Math.min(...slots.map(s => s.x0)), R = Math.max(...slots.map(s => s.x1));
    const maxW = s => (align === 'center' ? R - L : R - s.x0) * k;
    let best = null;
    for (let sc = 1; sc >= 0.44; sc -= 0.04) {
      const out = []; let wi = 0, over = false;
      for (const s of slots) {
        const fs = Math.max(6, s.h * k * 0.86 * sc); let line = '';
        while (wi < words.length) { const t = line ? line + ' ' + words[wi] : words[wi]; if (lmeasure(t, fs) <= maxW(s)) { line = t; wi++; } else { if (!line) { line = t; wi++; over = true; } break; } }
        out.push({ s, text: line, fs });
      }
      best = { out, rest: words.slice(wi) };
      if (wi >= words.length && !over) return out;
    }
    // trop long même petit : le reste va sur la dernière ligne
    if (best.rest.length) { const o = best.out[best.out.length - 1]; o.text = (o.text + ' ' + best.rest.join(' ')).trim(); }
    return best.out;
  }
  function drawLinesDom(d, b, k, orig) {
    d.textContent = ''; d._lk = k; d._lt = b.tr; d._lo = orig;
    if (orig) return;
    for (const s of b.slots) {
      const p = s.patch; if (!p) continue;
      const im = document.createElement('img'); im.src = p.src; im.alt = '';
      im.style.cssText = `position:absolute;pointer-events:none;left:${(p.x0 - b.x0) * k}px;top:${(p.y0 - b.y0) * k}px;width:${(p.x1 - p.x0) * k}px;height:${(p.y1 - p.y0) * k}px`;
      d.appendChild(im);
    }
    const L = Math.min(...b.slots.map(s => s.x0)), R = Math.max(...b.slots.map(s => s.x1));
    for (const o of flowSlots(b.caps ? String(b.tr).toUpperCase() : b.tr, b.slots, k, b.align)) {
      if (!o.text) continue;
      const sp = document.createElement('div'); sp.textContent = o.text;
      const left = (b.align === 'center' ? L : o.s.x0) - b.x0, width = (b.align === 'center' ? R - L : R - o.s.x0);
      sp.style.cssText = `position:absolute;pointer-events:none;white-space:nowrap;left:${left * k}px;top:${(o.s.y0 - b.y0) * k}px;width:${width * k}px;height:${o.s.h * k}px;line-height:${o.s.h * k}px;font:700 ${o.fs}px ${LFONT};color:${o.s.ink};text-align:${b.align === 'center' ? 'center' : 'left'}`;
      d.appendChild(sp);
    }
  }
  function drawScan(it) {
    const box = el('<div style="position:fixed;pointer-events:none;overflow:hidden"></div>', scan.layer);
    it.blocks.forEach((b, i) => {
      // 1.7.1 : case d'un tableau ou d'une liste de noms : laissée telle quelle sur l'image (ni gomme ni traduction)
      if (b.skip) return;
      if (b.layout === 'lines' && Array.isArray(b.slots) && b.slots.length) {
        // texte gardé tel quel (crédits, adresses) : l'original reste visible, rien n'est posé dessus
        if (!b.tr || b.tr === b.text) return;
        const d = document.createElement('div'); d._b = b; d._lines = true;
        d.title = b.text + '\n' + pt('Clic : original / traduction · clic droit : corriger');
        d.style.cssText = 'position:absolute;pointer-events:auto;overflow:visible';
        d.onclick = e => { if (e.detail > 1) return; d._orig = !d._orig; d._lk = 0; };
        d.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); editBubble(it, i, d); };
        box.appendChild(d); return;
      }
      const d = document.createElement('div');
      d.title = b.text + '\n' + pt('Clic : original / traduction · clic droit : corriger');
      d.textContent = scan.orig ? b.text : (b.tr || b.text);
      // 1.6.9 : le texte d'origine est effacé avec la couleur de la bulle, seulement là où il est écrit (plus d'ovale géant) ;
      // les mots ne sont jamais coupés (le texte rétrécit), majuscules si la bulle d'origine était en majuscules
      const bg = b.bg || '#fff';
      // gomme : un rectangle de la couleur de la bulle sur le texte d'origine seulement
      const er = document.createElement('div');
      er.style.cssText = `position:absolute;pointer-events:none;background:${bg};border-radius:6px;box-shadow:0 0 2px 2px ${bg}`;
      box.appendChild(er); d._e = er;
      // 1.7.2 : texte hors bulle sur plusieurs lignes (cri sur le dessin, titre) : gomme ligne par ligne, et la traduction
      // s'écrit avec un contour de la couleur du fond au lieu d'un grand rectangle qui voilait le dessin
      const lined = !b.bubble && !b.prose && Array.isArray(b.boxes) && b.boxes.length > 1;
      if (lined) { er.remove(); d._e = null; d._es = b.boxes.map(q => { const e2 = er.cloneNode(); e2._q = q; box.appendChild(e2); return e2; }); }
      // 1.7.3 : texte écrit sur le dessin : le dessin refait sous les lettres (préparé sur le PC) au lieu de la gomme
      const pat = Array.isArray(b.patches) && b.patches.length > 0;
      if (pat) { er.remove(); d._e = null; (d._es || []).forEach(e2 => e2.remove()); d._es = null; d._ps = b.patches.map(q => { const im = document.createElement('img'); im.src = q.src; im._q = [q.x0, q.y0, q.x1, q.y1]; im.style.cssText = 'position:absolute;pointer-events:none;max-width:none'; box.appendChild(im); return im; }); }
      const soft = lined || pat;
      d.style.cssText = `position:absolute;pointer-events:auto;display:flex;align-items:center;justify-content:center;text-align:center;background:${b.bubble || soft ? 'transparent' : bg};${soft ? `text-shadow:0 0 2px ${bg},0 0 2px ${bg},0 0 3px ${bg},0 0 4px ${bg};` : ''}color:${inkOn(bg)};border-radius:8px;padding:1px 2px;font:700 12px/1.12 ${FONT};overflow:hidden;cursor:text;user-select:text;-webkit-user-select:text;word-break:normal;overflow-wrap:normal;hyphens:manual;letter-spacing:0;${b.caps ? 'text-transform:uppercase;' : ''}`;
      // clic : original / traduction (pas après une sélection de texte) ; sélection : petite fenêtre d'actions
      d.onclick = e => { if (e.detail > 1) return; clearTimeout(d._t); d._t = setTimeout(() => { if (scanSel().trim()) return; d.textContent = d.textContent.replace(/\u00ad/g, '') === b.text ? (b.tr || b.text) : b.text; d._w = 0; }, 280); };
      d.ondblclick = () => clearTimeout(d._t);
      d.onmouseup = e => setTimeout(() => selAction(it, i, d, e), 0);
      d.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); editBubble(it, i, d); };
      // 1.7.1 : paragraphe de livre ou de roman : écrit comme un paragraphe (aligné à gauche, police de texte normale)
      if (b.prose) Object.assign(d.style, { justifyContent: 'flex-start', alignItems: 'flex-start', textAlign: 'justify', fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: '400', lineHeight: '1.25', background: bg, borderRadius: '2px', hyphens: 'auto' });
      d._b = b;
      // 1.7.2 : langue de la bulle (coupures de mots correctes) ; arabe, persan, hébreu : écrits de droite à gauche
      const lg = String(it.to || '').split('-')[0]; if (lg) { d.lang = lg; if (RTL.test(lg)) d.dir = 'rtl'; }
      box.appendChild(d);
    });
    return box;
  }
  // correction d'une bulle : texte lu, traduction, retraduire, ajouter au lexique
  function editBubble(it, i, d, word) {
    scan.editor?.remove(); scan.selCard?.remove();
    const b = it.blocks[i], r = d.getBoundingClientRect();
    const ed = el(`<div class="card" style="left:${Math.max(8, Math.min(innerWidth - 340, r.left))}px;top:${Math.max(8, Math.min(innerHeight - 300, r.bottom + 6))}px;width:320px;padding:10px;font-size:12.5px;display:grid;gap:6px">
      <b>${esc(pt('Corriger la bulle'))}</b>
      <label style="color:#8f97aa">${esc(pt('Texte lu'))}</label><textarea class="o" rows="2" style="all:unset;background:#0d0f14;border:1px solid #2a3040;border-radius:6px;padding:5px;color:#e7e9ef;white-space:pre-wrap"></textarea>
      <label style="color:#8f97aa">${esc(pt('Traduction'))}</label><textarea class="t" rows="3" style="all:unset;background:#0d0f14;border:1px solid #2a3040;border-radius:6px;padding:5px;color:#e7e9ef;white-space:pre-wrap"></textarea>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn rt">${esc(pt('Retraduire'))}</button><button class="btn nv" title="${esc(pt('Ce mot ou ce nom ne sera plus jamais traduit'))}">${esc(pt('Ne jamais traduire'))}</button><button class="btn rp" title="${esc(pt('Prépare un signalement sur GitHub avec le texte lu et la traduction (pas l\'image). Vous le relisez et c\'est vous qui l\'envoyez.'))}">${esc(pt('Signaler cette traduction'))}</button><button class="btn kp" title="${esc(pt('Enregistre l\'image dans un dossier de votre PC (rien n\'est envoyé)'))}">${esc(pt('Garder cette image pour l\'améliorer'))}</button><span style="flex:1"></span><button class="btn no">${esc(pt('Annuler'))}</button><button class="btn pri ok">${esc(pt('Enregistrer'))}</button></div>
      <a class="gl" href="#" style="color:#8f97aa;font-size:11.5px;justify-self:start" title="${esc(pt('Pour les noms et les mots de la série seulement. Si DrYAE a mal lu un mot, corrigez plutôt le « Texte lu ».'))}">${esc(pt('Ajouter au lexique'))}…</a>
      <div class="glx" style="display:none;gap:6px;grid-template-columns:1fr 1fr auto"><input class="gs" placeholder="${esc(pt('Mot d\'origine'))}" style="all:unset;background:#0d0f14;border:1px solid #2a3040;border-radius:6px;padding:4px;color:#e7e9ef"><input class="gt" placeholder="${esc(pt('Toujours traduire par'))}" style="all:unset;background:#0d0f14;border:1px solid #2a3040;border-radius:6px;padding:4px;color:#e7e9ef"><button class="btn gok">OK</button></div></div>`);
    scan.editor = ed;
    ed.querySelector('.o').value = b.text; ed.querySelector('.t').value = b.tr || '';
    if (word) { const o = ed.querySelector('.o'), k = b.text.indexOf(word); if (k >= 0) setTimeout(() => { o.focus(); o.setSelectionRange(k, k + word.length); }, 30); }
    ed.addEventListener('mousedown', e => e.stopPropagation(), true);
    const close = () => { ed.remove(); if (scan) scan.editor = null; };
    ed.querySelector('.no').onclick = close;
    ed.querySelector('.rt').onclick = async () => { ed.querySelector('.t').value = await ipcRenderer.invoke('scan:retranslate', ed.querySelector('.o').value, null, String(it.from || '').split('-')[0]).catch(() => ed.querySelector('.t').value); };
    // « Ajouter au lexique » et (1.7.0) « Ne jamais traduire » : même petite ligne, sans traduction pour le second
    let never = false;
    const openGl = nv => { never = nv; const g = ed.querySelector('.glx'); g.style.display = 'grid'; g.style.gridTemplateColumns = nv ? '1fr auto' : '1fr 1fr auto'; ed.querySelector('.gt').style.display = nv ? 'none' : ''; ed.querySelector('.gs').placeholder = nv ? pt('Mot ou nom à ne jamais traduire') : pt('Mot d\'origine'); const o = ed.querySelector('.o'); const sel = (o.value.slice(o.selectionStart, o.selectionEnd) || scanSel() || '').trim(); ed.querySelector('.gs').value = sel; (sel && !nv ? ed.querySelector('.gt') : ed.querySelector('.gs')).focus(); };
    ed.querySelector('.gl').onclick = e => { e.preventDefault(); openGl(false); };
    ed.querySelector('.rp').onclick = async () => {
      const ok = await ipcRenderer.invoke('scan:report', { text: ed.querySelector('.o').value, tr: ed.querySelector('.t').value, from: it.from || '', to: it.to || '' }).catch(() => false);
      hint(ok === 'kept' ? pt('Gardé dans Signalements (menu ☰) : vous pourrez l\'envoyer quand vous voudrez') : ok ? pt('Signalement préparé sur GitHub : relisez-le, écrivez la bonne traduction, puis cliquez sur « Envoyer »') : pt('Impossible de préparer le signalement'), 6000);
    };
    ed.querySelector('.nv').onclick = () => openGl(true);
    ed.querySelector('.kp').onclick = async () => {
      const r = await ipcRenderer.invoke('scan:keep', it.key || '', it.blocks.map(x => ({ text: x.text, tr: x.tr }))).catch(() => null);
      hint(r && r.ok ? pt('Image gardée dans {0}').replace('{0}', r.dir) : pt('Image non disponible : relisez la page puis réessayez'));
    };
    let warned = '';
    ed.querySelector('.gok').onclick = async () => {
      const s = ed.querySelector('.gs').value.trim(), t = never ? s : ed.querySelector('.gt').value.trim(); if (!s || !t) return;
      // 1.7.1 : mot courant ou phrase entière : remplacé partout, il abîme la traduction des autres bulles → avertir une fois
      // 1.7.2 : « traduction » presque identique au mot (MANIA → MANA) : c'est une erreur de lecture, pas un mot à traduire
      if (!never && warned !== s + '|r' && misread(s, t)) { warned = s + '|r'; return hint(pt('« {0} » ressemble à un mot mal lu : corrigez plutôt le « Texte lu » au-dessus, le lexique changerait ce mot dans toutes les pages. Recliquez sur OK pour l\'ajouter quand même.').replace('{0}', s), 6000); }
      if (!never && lexCommon(s) && warned !== s) { warned = s; return hint(pt('« {0} » est un mot courant : il serait remplacé dans toutes les bulles. Recliquez sur OK pour l\'ajouter quand même.').replace('{0}', s), 5000); }
      const list = await ipcRenderer.invoke('scan:glossary').catch(() => []);
      await ipcRenderer.invoke('scan:glossary', [...list.filter(x => x.s !== s), never ? { s, t: s, n: true } : { s, t }]).catch(() => {});
      ed.querySelector('.glx').style.display = 'none'; hint(never ? pt('« {0} » ne sera plus jamais traduit').replace('{0}', s) : pt('Ajouté au lexique'));
      // la traduction de la bulle est refaite tout de suite avec le nouveau lexique
      const tt = await ipcRenderer.invoke('scan:retranslate', ed.querySelector('.o').value, null, String(it.from || '').split('-')[0]).catch(() => null); if (tt) ed.querySelector('.t').value = tt;
    };
    ed.querySelector('.ok').onclick = () => {
      b.text = ed.querySelector('.o').value; b.tr = ed.querySelector('.t').value;
      d.textContent = b.tr || b.text; d._w = 0;
      if (it.key) ipcRenderer.invoke('scan:edit', it.key, i, { text: b.text, tr: b.tr }).catch(() => {});
      close();
    };
  }
  // 1.7.0 : texte des bulles sélectionnable (dans la zone de DrYAE, invisible pour la page)
  const scanSel = () => { try { const s = uiRoot && uiRoot.getSelection ? uiRoot.getSelection() : getSelection(); return s ? String(s).replace(/\u00ad/g, '') : ''; } catch { return ''; } };
  // 1.7.1 : mots anglais très courants (les mettre au lexique abîme la traduction ; « HERE » → ICI changeait THERE en TICI)
  const LEX_COMMON = new Set(('a about after again all also am an and any anyone anything are as aside at be because been before begin being both but by can come could did do does done else elsewhere even every everything fine for from get go going good got had has have he her here him his how i if in into is it its just know let like look made make man many may me mean more most much must my never new no not now of off ok okay on once one only or other our out over please really right said same say see she should so some someone something still such take taken tell than that the their them then there these they thing think this those time to too totally two up us very want was way we well were what when where which who why will with without would yes yet you your amazing hand nose women woman men nine seven eight six five four three first second third').split(' '));
  // 1.7.2 : mot du lexique qui n'est qu'une lecture corrigée (une ou deux lettres de différence, même mot)
  const misread = (a, b) => {
    a = String(a).toLowerCase(); b = String(b).toLowerCase(); if (a === b || a.length < 3 || /\s/.test(a) || /\s/.test(b)) return false;
    const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return false;
    let p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i2 = 1; i2 <= m; i2++) { const q = [i2]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i2 - 1] === b[j - 1] ? 0 : 1)); p = q; }
    return p[n] <= (Math.max(m, n) >= 6 ? 2 : 1);
  };
  const lexCommon = src => { const w = String(src).trim().toLowerCase().replace(/[?!.,…]+$/g, '').trim(); if (w.split(/\s+/).length >= 4) return true; return w.split(/\s+/).every(x => LEX_COMMON.has(x.replace(/^\W+|\W+$/g, '').replace(/'s$/, ''))); };
  // 1.7.2 : petits mots courants (THIS, THAT, YOUR…) : toujours traduits, jamais ajoutés au lexique
  const COMMON_W = /^(the|a|an|this|that|these|those|what|which|who|where|when|why|how|your|you|my|me|i|we|our|he|him|his|she|her|it|its|they|them|their|is|are|was|were|be|do|does|did|have|has|had|will|would|can|could|should|must|not|no|yes|and|or|but|if|so|then|to|of|in|on|at|by|for|with|from|all|just|now|here|there|too|very|well)$/i;
  const addGlossary = async item => { if (COMMON_W.test(String(item.s || '').trim())) { hint(pt('« {0} » est un petit mot courant : il est toujours traduit').replace('{0}', item.s)); return; } const list = await ipcRenderer.invoke('scan:glossary').catch(() => []); await ipcRenderer.invoke('scan:glossary', [...list.filter(x => x.s !== item.s), item]).catch(() => {}); };
  async function reBubble(it, i, d) {
    const b = it.blocks[i]; if (!b) return;
    b.tr = await ipcRenderer.invoke('scan:retranslate', b.text, null, String(it.from || '').split('-')[0]).catch(() => b.tr);
    if (!scan?.orig) d.textContent = b.tr || b.text; d._w = 0;
    if (it.key) ipcRenderer.invoke('scan:edit', it.key, i, { text: b.text, tr: b.tr }).catch(() => {});
  }
  function selAction(it, i, d, e) {
    const w = scanSel().replace(/\s+/g, ' ').trim();
    scan?.selCard?.remove(); if (!scan || !w || w.length > 100) return;
    const b = it.blocks[i], orig = d.textContent === b.text;
    const card = el(`<div class="card" style="left:${Math.max(8, Math.min(innerWidth - 330, e.clientX - 20))}px;top:${Math.max(8, Math.min(innerHeight - 170, e.clientY + 14))}px;width:310px;padding:9px 10px;font-size:12.5px;display:grid;gap:7px">
      <div style="color:#c4b5fd;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">« ${esc(w)} »</div>
      ${orig ? `<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn gl">${esc(pt('Ajouter au lexique'))}</button><button class="btn nv" title="${esc(pt('Ce mot ou ce nom ne sera plus jamais traduit'))}">${esc(pt('Ne jamais traduire'))}</button><button class="btn fx">${esc(pt('Corriger la bulle'))}</button></div>
      <div class="glx" style="display:none;gap:6px;grid-template-columns:1fr auto"><input class="gt" placeholder="${esc(pt('Toujours traduire par'))}" style="all:unset;background:#0d0f14;border:1px solid #2a3040;border-radius:6px;padding:4px 6px;color:#e7e9ef"><button class="btn pri gok">OK</button></div>`
      : `<div style="color:#8f97aa">${esc(pt('C\'est la traduction : cliquez sur la bulle (ou « Texte lu ») pour sélectionner le texte d\'origine.'))}</div><div style="display:flex;gap:6px"><button class="btn sh">${esc(pt('Voir le texte lu'))}</button><button class="btn fx">${esc(pt('Corriger la bulle'))}</button></div>`}</div>`);
    scan.selCard = card;
    card.addEventListener('mousedown', ev => ev.stopPropagation(), true);
    const close = () => { card.remove(); if (scan) scan.selCard = null; };
    // clic ailleurs : fermer (les clics dans la fenêtre s'arrêtent sur elle et n'arrivent pas ici)
    const off = () => { close(); removeEventListener('mousedown', off); };
    setTimeout(() => addEventListener('mousedown', off), 0);
    card.querySelector('.fx').onclick = () => { close(); editBubble(it, i, d, w); };
    card.querySelector('.sh')?.addEventListener('click', () => { d.textContent = b.text; d._w = 0; close(); });
    card.querySelector('.nv')?.addEventListener('click', async () => { await addGlossary({ s: w, t: w, n: true }); close(); hint(pt('Ne sera jamais traduit')); reBubble(it, i, d); });
    card.querySelector('.gl')?.addEventListener('click', () => { card.querySelector('.glx').style.display = 'grid'; const g = card.querySelector('.gt'); g.focus(); g.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') card.querySelector('.gok').click(); if (ev.key === 'Escape') close(); }; });
    card.querySelector('.gok')?.addEventListener('click', async () => { const t = card.querySelector('.gt').value.trim(); if (!t) return; await addGlossary({ s: w, t }); close(); hint(pt('Ajouté au lexique')); reBubble(it, i, d); });
  }
  function placeScan(img, it) {
    if (!it.box) return;
    if (!img.isConnected) { it.box.remove(); scan.items.delete(img); return; }
    const r = img.getBoundingClientRect();
    if (r.bottom < -50 - (it.join ? innerHeight : 0) || r.top > innerHeight + 50 + (it.join ? innerHeight : 0)) { it.box.style.display = 'none'; return; }
    it.box.style.display = it.hidden ? 'none' : '';
    const base = it.captured ? { left: r.left + it.captured.left, top: r.top + it.captured.top, w: it.captured.w } : { left: r.left, top: r.top, w: r.width };
    const k = base.w / (it.w || 1);
    // 1.7.3 : tranches de webtoon lues ensemble : le calque commence au-dessus de la tranche (bas de la tranche d'avant)
    // et descend jusque dans la suivante, pour qu'une bulle à cheval sur deux tranches soit dessinée en entier
    const jt = it.join ? it.join.top * k : 0, jh = it.join ? it.join.H * k : 0;
    // comparer : seule la partie gauche (jusqu'au curseur) montre la traduction
    Object.assign(it.box.style, { left: base.left + 'px', top: (base.top - jt) + 'px', width: (r.right - base.left) + 'px', height: (it.join ? jh : r.bottom - base.top) + 'px', clipPath: it.cmp < 100 ? `inset(0 ${100 - it.cmp}% 0 0)` : '' });
    const Z = scanZones(it);
    for (const d of it.box.children) {
      const b = d._b; if (!b) continue; const pad = 4;
      if (d._lines) {
        Object.assign(d.style, { left: (b.x0 * k) + 'px', top: (b.y0 * k) + 'px', width: ((b.x1 - b.x0) * k) + 'px', height: ((b.y1 - b.y0) * k) + 'px' });
        const orig = !!(scan.orig || d._orig);
        if (d._lk !== k || d._lt !== b.tr || d._lo !== orig || (!orig && !d.querySelector('div'))) drawLinesDom(d, b, k, orig);
        continue;
      }
      if (d._e) Object.assign(d._e.style, { left: (b.x0 * k - 3) + 'px', top: (b.y0 * k - 3) + 'px', width: ((b.x1 - b.x0) * k + 6) + 'px', height: ((b.y1 - b.y0) * k + 6) + 'px' });
      if (d._ps) for (const im of d._ps) { const q = im._q; Object.assign(im.style, { left: (q[0] * k) + 'px', top: (q[1] * k) + 'px', width: ((q[2] - q[0]) * k) + 'px', height: ((q[3] - q[1]) * k) + 'px' }); }
      if (d._es) for (const e2 of d._es) { const q = e2._q; Object.assign(e2.style, { left: (q[0] * k - 3) + 'px', top: (q[1] * k - 3) + 'px', width: ((q[2] - q[0]) * k + 6) + 'px', height: ((q[3] - q[1]) * k + 6) + 'px' }); }
      // zone de dessin : le texte d'origine, agrandie dans la bulle repérée (même règle que pour l'enregistrement)
      const [X0, Y0, X1, Y1] = Z[it.blocks.indexOf(b)] || [b.x0, b.y0, b.x1, b.y1];
      const w = (X1 - X0) * k + pad * 2, h = (Y1 - Y0) * k + pad * 2;
      if (d._w !== w || d._t !== d.textContent) {
        // bulle verticale étroite (japonais, coréen) : un peu plus large pour un texte traduit horizontal
        const ww = b.vertical && !b.bubble ? Math.max(w, h * 0.55) : w, dx = (ww - w) / 2;
        Object.assign(d.style, { left: (X0 * k - pad - dx) + 'px', top: (Y0 * k - pad) + 'px', width: ww + 'px', height: h + 'px' });
        // taille du texte : la plus grande qui tient dans la bulle sans couper un mot,
        // et jamais plus grande que le texte d'origine (un peu plus pour rester lisible)
        const orig = b.lh ? b.lh * k * (b.vertical ? 0.75 : b.prose ? 0.95 : 1.08) : h * 0.5;
        let lo = 5, hi = Math.max(lo + 0.5, Math.min(24, Math.max(8, orig))), fs = 0;
        d.style.overflowWrap = 'normal';
        const fits = () => d.scrollHeight <= h + 1 && d.scrollWidth <= ww + 1;
        const search = () => { let a = lo, z = hi, f = 0; for (let n = 0; n < 8; n++) { const mid = (a + z) / 2; d.style.fontSize = mid + 'px'; if (fits()) { f = mid; a = mid; } else z = mid; } return f; };
        // 1.7.2 : d'abord toute la bulle sans couper de mot ; si le texte devient trop petit, coupures aux syllabes (« main-tenant »)
        const plain = d.textContent.replace(/\u00ad/g, ''); if (plain !== d.textContent) d.textContent = plain;
        fs = search();
        if (fs < Math.min(hi * 0.75, 10) && !b.prose) {
          const hy = hyphenate(plain, it.to);
          if (hy !== plain) { d.textContent = hy; const f2 = search(); if (f2 > fs * 1.08) fs = f2; else d.textContent = plain; }
        }
        // même au plus petit, un mot trop long pour la bulle : seulement alors il peut être coupé
        if (!fs) { fs = 5; d.style.fontSize = fs + 'px'; if (!fits()) d.style.overflowWrap = 'anywhere'; }
        d.style.fontSize = fs + 'px';
        d._w = w; d._t = d.textContent; d._fs = fs;
      }
    }
    // 1.7.1 : page de livre : tous les paragraphes à la même taille (la plus petite qui tient partout), comme dans un vrai livre ;
    // le titre et les légendes hors bulles prennent la même police de texte
    const pr = [...it.box.children].filter(d => d._b && d._b.prose && d._fs);
    if (pr.length >= 2) {
      const m = Math.min(...pr.map(d => d._fs));
      pr.forEach(d => { d.style.fontSize = m + 'px'; });
      for (const d of it.box.children) if (d._b && !d._b.prose && !d._b.bubble && !d._serif) { d._serif = 1; Object.assign(d.style, { fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: '400' }); }
    }
  }
  // icônes d'action sur l'image survolée
  function drawTools() {
    if (!scan) return;
    const img = scan.hover, it = img && scan.items.get(img);
    if (!it || !it.box || !scIcons) { scan.tools?.remove(); scan.tools = null; return; }
    if (!scan.tools) {
      const b = (a, t, svg) => `<button class="btn" data-a="${a}" title="${esc(pt(t))}" style="padding:5px">${svg}</button>`;
      scan.tools = el(`<div class="card" style="padding:4px;display:flex;gap:3px;border-radius:10px">${b('flip', 'Original / traduction', ICO.tr)}${b('cmp', 'Comparer', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 2v20"/></svg>')}${b('redo', 'Relire cette image', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/></svg>')}${b('copy', 'Copier le texte traduit', ICO.copy)}${b('del', 'Retirer la traduction', ICO.x)}</div>`);
      scan.tools.addEventListener('mousedown', e => e.stopPropagation(), true);
      scan.tools.onclick = e => {
        const a = e.target.closest('[data-a]')?.dataset.a; const img = scan.hover, it = img && scan.items.get(img); if (!a || !it) return;
        if (a === 'flip') it.hidden = !it.hidden;
        else if (a === 'cmp') compare(img, it);
        else if (a === 'redo') { it.box?.remove(); scan.n -= (it.blocks || []).length; scan.items.delete(img); scanQueue(img, true, true); }
        else if (a === 'copy') { try { navigator.clipboard.writeText((it.blocks || []).map(b => b.tr || b.text).join('\n\n')); } catch {} }
        else if (a === 'del') { it.box?.remove(); it.box = null; scan.hover = null; drawTools(); }
      };
    }
    placeTools();
  }
  function placeTools() { if (!scan?.tools || !scan.hover) return; const r = scan.hover.getBoundingClientRect(); scan.tools.style.left = Math.max(4, Math.min(innerWidth - 190, r.right - 186)) + 'px'; scan.tools.style.top = Math.max(4, Math.min(innerHeight - 40, r.top + 6)) + 'px'; }
  function compare(img, it) {
    // glisser la souris sur l'image : à gauche la traduction, à droite l'original ; clic pour terminer
    const r0 = img.getBoundingClientRect();
    const line = el(`<div style="position:fixed;top:${Math.max(0, r0.top)}px;height:${Math.min(innerHeight, r0.bottom) - Math.max(0, r0.top)}px;width:3px;background:#8b5cf6;box-shadow:0 0 8px #000a;pointer-events:none"></div>`);
    const cover = el('<div style="position:fixed;inset:0;pointer-events:auto;cursor:ew-resize"></div>');
    const mv = e => { const r = img.getBoundingClientRect(); it.cmp = Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)); line.style.left = e.clientX + 'px'; };
    cover.addEventListener('mousemove', mv);
    cover.addEventListener('click', () => { cover.remove(); line.remove(); it.cmp = 100; });
    mv({ clientX: (r0.left + r0.right) / 2 });
  }
  // 1.7.2 : arrêter le traducteur arrête aussi la lecture en cours (avant : elle continuait jusqu'au bout)
  function scanStop() { if (!scan) return; ipcRenderer.invoke('scan:cancel').catch(() => {}); cancelAnimationFrame(scan.raf); scan.io?.disconnect(); scan.ioFar?.disconnect(); scan.hvBtn?.remove(); scan.nobar?.remove(); if (scan.load) document.removeEventListener('load', scan.load, true); scan.mo?.disconnect(); removeEventListener('mousemove', scan.move, true); scan.layer.remove(); scan.bar.remove(); scan.tools?.remove(); scan.editor?.remove(); scan = null; }
  // capture d'une zone de l'écran : on dessine un rectangle, puis « Traduire la zone »
  let region = null;
  function scanRegion() {
    if (!TOP || region) return;
    const cover = el('<div style="position:fixed;inset:0;pointer-events:auto;cursor:crosshair;background:rgba(0,0,0,.35)"></div>');
    const sel = el('<div style="position:fixed;pointer-events:none;border:2px solid #8b5cf6;background:rgba(139,92,246,.08);box-shadow:0 0 0 9999px rgba(0,0,0,.25);display:none"></div>');
    const help = el(`<div class="card" style="left:50%;top:16px;transform:translateX(-50%);padding:8px 12px;font-size:12.5px">${esc(pt('Dessinez un rectangle autour du texte à traduire. Échap : annuler.'))}</div>`);
    let sx = 0, sy = 0, box = null, bar = null;
    const end = () => { cover.remove(); sel.remove(); help.remove(); bar?.remove(); region = null; removeEventListener('keydown', key, true); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); end(); } else if (e.key === 'Enter' && box) { e.preventDefault(); go(); } };
    addEventListener('keydown', key, true);
    region = { end };
    cover.onmousedown = e => { e.preventDefault(); bar?.remove(); bar = null; sx = e.clientX; sy = e.clientY; box = null; sel.style.display = ''; Object.assign(sel.style, { left: sx + 'px', top: sy + 'px', width: 0, height: 0 }); cover.onmousemove = m => { const x = Math.min(sx, m.clientX), y = Math.min(sy, m.clientY), w = Math.abs(m.clientX - sx), h = Math.abs(m.clientY - sy); box = { x, y, w, h }; Object.assign(sel.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); }; };
    cover.onmouseup = () => {
      cover.onmousemove = null;
      if (!box || box.w < 20 || box.h < 14) { box = null; sel.style.display = 'none'; return; }
      bar = el(`<div class="card" style="padding:6px;display:flex;gap:6px;--a:#8b5cf6"><button class="btn" data-a="x">${esc(pt('Annuler'))}</button><button class="btn pri" data-a="go">${ICO.tr}${esc(pt('Traduire la zone'))}</button></div>`);
      bar.style.left = Math.max(8, Math.min(innerWidth - 230, box.x + box.w - 220)) + 'px'; bar.style.top = Math.min(innerHeight - 46, box.y + box.h + 8) + 'px';
      bar.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'x') end(); else if (a === 'go') go(); };
    };
    async function go() {
      const b = box; end(); if (!b) return;
      let z = 1; try { z = webFrame.getZoomFactor() || 1; } catch {}
      const wait = el(`<div class="card" style="left:${b.x}px;top:${b.y}px;padding:6px 10px;font-size:12px">${esc(pt('Lecture des images…'))}</div>`);
      // la zone est lue à l'écran juste après la disparition du cadre
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      try {
        // 1.7.3 : la zone est lue un peu plus grande, pour avoir les bulles en entier même si le rectangle les coupe ;
        // seules les bulles qui touchent le rectangle dessiné sont gardées
        const m = Math.round(Math.min(220, Math.max(40, Math.max(b.w, b.h) * 0.5)));
        const eb = { x: Math.max(0, b.x - m), y: Math.max(0, b.y - m) }; eb.w = Math.min(innerWidth, b.x + b.w + m) - eb.x; eb.h = Math.min(innerHeight, b.y + b.h + m) - eb.y;
        const res = await ipcRenderer.invoke('scan:image', { region: true, rect: { x: eb.x * z, y: eb.y * z, w: eb.w * z, h: eb.h * z }, page: location.href, veil: typeof veilInfo === 'function' ? veilInfo() : null });
        wait.remove();
        { const k = eb.w / (res.w || eb.w); res.blocks = (res.blocks || []).filter(q => eb.x + q.x0 * k < b.x + b.w && eb.x + q.x1 * k > b.x && eb.y + q.y0 * k < b.y + b.h && eb.y + q.y1 * k > b.y); }
        if (!res.blocks.length) { hint(pt('Aucun texte trouvé dans cette image')); return; }
        scanInit();
        // une « image » virtuelle fixée à la page : la zone suit le défilement
        const anchor = document.createElement('div');
        anchor.style.cssText = `position:absolute;left:${eb.x + scrollX}px;top:${eb.y + scrollY}px;width:${eb.w}px;height:${eb.h}px;pointer-events:none`;
        anchor.setAttribute('data-dryae-zone', '');
        document.body.appendChild(anchor);
        const it = { blocks: res.blocks, w: res.w, captured: null, cmp: 100, to: res.to };
        it.box = drawScan(it); scan.items.set(anchor, it); scan.n += res.blocks.length;
        if (res.from) toHost('dryae-scanlang', { from: res.from, to: res.to });
        status(ptf('{0} bulle(s) traduite(s)', scan.n));
      } catch (e) { wait.remove(); hint(ptf('Traduction impossible : {0}', String(e.message || e).replace(/^.*Error: /, '').slice(0, 80))); }
    }
  }
  // 1.6.9 : le traducteur de scans ne démarre que quand on clique dessus (jamais tout seul)

  // ---------- 1.7.0 : onglets de publicité ouverts par un clic sur la page ----------
  // DrYAE note sur quoi on clique (un vrai lien ? un calque invisible qui couvre la page ?) ; le processus principal
  // compare avec l'onglet que la page veut ouvrir juste après.
  const clickInfo = e => {
    try {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      let overlay = false;
      if (a) {
        const r = a.getBoundingClientRect(), cs = getComputedStyle(a);
        const txt = (a.innerText || '').trim(), media = a.querySelector('img,video,picture,svg,canvas');
        overlay = r.width * r.height > innerWidth * innerHeight * 0.35 && !media || (!txt && !media) || +cs.opacity < 0.1;
      }
      ipcRenderer.send('click-info', { href: a ? a.href : '', overlay, t: Date.now() });
    } catch {}
  };
  addEventListener('pointerdown', clickInfo, true);
  addEventListener('click', clickInfo, true);
  addEventListener('auxclick', clickInfo, true);

  // ---------- 1.7.0 : vitesse des vidéos (mémorisée par site) ----------
  let vRate = +CFG.speed || 1;
  const setRate = (r, saveIt) => {
    vRate = Math.max(0.25, Math.min(4, +r || 1)); VS.rate = vRate;
    document.querySelectorAll('video,audio').forEach(v => { try { v.playbackRate = vRate; } catch {} });
    if (TOP) { hint('× ' + String(vRate).replace('.', (0.5).toLocaleString(CFG.lang || 'fr').charAt(1))); if (saveIt) ipcRenderer.invoke('speed:pref', vRate).catch(() => {}); }
    toHost('dryae-vstate', { ...VS });
  };
  const keepRate = e => { const v = e.target; if (vRate !== 1 && (v.tagName === 'VIDEO' || v.tagName === 'AUDIO') && v.playbackRate !== vRate) try { v.playbackRate = vRate; } catch {} };
  ['play', 'loadedmetadata'].forEach(ev => document.addEventListener(ev, keepRate, true));
  if (vRate !== 1) { const all = () => document.querySelectorAll('video,audio').forEach(v => keepRate({ target: v })); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', all, { once: true }); else all(); }

  // ---------- 1.7.0 : mode présentation (gros curseur, surligneur temporaire avec Alt) ----------
  let present = null;
  function presentMode(on) {
    if (!TOP) return;
    if (!on) { if (present) { try { webFrame.removeInsertedCSS(present.css); } catch {} present.cv.remove(); present.tip?.remove(); removeEventListener('mousemove', present.mv, true); removeEventListener('keydown', present.kd, true); present = null; } return; }
    if (present) return;
    const cur = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"><path d="M4 2l14 11-6.5.8L15 21l-3 1.3-3.4-7.3L4 19z" fill="#fff" stroke="#000" stroke-width="1.2" stroke-linejoin="round"/></svg>');
    const css = webFrame.insertCSS(`html,html *{cursor:url("${cur}") 6 3,auto!important}`);
    const cv = el('<canvas style="position:fixed;inset:0;pointer-events:none"></canvas>');
    const fit = () => { cv.width = innerWidth; cv.height = innerHeight; }; fit();
    const pts = []; let raf = 0;
    const draw = () => { const g = cv.getContext('2d'), now = Date.now(); while (pts.length && now - pts[0].t > 2500) pts.shift(); g.clearRect(0, 0, cv.width, cv.height); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 18; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if (b.t - a.t > 120) continue; g.strokeStyle = `rgba(250,204,21,${0.55 * (1 - (now - b.t) / 2500)})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } raf = pts.length ? requestAnimationFrame(draw) : 0; };
    const mv = e => { if (!e.altKey) return; pts.push({ x: e.clientX, y: e.clientY, t: Date.now() }); if (!raf) raf = requestAnimationFrame(draw); };
    const kd = e => { if (e.key === 'Escape') { e.preventDefault(); toHost('dryae-present', false); } if (e.key === 'Alt') e.preventDefault(); };
    addEventListener('mousemove', mv, true); addEventListener('keydown', kd, true); addEventListener('resize', fit);
    const tip = el(`<div class="card" style="left:50%;bottom:20px;transform:translateX(-50%);padding:8px 14px;font-size:13px">${esc(pt('Mode présentation : maintenez Alt et bougez la souris pour montrer un passage. Échap pour quitter.'))}</div>`);
    setTimeout(() => { tip.style.transition = 'opacity .6s'; tip.style.opacity = 0; setTimeout(() => tip.remove(), 700); }, 4500);
    present = { css, cv, mv, kd, tip };
  }

  // ---------- commandes envoyées par le navigateur ----------
  ipcRenderer.on('dryae-cmd', (_e, c = {}) => {
    switch (c.cmd) {
      case 'translate-page': return trOrig ? restorePage() : translatePage();
      case 'translate-on': return translatePage();
      case 'translate-off': return restorePage();
      case 'translate-selection': return selText() ? translateSelection() : translatePage();
      case 'translate-text': return c.text && translateSelection(c.text, { left: (c.x || innerWidth / 2) - 20, top: (c.y || 60) - 10, bottom: (c.y || 60) + 10 });
      case 'translate-enable': trEnabled = !!c.on; if (!c.on) closeTr(); return;
      case 'lights': return lights ? lightsOff(true) : lightsOn(false);
      case 'hint': return TOP && hint(c.text);
      case 'a11y': return a11yPage(c);
      case 'reader': return TOP && (reader ? readerClose() : readerOpen(c.article));
      case 'speak': return TOP && speak(c.text, c.lang);
      case 'speak-stop': return speakStop();
      case 'lights-sync': return TOP && (c.on ? lightsOn(false, true) : lightsOff(false));
      case 'lights-set': return lightsLook(c);
      case 'eye': return eye(!!c.on, c.level);
      case 'video': return videoAct(c.act);
      case 'cc': return ccSet(!!c.on, !!c.tr, c.to, c.look);
      case 'night': return night(c.on === undefined ? !nightKey : !!c.on) || ipcRenderer.invoke('lights:night', !!nightKey).catch(() => {});
      case 'picker': return picker(c.x, c.y);
      case 'hl': return hlCreate(c.color || 'yellow', !!c.note);
      case 'speed': return setRate(c.rate, !!c.save);
      case 'present': return presentMode(!!c.on);
      case 'scan': return scan ? scanStop() : scanStart();
      case 'scan-auto': return scan || scanStart();
      case 'scan-one': return scanStart(c.src);
      case 'scan-region': return scanRegion();
      case 'scan-icons': scIcons = !!c.on; return drawTools();
      case 'scan-export': return scanExport(c.fmt === 'pdf' || c.fmt === 'dir' ? c.fmt : 'cbz', !!c.original);
      case 'hides': CFG.hides = c.list || []; return applyHides(CFG.hides);
      case 'state': return toHost('dryae-state', { translated: !!trOrig, lights: !!lights, night: !!nightKey, scan: !!scan });
    }
  });

  // 1.7.4 : lecteur PDF de DrYAE : ses outils (menu « Outils ») demandent ici ce qu'ils ne peuvent pas faire seuls.
  // Seulement dans ce lecteur, seulement ces demandes ; DrYAE vérifie aussi de son côté que la demande vient du lecteur.
  if (TOP && CFG.doc === 'pdf' && /^dryae:\/\/pdf\//.test(location.href)) {
    const OPS = new Set(['ocr', 'searchable', 'clipImage', 'clipText', 'saveImages', 'fromImages', 'compress', 'protect', 'edit', 'asComic', 'opened', 'pos',
      'pages', 'merge', 'redact', 'clean', 'props', 'unlock', 'stamp', 'exportText', 'commentsExport', 'commentsImport', 'a11y', 'pickPdf', 'pickFolderPdfs', 'autosave', 'autosaveCheck', 'autosaveOpen', 'openVersion']);
    addEventListener('message', async ev => {
      const d = ev.data; if (ev.source !== window || !d || typeof d.dryaePdfReq !== 'number' || typeof d.op !== 'string') return;
      const reply = (ok, val, err) => window.postMessage({ dryaePdfRes: d.dryaePdfReq, ok, val, err }, '*');
      try {
        if (d.op === 'strings') return reply(true, CFG.pdfStr || {});
        if (d.op === 'taken') return reply(true, CFG.pdfKeys || []); // raccourcis déjà pris par DrYAE (personnalisés)
        if (d.op === 'scan') { if (!CFG.scan) throw new Error(pt('Le Traducteur de scans est désactivé')); scan ? scanStop() : scanStart(); return reply(true, !!scan); }
        if (!OPS.has(d.op)) throw new Error('?');
        reply(true, await ipcRenderer.invoke('pdf:' + d.op, d.arg));
      } catch (e) { reply(false, null, String(e?.message || e)); }
    });
  }
}
