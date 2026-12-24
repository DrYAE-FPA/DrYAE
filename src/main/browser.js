// Navigateur intégré : sessions, bloqueur de pubs, détecteur de médias, interception des téléchargements
const { BrowserWindow, WebContentsView, session, ipcMain, Menu, clipboard, app, dialog, shell, webContents, screen } = require('electron');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { ElectronBlocker, adsLists } = require('@ghostery/adblocker-electron');
const PRELOAD_PATH = path.resolve(require.resolve('@ghostery/adblocker-electron-preload'));
const { extOf, hostOf, uniquePath, sanitize } = require('./util');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const SAFE = require('./safe');
const LOGW = (...a) => { try { require('./log').write('info', ...a); } catch {} };
const APP_BUILD = (() => { try { return String(require('../../package.json').dryaeBuild || ''); } catch { return ''; } })();  // horodatage du build : change à chaque mise à jour (même numéro de version)
const pages = require('./pages');
const M = require('./modules');
const PROT = require('./protect');
const TT = s => (global.DRYAE_T ? global.DRYAE_T(s) : s);
const GRAB = require('./grab');

const CHROME_MAJOR = (process.versions.chrome || '152').split('.')[0];
const UA_DESKTOP = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`;
M.setUserAgent(UA_DESKTOP); // le traducteur se présente comme le navigateur de DrYAE (Chromium)
const PAGE_PRELOAD = path.join(__dirname, '..', 'browser', 'page-preload.js');
// Google refuse la connexion depuis les navigateurs intégrés : on se présente comme Firefox sur ses pages de connexion
// version de Firefox actuelle estimée (une version toutes les 4 semaines depuis la 132 du 29/10/2024)
const FF = 132 + Math.max(0, Math.floor((Date.now() - Date.UTC(2024, 9, 29)) / (28 * 864e5)));
const UA_GOOGLE_LOGIN = `Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:${FF}.0) Gecko/20100101 Firefox/${FF}.0`;
const htm = x => String(x || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const GOOGLE_LOGIN = /^(accounts\.google\.[a-z.]+|accounts\.youtube\.com|myaccount\.google\.com)$/;
// sites de Google traversés pendant une connexion (redirections, cookies posés sur chaque domaine)
const GOOGLE_FAMILY = /(^|\.)(google\.[a-z.]+|youtube\.com|gstatic\.com|googleusercontent\.com|googleapis\.com|gmail\.com|youtube-nocookie\.com|ggpht\.com|ytimg\.com|blogger\.com|googlevideo\.com|withgoogle\.com)$/;
// vérifications anti-robot : jamais filtrées par le bloqueur
const CHALLENGE = /(^|\.)(challenges\.cloudflare\.com|hcaptcha\.com|recaptcha\.net|turnstile\.cloudflare\.com)$/;
// pages jamais filtrées par le bloqueur : boutique d'extensions, vérifications « je ne suis pas un robot », connexion Google
const NO_BLOCK_PAGE = /(^|\.)(chromewebstore\.google\.com|chrome\.google\.com|challenges\.cloudflare\.com|accounts\.google\.[a-z.]+|accounts\.youtube\.com|myaccount\.google\.com)$/;
// fenêtres de connexion ouvertes par les sites (comptes Google, Microsoft, Apple, Facebook…)
const LOGIN_POPUP = /^https:\/\/(accounts\.google\.[a-z.]+|login\.(microsoftonline|live)\.com|appleid\.apple\.com|(www\.|m\.)?facebook\.com\/(v[\d.]+\/)?dialog|github\.com\/login|discord\.com\/(api\/)?oauth2|(twitter|x)\.com\/i\/oauth2|api\.twitter\.com\/oauth|id\.twitch\.tv|accounts\.spotify\.com|www\.paypal\.com\/(signin|connect|checkoutnow))/i;
const NO_BLOCK_URL = /^https?:\/\/[^/]+\/cdn-cgi\/(challenge-platform|images\/trace)\//i;
const UA_MOBILE = `Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Mobile Safari/537.36`;
const PART = 'persist:dryae-web', PART_PRIV = 'dryae-incognito';
const SEARCH = {
  google: 'https://www.google.com/search?q=%s', bing: 'https://www.bing.com/search?q=%s', duckduckgo: 'https://duckduckgo.com/?q=%s',
  qwant: 'https://www.qwant.com/?q=%s', yahoo: 'https://search.yahoo.com/search?p=%s', brave: 'https://search.brave.com/search?q=%s',
  ecosia: 'https://www.ecosia.org/search?q=%s', startpage: 'https://www.startpage.com/do/search?q=%s',
};
const MEDIA_EXT = { video: 'mp4 webm mkv mov avi flv m4v 3gp', audio: 'mp3 m4a aac ogg opus wav flac', hls: 'm3u8', dash: 'mpd', subtitle: 'vtt srt ass ttml dfxp' };
// 1.7.4 : décodage d'adresse qui ne plante jamais (une adresse mal encodée arrêtait la détection)
const safeDecode = v => { try { return decodeURIComponent(v); } catch { return v; } };
// 1.7.4 : lit au plus « max » octets d'une réponse, puis coupe (r.text() lisait tout, même un gros fichier)
async function readHead(r, max = 1024) {
  if (!r.body) return '';
  const rd = r.body.getReader(), parts = []; let n = 0;
  try { while (n < max) { const { done, value } = await rd.read(); if (done) break; const v = value.subarray(0, max - n); parts.push(Buffer.from(v)); n += v.length; } }
  finally { try { await rd.cancel(); } catch {} }
  return Buffer.concat(parts).toString('utf8');
}
const SKIP_HOST = /(^|\.)(youtube\.com|googlevideo\.com|ytimg\.com)$/;
const GH = 'https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets/';
// listes de filtres proposées dans les paramètres du bloqueur
const AD_LISTS = {
  privacy: [GH + 'easylist/easyprivacy.txt', GH + 'ublock-origin/privacy.txt'],
  cookies: [GH + 'easylist/easylist-cookie.txt', GH + 'ublock-origin/annoyances-cookies.txt'],
  annoyances: [GH + 'ublock-origin/annoyances-others.txt'],
  regional: ['https://easylist-downloads.adblockplus.org/liste_fr.txt'],
  malware: ['https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-ag-online.txt'],
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);


// 1.7.0 : retire d'une photo de page le voile des lumières tamisées (couleur + opacité) et de la protection des yeux
// (filtre orangé « multiply »), pour que le traducteur de scans lise l'image telle qu'elle est vraiment
function unveil(img, v) {
  try {
    if (!img || img.isEmpty() || !v || (!v.lights && !v.eye)) return img;
    const { width: w, height: h } = img.getSize(), bm = Buffer.from(img.toBitmap());
    const op = v.lights ? Math.max(0, Math.min(0.97, +v.lights.op || 0)) : 0;
    const hex = v.lights && /^#[0-9a-f]{6}$/i.test(v.lights.color) ? v.lights.color : '#000000';
    const col = [parseInt(hex.slice(5, 7), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(1, 3), 16)]; // ordre BGRA
    const a = Math.max(0, Math.min(0.6, +v.eye || 0)), eyeF = [1 - a * 215 / 255, 1 - a * 105 / 255, 1]; // B, G, R
    for (let i = 0; i < bm.length; i += 4) for (let c = 0; c < 3; c++) {
      let x = bm[i + c];
      // le filtre des yeux est posé par-dessus tout : on le retire en premier
      if (a) x = x / eyeF[c];
      if (op) x = (x - op * col[c]) / (1 - op);
      bm[i + c] = x < 0 ? 0 : x > 255 ? 255 : x;
    }
    return require('electron').nativeImage.createFromBitmap(bm, { width: w, height: h });
  } catch { return img; }
}

// 1.7.1 : page d'origine envoyée avec une image, comme le fait le navigateur : l'adresse complète pour le même site,
// seulement le site (https://site/) pour une image d'un autre serveur (sinon Chromium refuse la demande)
function refFor(src, page) { try { const a = new URL(src), b = new URL(page); return a.origin === b.origin ? b.href : b.origin + '/'; } catch { return ''; } }

// 1.7.2 : petits mots courants de l'anglais : jamais « ne pas traduire » ni lexique (entrées ajoutées par erreur)
const SCAN_COMMON = /^(the|a|an|this|that|these|those|what|which|who|whom|whose|where|when|why|how|your|you|yours|my|mine|me|i|we|us|our|ours|he|him|his|she|her|hers|it|its|they|them|their|theirs|is|are|was|were|be|been|being|am|do|does|did|have|has|had|will|would|can|could|should|shall|may|might|must|not|no|yes|and|or|but|if|so|then|than|to|of|in|on|at|by|for|with|from|up|down|out|over|about|into|all|any|some|just|now|here|there|too|very|well|oh|ah|hey|ok|okay)$/i;

class WebBrowser {
  constructor({ main, settings, userDir, onDownload, onTorrent, getPassword, assetsDir }) {
    Object.assign(this, { main, settings, userDir, onDownload, onTorrent, getPassword, assetsDir });
    this.cfPass = new Set(); // onglets qui affichent une vérification Cloudflare
    this.loginTabs = new Set(); // onglets en cours de connexion à un compte Google
    this.win = null;   // fenêtre unique de DrYAE (fournie par main.js) une fois le navigateur ouvert
    this.view = null;  // vue du navigateur, posée au-dessus du gestionnaire
    this.blocker = null;
    this.blockedCount = new Map();
    this.blockedTotal = 0;
    this.nd = []; // téléchargements faits par le navigateur lui-même (quand « Téléchargements par DrYAE » est désactivé)
    this.storeFile = path.join(userDir, 'browser.json');
    this.safeAllow = new Set();
    this.store = { bookmarks: [], history: [], typed: [], session: null, browserOpen: false, perms: {}, closed: [], hides: {}, extDisabled: [] };
    try { this.store = { ...this.store, ...JSON.parse(fs.readFileSync(this.storeFile, 'utf8')) }; } catch {}
    this.bmInit();
    this.seenMedia = new Map(); // wcId -> Set(url)
    // 1.7.5 : ce que chaque onglet a chargé (« Ressources de la page »), certificats vus, passages en https ratés
    this.res = new Map(); this.certs = new Map(); this.httpsFailed = new Set(); this.httpsTried = new Map();
    this.extWaiters = new Map();
    const { Vault } = require('./vault');
    // 1.7.5 (perso) : verrou des onglets privés, des mots de passe et de l'historique (Windows Hello ou code de secours)
    { const { Lock } = require('./lock'); this.lock = new Lock(() => this.B().lock, M.windowsHello); global.DRYAE_PAGE_LOCKED = page => this.lock.pageLocked(page); }
    this.vault = new Vault({ userDir, enc: main.enc, dec: main.dec, settings, getWc: () => this.wc, privatePartition: PART_PRIV, hello: M.windowsHello });
    this.pendingLogins = new Map();
    this.setupIpc();
    // 1.7.5 : protection de l'adresse IP changée : appliquée tout de suite aux onglets ouverts
    settings.on('change', (_d, patch) => { if (patch && patch.browser && 'webrtcProtect' in patch.browser) for (const w of webContents.getAllWebContents()) { try { if (w.getType() === 'webview') w.setWebRTCIPHandlingPolicy(patch.browser.webrtcProtect !== false ? 'default_public_interface_only' : 'default'); } catch {} } });
    require('./work')(this);
    this.setupPages();
  }
  B() { return this.settings.get().browser; }
  // extension intégrée installée et activée
  modOn(id) { const m = (this.B().modules || {})[id] || {}; if (id === 'adblock' && this.B().adblock === false) return false; return m.installed !== false && m.enabled !== false; }
  saveStoreSync() { clearTimeout(this._st); try { fs.writeFileSync(this.storeFile, JSON.stringify(this.store)); } catch {} }
  // fenêtre principale (vue posée sur le gestionnaire) ou, si elle a le focus, une fenêtre ouverte par « Nouvelle fenêtre »
  get wc() {
    const x = this._activeUi;
    if (x && !x.isDestroyed()) return x;
    return this.mainWc;
  }
  // 1.7.1 : une fois fermé (dernier onglet fermé), le navigateur n'a plus de webContents du tout : il ne faut pas planter
  get mainWc() { const w = this.view && this.view.webContents; return w && !w.isDestroyed() ? w : null; }
  uiAll() { return [this.mainWc, ...[...(this.extraWins || [])].map(w => (w.isDestroyed() || !w._view ? null : w._view.webContents))].filter(w => w && !w.isDestroyed()); }
  isUi(wc) { return this.uiAll().includes(wc); }
  isExtraUi(wc) { return !!wc && wc !== this.mainWc && this.isUi(wc); }
  // 1.7.0 : « Nouvelle fenêtre » (Ctrl+N) — une autre fenêtre du navigateur, avec ses propres onglets
  newWindow(url = '', opts = {}) {
    if (!this.mainWc) { this.open(url, opts); return; }
    const { BrowserWindow: BW, WebContentsView: WCV } = require('electron');
    // 1.7.5 : à partir de la fenêtre où l'on se trouve ; si elle est agrandie, la nouvelle l'est aussi (avant : elle prenait
    // la taille de tout l'écran, décalée, et débordait)
    const src = this.extraOf(this._activeUi) || (this.win && !this.win.isDestroyed() ? this.win : null), big = !!(src && src.isMaximized());
    const base = src ? src.getNormalBounds() : { width: 1240, height: 800 };
    // 1.7.0 : chaque nouvelle fenêtre a son propre gestionnaire (dessous) et son propre navigateur (dessus), comme la
    // fenêtre principale. Les données sont les mêmes partout : téléchargements, paramètres, favoris…
    const w = new BW({ width: base.width, height: base.height, x: base.x != null ? base.x + 30 : undefined, y: base.y != null ? base.y + 30 : undefined, minWidth: 480, minHeight: 400,
      title: (global.DRYAE_T || (s => s))('DrYAE — Navigateur'), backgroundColor: '#0d0f14', autoHideMenuBar: true, show: false,
      icon: this.win?.getIcon?.() || undefined,
      webPreferences: { preload: path.join(__dirname, '..', 'ui', 'preload.js'), contextIsolation: true } });
    w.setMenu(null);
    w.loadFile(path.join(__dirname, '..', 'ui', 'index.html'));
    const view = new WCV({ webPreferences: { preload: this.uiPreload(), webviewTag: true, contextIsolation: true, sandbox: true } });
    w.contentView.addChildView(view); w._view = view;
    const fit = () => { if (w.isDestroyed()) return; const [cw, ch] = w.getContentSize(); view.setBounds({ x: 0, y: 0, width: cw, height: ch }); };
    for (const ev of ['resize', 'maximize', 'unmaximize', 'restore', 'enter-full-screen', 'leave-full-screen']) w.on(ev, () => { fit(); setTimeout(fit, 120); });
    fit(); w._fit = fit;
    (this.extraWins || (this.extraWins = new Set())).add(w);
    // 1.7.0 : onglets de cette fenêtre gardés pour le prochain démarrage (option « Rouvrir aussi les autres fenêtres ») ;
    // une fenêtre fermée à la main (pas en quittant DrYAE) est oubliée
    w._sid = opts.sid || ('w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    // 1.7.5 : ne restaure la position d'une fenêtre secondaire que si elle reste atteignable sur un écran (sinon position par défaut)
    if (opts.bounds) try {
      const bb = opts.bounds, sc = require('electron').screen;
      const okPos = typeof bb.x === 'number' && typeof bb.y === 'number' && sc.getAllDisplays().some(d => {
        const a = d.workArea, ox = Math.min(a.x + a.width, bb.x + (bb.width || 900)) - Math.max(a.x, bb.x);
        return ox >= 200 && bb.y >= a.y - 2 && bb.y <= a.y + a.height - 120;
      });
      if (okPos) w.setBounds(bb);
    } catch {}
    // 1.7.5 : croix du gestionnaire : on revient au navigateur de CETTE fenêtre tant qu'il a des onglets ; la croix du
    // navigateur ferme la fenêtre. Les autres fenêtres ne sont jamais touchées
    w.on('close', e => {
      if (!this._quitting && !view.webContents?.isDestroyed?.() && view.webContents && !view.getVisible()) { e.preventDefault(); return this.extraShow(w, true); }
      if (!this._quitting && this.store.extraSessions?.[w._sid]) { delete this.store.extraSessions[w._sid]; this.saveStore(); }
    });
    const wc = view.webContents;
    wc.on('will-attach-webview', (_e, prefs) => { prefs.contextIsolation = true; prefs.sandbox = true; prefs.nodeIntegration = false; prefs.nodeIntegrationInSubFrames = true; delete prefs.preload; });
    wc.on('dom-ready', () => { try { const e = this.main.a11y?.(); if (e) wc.setZoomFactor(e.scale / 100); } catch {} });
    w.on('focus', () => { this._activeUi = view.getVisible() ? wc : null; if (view.getVisible()) wc.focus(); });
    w.on('app-command', (_e, cmd) => { if (!wc.isDestroyed()) wc.send('app-cmd', cmd); });
    w.on('closed', () => { this.extraWins.delete(w); if (this._activeUi === wc || this._activeUi?.isDestroyed?.()) this._activeUi = null; try { wc.close(); } catch {} });
    // le navigateur de cette fenêtre se ferme avec son dernier onglet : la fenêtre entière se ferme
    wc.on('destroyed', () => { if (!w.isDestroyed()) w.close(); });
    wc.loadFile(path.join(__dirname, '..', 'browser', 'browser.html'), { query: { win: 'extra' } });
    wc.once('did-finish-load', () => { if (opts.restore) wc.send('restore-session', opts.restore); else wc.send('open-url', { url: url || '', incognito: !!opts.incognito }); w.show(); if (big && !opts.bounds && !opts.free) w.maximize(); w.focus(); fit(); this._activeUi = wc; wc.focus(); });
    return w;
  }
  extraOf(wc) { if (!wc) return null; for (const w of this.extraWins || []) if (!w.isDestroyed() && (w.webContents === wc || w._view?.webContents === wc || wc.hostWebContents === w._view?.webContents)) return w; return null; }
  // dernière fenêtre secondaire encore ouverte (la plus récente), quand la fenêtre principale a été fermée
  lastExtra() { return [...(this.extraWins || [])].filter(w => !w.isDestroyed()).pop() || null; }
  extraMgrWcs() { return [...(this.extraWins || [])].filter(w => !w.isDestroyed()).map(w => w.webContents); }
  // dans une nouvelle fenêtre : passer de son navigateur à son gestionnaire, et inversement
  extraShow(w, browserSide, url, incognito) {
    if (!w || w.isDestroyed()) return;
    if (w.isMinimized()) w.restore();
    w.show(); w._fit?.(); setTimeout(() => w._fit?.(), 150); w._view.setVisible(!!browserSide);
    const t = global.DRYAE_T || (s => s);
    w.setTitle(browserSide ? t('DrYAE — Navigateur') : 'DrYAE');
    if (browserSide) { this._activeUi = w._view.webContents; w._view.webContents.focus(); if (url || incognito) w._view.webContents.send('open-url', { url: url || '', incognito: !!incognito }); }
    else { this._activeUi = null; w.webContents.focus(); w.webContents.send('mode', 'manager'); }
    w.focus();
  }
  visible() { return !!(this.view && this.view.getVisible && this.view.getVisible()); }
  onQuit() {
    this._quitting = true;
    this.quitting = true; this.saveStoreSync();
    try { session.fromPartition(PART_PRIV).clearStorageData(); } catch {}
    if (this.B().clearOnExit) { try { session.fromPartition(PART).clearStorageData(); } catch {} this.store.history = []; this.saveStoreSync(); try { fs.unlinkSync(path.join(this.userDir, 'history-text.json')); } catch {} }
  }
  // couleur d'accent « Windows » : celle choisie dans les paramètres de Windows (violet DrYAE sinon)
  theme() {
    const t = { ...(this.settings.get().theme || {}) };
    if (!t.accent || t.accent === 'system') { let c = null; try { c = require('electron').systemPreferences.getAccentColor?.(); } catch {} t.accent = c ? '#' + c.slice(0, 6) : '#8b5cf6'; }
    // 1.7.2 : thème choisi (thèmes de DrYAE ou de la boutique Chrome) : couleurs de DrYAE et fond de la page d'accueil
    const x = t.custom && t.custom !== 'default' ? this.themeList().find(a => a.id === t.custom) : null;
    if (x && x.theme) {
      t.vars = x.theme.vars; t.mode = x.theme.mode || t.mode; if (x.theme.accent) t.accent = x.theme.accent;
      t.ntp = { color: x.theme.ntp || '', text: x.theme.ntpText || '', image: x.theme.ntpImage ? x.id : '' };
    }
    return t;
  }
  themesInfo() { const T = this.settings.get().theme || {}; return { mine: T.mine || null, current: T.custom || 'default', mode: T.mode || 'dark', list: this.themeList().map(({ id, name, desc, kind, preview, theme }) => ({ id, name, desc, kind: kind || 'dryae', preview, mode: theme?.mode || '' })) }; }
  // thèmes proposés : ceux de DrYAE puis ceux installés depuis la boutique Chrome (relus au plus toutes les 5 s)
  themeList() {
    const TH = require('./themes');
    if (!this._thl || Date.now() - this._thl.t > 5000) this._thl = { t: Date.now(), l: TH.installed(this.extDir || '') };
    const M = (this.settings.get().theme || {}).mine; const my = M && M.base ? [{ id: 'mine', name: 'Mon thème', desc: 'Vos couleurs.', theme: TH.mine(M.base, M.accent), preview: [M.base, M.accent] }] : [];
    return [...TH.BUILTIN, ...my, ...this._thl.l];
  }
  // accessibilité : taille du texte de la barre du navigateur, styles des fenêtres DrYAE et des pages
  applyA11y(e) {
    this.uiAll().forEach(w => { try { w.setZoomFactor(e.scale / 100); } catch {} w.send('a11y', e); }); pages.broadcast('a11y', e);
    for (const wc of webContents.getAllWebContents()) { try { if (wc.getType() === 'webview' && /^https?:/.test(wc.getURL())) wc.send('dryae-cmd', { cmd: 'a11y', ...e }); } catch {} }
  }
  sendTheme() { this.uiAll().forEach(w => w.send('theme', this.theme())); pages.broadcast('theme', this.theme()); }
  // fichier de cookies (format Netscape) pour yt-dlp, à partir de la session du navigateur
  async cookieFile(url) {
    if (!this.B().cookies) return null;
    let host = ''; try { host = new URL(url).hostname; } catch { return null; }
    const parts = host.split('.'); const base = parts.slice(-2).join('.');
    const domains = [base];
    if (/youtube\.com|youtu\.be/.test(host)) domains.splice(0, 1, 'youtube.com', 'google.com');
    const ses = session.fromPartition(PART);
    let list = [];
    for (const d of domains) { try { list = list.concat(await ses.cookies.get({ domain: d })); } catch {} }
    if (!list.length) return null;
    const lines = ['# Netscape HTTP Cookie File'];
    for (const c of list) {
      const dom = c.domain.startsWith('.') || !c.hostOnly ? (c.domain.startsWith('.') ? c.domain : '.' + c.domain) : c.domain;
      lines.push([dom, dom.startsWith('.') ? 'TRUE' : 'FALSE', c.path || '/', c.secure ? 'TRUE' : 'FALSE', Math.round(c.expirationDate || 0), c.name, c.value].join('\t'));
    }
    const dir = path.join(this.userDir, 'tmp'); await fsp.mkdir(dir, { recursive: true });
    const f = path.join(dir, 'cookies-' + base.replace(/[^\w.-]/g, '_') + '.txt');
    await fsp.writeFile(f, lines.join('\n') + '\n');
    return f;
  }
  saveStore() { clearTimeout(this._st); this._st = setTimeout(() => fsp.writeFile(this.storeFile, JSON.stringify(this.store)).catch(() => {}), 500); }
  sessions() { return [session.fromPartition(PART), session.fromPartition(PART_PRIV), ...(this.containerSessions ? this.containerSessions() : [])]; }

  async init() {
    const B = this.B();
    global.DRYAE_THEMEFN = () => this.theme(); // thème pour le lecteur de BD (page sans accès à DrYAE)
    // 1.7.3 : séries suivies : vérifiées un peu après le démarrage, puis toutes les heures (chacune toutes les 6 h)
    setTimeout(() => this.checkFollows(false).catch(() => {}), 120e3); setInterval(() => this.checkFollows(false).catch(() => {}), 3600e3).unref?.();
    // liste des sites dangereux : lue sur le disque un peu après le démarrage, mise à jour une fois par semaine
    setTimeout(() => { SAFE.init(this.userDir, LOGW); if (this.B().safeBrowsing !== false && !this.B().dataSaver) SAFE.update().catch(() => {}); }, 8000);
    setInterval(() => { if (this.B().safeBrowsing !== false && !this.B().dataSaver) SAFE.update().catch(() => {}); }, 6 * 3600 * 1000);
    // même identité partout (pages, workers, service workers) : sinon les vérifications anti-robot recommencent sans fin
    try { app.userAgentFallback = this.ua(); } catch {}
    if (B.doh) { try { app.configureHostResolver({ secureDnsMode: 'secure', secureDnsServers: [B.doh] }); } catch {} }
    for (const ses of this.sessions()) this.setupSession(ses);
    pages.handleSession(session.defaultSession); // icônes des pages internes dans les onglets
    await this.loadBlocker();
    await this.setupExtensions().catch(e => console.error('extensions', e.message));
    this.settings.on('change', (_d, patch) => {
      if (patch.browser && ('ua' in patch.browser)) { this.sessions().forEach(s => s.setUserAgent(this.ua())); try { app.userAgentFallback = this.ua(); } catch {} }
      if (patch.browser && ('filterLists' in patch.browser || 'hostsSources' in patch.browser || 'customFilters' in patch.browser || 'adLists' in patch.browser)) this.updateBlocker(true);
      if (patch.browser || 'restoreSession' in patch || patch.theme) this.pushCfg();
      if ((patch.browser && 'spell' in patch.browser) || 'lang' in patch) this.sessions().forEach(s => this.spellSetup?.(s));
    });
    // mise à jour des listes en arrière-plan (tous les 4 jours)
    setTimeout(() => this.updateBlocker(false), 20000);
    ipcMain.handle('@ghostery/adblocker/inject-cosmetic-filters', (e, url, msg) => this.adblockActiveFor(url) && this.adMode(hostOf(url)) !== 'basic' && !this.cfPass.has(e.sender.id) ? this.blocker?.onInjectCosmeticFilters(e, url, msg) : undefined);
    ipcMain.handle('@ghostery/adblocker/is-mutation-observer-enabled', e => this.blocker?.onIsMutationObserverEnabled(e));
  }
  // réglages envoyés à l'interface du navigateur
  // 1.7.2 : le Traducteur de scans traduit toujours sur le PC (modèles libres de Firefox) : aucun texte des bulles n'est
  // envoyé sur Internet, même si le traducteur des pages web utilise un service en ligne
  scanTr() { const t = this.B().translate || {}; return process.env.DRYAE_SCAN_TR === 'settings' ? t : { ...t, provider: 'local' }; } // (variable : tests automatiques seulement)
  cfg() { return { ...this.B(), build: APP_BUILD, theme: this.theme(), rawTheme: this.settings.get().theme || {}, restoreSession: this.settings.get().restoreSession, searchUrl: SEARCH[this.B().search] || SEARCH.google, ua: this.B().ua, partitions: { normal: PART, incognito: PART_PRIV }, mods: Object.fromEntries(M.MODULES.map(m => [m.id, { ...M.MOD_DEFAULT, ...(this.B().modules || {})[m.id], on: this.modOn(m.id) }])), lang: this.settings.get().lang, reports: this.main.reports?.counts?.() || null, a11y: this.main.a11y?.() || {}, a11yRaw: this.settings.get().a11y || {}, root: { autoUpdateCheck: this.settings.get().autoUpdateCheck !== false, fetchTrackers: (this.settings.get().torrent || {}).fetchTrackers !== false, trackersUrl: (this.settings.get().torrent || {}).trackersUrl || '', security: this.settings.get().security || {}, recorder: this.settings.get().recorder || {}, power: this.settings.get().power || {}, autoClean: this.settings.get().autoClean || 0 } }; }
  pushCfg() { clearTimeout(this._pc); this._pc = setTimeout(() => { const c = this.cfg(); this.uiAll().forEach(w => w.send('cfg', c)); pages.broadcast('cfg', c); }, 50); }

  // ---------- extensions Chrome (Chrome Web Store + dossiers) ----------
  async setupExtensions() {
    const { ElectronChromeExtensions } = require('electron-chrome-extensions');
    const { installChromeWebStore } = require('electron-chrome-web-store');
    const ses = session.fromPartition(PART);
    this.extDir = path.join(this.userDir, 'extensions');
    fs.mkdirSync(this.extDir, { recursive: true });
    // connexion des extensions (chrome.identity) : enregistré AVANT les fonctions des extensions (l'objet chrome est ensuite figé)
    const identity = path.join(__dirname, '..', 'browser', 'ext-identity-preload.js');
    for (const type of ['service-worker', 'frame']) { try { ses.registerPreloadScript({ id: 'dryae-ext-identity-' + type, type, filePath: identity }); } catch {} }
    this.setupIdentity(ses);
    this.ext = new ElectronChromeExtensions({
      session: ses,
      createTab: details => this.extCreateTab(details),
      selectTab: wc => this.wc?.send('ext-select-tab', { wcId: wc.id }),
      removeTab: wc => this.wc?.send('ext-remove-tab', { wcId: wc.id }),
      createWindow: async details => { this.open(details?.url ? [].concat(details.url)[0] : ''); return this.win; },
      removeWindow: () => {},
    });
    ElectronChromeExtensions.handleCRXProtocol(session.defaultSession);
    // après les fonctions des extensions : « browser » = « chrome » (sinon chrome.commands, contextMenus… manquent)
    const alias = path.join(__dirname, '..', 'browser', 'ext-alias-preload.js');
    for (const type of ['service-worker', 'frame']) { try { ses.registerPreloadScript({ id: 'dryae-ext-alias-' + type, type, filePath: alias }); } catch {} }
    // fenêtre d'extension (popup) : placée sous son bouton, à l'intérieur de l'écran,
    // même quand la fenêtre est agrandie ou sur un 2e écran
    this.ext.on('browser-action-popup-created', popup => {
      // une seule fenêtre d'extension à la fois ; elle se ferme dès qu'on clique sur la page (voir br:closeExtPopups)
      try { if (this.extPopup && this.extPopup !== popup && !this.extPopup.isDestroyed()) this.extPopup.destroy(); } catch {}
      this.extPopup = popup;
      popup.updatePosition = function () {
        const bw = this.browserWindow, par = this.parent;
        if (!bw || bw.isDestroyed() || !par || par.isDestroyed()) return;
        if (this._moved) { const v = bw.getBounds(); const wa = screen.getDisplayMatching(v).workArea; if (v.height > wa.height - 8) bw.setBounds({ ...v, height: wa.height - 8 }); return; } // déplacée par l'utilisateur : on ne la replace plus
        const c = par.getContentBounds(), v = bw.getBounds(), a = this.anchorRect || { x: 0, y: 0, width: 0, height: 0 };
        let x = c.x + a.x + a.width - v.width, y = c.y + a.y + a.height + 4;
        const wa = screen.getDisplayMatching({ x: c.x + a.x, y: c.y + a.y, width: Math.max(1, a.width), height: Math.max(1, a.height) }).workArea;
        x = Math.max(wa.x + 4, Math.min(x, wa.x + wa.width - v.width - 4));
        // plus haute que l'écran : réduite pour rester entière (la page de l'extension défile)
        if (v.height > wa.height - 8) { v.height = wa.height - 8; }
        if (y + v.height > wa.y + wa.height - 4) y = Math.max(wa.y + 4, wa.y + wa.height - v.height - 4);
        if (process.env.DRYAE_DEBUG_POPUP) console.log('popup', JSON.stringify({ c, v, a, wa, x, y }));
        bw.setBounds({ ...v, x: Math.floor(x), y: Math.floor(y) });
      };
      try { popup.updatePosition(); } catch {}
      // secours : si la taille demandée par la fenêtre n'arrive pas, on la mesure nous-mêmes puis on l'affiche
      const bw = popup.browserWindow;
      // déplaçable : maintenir Alt puis glisser la fenêtre de l'extension avec la souris
      if (bw) {
        let dragCss = null;
        bw.webContents.on('before-input-event', async (_e, i) => {
          if (i.key !== 'Alt') return;
          try {
            if (i.type === 'keyDown' && !dragCss) dragCss = await bw.webContents.insertCSS('html,body,body *{-webkit-app-region:drag!important;cursor:move!important}');
            else if (i.type === 'keyUp' && dragCss) { const k = dragCss; dragCss = null; await bw.webContents.removeInsertedCSS(k); }
          } catch {}
        });
        bw.on('will-move', () => { popup._moved = true; });
      }
      bw?.webContents.once('did-finish-load', () => setTimeout(async () => {
        if (popup.isDestroyed() || !popup.hidden) return;
        try {
          const r = await bw.webContents.executeJavaScript('(() => { const e = document.documentElement, b = document.body; return { width: Math.max(e.scrollWidth, b ? b.scrollWidth : 0), height: Math.max(e.scrollHeight, b ? b.scrollHeight : 0) }; })()');
          if (popup.isDestroyed() || !popup.hidden) return;
          popup.setSize(r); popup.updatePosition(); popup.show();
        } catch {}
      }, 350));
    });
    await installChromeWebStore({ session: ses, extensionsPath: this.extDir, allowUnpackedExtensions: true, minimumManifestVersion: 2, autoUpdate: this.B().extAutoUpdate !== false });
    // extensions désactivées par l'utilisateur : fichiers gardés, extension non chargée
    const X = ses.extensions || ses;
    for (const d of this.store.extDisabled || []) { try { if (X.getExtension(d.id)) X.removeExtension(d.id); } catch {} }
  }
  async extCreateTab(details) {
    if (!this.wc) { this.open(''); await new Promise(r => this.wc.once('did-finish-load', r)); }
    const reqId = Math.random().toString(36).slice(2);
    const p = new Promise(r => this.extWaiters.set(reqId, r));
    this.wc.send('ext-create-tab', { reqId, url: details?.url || '', active: details?.active !== false });
    const wcId = await Promise.race([p, new Promise(r => setTimeout(() => r(null), 10000))]);
    const wc = wcId ? webContents.fromId(wcId) : null;
    if (!wc) throw new Error('onglet non créé');
    return [wc, this.win];
  }
  extList() {
    const ses = session.fromPartition(PART);
    const X = ses.extensions || ses;
    // icône lue directement dans les fichiers de l'extension (data:), visible partout (pages dryae:, menu)
    const icon = x => {
      const mf = x.manifest || {}; const act = mf.action || mf.browser_action || {};
      const ic = { ...(typeof act.default_icon === 'string' ? { 16: act.default_icon } : act.default_icon || {}), ...(mf.icons || {}) };
      const k = Object.keys(ic).sort((a, b) => b - a)[0]; if (!k || !x.path) return '';
      try { const f = path.join(x.path, String(ic[k]).replace(/^\//, '')); const ext = path.extname(f).slice(1).toLowerCase(); return `data:image/${ext === 'svg' ? 'svg+xml' : ext || 'png'};base64,` + fs.readFileSync(f).toString('base64'); } catch { return ''; }
    };
    const msg = (x, s) => {
      const m = /^__MSG_(\w+)__$/.exec(s || ''); if (!m) return s || '';
      for (const l of [String(this.settings.get().lang || 'fr'), x.manifest?.default_locale || 'en', 'en']) {
        try { const j = JSON.parse(fs.readFileSync(path.join(x.path, '_locales', l.replace('-', '_'), 'messages.json'), 'utf8')); const k = Object.keys(j).find(k => k.toLowerCase() === m[1].toLowerCase()); if (k) return j[k].message; } catch {}
      }
      return s;
    };
    const desc = x => {
      const mf = x.manifest || {};
      const opt = mf.options_ui?.page || mf.options_page || '';
      return { id: x.id, name: msg(x, x.name), version: x.version, description: msg(x, mf.description || ''), path: x.path, icon: icon(x), enabled: true,
        options: opt ? `chrome-extension://${x.id}/${opt.replace(/^\//, '')}` : '', homepage: mf.homepage_url || `https://chromewebstore.google.com/detail/${x.id}`,
        popup: !!((mf.action || mf.browser_action || {}).default_popup), pinned: !(this.B().extUnpinned || []).includes(x.id),
        permissions: [...(mf.permissions || []), ...(mf.host_permissions || [])].filter(p => typeof p === 'string'), local: !!(x.path && path.basename(x.path).startsWith('local-')), mv: mf.manifest_version };
    };
    // 1.7.2 : les thèmes de la boutique Chrome sont dans « Thèmes », pas dans la liste des extensions
    const on = X.getAllExtensions().filter(x => !(x.manifest && x.manifest.theme)).map(desc);
    const off = (this.store.extDisabled || []).filter(d => !on.some(x => x.id === d.id)).map(d => {
      let mf = {}; try { mf = JSON.parse(fs.readFileSync(path.join(d.path, 'manifest.json'), 'utf8')); } catch {}
      const x = { id: d.id, name: mf.name || d.name || d.id, version: mf.version || '', manifest: mf, path: d.path };
      return { ...desc(x), enabled: false };
    });
    return [...on, ...off].sort((a, b) => a.name.localeCompare(b.name));
  }
  async extSetEnabled(id, on) {
    const ses = session.fromPartition(PART); const X = ses.extensions || ses;
    if (!on) {
      const x = X.getExtension(id); if (!x) return;
      this.store.extDisabled = [...(this.store.extDisabled || []).filter(d => d.id !== id), { id, path: x.path, name: x.name }];
      X.removeExtension(id);
    } else {
      const d = (this.store.extDisabled || []).find(d => d.id === id); if (!d) return;
      await X.loadExtension(d.path, { allowFileAccess: true });
      this.store.extDisabled = this.store.extDisabled.filter(x => x.id !== id);
    }
    this.saveStore(); this.wc?.send('ext-changed');
  }
  // ajout direct depuis le navigateur (sans ouvrir la fenêtre principale)
  // titre de l'onglet qui affiche cette page
  pageTitle(page) {
    if (!page) return '';
    try { const w = webContents.getAllWebContents().find(x => !x.isDestroyed() && x.getURL() === page); return w ? w.getTitle() : ''; } catch { return ''; }
  }
  // 1.7.2 : signalements — page et capture de l'onglet actif (jamais en navigation privée ni pour une page interne)
  async reportHere() {
    let wc = null; try { wc = this.curWcId ? webContents.fromId(this.curWcId) : null; } catch {}
    if (!wc || wc.isDestroyed() || !this.visible?.()) return {};
    if (wc.session === session.fromPartition(PART_PRIV)) return {};
    const url = wc.getURL() || '';
    if (!/^https?:/i.test(url)) return {};
    let shot = null;
    try { let img = await wc.capturePage(); const sz = img.getSize(); if (sz.width > 1280) img = img.resize({ width: 1280 }); if (!img.isEmpty()) shot = img.toJPEG(72); } catch {}
    return { page: url, shot };
  }
  openReports(id) { this._repFocus = id || ''; this.openPage('settings', 'reports'); }
  // 1.7.2 : un téléchargement repris par DrYAE qui échoue (lien qui demande la session du site, comme une pièce jointe
  // de messagerie) est relancé une fois par le navigateur lui-même, avec ses cookies et ses redirections
  nativeFallback(d) {
    const f = this._fromBr?.get(d.url); if (!f || f.done || Date.now() - f.t > 30 * 60e3) return false;
    f.done = true;
    try { this._bypass = this._bypass || new Set(); this._bypass.add(f.url); f.ses.downloadURL(f.url); LOGW('téléchargement', 'relancé par le navigateur', hostOf(f.url)); return true; } catch { return false; }
  }
  quickFile(o) {
    if (!o.pageTitle) o.pageTitle = this.pageTitle(o.page);
    if (this.wc) { this.showView(); this.wc.send('quick-file', o); }
    else this.onDownload(o);
  }
  ua() { return this.B().ua === 'mobile' ? UA_MOBILE : UA_DESKTOP; }
  // 1.7.2 : images d'une publication « photos » de TikTok (fenêtre cachée, session du navigateur DrYAE)
  tiktokPhotos(url) { return require('./tiktok-photos').inspect(url, { session: session.fromPartition(PART), ua: UA_DESKTOP, BrowserWindow }); }

  // ---------- bloqueur de pubs ----------
  async loadBlocker() {
    const cache = path.join(this.userDir, 'adblock-engine.bin');
    const bundled = path.join(this.assetsDir, 'adblock', 'engine.bin');
    for (const f of [cache, bundled]) {
      try { this.blocker = ElectronBlocker.deserialize(new Uint8Array(await fsp.readFile(f))); return; } catch {}
    }
  }
  countBlocked(id) {
    this.blockedCount.set(id, (this.blockedCount.get(id) || 0) + 1);
    this.blockedTotal++;
    this.wc?.send('adblock:count', { wcId: id, n: this.blockedCount.get(id) });
  }
  filterUrls() {
    const B = this.B(), L = B.adLists || {};
    // listes de base : filtres uBlock, EasyList et la liste de serveurs de Peter Lowe (désactivable)
    const urls = adsLists.filter(u => L.peterLowe !== false || !/peter-lowe/.test(u));
    for (const k of Object.keys(AD_LISTS)) if (L[k]) urls.push(...AD_LISTS[k]);
    return [...new Set([...urls, ...(B.filterLists || []).filter(Boolean)])];
  }
  async updateBlocker(force) {
    const B = this.B();
    if (!force && (B.adAutoUpdate === false || B.dataSaver || Date.now() - (B.adblockUpdated || 0) < 4 * 864e5)) return;
    if (this._updating) return this._updating;
    this._updating = (async () => {
      try {
        let text = '';
        for (const u of this.filterUrls()) { try { const r = await this.main.manager.fetch(u); if (r.ok) text += (await r.text()) + '\n'; } catch {} }
        for (const u of (B.hostsSources || []).filter(Boolean)) {
          try {
            const r = await this.main.manager.fetch(u);
            if (r.ok) text += (await r.text()).split(/\r?\n/).map(l => l.replace(/#.*/, '').trim().split(/\s+/)).filter(p => p.length >= 2 && /^(0\.0\.0\.0|127\.0\.0\.1)$/.test(p[0])).map(p => `||${p[1]}^`).join('\n') + '\n';
          } catch {}
        }
        text += (B.customFilters || '') + '\n';
        if (text.length < 10000) return false; // hors ligne : on garde le moteur actuel
        const b = ElectronBlocker.parse(text, { enableCompression: true, loadCosmeticFilters: true, loadNetworkFilters: true });
        await fsp.writeFile(path.join(this.userDir, 'adblock-engine.bin'), Buffer.from(b.serialize()));
        this.blocker = b;
        this.settings.set({ browser: { adblockUpdated: Date.now() } });
        return true;
      } catch (e) { console.error('adblock update', e.message); return false; }
      finally { setTimeout(() => { this._updating = null; }, 0); }
    })();
    return this._updating;
  }
  adblockActiveFor(pageUrl) {
    const B = this.B();
    if (!this.modOn('adblock') || !this.blocker) return false;
    const h = hostOf(pageUrl);
    if (h && NO_BLOCK_PAGE.test(h)) return false;
    if (this.adMode(h) === 'none') return false;
    return !(h && (B.whitelist || []).some(w => h === w || h.endsWith('.' + w)));
  }
  // mode nuit sur tous les sites (avec horaire facultatif), sauf les sites exclus
  nightBySchedule(host) {
    const l = this.B().lights || {};
    if (!l.nightAll || (l.nightExcept || []).includes(host)) return false;
    if (!l.nightSchedule) return true;
    const m = s => { const [h, mi] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (mi || 0); };
    const d = new Date(), now = d.getHours() * 60 + d.getMinutes(), a = m(l.nightFrom || '20:00'), b = m(l.nightTo || '07:00');
    return a <= b ? now >= a && now < b : now >= a || now < b;
  }
  // mode de filtrage par site : none (aucun), basic (requêtes seulement), optimal (requêtes + éléments de la page)
  adMode(h) {
    const M = this.B().adModes || {}; if (!h) return 'optimal';
    const k = Object.keys(M).filter(d => M[d] && (h === d || h.endsWith('.' + d))).sort((a, b) => b.length - a.length)[0];
    return k ? M[k] : (this.B().adDefaultMode || 'optimal');
  }

  // chrome.identity.launchWebAuthFlow : la page de connexion s'ouvre dans une fenêtre ; quand elle revient
  // vers https://<id de l'extension>.chromiumapp.org/…, l'adresse est rendue à l'extension et la fenêtre se ferme
  setupIdentity(ses) {
    const run = (extId, url, interactive) => new Promise((resolve, reject) => {
      if (!/^https?:\/\//i.test(url) || !/^[a-p]{32}$/.test(extId)) return reject(new Error('Invalid URL'));
      const back = `https://${extId}.chromiumapp.org`;
      const win = new BrowserWindow({ width: 520, height: 700, parent: this.win || undefined, show: !!interactive || true, autoHideMenuBar: true, title: 'DrYAE', backgroundColor: '#ffffff', icon: path.join(this.assetsDir, process.platform === 'win32' ? 'icon.ico' : 'icon.png'), webPreferences: { session: ses, contextIsolation: true, sandbox: true } });
      let done = false;
      const finish = (u, err) => { if (done) return; done = true; if (!win.isDestroyed()) win.close(); err ? reject(err) : resolve(u); };
      const check = (e, u) => { if (String(u).startsWith(back)) { try { e && e.preventDefault && e.preventDefault(); } catch {} finish(u); } };
      win.webContents.on('will-redirect', check); win.webContents.on('will-navigate', check);
      win.webContents.on('did-start-navigation', (e, u) => check(null, u));
      win.on('closed', () => finish(null, new Error('The user did not approve access.')));
      // 1.7.0 : même identité que les onglets pour la connexion Google (sinon la page de connexion pouvait
      // rester blanche), et un message clair si la page ne se charge pas, au lieu d'une fenêtre blanche figée
      this.attachPopup(win.webContents);
      try { if (GOOGLE_LOGIN.test(new URL(url).hostname)) { this.loginTabs.add(win.webContents.id); win.webContents.setUserAgent(UA_GOOGLE_LOGIN); } } catch {}
      win.webContents.on('did-fail-load', (_e, code, desc, u, isMain) => {
        if (!isMain || code === -3 || String(u).startsWith(back) || done) return;
        LOGW('identity', code, desc, u);
        const msg = `<!doctype html><meta charset="utf-8"><body style="font:14px Segoe UI,sans-serif;padding:24px;color:#222"><h3>DrYAE</h3><p>${htm((global.DRYAE_T || (y => y))('La page de connexion ne s\'est pas chargée.'))}</p><p style="color:#666">${htm(desc)}</p><p>${htm((global.DRYAE_T || (y => y))('Vérifiez la connexion à internet, puis réessayez depuis l\'extension.'))}</p></body>`;
        win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(msg)).catch(() => {});
      });
      win.loadURL(url).catch(() => {});
    });
    const handler = async (extId, url, interactive) => run(extId, url, interactive);
    const extOf = u => { const m = /^chrome-extension:\/\/([a-p]{32})/.exec(u || ''); return m ? m[1] : ''; };
    ipcMain.handle('dryae-identity-auth', (e, url, interactive) => handler(extOf(e.senderFrame?.url), url, interactive));
    const seen = new WeakSet();
    const hook = ({ versionId }) => {
      const sw = ses.serviceWorkers.getWorkerFromVersionID(versionId);
      if (!sw || seen.has(sw) || !String(sw.scope || '').startsWith('chrome-extension://')) return;
      seen.add(sw);
      try { sw.ipc.handle('dryae-identity-auth', (_e, url, interactive) => handler(extOf(sw.scope), url, interactive)); } catch {}
    };
    ses.serviceWorkers.on('running-status-changed', hook);
    // 1.7.0 : le service de fond d'une extension (service worker) n'a pas les préchargements
    // (les services de fond ne peuvent pas joindre une adresse interne de DrYAE : petit serveur local, sur ce PC
    // seulement, accepté seulement depuis l'extension elle-même ; la réponse rend l'adresse de retour)
    try {
      const http = require('http');
      const srv = http.createServer(async (req, res) => {
        const org = String(req.headers.origin || ''), u = new URL(req.url, 'http://127.0.0.1'), ext = u.searchParams.get('ext') || '';
        res.setHeader('Access-Control-Allow-Origin', org || 'null'); res.setHeader('Access-Control-Allow-Private-Network', 'true'); res.setHeader('Content-Type', 'application/json');
        if (req.method === 'OPTIONS') return res.end();
        if (u.pathname === '/dryae-id/ping') return res.end('{"dryae":1}');
        if (u.pathname !== '/dryae-id/auth' || !/^[a-p]{32}$/.test(ext) || org !== 'chrome-extension://' + ext) { res.statusCode = 403; return res.end('{"error":"refused"}'); }
        try { const back = await handler(ext, u.searchParams.get('u') || '', u.searchParams.get('i') === '1'); res.end(JSON.stringify({ url: back })); }
        catch (e) { res.end(JSON.stringify({ error: e.message })); }
      });
      const tryPort = p => { if (p > 47830) return; srv.once('error', () => tryPort(p + 1)); srv.listen(p, '127.0.0.1'); };
      tryPort(47811); srv.unref?.();
    } catch (e) { LOGW('identity', e.message); }
    // le petit fichier est placé avant le script de fond des extensions qui demandent « identity »
    const X = ses.extensions || ses;
    X.on('extension-loaded', (_e, x) => { if (this.patchIdentitySW(x.path)) setTimeout(() => { try { X.removeExtension(x.id); X.loadExtension(x.path, { allowFileAccess: true }).catch(() => {}); } catch {} }, 0); });
  }
  patchIdentitySW(dir) {
    try {
      const mfp = path.join(dir, 'manifest.json'), mf = JSON.parse(fs.readFileSync(mfp, 'utf8'));
      const sw = mf.background && mf.background.service_worker;
      if (mf.manifest_version !== 3 || !sw || !(mf.permissions || []).includes('identity') || sw === 'dryae-sw-entry.js') return false;
      fs.copyFileSync(path.join(__dirname, '..', 'browser', 'ext-identity-sw.js'), path.join(dir, 'dryae-identity-sw.js'));
      const rel = './' + String(sw).replace(/^\/+/, '');
      fs.writeFileSync(path.join(dir, 'dryae-sw-entry.js'), mf.background.type === 'module' ? `import './dryae-identity-sw.js';\nimport '${rel}';\n` : `importScripts('dryae-identity-sw.js', ${JSON.stringify(rel.slice(2))});\n`);
      mf.background.service_worker = 'dryae-sw-entry.js'; mf.dryae_original_service_worker = sw;
      fs.writeFileSync(mfp, JSON.stringify(mf, null, 2));
      return true;
    } catch (e) { LOGW('identity-sw', e.message); return false; }
  }

  // décode une image (WebP, AVIF…) avec le moteur de l'interface du navigateur
  // 1.7.3 : webtoon coupé en tranches — la tranche est lue avec le bas de la tranche d'avant et le haut de la suivante
  // collés autour d'elle (sur le PC, la page n'est pas modifiée) : une bulle coupée entre deux tranches est lue en entier.
  // Chaque bulle est gardée par la tranche où se trouve son centre (la voisine, lue à son tour, la laisse de côté).
  async scanJoin(wc, img, o) {
    const { nativeImage } = require('electron');
    const get = async x => {
      if (!x) return null; let b = x.data ? Buffer.from(x.data) : null;
      if (!b && /^https?:/i.test(x.src || '')) { try { const r = await wc.session.fetch(x.src, { headers: { Referer: refFor(x.src, o.page) } }); if (r.ok && /^image\//.test(r.headers.get('content-type') || 'image/')) b = Buffer.from(await r.arrayBuffer()); } catch {} }
      if (!b) return null;
      let im = nativeImage.createFromBuffer(b); if (im.isEmpty()) im = await this.decodeImage(b).catch(() => null);
      return im && !im.isEmpty() ? { im, b } : null;
    };
    const sz = img.getSize(), W = sz.width, band = Math.min(Math.round(W * 0.9), 1400);
    const [P, N] = await Promise.all([get(o.join.prev), get(o.join.next)]);
    const fit = q => { let im = q.im; if (im.getSize().width !== W) im = im.resize({ width: W, quality: 'best' }); return im; };
    const parts = []; let top = 0; const key = [];
    if (P) { let im = fit(P); const s = im.getSize(), h = Math.min(band, s.height); im = im.crop({ x: 0, y: s.height - h, width: W, height: h }); parts.push(im); top = h; key.push(crypto.createHash('sha1').update(P.b).digest('hex').slice(0, 8)); }
    parts.push(img);
    if (N) { let im = fit(N); const s = im.getSize(), h = Math.min(band, s.height); im = im.crop({ x: 0, y: 0, width: W, height: h }); parts.push(im); key.push(crypto.createHash('sha1').update(N.b).digest('hex').slice(0, 8)); }
    if (parts.length === 1) return null;
    const bms = parts.map(p => { const z = p.getSize(); return { bm: p.toBitmap(), w: z.width, h: z.height }; });
    if (bms.some(p => p.w !== W)) return null;
    const H = bms.reduce((a, p) => a + p.h, 0), out = Buffer.alloc(W * H * 4); let y = 0;
    for (const p of bms) { p.bm.copy(out, y * W * 4, 0, Math.min(p.bm.length, W * p.h * 4)); y += p.h; }
    return { img: nativeImage.createFromBitmap(out, { width: W, height: H }), top, h: sz.height, H, key: key.join('') };
  }
  async decodeImage(buf) {
    if (!this.wc || this.wc.isDestroyed() || buf.length > 25e6) return null;
    const url = await this.wc.executeJavaScript(`(async () => { try { const b = await (await fetch('data:application/octet-stream;base64,${buf.toString('base64')}')).blob(); const bm = await createImageBitmap(b); const c = new OffscreenCanvas(bm.width, bm.height); c.getContext('2d').drawImage(bm, 0, 0); const o = await c.convertToBlob({ type: 'image/png' }); const r = new FileReader(); return await new Promise(res => { r.onload = () => res(r.result); r.readAsDataURL(o); }); } catch { return ''; } })()`, true);
    return url ? require('electron').nativeImage.createFromDataURL(url) : null;
  }

  // préchargement de l'interface du navigateur en un seul fichier (un préchargement « bac à sable »
  // ne peut charger que le module electron) : notre préchargement + les boutons des extensions
  uiPreload() {
    const own = path.join(__dirname, '..', 'browser', 'preload.js');
    try {
      const ba = fs.readFileSync(require.resolve('electron-chrome-extensions/browser-action'), 'utf8');
      const src = fs.readFileSync(own, 'utf8').replace(/^try \{ require\('electron-chrome-extensions\/browser-action'\).*$/m, '');
      const out = path.join(app.getPath('userData'), 'ui-preload.js');
      const code = src + `\n;(function () { const module = { exports: {} }; const exports = module.exports;\n${ba}\n;try { module.exports.injectBrowserAction(); } catch (e) { console.error('browser-action', e.message); } })();\n`;
      if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== code) fs.writeFileSync(out, code);
      return out;
    } catch (e) { console.error('ui-preload', e.message); return own; }
  }

  // ---------- sessions ----------
  setupSession(ses) {
    ses.setUserAgent(this.ua());
    this.spellSetup?.(ses);
    pages.handleSession(ses);
    if (ses.registerPreloadScript) {
      for (const [id, filePath] of [['dryae-page', PAGE_PRELOAD], ['dryae-adblock', PRELOAD_PATH]]) {
        try { ses.registerPreloadScript({ id, type: 'frame', filePath }); } catch {}
      }
    } else ses.setPreloads([PAGE_PRELOAD, PRELOAD_PATH]);
    const allowed = ['fullscreen', 'clipboard-sanitized-write', 'pointerLock', 'media', 'storage-access', 'top-level-storage-access', 'speaker-selection', 'window-management'];
    // autorisations par site (cadenas de la barre d'adresse) : caméra, micro, position, notifications, presse-papiers
    // « Demander » (par défaut) : DrYAE pose la question ; les notifications sont bloquées par défaut
    ses.setPermissionRequestHandler((wc, perm, cb, det) => {
      if (allowed.includes(perm) && (perm !== 'media' || !(det?.mediaTypes || []).length)) return cb(true);
      const kinds = perm === 'media' ? (det?.mediaTypes || []).map(t => (t === 'video' ? 'camera' : 'microphone')) : PERM_OF[perm] ? [PERM_OF[perm]] : [];
      if (!kinds.length) return cb(false);
      let host = ''; try { host = new URL(det?.requestingUrl || wc.getURL()).hostname; } catch {}
      const st = kinds.map(k => this.permOf(host, k));
      if (st.includes('block')) return cb(false);
      if (st.every(s => s === 'allow')) return cb(true);
      this.askPermission(wc, host, kinds).then(cb, () => cb(false));
    });
    ses.setPermissionCheckHandler((wc, perm, origin) => {
      if (perm === 'notifications' && this.present) return false; // mode présentation : notifications coupées
      const k = PERM_OF[perm]; if (!k) return perm !== 'midi-sysex';
      let host = ''; try { host = new URL(origin || wc?.getURL() || '').hostname; } catch {}
      return this.permOf(host, k) === 'allow';
    });
    // 1.7.5 : certificat de chaque site gardé pour le cadenas (la vérification reste celle de Chromium : -3)
    try { ses.setCertificateVerifyProc((req, done) => { try { if (this.certs.size > 400) this.certs.clear(); this.certs.set(req.hostname, PROT.certSummary(req.certificate, req.verificationResult)); } catch {} done(-3); }); } catch {}
    ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, cb) => {
      const B0 = this.B(), wid = details.webContentsId;
      if (details.resourceType === 'mainFrame' && wid) this.res.set(wid, []);
      // 1.7.5 : mode HTTPS uniquement : la page est demandée en https (retour en http proposé si le site ne le permet pas)
      if (details.resourceType === 'mainFrame' && wid) {
        const up = PROT.httpsUpgrade(details.url, { on: !!B0.httpsOnly, except: B0.httpsExcept || [], failed: this.httpsFailed });
        if (up) {
          // le site renvoie lui-même vers http juste après notre passage en https : pas de boucle, avertissement
          const t = this.httpsTried.get(wid); if (t && hostOf(t) === hostOf(details.url)) { this.httpsTried.delete(wid); return cb({ redirectURL: 'dryae://https/?u=' + encodeURIComponent(details.url) }); }
          this.httpsTried.set(wid, details.url); return cb({ redirectURL: up });
        }
      }
      // 1.7.5 : JavaScript ou images bloqués pour ce site (cadenas)
      if (wid && /^(script|image)$/.test(details.resourceType)) {
        let ph = ''; try { const wc = details.webContents && !details.webContents.isDestroyed() ? details.webContents : null; ph = hostOf(wc ? wc.getURL() : details.referrer); } catch {}
        if (ph && PROT.siteRule(details.resourceType === 'script' ? B0.siteJs : B0.siteImg, ph) === 'block') { this.noteRes(details, { blocked: 'site' }); return cb({ cancel: true }); }
      }
      // site connu pour les arnaques ou les virus : page d'avertissement de DrYAE (liste gardée sur le PC)
      if (details.resourceType === 'mainFrame' && this.B().safeBrowsing !== false && /^https?:/.test(details.url)) {
        const h = hostOf(details.url);
        if (!this.safeAllow.has(h) && SAFE.isBad(h)) { LOGW('sites dangereux', 'bloqué : ' + h); return cb({ redirectURL: 'dryae://danger/?u=' + encodeURIComponent(details.url) }); }
      }
      // 1.7.1 : page d'un chapitre récupérée par DrYAE pour l'enregistrer (le bloqueur de pubs la prenait pour une pub)
      if (this.ownFetch?.has(details.url)) return cb({});
      if (!this.blocker || details.resourceType === 'mainFrame' || CHALLENGE.test(hostOf(details.url)) || NO_BLOCK_URL.test(details.url) || this.cfPass.has(details.webContentsId) || this.loginTabs.has(details.webContentsId)) return cb({});
      const page = details.referrer || (details.webContents && !details.webContents.isDestroyed() ? details.webContents.getURL() : '');
      if (!this.adblockActiveFor(page)) return cb({});
      if (PROT.adAllowed(B0.adAllow, hostOf(page), details.url)) return cb({});
      try {
        this.blocker.onBeforeRequest(details, r => {
          if (r && (r.cancel || r.redirectURL) && details.webContentsId) { this.countBlocked(details.webContentsId); this.noteRes(details, { blocked: 'pub' }); }
          cb(r);
        });
      } catch { cb({}); }
    });
    ses.webRequest.onHeadersReceived({ urls: ['<all_urls>'] }, (details, cb) => {
      try { this.sniff(details); } catch {}
      try { this.noteRes(details); } catch {}
      // 1.7.5 : JavaScript bloqué pour ce site : même les scripts écrits dans la page ne s'exécutent pas
      if (/^(mainFrame|subFrame)$/.test(details.resourceType) && PROT.siteRule(this.B().siteJs, hostOf(details.url)) === 'block') {
        const inner = cb; cb = r => inner({ ...(r || {}), responseHeaders: PROT.addNoScript((r && r.responseHeaders) || details.responseHeaders) });
      }
      // PDF ouvert dans un onglet : lecteur PDF de DrYAE (surligner, notes, signature), sauf si désactivé
      if (details.resourceType === 'mainFrame' && this.B().pdfViewer !== false && details.webContentsId && /^https?:/.test(details.url)) {
        const rh = details.responseHeaders || {}; const ct = String(rh[Object.keys(rh).find(k => k.toLowerCase() === 'content-type')] || '');
        const cd = String(rh[Object.keys(rh).find(k => k.toLowerCase() === 'content-disposition')] || '');
        if (/application\/pdf/i.test(ct) && !/attachment/i.test(cd)) { this.wc?.send('open-pdf', { wcId: details.webContentsId, url: details.url }); return cb({ cancel: true }); }
      }
      // page de vérification Cloudflare : rien n'est filtré dans cet onglet tant qu'elle est affichée
      if (details.resourceType === 'mainFrame' && details.webContentsId) {
        const rh = details.responseHeaders || {}; const k = Object.keys(rh).find(x => x.toLowerCase() === 'cf-mitigated');
        if (k && /challenge/i.test(String(rh[k]))) this.cfPass.add(details.webContentsId); else this.cfPass.delete(details.webContentsId);
      }
      const page = details.webContents && !details.webContents.isDestroyed() ? details.webContents.getURL() : details.url;
      // 1.7.5 (perso) : cookies des autres sites refusés (réglage), sauf sites autorisés et connexions
      if (this.tpcBlock(details, page)) { const inner = cb; cb = r => { const rh = (r && r.responseHeaders) || details.responseHeaders; const nh = PROT.dropCookies(rh, 'set'); inner(nh ? { ...(r || {}), responseHeaders: nh } : (r || {})); }; }
      if (this.blocker && this.adblockActiveFor(page) && !CHALLENGE.test(hostOf(details.url)) && !NO_BLOCK_URL.test(details.url) && !this.cfPass.has(details.webContentsId) && !this.loginTabs.has(details.webContentsId)) { try { return this.blocker.onHeadersReceived(details, cb); } catch {} }
      cb({});
    });
    // connexion à un compte Google : la même identité pour TOUTES les requêtes de l'onglet, du début à la fin
    // (avant, l'identité changeait à chaque redirection entre les sites de Google : la page se rechargeait en boucle)
    ses.webRequest.onBeforeSendHeaders({ urls: ['<all_urls>'] }, (d, cb) => {
      const inLogin = (d.webContentsId && this.loginTabs.has(d.webContentsId)) || GOOGLE_LOGIN.test(hostOf(d.url));
      // économiseur de données : les sites qui le gèrent envoient des pages plus légères
      if (!inLogin) {
        const B1 = this.B(); let page = ''; try { page = d.webContents && !d.webContents.isDestroyed() ? d.webContents.getURL() : ''; } catch {}
        const tpc = this.tpcBlock(d, page);
        if (!B1.dataSaver && !B1.gpc && !tpc) return cb({});
        const h = tpc ? (PROT.dropCookies(d.requestHeaders, 'send') || { ...d.requestHeaders }) : { ...d.requestHeaders };
        if (B1.dataSaver) h['Save-Data'] = 'on';
        // 1.7.5 : « Demander aux sites de ne pas me suivre » (Global Privacy Control + Do Not Track)
        if (B1.gpc) { h['Sec-GPC'] = '1'; h.DNT = '1'; }
        return cb({ requestHeaders: h });
      }
      const h = { ...d.requestHeaders };
      for (const k of Object.keys(h)) if (/^sec-ch-ua/i.test(k)) delete h[k];
      h['User-Agent'] = UA_GOOGLE_LOGIN;
      cb({ requestHeaders: h });
    });
    ses.on('will-download', (e, item, wc) => this.interceptDownload(e, item, wc, ses));
  }

  // 1.7.5 : « Ressources de la page » : tout ce que l'onglet a demandé (au plus 2000 lignes par page)
  noteRes(d, o = {}) {
    const id = d.webContentsId; if (!id || !/^https?:/i.test(d.url || '')) return;
    let L = this.res.get(id); if (!L) this.res.set(id, (L = []));
    if (L.length >= 2000) return;
    let size = -1, mime = '';
    if (d.responseHeaders) { const h = {}; for (const k in d.responseHeaders) h[k.toLowerCase()] = String(d.responseHeaders[k][0] || ''); mime = (h['content-type'] || '').split(';')[0]; const cr = h['content-range']; size = cr && /\/(\d+)/.test(cr) ? +cr.match(/\/(\d+)/)[1] : h['content-length'] ? +h['content-length'] : -1; }
    const ex = L.find(x => x.url === d.url);
    if (ex) { if (o.blocked) ex.blocked = o.blocked; if (d.statusCode) ex.status = d.statusCode; if (size >= 0) ex.size = size; if (mime) ex.mime = mime; return; }
    L.push({ url: d.url, type: d.resourceType || 'other', status: d.statusCode || 0, size, mime, blocked: o.blocked || '', cat: GRAB.classify(d.url) });
  }

  // 1.7.5 (perso) : faut-il refuser les cookies de cette requête (cookie d'un autre site que la page) ?
  tpcBlock(d, page) {
    const B0 = this.B(); if (!B0.blockThirdPartyCookies || !page || d.resourceType === 'mainFrame') return false;
    if (d.webContentsId && this.loginTabs?.has(d.webContentsId)) return false;
    const rh = hostOf(d.url); if (GOOGLE_LOGIN.test(rh) || CHALLENGE.test(rh) || LOGIN_POPUP.test(page)) return false;
    if (!PROT.isThirdParty(d.url, page)) return false;
    const ph = hostOf(page).replace(/^www\./, ''); const allow = B0.tpcAllow || [];
    return !allow.some(x => x === ph || ph.endsWith('.' + x));
  }
  // 1.7.5 (perso) : types de fichiers à détecter : liste générale + liste du site ouvert dans l'onglet (cadenas)
  extraTypes(wcId) {
    const list = x => String(x || '').toLowerCase().split(/[,\s.;]+/).filter(Boolean);
    let host = ''; try { host = hostOf(webContents.fromId(wcId)?.getURL() || ''); } catch {}
    return [...list(this.B().sniffExtra), ...list(PROT.siteRule(this.B().siteSniff || {}, host))];
  }
  sniff(d) {
    if (!d.webContentsId || d.statusCode >= 400 || d.method !== 'GET') return;
    const url = d.url;
    if (!/^https?:/i.test(url)) return;
    const host = hostOf(url);
    if (SKIP_HOST.test(host)) return;
    const h = {}; for (const k in d.responseHeaders || {}) h[k.toLowerCase()] = String(d.responseHeaders[k][0] || '');
    const ct = (h['content-type'] || '').split(';')[0].toLowerCase();
    const ext = extOf(new URL(url).pathname);
    let kind = null;
    if (ct.includes('mpegurl') || ext === 'm3u8') kind = 'hls';
    else if (ct === 'application/dash+xml' || ext === 'mpd') kind = 'dash';
    else if (ct === 'video/mp2t' || ['ts', 'm4s', 'm4f', 'cmfv', 'cmfa'].includes(ext)) { // fragments de flux
      // 1.7.4 : on retient les derniers morceaux reçus : ils disent quelle vidéo est en train d'être lue
      const a = (this._segs || (this._segs = new Map())).get(d.webContentsId) || [];
      a.push({ url, t: Date.now() }); if (a.length > 12) a.shift(); this._segs.set(d.webContentsId, a);
      return;
    }
    else if (ct.startsWith('video/') || MEDIA_EXT.video.split(' ').includes(ext)) kind = 'video';
    else if (ct.startsWith('audio/') || MEDIA_EXT.audio.split(' ').includes(ext)) kind = 'audio';
    else if (ct === 'text/vtt' || ct === 'application/x-subrip' || ct === 'application/ttml+xml' || ct === 'application/imsc1+xml' || MEDIA_EXT.subtitle.split(' ').includes(ext)) { if (!this.B().captureSubtitles) return; kind = 'subtitle'; }
    else if (this.extraTypes(d.webContentsId).includes(ext)) kind = 'file';
    // 1.7.4 : adresse qui cache l'extension dans ses paramètres (…/get?file=film.m3u8)
    else if (/\.m3u8(\b|$)/i.test(safeDecode(new URL(url).search))) kind = 'hls';
    else if (/\.mpd(\b|$)/i.test(safeDecode(new URL(url).search))) kind = 'dash';
    // 1.7.4 : fichier demandé par un lecteur vidéo de la page, même si le site l'envoie comme « fichier quelconque »
    else if (d.resourceType === 'media' && !/^(text|image)\//.test(ct) && !ct.includes('json')) kind = 'video';
    // 1.7.4 : liste de lecture envoyée sans extension ni bon type : on lit ses premiers octets
    else if (['xhr', 'fetch', 'other'].includes(d.resourceType) && /^(text\/plain|application\/octet-stream|binary\/octet-stream|application\/x-unknown|)$/.test(ct)
      && /(m3u|playlist|manifest|master|index|hls|dash|stream|chunklist|video|media)/i.test(url)) { this.probeList(d, url, h); return; }
    // 1.7.4 : configuration de lecteur reçue en JSON (« sources », « file », « hls »…) : on y cherche l'adresse du flux
    else if (['xhr', 'fetch'].includes(d.resourceType) && ct.includes('json')
      && /(player|config|video|media|stream|source|manifest|playback|vod|episode|clip|embed)/i.test(new URL(url).pathname + new URL(url).search)) { this.probeJson(d, url, h); return; }
    if (!kind) return;
    let size = -1;
    const cr = h['content-range'];
    if (cr && /\/(\d+)/.test(cr)) size = +cr.match(/\/(\d+)/)[1]; else if (h['content-length']) size = +h['content-length'];
    if ((kind === 'video' || kind === 'audio') && size >= 0 && size < 100 * 1024) return; // trop petit (pubs, bips)
    const key = url.replace(/([?&])(range|rn|rbuf|bytestart|byteend)=[^&]*/gi, '$1');
    let seen = this.seenMedia.get(d.webContentsId);
    if (!seen) this.seenMedia.set(d.webContentsId, (seen = new Set()));
    if (seen.has(key)) return;
    seen.add(key);
    let page = '', title = '';
    try { const wc = webContents.fromId(d.webContentsId); page = wc?.getURL() || ''; title = wc?.getTitle() || ''; } catch {}
    this.wc?.send('media', { wcId: d.webContentsId, url, kind, mime: ct, size, page, title, ext, name: safeDecode(new URL(url).pathname.split('/').pop() || '') });
  }

  // 1.7.4 : lit le début d'une réponse douteuse (au plus 30 par onglet) pour savoir si c'est une liste de lecture HLS ou DASH
  async probeList(d, url, h) {
    const n = (this._probes || (this._probes = new Map())).get(d.webContentsId) || 0;
    if (n >= 30) return; this._probes.set(d.webContentsId, n + 1);
    const len = +(h['content-length'] || -1); if (len > 4 * 1048576) return;
    try {
      const wc = webContents.fromId(d.webContentsId); if (!wc || wc.isDestroyed()) return;
      const r = await wc.session.fetch(url, { headers: { Range: 'bytes=0-1023', Referer: wc.getURL() }, bypassCustomProtocolHandlers: true });
      const t = (await readHead(r, 1024)).replace(/^\uFEFF/, '').trimStart();
      const kind = t.startsWith('#EXTM3U') ? 'hls' : /^(<\?xml[^>]*>\s*)?<MPD[\s>]/.test(t) ? 'dash' : '';
      if (!kind) return;
      this.sniff({ ...d, responseHeaders: { ...d.responseHeaders, 'content-type': [kind === 'hls' ? 'application/vnd.apple.mpegurl' : 'application/dash+xml'] } });
    } catch {}
  }

  // 1.7.4 : lit une réponse JSON de lecteur (64 ko au plus, 15 par onglet) et signale les flux qu'elle annonce.
  // Seules les valeurs des clés habituelles des lecteurs sont prises (pas toutes les adresses du texte).
  async probeJson(d, url, h) {
    const len = +(h['content-length'] || -1); if (len > 512 * 1024) return;
    const n = (this._jprobes || (this._jprobes = new Map())).get(d.webContentsId) || 0;
    if (n >= 15) return; this._jprobes.set(d.webContentsId, n + 1);
    try {
      const wc = webContents.fromId(d.webContentsId); if (!wc || wc.isDestroyed()) return;
      const r = await wc.session.fetch(url, { headers: { Referer: wc.getURL() }, bypassCustomProtocolHandlers: true });
      const t = await readHead(r, 65536);
      const KEY = /"(?:file|src|source|url|hls|hlsUrl|hls_url|dash|dashUrl|manifest|manifestUrl|playlist|stream|streamUrl|videoUrl|video_url|mp4|contentUrl)"\s*:\s*"(https?:\\?\/\\?\/[^"]+)"/gi;
      let m, k = 0;
      while ((m = KEY.exec(t)) && k < 6) {
        const found = m[1].replace(/\\\//g, '/').replace(/\\u0026/gi, '&');
        let x; try { x = new URL(found); } catch { continue; }
        const e = extOf(x.pathname), q = safeDecode(x.search);
        const ct = e === 'm3u8' || /\.m3u8\b/i.test(q) ? 'application/vnd.apple.mpegurl' : e === 'mpd' || /\.mpd\b/i.test(q) ? 'application/dash+xml'
          : MEDIA_EXT.video.split(' ').includes(e) ? 'video/' + (e === 'm4v' ? 'mp4' : e) : MEDIA_EXT.audio.split(' ').includes(e) ? 'audio/' + e : '';
        if (!ct) continue;
        k++;
        this.sniff({ ...d, url: x.href, statusCode: 200, method: 'GET', resourceType: 'other', responseHeaders: { 'content-type': [ct] } });
      }
    } catch {}
  }

  async cookieHeader(ses, url) {
    if (!this.B().cookies) return '';
    try { const list = await ses.cookies.get({ url }); return list.map(c => `${c.name}=${c.value}`).join('; '); } catch { return ''; }
  }

  async interceptDownload(e, item, wc, ses) {
    const url = item.getURL();
    const name = sanitize(item.getFilename());
    const mime = item.getMimeType();
    const page = wc && !wc.isDestroyed() ? wc.getURL() : '';
    // 1.7.2 : tout est lu tout de suite. Après e.preventDefault(), l'objet du téléchargement est détruit pendant l'attente
    // des cookies (beaucoup de cookies, comme sur une messagerie) : le lire ensuite faisait échouer le téléchargement
    let size = -1; try { size = item.getTotalBytes() || -1; } catch {}
    if (this._bypass?.has(url)) { this._bypass.delete(url); return this.nativeDownload(item, name, true); }
    if (/^https?:/i.test(url) && this.modOn('capture')) {
      e.preventDefault(); // on reprend le téléchargement dans DrYAE
      (this._fromBr || (this._fromBr = new Map())).set(url, { url, ses, t: Date.now() });
      const cookie = await this.cookieHeader(ses, url);
      if (mime === 'application/x-bittorrent' || /\.torrent$/i.test(name)) return this.onTorrent(url, { cookie, page });
      return this.quickFile({ url, name, page, size, mime, incognito: ses === session.fromPartition(PART_PRIV), headers: { Cookie: cookie, 'User-Agent': this.ua(), Referer: page } });
    }
    if (/^https?:/i.test(url)) return this.nativeDownload(item, name);
    // blob: / data: → enregistrement direct par le navigateur
    const S = this.settings.get();
    // le chemin doit être donné tout de suite (sinon Windows ouvre la fenêtre « Enregistrer sous »)
    try { fs.mkdirSync(S.dir, { recursive: true }); } catch {}
    const target = uniquePath(S.dir, name || 'fichier');
    item.setSavePath(target);
    item.once('done', (_e, state) => { if (state === 'completed') this.main.notify('Fichier enregistré', path.basename(target)); });
  }
  // téléchargement ordinaire, fait par le navigateur (extension « Téléchargements par DrYAE » désactivée)
  nativeDownload(item, name, viaDryae) {
    const N = this.B().nativeDl || {};
    if (!N.ask || viaDryae) {
      const dir = (viaDryae ? this.settings.get().dir : N.dir) || app.getPath('downloads');
      try { fs.mkdirSync(dir, { recursive: true }); } catch {}
      item.setSavePath(uniquePath(dir, name || 'fichier'));
    }
    const d = { id: uid(), name, url: item.getURL(), path: '', received: 0, total: item.getTotalBytes(), state: 'progressing', paused: false, t: Date.now(), item };
    this.nd.unshift(d);
    if (this.nd.length > 100) this.nd.length = 100;
    const push = () => { d.path = item.getSavePath() || d.path; d.name = d.path ? path.basename(d.path) : d.name; d.received = item.getReceivedBytes(); d.total = item.getTotalBytes(); d.paused = item.isPaused(); this.sendNd(); };
    item.on('updated', (_e, state) => { d.state = state; push(); });
    item.once('done', (_e, state) => { d.state = state; push(); d.item = null; if (state === 'completed') this.main.notify('Téléchargement terminé', d.name); });
    this.wc?.send('nd-start', { id: d.id });
    push();
  }
  ndView() { return this.nd.map(({ item, ...x }) => x); }
  sendNd() { clearTimeout(this._nd); this._nd = setTimeout(() => this.wc?.send('nd', this.ndView()), 120); }

  // ---------- fenêtre ----------
  // le navigateur vit dans la même fenêtre que le gestionnaire (une seule fenêtre)
  open(url, opts = {}) {
    { const x = opts.from && this.extraOf(opts.from); if (x) return this.extraShow(x, true, url, opts.incognito); }
    // 1.7.1 : fichier ouvert depuis l'Explorateur (PDF…) ou icône de la barre des tâches pendant qu'on est dans une
    // autre fenêtre du navigateur (Ctrl+N) : il s'ouvre dans cette fenêtre-là, pas dans la fenêtre principale
    if (!opts.from) { const a = this._activeUi; const x = a && !a.isDestroyed() && a !== this.mainWc ? this.extraOf(a) : null; if (x) return this.extraShow(x, true, url, opts.incognito); }
    // 1.7.1 : navigateur de la fenêtre principale fermé (dernier onglet fermé ou glissé dans une autre fenêtre) : on le refait
    if (this.view && !this.mainWc) { try { this.win?.contentView?.removeChildView(this.view); } catch {} this.view = null; this._uiReady = false; }
    // 1.7.5 : fenêtre principale fermée mais une autre encore ouverte : on se sert de celle-là. Avant, une fenêtre principale
    // invisible était recréée : DrYAE ne pouvait plus se terminer (Gestionnaire des tâches obligatoire)
    if (!this.main.hasWindow() && this.lastExtra()) return this.extraShow(this.lastExtra(), true, url, opts.incognito);
    const host = this.main.hostWindow();
    if (this.mainWc) {
      this._activeUi = null;
      this.showView();
      // 1.7.0 : la fenêtre du navigateur se charge encore (DrYAE lancé par un double-clic sur un PDF) : on attend
      if (!this._uiReady) { if (url || opts.incognito) (this._uiQueue || (this._uiQueue = [])).push({ url, incognito: !!opts.incognito }); return; }
      if (url) this.wc.send('open-url', { url, incognito: !!opts.incognito });
      else if (opts.incognito) this.wc.send('open-url', { url: '', incognito: true });
      return;
    }
    this.win = host;
    this.view = new WebContentsView({
      // fenêtre du navigateur « bac à sable » : indispensable pour que les extensions Chrome récentes (MV3)
      // reçoivent leurs fonctions (chrome.commands, chrome.tabs…) dans leur script d'arrière-plan
      webPreferences: { preload: this.uiPreload(), webviewTag: true, contextIsolation: true, sandbox: true },
    });
    this.view.setBackgroundColor('#0d0f14');
    this.view.webContents.on('dom-ready', () => { try { const e = this.main.a11y?.(); if (e) this.view.webContents.setZoomFactor(e.scale / 100); } catch {} });
    host.contentView.addChildView(this.view);
    const wc = this.view.webContents;
    // 1.7.1 : dernier onglet fermé : la fenêtre se ferme (avant : on retombait sur le gestionnaire)
    wc.once('destroyed', () => { if (this._quitting || this.quitting) return; setTimeout(() => { if (!this.mainWc) this.main.hideWindow?.(); }, 0); });
    // préférences imposées à chaque onglet : scripts DrYAE aussi dans les iframes (vérifications anti-robot)
    wc.on('will-attach-webview', (_e, prefs) => {
      prefs.contextIsolation = true; prefs.sandbox = true; prefs.nodeIntegration = false;
      prefs.nodeIntegrationInSubFrames = true;
      delete prefs.preload;
    });
    this._uiReady = false;
    wc.loadFile(path.join(__dirname, '..', 'browser', 'browser.html'));
    wc.once('did-finish-load', () => {
      this._uiReady = true;
      const queued = (this._uiQueue || []).splice(0);
      if (!url && queued.length) { const f = queued.shift(); url = f.url; opts = { ...opts, incognito: f.incognito }; }
      setTimeout(() => queued.forEach(q => wc.send('open-url', q)), 300);
      const S = this.store.session;
      const B = this.B();
      const restore = B.startup !== 'newtab' && B.startup !== 'pages' && this.settings.get().restoreSession && S && S.tabs && S.tabs.length && !opts.incognito;
      // onglets restaurés sans être chargés : chacun se charge quand on l'ouvre
      if (restore) wc.send('restore-session', S);
      // 1.7.0 : les autres fenêtres de la dernière fois (option, éteinte par défaut)
      if (restore && B.restoreAllWindows && !this._restoredWins) { this._restoredWins = true; const all = this.store.extraSessions || {}; setTimeout(() => Object.entries(all).forEach(([sid, s2]) => { if (s2?.tabs?.length) this.newWindow('', { restore: s2, sid, bounds: s2.b }); }), 600); }
      else if (!B.restoreAllWindows && this.store.extraSessions && Object.keys(this.store.extraSessions).length && !this._restoredWins) { this._restoredWins = true; this.store.extraSessions = {}; this.saveStore(); }
      else if (B.startup === 'pages' && (B.startupPages || []).length && !url && !opts.incognito) { B.startupPages.forEach(u => wc.send('open-url', { url: u })); return; }
      if (url || !restore) wc.send('open-url', { url: url || '', incognito: !!opts.incognito });
    });
    // 1.7.5 : une fois par FENÊTRE (et non une fois pour toutes) : une fenêtre recréée ne suivait plus sa taille, le
    // navigateur gardait son ancienne largeur et le gestionnaire apparaissait à côté
    if (this._layoutHost !== host) {
      this._layoutHost = host;
      // boutons latéraux de la souris et touches multimédia du clavier (précédent / suivant / actualiser)
      host.on('focus', () => { this._activeUi = null; });
      host.on('app-command', (_e, cmd) => { if (this.view && this.view.getVisible?.() !== false && this.wc) this.wc.send('app-cmd', cmd); });
      const lay = () => { this.layout(); setTimeout(() => this.layout(), 120); };
      host.on('resize', lay); host.on('maximize', lay); host.on('unmaximize', lay); host.on('restore', lay); host.on('enter-full-screen', lay); host.on('leave-full-screen', lay);
    }
    this.showView();
  }
  // ouvre une page interne (historique, favoris…) dans un onglet du navigateur
  openPage(name, hash = '') {
    const url = `dryae://${name}/${hash ? '#' + hash : ''}`;
    if (!this.wc) return this.open(url);
    if (!this._uiReady) return this.open(url);
    this.showView();
    this.wc.send('open-page', { url });
  }
  layout() {
    if (!this.view || !this.win || this.win.isDestroyed()) return;
    const [w, h] = this.win.getContentSize();
    this.view.setBounds({ x: 0, y: 0, width: w, height: h });
  }
  // 1.7.1 : fermer le navigateur de la fenêtre principale pour de bon : tous ses onglets (et leur son) sont fermés.
  // À la réouverture (icône près de l'heure), le navigateur repart comme au démarrage, selon les paramètres.
  closeMain() {
    const wc = this.mainWc; if (!wc) return;
    // onglets fermés par l'utilisateur : à la réouverture, page de départ choisie dans les paramètres (pas les anciens onglets)
    this._sessT && clearTimeout(this._sessT); this.store.session = { tabs: [], active: 0 }; this.saveStore();
    for (const g of webContents.getAllWebContents()) { try { if (g !== wc && !g.isDestroyed() && g.hostWebContents === wc) { g.setAudioMuted(true); g.close(); } } catch {} }
    try { this.win?.contentView?.removeChildView(this.view); } catch {}
    try { wc.close(); } catch {}
    this.view = null; this._uiReady = false; this._shown = false; this._activeUi = null;
    this.reopenStart = true;
    this.main.onModeChange?.('manager');
  }
  get browserShown() { return !!(this._shown && this.mainWc); }
  showView() {
    if (!this.view || !this.mainWc) return;
    this._shown = true;
    const host = this.win;
    if (host.isMinimized()) host.restore();
    host.show();
    this.layout(); setTimeout(() => this.layout(), 150);
    this.view.setVisible(true);
    host.setTitle((global.DRYAE_T || (s => s))('DrYAE — Navigateur') + (this.main.profile?.() ? ' — ' + this.main.profile().name : ''));
    host.focus();
    this.view.webContents.focus();
    this.main.onModeChange?.('browser');
  }
  hideView() {
    this._shown = false;
    if (!this.view) return;
    this.view.setVisible(false);
    if (this.win && !this.win.isDestroyed()) { this.win.setTitle('DrYAE' + (this.main.profile?.() ? ' — ' + this.main.profile().name : '')); this.win.webContents.focus(); }
    this.main.onModeChange?.('manager');
  }

  attachWebview(wc) {
    const firstProt = !wc._dryaeProt; wc._dryaeProt = true;
    // 1.7.5 : protection de l'adresse IP : les appels vidéo des sites (WebRTC) ne révèlent pas l'adresse du réseau local
    try { wc.setWebRTCIPHandlingPolicy(this.B().webrtcProtect !== false ? 'default_public_interface_only' : 'default'); } catch {}
    // 1.7.5 : mode HTTPS uniquement : le site n'a pas de version sécurisée → page d'avertissement
    if (firstProt) wc.on('did-navigate', (_e, url) => { const t = this.httpsTried.get(wc.id); if (t && /^https:/.test(url) && hostOf(t) === hostOf(url)) this.httpsTried.delete(wc.id); });
    wc.on('before-input-event', (ev, i) => {
      if (i.type !== 'keyDown') return;
      const k = String(i.key || '').toLowerCase(), c = i.control || i.meta;
      // dans les pages internes, Ctrl+F et Ctrl+A restent à la page (recherche et sélection de la liste)
      if (pages.isPageUrl(wc.getURL()) && c && !i.shift && ['f', 'a'].includes(k)) return;
      // 1.7.4 : dans le lecteur PDF, Ctrl+K ouvre la palette des outils du lecteur
      if (c && !i.shift && !i.alt && k === 'k' && /^dryae:\/\/pdf\//.test(wc.getURL())) return;
      const fkey = /^f(1|3|5|6|11|12)$/.test(k) || (/^f[89]$/.test(k) && !i.alt);
      const plain = ['t', 'n', 'w', 'p', 'l', 'k', 'e', 'f', 'g', 'j', 'h', 'd', 'r', 's', 'u', 'm', 'tab', 'pageup', 'pagedown', 'f4', 'f5', '+', '=', '-', '0', '/'];
      const withShift = ['t', 'n', 'p', 'o', 'a', 'x', 'y', 'i', 'q', 'r', 'g', 'b', 'd', 'e', 's', 'l', 'u', 'delete', 'tab', 'pageup', 'pagedown'];
      const hit = fkey || (i.shift && !c && !i.alt && k === 'escape') || (i.alt && i.shift && !c && k === 'i') || (i.alt && !c && ['arrowleft', 'arrowright', 'home', 'd', 'f', 'e'].includes(k)) || (c && (i.shift ? withShift.includes(k) : (plain.includes(k) || /^[1-9]$/.test(k))));
      // raccourcis personnalisés : transmis aussi au navigateur
      const combo = [c && 'ctrl', i.alt && 'alt', i.shift && 'maj', k].filter(Boolean).join('+');
      const custom = (this.B().keyList || []).some(x => String(x.c).toLowerCase().replace(/\s/g, '') === combo);
      if (!hit && !custom) return;
      ev.preventDefault();
      this.wc?.send('shortcut', { key: i.key, ctrl: !!c, shift: !!i.shift, alt: !!i.alt, wcId: wc.id });
    });
    try { if (this.ext && this.win && wc.session === session.fromPartition(PART)) this.ext.addTab(wc, this.win); } catch (e) { console.error('ext addTab', e.message); }
    wc.setWindowOpenHandler(({ url, disposition, features }) => {
      if (url.startsWith('magnet:')) { this.onTorrent(url, {}); return { action: 'deny' }; }
      // un site ne peut pas ouvrir une page interne de DrYAE
      if (pages.isPageUrl(url) && !pages.isPageUrl(wc.getURL())) return { action: 'deny' };
      // fenêtre de connexion (« Se connecter avec Google », etc.) : vraie petite fenêtre, reliée au site qui l'a ouverte
      if (disposition === 'new-window' && (LOGIN_POPUP.test(url) || /width=|height=/i.test(features || ''))) return this.popupWindow(url, features);
      if (disposition === 'new-window' && this.B().blockPopups && !this.loginTabs.has(wc.id) && !(this.B().popupsAllowed || []).includes(hostOf(wc.getURL()))) { this.wc?.send('popup-blocked', { wcId: wc.id, url }); return { action: 'deny' }; }
      // 1.7.0 : onglet de publicité ouvert par un clic ailleurs que sur un vrai lien (calque invisible, clic n'importe où)
      if (this.adTab(wc, url)) { this.wc?.send('popup-blocked', { wcId: wc.id, url, kind: 'tab' }); return { action: 'deny' }; }
      this.wc?.send('open-url', { url, background: disposition === 'background-tab', from: wc.id });
      return { action: 'deny' };
    });
    const nav = (e, url) => {
      if (/^magnet:/i.test(url)) { e.preventDefault(); this.onTorrent(url, {}); }
      else if (pages.isPageUrl(url)) { if (!pages.isPageUrl(wc.getURL())) e.preventDefault(); }
      else if (!/^(https?|file|about|data|blob|chrome|view-source):/i.test(url)) { e.preventDefault(); }
    };
    wc.on('will-navigate', nav);
    // Ctrl + molette : Electron signale la demande, l'onglet applique son zoom
    wc.on('zoom-changed', (_e, dir) => this.wc?.send('wheel-zoom', { wcId: wc.id, dir: dir === 'in' ? 1 : -1 }));
    // connexion Google : l'onglet garde l'identité de connexion tant qu'il reste sur les sites de Google
    const fixUa = url => {
      let h = ''; try { h = new URL(url).hostname; } catch { return; }
      if (GOOGLE_LOGIN.test(h)) this.loginTabs.add(wc.id);
      else if (!GOOGLE_FAMILY.test(h)) this.loginTabs.delete(wc.id);
      const want = this.loginTabs.has(wc.id) ? UA_GOOGLE_LOGIN : this.ua();
      try { if (wc.getUserAgent() !== want) wc.setUserAgent(want); } catch {}
    };
    wc.on('will-navigate', (_e, url) => fixUa(url));
    wc.on('will-redirect', (_e, url) => fixUa(url));
    wc.on('did-start-navigation', (_e, url, inPlace, isMain) => { if (isMain && !inPlace) fixUa(url); });
    // 1.7.1 : « Se connecter avec Google » pour un autre site : Google refuse volontairement les navigateurs intégrés
    // à une application et recharge sa page après « Continuer ». DrYAE ne contourne pas ce refus : il le repère
    // (même page de Google chargée 2 fois en 2 minutes) et propose Chrome ou la connexion par e-mail du site.
    const gl = { site: '', url: '', n: 0, t: 0, shown: 0 };
    wc.on('did-navigate', (_e, url) => {
      let u; try { u = new URL(url); } catch { return; }
      if (!GOOGLE_LOGIN.test(u.hostname)) { if (!GOOGLE_FAMILY.test(u.hostname) && /^https?:$/.test(u.protocol)) gl.site = url; gl.n = 0; return; }
      if (!/\/(signin\/oauth|o\/oauth2|v3\/signin\/accountchooser)/.test(u.pathname) || !gl.site) return;
      const key = u.pathname + (u.searchParams.get('part') || u.searchParams.get('client_id') || '');
      if (key === gl.url && Date.now() - gl.t < 120e3) gl.n++; else { gl.url = key; gl.n = 1; }
      gl.t = Date.now();
      if (gl.n >= 2 && Date.now() - gl.shown > 600e3) { gl.shown = Date.now(); this.wc?.send('google-login-blocked', { wcId: wc.id, site: gl.site }); }
    });
    wc.on('will-frame-navigate', d => {
      if (/^magnet:/i.test(d.url)) { d.preventDefault?.(); this.onTorrent(d.url, {}); }
      // pas de page interne dans un cadre
      // (1.7.3 : sauf les pages d'un livre, dans le lecteur de livres de DrYAE)
      else if (pages.isPageUrl(d.url) && !d.isMainFrame && !(/^dryae:\/\/bd\/_res\//.test(d.url) && /^dryae:\/\/bd\/book\.html/.test(d.frame?.parent?.url || ''))) d.preventDefault?.();
    });
    // la liste des fichiers détectés n'est vidée que quand une nouvelle page s'affiche vraiment
    // (un clic sur un lien de téléchargement, .torrent par ex., ne change pas de page)
    wc.on('did-navigate', () => { this.seenMedia.delete(wc.id); this._probes?.delete(wc.id); this._jprobes?.delete(wc.id); this._segs?.delete(wc.id); this.blockedCount.set(wc.id, 0); this.wc?.send('media-reset', { wcId: wc.id }); });
    wc.on('context-menu', (_e, p) => this.contextMenu(wc, p));
    wc.on('login', () => {});
    wc.once('destroyed', () => { this.loginTabs.delete(wc.id); this.cfPass.delete(wc.id); });
  }

  popupWindow(url, features) {
    const num = k => { const m = new RegExp(k + '=(\\d+)', 'i').exec(features || ''); return m ? +m[1] : 0; };
    return { action: 'allow', outlivesOpener: false, overrideBrowserWindowOptions: { width: Math.min(900, num('width') || 520), height: Math.min(900, num('height') || 680), autoHideMenuBar: true, backgroundColor: '#ffffff', title: 'DrYAE', icon: path.join(this.assetsDir, process.platform === 'win32' ? 'icon.ico' : 'icon.png') } };
  }
  // petite fenêtre ouverte par un site (connexion à un compte) : même identité que l'onglet, menu clic droit simple
  attachPopup(wc) {
    try { wc.setUserAgent(this.ua()); } catch {}
    const fixUa = url => {
      let h = ''; try { h = new URL(url).hostname; } catch { return; }
      if (GOOGLE_LOGIN.test(h)) this.loginTabs.add(wc.id); else if (!GOOGLE_FAMILY.test(h)) this.loginTabs.delete(wc.id);
      const want = this.loginTabs.has(wc.id) ? UA_GOOGLE_LOGIN : this.ua();
      try { if (wc.getUserAgent() !== want) wc.setUserAgent(want); } catch {}
    };
    wc.on('will-navigate', (_e, url) => fixUa(url)); wc.on('will-redirect', (_e, url) => fixUa(url));
    wc.on('did-start-navigation', (_e, url, inPlace, isMain) => { if (isMain && !inPlace) fixUa(url); });
    wc.setWindowOpenHandler(({ url }) => { this.wc?.send('open-url', { url }); return { action: 'deny' }; });
    wc.once('destroyed', () => this.loginTabs.delete(wc.id));
    try { const w = BrowserWindow.fromWebContents(wc); w?.setMenu(null); } catch {}
  }
  // 1.7.0 : lecteur de BD et de mangas
  async openComic(file, from, opts = {}) {
    // 1.7.4 : un PDF s'ouvre dans le lecteur choisi (lecteur PDF par défaut ; « Lire comme une BD » le retient pour ce fichier)
    if (/\.pdf$/i.test(file) && !opts.bd) {
      const L = require('./library'); const r0 = L.readerOf(file) || ((this.B().docReader || {}).pdf) || 'pdf';
      if (r0 === 'pdf') { const href = require('url').pathToFileURL(file).href; const page = opts.page || L.docPageOf(href); this.open(href + (page ? '#page=' + page : ''), { from }); return { pdfViewer: true }; }
    }
    try { const r = await require('./comics').register(file); if (opts.page && r) r.start = opts.page - 1; this.open('dryae://bd/' + (r.book ? 'book.html#' : 'viewer.html#') + r.id + (r.start != null ? '&p=' + r.start : ''), { from }); try { require('./library').opened(file, r); } catch {} return r; }
    catch (e) { this.wc?.send('toast', (global.DRYAE_T || (x => x))('Impossible d\'ouvrir cette BD : {0}').replace('{0}', e.message)); return null; }
  }
  // 1.7.3 : PDF affiché dans le lecteur PDF → « Lire comme une BD » (page par page, double page, sens manga…)
  async pdfAsComic(url, from, page) {
    const T = global.DRYAE_T || (x => x);
    try {
      let u = url || ''; try { const x = new URL(u); if (/^dryae:\/\/pdf\//.test(u)) u = x.searchParams.get('file') || u; } catch {}
      try { const x = new URL(u); if (/^dryae:\/\/pdf\/_get/.test(u)) u = x.searchParams.get('u') || u; } catch {}
      let file = '';
      if (/^file:/i.test(u)) file = require('url').fileURLToPath(u);
      else if (/^https?:/i.test(u)) {
        const r = await session.fromPartition(PART).fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status);
        const buf = Buffer.from(await r.arrayBuffer()); const d = path.join(require('os').tmpdir(), 'dryae-bd'); fs.mkdirSync(d, { recursive: true });
        let name = decodeURIComponent((u.split(/[?#]/)[0].split('/').pop() || 'document.pdf')).replace(/[\\/:*?"<>|]/g, '_'); if (!/\.pdf$/i.test(name)) name += '.pdf';
        file = path.join(d, require('crypto').createHash('sha1').update(u).digest('hex').slice(0, 8) + '-' + name); fs.writeFileSync(file, buf);
      }
      if (!file) throw new Error(T('ouvrez d\'abord un PDF'));
      if (/^file:/i.test(u)) try { require('./library').setReader(file, 'bd'); } catch {}
      return this.openComic(file, from, { bd: true, page: +page || 0 });
    } catch (e) { this.wc?.send('toast', T('Impossible d\'ouvrir cette BD : {0}').replace('{0}', e.message)); return null; }
  }
  async pickComic(from) {
    const T = global.DRYAE_T || (x => x);
    const r = await dialog.showOpenDialog(this.win, { title: T('Ouvrir une BD ou un manga'), properties: ['openFile'], filters: [{ name: T('BD, mangas et livres'), extensions: [...require('./comics').EXTS, 'cba'] }, { name: T('Tous les fichiers'), extensions: ['*'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    return this.openComic(r.filePaths[0], from);
  }
  async pickComicDir(from) {
    const T = global.DRYAE_T || (x => x);
    const r = await dialog.showOpenDialog(this.win, { title: T('Dossier d\'images (un chapitre ou un album)'), properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return this.openComic(r.filePaths[0], from);
  }
  isWebSession(ses) { return this.sessions().includes(ses); }
  // onglet vers un autre site que la page, sans clic sur un vrai lien de ce site : publicité
  adTab(wc, url) {
    const B = this.B();
    if (B.blockClickTabs === false || !/^https?:/i.test(url) || this.loginTabs.has(wc.id)) return false;
    const page = wc.getURL(); if (!/^https?:/i.test(page)) return false;
    const site = u => { let h = ''; try { h = new URL(u).hostname.toLowerCase(); } catch { return u; } const p = h.split('.'); const n = p.length >= 3 && /^(co|com|org|net|gov|ac|edu|gouv)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2 ? 3 : 2; return p.slice(-n).join('.'); };
    if (site(url) === site(page)) return false;
    if ((B.popupsAllowed || []).includes(hostOf(page))) return false;
    const c = (this.lastClick || new Map()).get(wc.id);
    if (!c || Date.now() - c.t > 2500) return false; // pas ouvert par un clic : déjà géré par le blocage des pop-up
    if (c.href && !c.overlay && (c.href === url || site(c.href) === site(url))) return false; // vrai lien cliqué
    return true;
  }

  contextMenu(wc, p) {
    const T = [];
    const ses = wc.session;
    const internal = pages.isPageUrl(wc.getURL());
    // la fenêtre où se trouve vraiment la page (Ctrl+N : une autre que la principale)
    const host = wc.hostWebContents && !wc.hostWebContents.isDestroyed() ? wc.hostWebContents : this.wc;
    const hw = this.extraOf(host) || this.win;
    const cmd = (c, extra = {}) => host?.send('page-cmd', { wcId: wc.id, cmd: c, ...extra });
    const dl = async (url, name) => this.quickFile({ url, name, page: wc.getURL(), incognito: ses !== session.fromPartition(PART), headers: { Cookie: await this.cookieHeader(ses, url), 'User-Agent': this.ua(), Referer: wc.getURL() } });
    const cap = this.modOn('capture');
    // 1.7.3 : PDF : le lire comme une BD
    if (/^dryae:\/\/pdf\/web\//.test(wc.getURL())) T.push({ label: 'Lire comme une BD', click: () => this.pdfAsComic(wc.getURL(), wc.hostWebContents || wc) }, { type: 'separator' });
    // 0) correcteur d'orthographe : propositions pour le mot souligné
    if (p.isEditable && p.misspelledWord) {
      (p.dictionarySuggestions || []).slice(0, 6).forEach(w => T.push({ label: w, click: () => wc.replaceMisspelling(w) }));
      if (!(p.dictionarySuggestions || []).length) T.push({ label: 'Aucune suggestion', enabled: false });
      T.push({ label: 'Ajouter au dictionnaire', click: () => { try { ses.addWordToSpellCheckerDictionary(p.misspelledWord); } catch {} } }, { type: 'separator' });
    }
    // collections : liste des collections + « Nouvelle collection »
    const colMenu = item => [...(this.store.cols || []).slice(0, 12).map(c => ({ label: c.name, click: () => this.colAdd(c.id, item) })), ...((this.store.cols || []).length ? [{ type: 'separator' }] : []), { label: 'Nouvelle collection', click: () => this.colAdd(null, item) }];
    const pageItem = { type: 'page', url: wc.getURL(), title: wc.getTitle() };
    // 1) le lien : ouvrir, onglet privé, copier
    const link = p.linkURL && !/^dryae:/.test(p.linkURL) ? p.linkURL : '';
    if (link) {
      T.push({ label: 'Ouvrir dans un nouvel onglet', click: () => this.wc?.send('open-url', { url: link, background: true }) });
      T.push({ label: 'Ouvrir dans un onglet privé', click: () => this.wc?.send('open-url', { url: link, incognito: true }) });
      T.push({ label: 'Copier le lien', click: () => clipboard.writeText(link) });
      if (this.modOn('translate') && (p.linkText || '').trim() && !internal) T.push({ label: 'Traduire le texte du lien', click: () => cmd('translate-text', { text: p.linkText.trim(), x: p.x, y: p.y }) });
      T.push({ type: 'separator' });
    }
    // 2) les téléchargements : lien puis image / vidéo / son
    const media = p.srcURL && /^(https?|blob|data):/.test(p.srcURL) && ['image', 'video', 'audio'].includes(p.mediaType);
    const before = T.length;
    if (link) {
      if (cap) {
        if (/^magnet:/i.test(link)) T.push({ label: 'Télécharger le torrent avec DrYAE', click: () => this.onTorrent(link, {}) });
        else T.push({ label: 'Télécharger le lien avec DrYAE', click: () => dl(link) });
      } else if (/^https?:/i.test(link)) T.push({ label: 'Enregistrer le lien sous…', click: () => wc.downloadURL(link) });
    }
    if (media) {
      const lab = { image: "l'image", video: 'la vidéo', audio: "l'audio" }[p.mediaType];
      if (/^https?:/.test(p.srcURL)) {
        if (cap) T.push({ label: `Télécharger ${lab} avec DrYAE`, click: () => dl(p.srcURL) });
        else T.push({ label: `Enregistrer ${lab} sous…`, click: () => wc.downloadURL(p.srcURL) });
        T.push({ label: `Copier l'adresse de ${lab}`, click: () => clipboard.writeText(p.srcURL) });
      }
      if (p.mediaType === 'image' && this.modOn('scan')) T.push({ label: "Traduire le texte de l'image", click: () => cmd('scan-one', { src: p.srcURL, x: p.x, y: p.y }) });
      // lecture du texte de l'image, sans traduction, copié dans le presse-papiers (lu sur ce PC)
      if (p.mediaType === 'image') T.push({ label: "Copier le texte de l'image", click: () => this.copyImageText(wc, p) });
      if (p.mediaType === 'video' && this.modOn('pip')) T.push({ label: 'Image dans l\'image', click: () => this.pipToggle(wc) });
      if (p.mediaType === 'video' || p.mediaType === 'audio') T.push({ label: 'Vitesse de lecture', submenu: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map(r => ({ label: '× ' + r, click: () => this.setSpeed(wc, r) })) });
      if (p.mediaType === 'image' && /^(https?|data):/.test(p.srcURL) && !internal) T.push({ label: 'Ajouter l\'image à une collection', submenu: colMenu({ type: 'image', src: p.srcURL, url: wc.getURL(), title: wc.getTitle() }) });
    }
    if (T.length > before) T.push({ type: 'separator' });
    if (p.selectionText) {
      T.push({ label: 'Copier', role: 'copy' });
      const s = p.selectionText.trim();
      if (this.modOn('translate') && !internal) T.push({ label: `Traduire « ${s.slice(0, 24)}${s.length > 24 ? '…' : ''} »`, click: () => cmd('translate-selection') });
      if (/^(https?:\/\/|magnet:)\S+$/i.test(s)) { if (cap) T.push({ label: 'Télécharger ce lien avec DrYAE', click: () => (s.startsWith('magnet:') ? this.onTorrent(s, {}) : dl(s)) }); }
      else T.push({ label: `Rechercher « ${s.slice(0, 30)}${s.length > 30 ? '…' : ''} »`, click: () => this.wc?.send('open-url', { url: this.searchUrl(s) }) });
      if (!internal && !p.isEditable && /^https?:/.test(wc.getURL())) {
        const HL = [['yellow', 'Jaune'], ['green', 'Vert'], ['blue', 'Bleu'], ['pink', 'Rose']];
        // 1.7.5 : envoyé directement au cadre où se trouve la sélection (texte affiché dans un cadre de la page)
        const hl = x => { let f = null; try { f = p.frame && !p.frame.detached ? p.frame : null; } catch {} if (f && f !== wc.mainFrame) f.send('dryae-cmd', { cmd: 'hl', ...x }); else cmd('hl', x); };
        T.push({ label: 'Surligner', submenu: HL.map(([c, l]) => ({ label: l, click: () => hl({ color: c }) })) });
        T.push({ label: 'Surligner et ajouter une note…', click: () => hl({ color: 'yellow', note: true }) });
        T.push({ label: 'Ajouter à une collection', submenu: colMenu({ type: 'text', text: p.selectionText, url: wc.getURL(), title: wc.getTitle() }) });
      }
    }
    if (p.isEditable) T.push({ label: 'Couper', role: 'cut' }, { label: 'Copier', role: 'copy' }, { label: 'Coller', role: 'paste' }, { type: 'separator' });
    T.push({ label: 'Précédent', enabled: wc.canGoBack(), click: () => wc.goBack() }, { label: 'Actualiser', click: () => wc.reload() });
    if (!internal) {
      if (this.modOn('translate') && !p.selectionText) T.push({ label: 'Traduire la page', click: () => cmd('translate-page') });
      if (!p.selectionText && /^https?:/.test(wc.getURL())) { T.push({ label: 'Ajouter la page à une collection', submenu: colMenu(pageItem) }); T.push({ label: 'Citer cette page…', click: () => this.wc?.send('ui-cmd', { wcId: wc.id, cmd: 'cite' }) }); }
      if (cap) T.push({ label: 'Extraire les liens de la page', click: () => this.wc?.send('grab-links', { wcId: wc.id }) });
      T.push({ label: 'Masquer cet élément…', click: () => cmd('picker', { x: p.x, y: p.y }) });
    }
    T.push({ label: 'Inspecter', click: () => wc.inspectElement(p.x, p.y) });
    try { const extItems = this.ext && !internal ? this.ext.getContextMenuItems(wc, p) : []; if (extItems.length) { T.push({ type: 'separator' }); extItems.forEach(i => T.push(i)); } } catch {}
    Menu.buildFromTemplate((global.DRYAE_TRMENU || (x => x))(T)).popup({ window: hw });
  }
  searchUrl(q) { return (SEARCH[this.B().search] || SEARCH.google).replace('%s', encodeURIComponent(q)); }
  // image dans l'image : demande faite avec un « geste » de l'utilisateur (raccourci, menu)
  // 1.7.3 : séries suivies : chaque page est ouverte en arrière-plan (fenêtre cachée, mêmes cookies que le navigateur),
  // au plus une toutes les 20 secondes, toutes les 6 heures ; un site qui demande une vérification « humain » est passé
  async checkFollows(now) {
    const L = require('./library'); const list = L.followsList(); if (!list.length || this._fchk) return L.view();
    this._fchk = true;
    try {
      for (const f of list) {
        if (!now && Date.now() - (f.checked || 0) < 6 * 3600e3) continue;
        const w = new BrowserWindow({ show: false, width: 1200, height: 900, webPreferences: { partition: PART, sandbox: true, contextIsolation: true, javascript: true, images: false, backgroundThrottling: false } });
        try { w.webContents.setUserAgent(this.ua()); w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
          await Promise.race([w.loadURL(f.url), new Promise(ok => setTimeout(ok, 25000))]).catch(() => {});
          await new Promise(ok => setTimeout(ok, 4000));
          const r = await Promise.race([w.webContents.executeJavaScript(L.CHAP_JS), new Promise(ok => setTimeout(() => ok(null), 8000))]).catch(() => null);
          const before = (f.news || []).length, g = L.seenOn(f.url, r || { list: [] });
          if (g && (g.news || []).length > before && !now) { const T = global.DRYAE_T || (x => x); this.main.notify?.(T('Nouveaux chapitres'), (g.title || g.url) + ' : +' + ((g.news || []).length - before)); }
        } finally { try { w.destroy(); } catch {} }
        if (!now) await new Promise(ok => setTimeout(ok, 20000));
      }
    } finally { this._fchk = false; }
    return L.view();
  }
  pipToggle(wc) {
    if (!wc || wc.isDestroyed()) return;
    const js = `(async () => { try {
      if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return 'off'; }
      const vs = [...document.querySelectorAll('video')].filter(v => v.readyState > 0);
      const v = vs.sort((a, b) => (b.getBoundingClientRect().width * b.getBoundingClientRect().height) - (a.getBoundingClientRect().width * a.getBoundingClientRect().height))[0];
      if (!v) return 'none';
      if (v.disablePictureInPicture) v.disablePictureInPicture = false;
      await v.requestPictureInPicture(); return 'on';
    } catch (e) { return 'err:' + e.message; } })()`;
    const run = f => (f.executeJavaScriptInIsolatedWorld ? f.executeJavaScriptInIsolatedWorld(999, [{ code: js }], true) : f.executeJavaScript(js, true));
    // la vidéo peut être dans un cadre (lecteur intégré) : on essaie la page puis chaque cadre
    return (async () => {
      let r = await run(wc).catch(() => 'err');
      if (r === 'none') for (const f of wc.mainFrame.framesInSubtree) { if (f === wc.mainFrame) continue; try { r = await f.executeJavaScript(js, true); if (r !== 'none') break; } catch {} }
      if (r === 'none') this.wc?.send('toast', "Aucune vidéo sur cette page");
      return r;
    })();
  }

  // authentification HTTP (Basic/Digest) dans le navigateur
  async handleLogin(wc, details, authInfo, cb) {
    const saved = this.getPassword(authInfo.host);
    if (saved) return cb(saved.user, saved.pass);
    if (!this.wc) return cb();
    const id = Math.random().toString(36).slice(2);
    this.pendingLogins.set(id, cb);
    this.wc.send('login', { id, host: authInfo.host, realm: authInfo.realm });
  }

  // ---------- favoris (arbre : barre de favoris + autres favoris) ----------
  bmInit() {
    if (!this.store.bm) {
      this.store.bm = {
        bar: { id: 'bar', type: 'folder', title: 'Barre de favoris', children: (this.store.bookmarks || []).map(b => ({ id: uid(), type: 'url', title: b.title || b.url, url: b.url, t: b.t || Date.now() })) },
        other: { id: 'other', type: 'folder', title: 'Autres favoris', children: [] },
      };
    }
    this.bmSyncFlat();
  }
  bmRoots() { return [this.store.bm.bar, this.store.bm.other]; }
  bmWalk(fn, nodes = this.bmRoots(), parent = null) { for (let i = 0; i < nodes.length; i++) { const n = nodes[i]; if (fn(n, parent, i) === false) return false; if (n.children && this.bmWalk(fn, n.children, n) === false) return false; } }
  bmFind(id) { let r = null; this.bmWalk((n, parent, index) => { if (n.id === id) { r = { node: n, parent, index }; return false; } }); return r; }
  bmFlat() { const out = []; this.bmWalk(n => { if (n.type === 'url') out.push(n); }); return out; }
  bmSyncFlat() { this.store.bookmarks = this.bmFlat().map(b => ({ url: b.url, title: b.title, t: b.t, fav: b.fav })); }
  bmChanged() { this.bmSyncFlat(); this.saveStore(); this.wc?.send('bm', { tree: this.store.bm, flat: this.store.bookmarks }); pages.broadcast('bm', this.store.bm); }
  bmAdd({ parentId = 'bar', index = -1, type = 'url', title = '', url = '', fav = '' }) {
    const p = this.bmFind(parentId)?.node || this.store.bm.bar;
    if (p.type !== 'folder') throw new Error('Dossier introuvable');
    const n = type === 'folder' ? { id: uid(), type, title: title || 'Nouveau dossier', children: [], t: Date.now() } : { id: uid(), type: 'url', title: title || url, url, fav, t: Date.now() };
    if (index < 0 || index > p.children.length) p.children.push(n); else p.children.splice(index, 0, n);
    this.bmChanged(); return n;
  }
  bmRemove(ids) {
    const removed = [];
    for (const id of [].concat(ids)) { if (id === 'bar' || id === 'other') continue; const f = this.bmFind(id); if (!f || !f.parent) continue; f.parent.children.splice(f.index, 1); removed.push({ node: f.node, parentId: f.parent.id, index: f.index }); }
    this.bmChanged(); return removed;
  }
  bmRestore(list) { for (const r of [].concat(list).reverse()) { const p = this.bmFind(r.parentId)?.node || this.store.bm.bar; p.children.splice(Math.min(r.index, p.children.length), 0, r.node); } this.bmChanged(); }
  bmMove(ids, parentId, index) {
    const p = this.bmFind(parentId)?.node; if (!p || p.type !== 'folder') return;
    const nodes = [];
    for (const id of [].concat(ids)) {
      const f = this.bmFind(id); if (!f || !f.parent) continue;
      let bad = false; // pas de dossier dans lui-même
      if (f.node.type === 'folder') this.bmWalk(m => { if (m.id === p.id) bad = true; }, [f.node]);
      if (bad) continue;
      if (f.parent === p && f.index < index) index--;
      f.parent.children.splice(f.index, 1); nodes.push(f.node);
    }
    if (index < 0 || index > p.children.length) index = p.children.length;
    p.children.splice(index, 0, ...nodes);
    this.bmChanged();
  }
  bmUpdate(id, patch) { const f = this.bmFind(id); if (!f) return; if (patch.title !== undefined) f.node.title = String(patch.title).slice(0, 500); if (patch.url !== undefined && f.node.type === 'url') f.node.url = String(patch.url); if (patch.fav) f.node.fav = patch.fav; this.bmChanged(); return f.node; }
  bmToggle({ url, title, fav }) {
    const ex = this.bmFlat().filter(b => b.url === url);
    if (ex.length) { this.bmRemove(ex.map(b => b.id)); return null; }
    return this.bmAdd({ parentId: 'bar', title, url, fav });
  }
  bmExportHtml() {
    const e = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const walk = (nodes, ind) => nodes.map(n => n.type === 'folder'
      ? `${ind}<DT><H3 ADD_DATE="${Math.round((n.t || Date.now()) / 1000)}"${n.id === 'bar' ? ' PERSONAL_TOOLBAR_FOLDER="true"' : ''}>${e(n.title)}</H3>\n${ind}<DL><p>\n${walk(n.children, ind + '    ')}${ind}</DL><p>\n`
      : `${ind}<DT><A HREF="${e(n.url)}" ADD_DATE="${Math.round((n.t || Date.now()) / 1000)}">${e(n.title)}</A>\n`).join('');
    return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${walk(this.bmRoots(), '    ')}</DL><p>\n`;
  }
  // fichier de favoris au format HTML (exporté par tous les navigateurs)
  bmImportHtml(html) {
    const root = { children: [] }; const stack = [root]; let pendingFolder = null, n = 0;
    const un = s => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    const re = /<DT><H3([^>]*)>([\s\S]*?)<\/H3>|<DT><A([^>]*)>([\s\S]*?)<\/A>|<DL>|<\/DL>/gi; let m;
    while ((m = re.exec(html))) {
      const top = stack[stack.length - 1];
      if (m[2] !== undefined) { pendingFolder = { id: uid(), type: 'folder', title: un(m[2]).trim() || 'Dossier', children: [], t: Date.now(), bar: /PERSONAL_TOOLBAR_FOLDER/i.test(m[1]) }; top.children.push(pendingFolder); }
      else if (m[4] !== undefined) { const href = (/HREF="([^"]*)"/i.exec(m[3]) || [])[1]; if (href && /^(https?|file|ftp):/i.test(un(href))) { top.children.push({ id: uid(), type: 'url', url: un(href), title: un(m[4]).trim() || un(href), t: Date.now() }); n++; } }
      else if (/^<DL>/i.test(m[0])) { if (pendingFolder) { stack.push(pendingFolder); pendingFolder = null; } else if (stack.length > 1 || root.children.length) stack.push(stack[stack.length - 1]); }
      else if (stack.length > 1) stack.pop();
    }
    if (!n) throw new Error('Aucun favori trouvé dans ce fichier.');
    const folder = { id: uid(), type: 'folder', title: 'Importés', children: [], t: Date.now() };
    for (const c of root.children) { if (c.bar) { delete c.bar; c.title = c.title + ' (importés)'; } folder.children.push(c); }
    this.store.bm.other.children.push(folder);
    this.bmChanged();
    return n;
  }

  // ---------- historique ----------
  async copyImageText(wc, p) {
    const T = global.DRYAE_T || (s => s);
    const say = m => { try { wc.send('dryae-cmd', { cmd: 'hint', text: T(m) }); } catch {} this.main.notify?.('DrYAE', m); };
    try {
      let buf = null;
      if (/^https?:/.test(p.srcURL)) { const r = await wc.session.fetch(p.srcURL, { headers: { Referer: refFor(p.srcURL, wc.getURL()) } }); if (r.ok) buf = Buffer.from(await r.arrayBuffer()); }
      const { nativeImage } = require('electron');
      let img = buf ? nativeImage.createFromBuffer(buf) : null;
      if (buf && (!img || img.isEmpty())) img = await this.decodeImage(buf).catch(() => null);
      if (!img || img.isEmpty()) return say("Image illisible");
      let sz = img.getSize(); img = upscale(img); sz = img.getSize();
      const bm = img.toBitmap(); for (let i = 0; i < bm.length; i += 4) { const t = bm[i]; bm[i] = bm[i + 2]; bm[i + 2] = t; }
      const gs = await require('./paddle-ocr').readBubbles({ width: sz.width, height: sz.height, data: bm });
      const text = readingOrder(gs).map(g => g.text).join('\n');
      if (!text.trim()) return say("Aucun texte trouvé dans l'image");
      clipboard.writeText(text);
      say('Texte de l\'image copié');
    } catch (e) { say('Lecture impossible : ' + e.message); }
  }
  // import depuis un autre navigateur : favoris rangés dans « Autres favoris → Importés de … », historique ajouté
  async importFrom(key, o = {}) {
    const IM = require('./importer');
    const src = IM.detect().find(s => s.key === key); if (!src) throw new Error('Navigateur introuvable');
    const r = await IM.read(src, o);
    let nb = 0, nh = 0;
    if (r.bookmarks && r.bookmarks.children.length) {
      const have = new Set(this.bmFlat().map(b => b.url));
      const add = (n, pid) => { if (n.type === 'url') { if (!have.has(n.url)) { this.bmAdd({ parentId: pid, url: n.url, title: n.title }); have.add(n.url); nb++; } } else { const f = this.bmAdd({ parentId: pid, type: 'folder', title: n.title }); n.children.forEach(c => add(c, f.id)); } };
      const top = this.bmAdd({ parentId: 'other', type: 'folder', title: 'Importés de ' + src.name });
      r.bookmarks.children.forEach(c => add(c, top.id));
      if (!nb) this.bmRemove([top.id]);
    }
    if (r.history.length) {
      const seen = new Set(this.store.history.map(h => h.url));
      const extra = r.history.filter(h => !seen.has(h.url));
      this.store.history = [...this.store.history, ...extra].sort((a, b) => b.t - a.t).slice(0, 10000); nh = extra.length;
      this.histChanged();
    }
    this.store.importAsked = true; this.saveStore(); this.bmChanged();
    return { bookmarks: nb, history: nh, name: src.name };
  }
  // mémoire (Mo) et processeur (%) de chaque onglet
  metrics() {
    const byPid = new Map(app.getAppMetrics().map(m => [m.pid, m]));
    const out = {};
    for (const wc of webContents.getAllWebContents()) {
      try {
        if (wc.isDestroyed()) continue;
        const m = byPid.get(wc.getOSProcessId()); if (!m) continue;
        out[wc.id] = { mem: Math.round(m.memory?.workingSetSize || 0), cpu: Math.round((m.cpu?.percentCPUUsage || 0) * 10) / 10, type: wc.getType(), url: wc.getURL(), title: wc.getTitle() };
      } catch {}
    }
    return out;
  }
  // ---------- autorisations par site ----------
  permOf(host, kind) { const p = (this.store.perms || {})[host] || {}; return p[kind] || (kind === 'notifications' ? 'block' : 'ask'); }
  setPerm(host, kind, v) {
    if (!host || !PERM_KINDS.includes(kind)) return;
    const P = this.store.perms || (this.store.perms = {}); const p = P[host] || (P[host] = {});
    if (!v || v === 'default') delete p[kind]; else p[kind] = v;
    if (!Object.keys(p).length) delete P[host];
    this.saveStore();
  }
  // question posée dans la barre du navigateur (« Autoriser » / « Bloquer », se souvenir pour ce site)
  askPermission(wc, host, kinds) {
    return new Promise(res => {
      const id = Math.random().toString(36).slice(2);
      this.permWaiters = this.permWaiters || new Map();
      const t = setTimeout(() => { this.permWaiters.delete(id); res(false); }, 120000);
      this.permWaiters.set(id, (allow, remember) => { clearTimeout(t); this.permWaiters.delete(id); if (remember) kinds.forEach(k => this.setPerm(host, k, allow ? 'allow' : 'block')); res(!!allow); });
      if (!this.wc) return this.permWaiters.get(id)(false);
      this.wc.send('perm-ask', { id, wcId: wc.id, host, kinds });
    });
  }
  // mémoire des images traduites (300 dernières), gardée sur le disque
  // noms propres à une série (personnages, lieux), appris en lisant, par site : un nom mal lu plus loin est corrigé
  scanNames() {
    if (this._sn) return this._sn;
    const file = path.join(this.userDir, 'scan-names.json'); let o = {};
    try { o = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch {}
    // 1.7.2 : noms appris par erreur (mots anglais courants : WHAT, THERE, YOUR, DIDN…) retirés : ils n'étaient plus traduits
    try { const SF = require('./scan-fix'); let n = 0; for (const h of Object.keys(o)) for (const k of Object.keys(o[h] || {})) if (SF.badName(k) || SCAN_COMMON.test(k)) { delete o[h][k]; n++; } if (n) setTimeout(() => fsp.writeFile(file, JSON.stringify(o)).catch(() => {}), 500); } catch {}
    const save = () => { clearTimeout(this._snT); this._snT = setTimeout(() => fsp.writeFile(file, JSON.stringify(o)).catch(() => {}), 2000); };
    this._sn = { get: h => o[h] || (o[h] = {}), save };
    return this._sn;
  }
  scanCache() {
    if (this._sc) return this._sc;
    const file = path.join(this.userDir, 'scan-cache.json'); let m = new Map();
    try { m = new Map(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch {}
    const save = () => { clearTimeout(this._scT); this._scT = setTimeout(() => fsp.writeFile(file, JSON.stringify([...m])).catch(() => {}), 2000); };
    this._sc = { get: k => m.get(k), set: (k, v) => { m.delete(k); m.set(k, v); while (m.size > 300) m.delete(m.keys().next().value); save(); }, clear: () => { m.clear(); save(); } };
    return this._sc;
  }
  histDays(q, mode) {
    const f = String(q || '').trim().toLowerCase(), F = this.store.favs || {};
    // recherche aussi dans le texte des pages visitées (gardé sur ce PC) : l'extrait trouvé est affiché sous le titre
    const inText = f ? (this.htSearch?.(q) || new Map()) : new Map();
    return this.store.history.filter(h => !f || (h.title + ' ' + h.url).toLowerCase().includes(f) || inText.has(h.url.split('#')[0])).map(h => { const x = F[hostOf(h.url)], sn = inText.get(h.url.split('#')[0]); const o = x ? { ...h, fav: x } : h; return sn && !(h.title + ' ' + h.url).toLowerCase().includes(f) ? { ...o, snippet: sn } : o; });
  }
  // icônes des sites : récupérées par DrYAE avec la session du navigateur puis gardées en image intégrée (data:),
  // car beaucoup de sites interdisent qu'on affiche leur icône depuis une autre page (onglets, historique vides)
  async favFor(cands, pageUrl, incognito) {
    const host = hostOf(pageUrl); if (!host || !/^https?:/.test(pageUrl)) return '';
    const F = this.store.favs || (this.store.favs = {});
    const list = [...new Set([...(cands || []).filter(u => /^(https?|data):/.test(u)), new URL(pageUrl).origin + '/favicon.ico'])];
    if (F[host] && !(cands || []).length) return F[host];
    const ses = session.fromPartition(incognito ? PART_PRIV : PART);
    for (const u of list) {
      if (u.startsWith('data:image/')) { if (u.length < 90000) return this.favKeep(host, u, incognito); continue; }
      try {
        const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 8000);
        const r = await ses.fetch(u, { signal: ac.signal, headers: { Referer: refFor(u, pageUrl) } }).finally(() => clearTimeout(t));
        const ct = (r.headers.get('content-type') || '').split(';')[0];
        if (!r.ok || !/^image\/|octet-stream|x-icon/.test(ct)) continue;
        const buf = Buffer.from(await r.arrayBuffer()); if (!buf.length || buf.length > 65536) continue;
        const type = /svg/.test(ct) || /<svg/i.test(buf.subarray(0, 300).toString()) ? 'image/svg+xml' : /^image\//.test(ct) ? ct : 'image/x-icon';
        return this.favKeep(host, `data:${type};base64,${buf.toString('base64')}`, incognito);
      } catch {}
    }
    return F[host] || '';
  }
  favKeep(host, data, incognito) {
    if (incognito) return data;
    const F = this.store.favs;
    if (F[host] === data) return data;
    delete F[host]; F[host] = data;
    const keys = Object.keys(F); if (keys.length > 800) keys.slice(0, keys.length - 800).forEach(k => delete F[k]);
    let ch = false; this.bmWalk(n => { if (n.type === 'url' && hostOf(n.url) === host && n.fav !== data) { n.fav = data; ch = true; } });
    if (ch) this.bmChanged(); else this.saveStore();
    clearTimeout(this._hf); this._hf = setTimeout(() => this.histChanged(), 1500);
    return data;
  }
  histDelete(keys) {
    const set = new Set([].concat(keys)); const removed = [];
    this.store.history = this.store.history.filter(h => { const k = h.t + '|' + h.url; if (set.has(k)) { removed.push(h); return false; } return true; });
    this.saveStore(); this.histChanged(); clearTimeout(this._hp); this._hp = setTimeout(() => this.htPrune?.(), 60000); return removed;
  }
  histRestore(list) { this.store.history = [...this.store.history, ...[].concat(list)].sort((a, b) => b.t - a.t); this.saveStore(); this.histChanged(); }
  histChanged() { pages.broadcast('history'); }

  // ---------- pages internes : fonctions appelées par dryae://… ----------
  setupPages() {
    const P = pages.on;
    // 1.7.5 (perso) : page verrouillée (mots de passe, historique) : Windows Hello ou code de secours
    P('unlock', async (page, pin) => { const k = page === 'history' ? 'history' : 'passwords'; return this.lock.unlock(k, pin, TT('DrYAE veut ouvrir une page verrouillée')); });
    P('lockInfo', () => { const L = this.lock.cfg(); return { pin: !!L.pin }; });
    P('lockSetPin', pin => { const LK = require('./lock'); if (pin === '') { this.settings.set({ browser: { lock: { ...(this.B().lock || {}), pin: '' } } }); return this.cfg(); } if (!LK.pinOk(pin)) throw new Error(TT('Le code doit avoir de 4 à 12 chiffres')); this.settings.set({ browser: { lock: { ...(this.B().lock || {}), pin: LK.hashPin(pin) } } }); return this.cfg(); });
    P('cfg', () => this.cfg());
    P('theme', () => this.theme());
    // 1.7.2 : thèmes (page « Extensions et thèmes », panneau « Personnaliser » de la page d'accueil)
    P('themes', () => this.themesInfo());
    P('themeMine', (base, accent) => { const ok = c => /^#[0-9a-f]{6}$/i.test(String(c || '')); if (!ok(base) || !ok(accent)) return false; const t = { ...(this.settings.get().theme || {}) }; t.mine = { base, accent }; t.custom = 'mine'; this.settings.set({ theme: t }); this._thl = null; this.sendTheme(); this.pushCfg(); return true; });
    P('themeSet', id => { const t = { ...(this.settings.get().theme || {}) }; t.custom = id && id !== 'default' ? String(id) : ''; this.settings.set({ theme: t }); this._thl = null; this.sendTheme(); this.pushCfg(); return true; });
    P('themeRemove', async id => { const x = this.themeList().find(a => a.id === id && a.kind === 'chrome'); if (!x) return false; if ((this.settings.get().theme || {}).custom === id) { const t = { ...(this.settings.get().theme || {}) }; t.custom = ''; this.settings.set({ theme: t }); } try { const ses = session.fromPartition(PART); const X = ses.extensions || ses; try { X.removeExtension(x.extId); } catch {} } catch {} await fsp.rm(path.join(this.extDir, x.extId), { recursive: true, force: true }).catch(() => {}); this._thl = null; this.sendTheme(); this.pushCfg(); return true; });
    P('a11y', () => this.main.a11y?.() || {});
    P('safeInfo', () => SAFE.info());
    P('report', () => this.main.report?.());
    P('importSources', () => { try { return require('./importer').detect().map(({ key, name, kind }) => ({ key, name, kind })); } catch { return []; } });
    P('importFrom', (key, o) => this.importFrom(key, o));
    // gestionnaire des tâches
    P('tasks', () => {
      const procs = app.getAppMetrics();
      const byPid = new Map(procs.map(m => [m.pid, m]));
      const rows = [], used = new Set();
      const ext = new Map(); try { for (const e of (session.fromPartition(PART).extensions || session.fromPartition(PART)).getAllExtensions()) ext.set(e.id, e.name); } catch {}
      for (const wc of webContents.getAllWebContents()) {
        try {
          if (wc.isDestroyed()) continue;
          const pid = wc.getOSProcessId(), m = byPid.get(pid); const u = wc.getURL(), t = wc.getType();
          let kind = 'Onglet', name = wc.getTitle() || u;
          if (t === 'backgroundPage' || /^chrome-extension:/.test(u)) { kind = 'Extension'; name = ext.get((/^chrome-extension:\/\/([a-p]{32})/.exec(u) || [])[1]) || name; }
          else if (t !== 'webview') { kind = 'DrYAE'; name = /browser\.html/.test(u) ? 'Barre du navigateur' : /index\.html/.test(u) ? 'Gestionnaire de téléchargements' : name; }
          if (m) used.add(pid);
          rows.push({ id: wc.id, kind, name, url: /^https?:/.test(u) ? u : '', mem: m ? Math.round(m.memory.workingSetSize) : 0, cpu: m ? Math.round(m.cpu.percentCPUUsage * 10) / 10 : 0, end: t === 'webview' && !/^dryae:/.test(u) });
        } catch {}
      }
      for (const m of procs) if (!used.has(m.pid)) rows.push({ id: 0, kind: 'Système', name: { Browser: 'DrYAE (principal)', GPU: 'Carte graphique', Utility: 'Service (' + (m.name || m.serviceName || '') + ')', Zygote: 'Démarrage' }[m.type] || m.type, url: '', mem: Math.round(m.memory.workingSetSize), cpu: Math.round(m.cpu.percentCPUUsage * 10) / 10, end: false });
      return rows.sort((a, b) => b.mem - a.mem);
    });
    P('taskEnd', id => { this.wc?.send('close-wc', id); return true; });
    // exporter / importer toutes ses données (un seul fichier, sans compte en ligne)
    P('exportAll', async (o = {}) => {
      const TX = require('./transfer');
      if (o.passwords) { if (!o.password || String(o.password).length < 6) throw new Error('Choisissez un mot de passe d\'au moins 6 caractères pour protéger le fichier'); await this.vault.confirm('pw', 'DrYAE veut exporter vos mots de passe'); }
      const d = new Date(), pad = n => String(n).padStart(2, '0');
      const r = await dialog.showSaveDialog(this.win, { title: 'Exporter mes données DrYAE', defaultPath: path.join(app.getPath('documents'), `DrYAE-donnees-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.dryae`), filters: [{ name: 'DrYAE', extensions: ['dryae'] }] });
      if (r.canceled || !r.filePath) return null;
      const data = TX.build({ settings: this.settings, browser: this, manager: this.main.manager, vault: this.vault, version: app.getVersion() }, o);
      await fsp.writeFile(r.filePath, JSON.stringify(o.passwords || o.password ? TX.seal(data, o.password) : data));
      return r.filePath;
    });
    P('importAll', async (password, o = {}) => {
      const TX = require('./transfer');
      let file = o.file;
      if (!file) { const r = await dialog.showOpenDialog(this.win, { title: 'Importer des données DrYAE', properties: ['openFile'], filters: [{ name: 'DrYAE', extensions: ['dryae', 'json'] }] }); if (r.canceled || !r.filePaths[0]) return null; file = r.filePaths[0]; }
      let d; try { d = TX.open(file, password); } catch (e) { if (e.code === 'needpw' || e.code === 'badpw') return { needPassword: true, file, bad: e.code === 'badpw' }; throw e; }
      const done = await TX.apply({ settings: this.settings, browser: this, manager: this.main.manager, vault: this.vault }, d, o);
      this.pushCfg();
      return { done };
    });
    // contrôle de sécurité en un clic
    P('safetyCheck', async () => {
      const upd = this.main.updateInfo?.() || {};
      const logins = this.vault.data.logins.map(l => ({ site: hostOf(l.origin) || l.origin, pw: this.vault.dec(l.password) || '' }));
      const byPw = new Map(); for (const l of logins) if (l.pw) byPw.set(l.pw, [...(byPw.get(l.pw) || []), l.site]);
      const weak = logins.filter(l => l.pw && M.weak(l.pw)).map(l => l.site);
      const reused = [...byPw.values()].filter(s => s.length > 1).flat();
      const RISKY = ['<all_urls>', 'http://*/*', 'https://*/*', '*://*/*', 'webRequest', 'webRequestBlocking', 'debugger', 'nativeMessaging', 'proxy', 'cookies', 'history', 'management', 'clipboardRead', 'downloads'];
      const ses = session.fromPartition(PART); const X = ses.extensions || ses;
      const exts = (X.getAllExtensions?.() || []).map(e => { const m = e.manifest || {}; const perms = [...(m.permissions || []), ...(m.host_permissions || []), ...(m.optional_permissions || [])].map(String); const r = perms.filter(p => RISKY.includes(p)); return { id: e.id, name: m.name && !/^__MSG_/.test(m.name) ? m.name : e.name, risky: r, store: !!m.update_url && /google\.com/.test(m.update_url) }; });
      return {
        version: { current: app.getVersion(), status: upd.status || '', latest: upd.version || '' },
        passwords: { total: logins.length, weak: [...new Set(weak)].slice(0, 30), reused: [...new Set(reused)].slice(0, 30), breached: this.vault.data.check ? (this.vault.data.check.compromised || []).length : null, checked: this.vault.data.check?.t || 0 },
        extensions: exts,
        safe: { on: this.B().safeBrowsing !== false, ...SAFE.info() },
        adblock: { on: this.modOn('adblock'), updated: this.B().adblockUpdated || 0 },
      };
    });
    P('safeUpdate', () => SAFE.update(true));
    // « Continuer quand même » : le site est autorisé jusqu'à la fermeture de DrYAE
    // 1.7.5 : « Continuer en http » depuis la page d'avertissement du mode HTTPS uniquement (jusqu'à la fermeture de DrYAE)
    P('adAllowDel', (h, u) => { const m = { ...(this.B().adAllow || {}) }; m[h] = (m[h] || []).filter(x => x !== u); if (!m[h].length) delete m[h]; this.settings.data.browser.adAllow = m; this.settings.set({}); return this.cfg(); });
    P('siteRuleDel', (k, h) => { if (!['siteJs', 'siteImg', 'siteSniff'].includes(k)) return this.cfg(); const m = { ...(this.B()[k] || {}) }; delete m[h]; this.settings.data.browser[k] = m; this.settings.set({}); this.pushCfg?.(); return this.cfg(); });
    P('httpsAllow', url => { let h = ''; try { h = new URL(url).hostname; } catch {} if (h && /^http:/.test(url)) this.httpsFailed.add(h); return true; });
    P('httpsAlways', url => { const h = hostOf(url); if (!h || !/^http:/.test(url)) return false; const s = new Set(this.B().httpsExcept || []); s.add(h); this.settings.set({ browser: { httpsExcept: [...s] } }); return true; });
    P('safeAllow', url => { const h = hostOf(url); if (h && /^https?:/.test(url)) { this.safeAllow.add(h); LOGW('sites dangereux', 'autorisé par l\'utilisateur : ' + h); } return true; });
    P('open', (url, o = {}) => {
      if (typeof url !== 'string' || !/^(https?|dryae|chrome-extension):/i.test(url)) return;
      const me = pages.sender;
      if (o.current && me) this.wc?.send('nav-tab', { wcId: me.id, url });
      else this.wc?.send('open-url', { url, background: !!o.background, incognito: !!o.incognito });
    });
    P('openPage', (name, hash) => this.openPage(name, hash));
    P('openManager', () => { const x = this.extraOf(this._activeUi); if (x) return this.extraShow(x, false); this.main.showMain(); });
    P('setBrowser', patch => { this.settings.set({ browser: patch }); if (patch && 'adblock' in patch) { this.settings.set({ browser: { modules: { adblock: { enabled: !!patch.adblock } } } }); } return this.cfg(); });
    P('showShortcuts', () => this.wc?.send('show-shortcuts'));
    P('setRoot', patch => { const ok = ['restoreSession', 'theme', 'lang', 'a11y', 'autoUpdateCheck', 'torrent', 'security', 'recorder', 'power', 'autoClean']; const p = {}; for (const k of ok) if (k in (patch || {})) p[k] = patch[k]; this.settings.set(p); if (p.lang) this.main.setLang?.(p.lang); return this.cfg(); });
    P('resetBrowser', () => { const def = this.settings.def.browser; const keep = { modules: this.B().modules, filterLists: this.B().filterLists, customFilters: this.B().customFilters }; this.settings.set({ browser: { ...JSON.parse(JSON.stringify(def)), ...keep } }); return this.cfg(); });
    P('about', () => ({ version: app.getVersion(), chrome: process.versions.chrome, electron: process.versions.electron, update: this.main.updateInfo?.() }));
    // 1.7.0 : nombre de téléchargements de DrYAE, compté par GitHub (rien sur l'utilisateur n'est envoyé) ; gardé un jour
    // 1.7.0 : « Traduction sur le PC » — modèles installés, téléchargement d'une paire, suppression
    const LM = () => require('./local-mt');
    this._lmProg = this._lmProg || {};
    // 1.7.2 : « Ouvrir une BD ou un manga » quitte le menu principal et vit dans Paramètres → Traducteur de scans
    P('openComic', kind => { const w = pages.sender; const from = (w && w.hostWebContents) || w; return (kind === 'dir' ? this.pickComicDir(from) : this.pickComic(from)).then(r => !!r); });
    P('localMt', async (o = {}) => {
      if (o.get && /^[a-z]{2,3}$/.test(o.get.src) && /^[a-z]{2,3}$/.test(o.get.trg)) {
        const r = await LM().route(o.get.src, o.get.trg).catch(() => null);
        if (!r) throw new Error('pas de modèle pour cette paire');
        const legs = r.kind === 'pivot' ? [[r.src, r.pivot], [r.pivot, r.trg]] : [[r.src, r.trg]];
        (async () => { for (const [a, b] of legs) await LM().ensurePair(a, b, (k, d, t) => { this._lmProg[k] = { d, t }; }).catch(e => { this._lmProg[a + '-' + b] = { err: e.message }; }); })();
        return { started: true, legs: legs.map(x => x.join('-')) };
      }
      if (o.remove) { LM().removeAll(); this._lmProg = {}; }
      return { installed: LM().installed(), size: LM().sizeOnDisk(), prog: this._lmProg };
    });
    P('downloads', async () => {
      const now = Date.now(); if (this._dlc && now - this._dlc.t < 864e5) return this._dlc.n;
      try {
        const r = await require('electron').net.fetch('https://api.github.com/repos/DrYAE-FPA/DrYAE/releases?per_page=100', { headers: { Accept: 'application/vnd.github+json' } });
        if (!r.ok) return this._dlc ? this._dlc.n : null;
        const list = await r.json(); let n = 0;
        for (const rel of list) for (const a of rel.assets || []) if (/\.(exe|zip)$/i.test(a.name) && !/code-source|blockmap/i.test(a.name)) n += a.download_count || 0;
        this._dlc = { t: now, n }; return n;
      } catch { return this._dlc ? this._dlc.n : null; }
    });
    // 1.7.0 : DrYAE navigateur par défaut (option activable / désactivable)
    const defInfo = async () => { const D = require('./defaultbrowser'); const c = this.B().defaultBrowser || {}; return { on: !!c.on, pdf: !!c.pdf, ask: c.ask !== false, supported: D.supported(), portable: D.portable(), isDefault: await D.isDefault().catch(() => false) }; };
    P('defaultInfo', defInfo);
    P('defaultSet', async patch => {
      const D = require('./defaultbrowser'); const c = { ...(this.B().defaultBrowser || {}) };
      if (patch && 'on' in patch) c.on = !!patch.on; if (patch && 'pdf' in patch) c.pdf = !!patch.pdf;
      this.settings.set({ browser: { defaultBrowser: c } });
      if (c.on) { await D.register(c.pdf); if (patch && patch.open) await D.openWindowsSettings(); } else await D.unregister();
      return defInfo();
    });
    // 1.7.5 : « DrYAE par défaut » proposé à l'ouverture du navigateur et en haut du menu ⋮
    const defMake = async () => {
      const D = require('./defaultbrowser'); const c = { ...(this.B().defaultBrowser || {}), on: true };
      this.settings.set({ browser: { defaultBrowser: c } });
      if (D.supported()) { await D.register(c.pdf); await D.openWindowsSettings(); }
      return defInfo();
    };
    P('defaultMake', defMake);
    ipcMain.handle('br:defaultInfo', defInfo);
    ipcMain.handle('br:defaultMake', defMake);
    ipcMain.handle('br:defaultAsk', (_e, on) => { this.settings.set({ browser: { defaultBrowser: { ...(this.B().defaultBrowser || {}), ask: !!on } } }); return !!on; });
    P('defaultOpen', () => require('./defaultbrowser').openWindowsSettings());
    // 1.7.1 : DrYAE application par défaut pour les torrents, et pour les images et les BD
    const filesInfo = async () => { const D = require('./defaultbrowser'); const c = this.B().defaultFiles || {}; return { torrent: !!c.torrent, images: !!c.images, supported: D.supported(), portable: D.portable(), torDefault: await D.isTorrentDefault().catch(() => false) }; };
    P('filesInfo', filesInfo);
    P('filesSet', async patch => {
      const D = require('./defaultbrowser'); const c = { ...(this.B().defaultFiles || {}) };
      for (const k of ['torrent', 'images']) if (patch && k in patch) c[k] = !!patch[k];
      this.settings.set({ browser: { defaultFiles: c } });
      await D.registerFiles(c); if (c.torrent && D.supported()) try { app.setAsDefaultProtocolClient('magnet'); } catch {}
      if (patch && patch.open && (c.torrent || c.images)) await D.openFilesSettings();
      return filesInfo();
    });
    P('filesOpen', () => require('./defaultbrowser').openFilesSettings());
    P('updateCheck', () => this.main.updateCheck?.());
    P('updateInstall', () => this.main.updateInstall?.());
    P('updateVersions', () => this.main.updateVersions?.());
    // 1.7.2 : centre des signalements (Paramètres → Signalements)
    const RP = () => this.main.reports;
    P('repView', () => { const R = RP(); if (!R) return null; const v = R.view(); v.focus = this._repFocus || ''; this._repFocus = ''; v.help = this.settings.get().browser?.bugHelp === true; return v; });
    P('repSeen', () => { RP()?.seenAll(); return true; });
    P('repUpdate', (id, p) => RP()?.update(id, p || {}) || null);
    P('repRemove', id => RP()?.remove(id));
    P('repClear', () => { RP()?.clear(); return true; });
    P('repNew', async o => { const x = await RP()?.add({ kind: 'bug', section: 'other', ...(o || {}), report: require('./log').report({ Langue: this.settings.get().lang }), sig: require('crypto').randomBytes(6).toString('hex') }); return x?.id; });
    P('repSend', (id, how) => RP()?.send(id, { how }));
    P('repSendQueued', () => RP()?.sendQueued());
    P('repCheck', () => RP()?.check(true));
    P('repDup', id => RP()?.dup(id));
    P('repComment', (id, n, t) => RP()?.comment(id, n, t));
    P('repShot', id => RP()?.shotData(id));
    P('repCopyShot', id => RP()?.copyShot(id));
    P('repReport', id => RP()?.reportOf(id));
    P('repHelp', on => { this.settings.set({ browser: { bugHelp: !!on } }); return !!on; });
    P('updateRollback', v => this.main.updateRollback?.(v));
    P('pickDir', async def => { const r = await dialog.showOpenDialog(this.win, { properties: ['openDirectory', 'createDirectory'], defaultPath: def || app.getPath('downloads') }); return r.canceled ? null : r.filePaths[0]; });
    P('languages', () => this.main.languages?.() || []);
    P('engines', () => Object.keys(SEARCH));
    // historique
    P('history', (q) => this.histDays(q));
    P('historyDelete', keys => this.histDelete(keys));
    P('historyRestore', list => this.histRestore(list));
    P('closedTabs', () => this.store.closed || []);
    P('reopenClosed', i => { const c = (this.store.closed || [])[i]; if (!c) return; this.store.closed.splice(i, 1); this.saveStore(); this.wc?.send('open-url', { url: c.url, incognito: false }); pages.broadcast('closed'); });
    P('clearInfo', async from => {
      const ses = session.fromPartition(PART);
      const hist = this.store.history.filter(h => h.t >= from).length;
      let sites = 0; try { sites = new Set((await ses.cookies.get({})).map(c => c.domain.replace(/^\./, ''))).size; } catch {}
      let cache = 0; try { cache = await ses.getCacheSize(); } catch {}
      return { hist, sites, cache, finished: this.main.manager.list.filter(d => d.status === 'done').length, passwords: this.vault.data.logins.length, nd: this.nd.length };
    });
    P('clearData', async (from, what) => {
      const ses = session.fromPartition(PART);
      if (what.history) { this.store.history = this.store.history.filter(h => h.t < from); if (!from) this.store.typed = []; else this.store.typed = this.store.typed.filter(x => x.t < from); this.store.closed = []; this.saveStore(); this.histChanged(); if (!from) this.htClear?.(); else this.htPrune?.(); }
      if (what.cookies) { await ses.clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb', 'websql', 'filesystem', 'serviceworkers', 'cachestorage'] }).catch(() => {}); }
      if (what.cache) { await ses.clearCache().catch(() => {}); await ses.clearStorageData({ storages: ['shadercache', 'cachestorage'] }).catch(() => {}); }
      if (what.downloads) { this.nd = this.nd.filter(d => d.state === 'progressing'); this.sendNd(); this.main.manager.clearFinished(); }
      if (what.autofill) { this.vault.clearAutofill(); }
      if (what.passwords) { this.vault.clearAll(); }
      if (what.perms) { this.store.perms = {}; this.store.hides = {}; this.saveStore(); }
      return true;
    });
    // favoris
    P('bookmarks', () => this.store.bm);
    P('bmAdd', o => this.bmAdd(o));
    P('bmRemove', ids => this.bmRemove(ids));
    P('bmRestore', list => this.bmRestore(list));
    P('bmMove', (ids, parentId, index) => this.bmMove(ids, parentId, index));
    P('bmUpdate', (id, patch) => this.bmUpdate(id, patch));
    P('bmExport', async () => {
      const r = await dialog.showSaveDialog(this.win, { defaultPath: 'DrYAE-favoris.html', filters: [{ name: 'HTML', extensions: ['html', 'htm'] }] });
      if (r.canceled || !r.filePath) return null;
      await fsp.writeFile(r.filePath, this.bmExportHtml()); return r.filePath;
    });
    P('bmImport', async () => {
      const r = await dialog.showOpenDialog(this.win, { properties: ['openFile'], filters: [{ name: 'HTML', extensions: ['html', 'htm'] }] });
      if (r.canceled || !r.filePaths[0]) return null;
      return this.bmImportHtml(await fsp.readFile(r.filePaths[0], 'utf8'));
    });
    // extensions
    P('extList', () => this.extList());
    P('modules', () => M.MODULES.map(m => ({ ...m, ...M.MOD_DEFAULT, ...(this.B().modules || {})[m.id], on: this.modOn(m.id) })));
    P('setModule', (id, patch) => { if (!M.MODULES.some(m => m.id === id)) return; this.settings.set({ browser: { modules: { [id]: patch } } }); if (id === 'adblock' && 'enabled' in patch) this.settings.set({ browser: { adblock: !!patch.enabled } }); if (id === 'adblock' && patch.installed === false) this.settings.set({ browser: { adblock: false } }); if (id === 'adblock' && patch.installed === true) this.settings.set({ browser: { adblock: true, modules: { adblock: { enabled: true } } } }); return true; });
    P('extEnable', (id, on) => this.extSetEnabled(id, on));
    P('extRemove', id => this.extRemove(id));
    P('extInstall', v => this.extInstall(v));
    P('extLoadDir', () => this.extLoadDir());
    P('extUpdate', async () => { try { const { updateExtensions } = require('electron-chrome-web-store'); if (updateExtensions) await updateExtensions(session.fromPartition(PART)); } catch (e) { throw new Error(e.message); } return this.extList(); });
    P('openExtOptions', url => { if (/^chrome-extension:\/\//.test(url)) this.wc?.send('open-url', { url }); });
    // bloqueur
    P('adStats', () => ({ total: this.blockedTotal, updated: this.B().adblockUpdated || 0, hides: this.store.hides || {}, lists: Object.keys(AD_LISTS) }));
    P('adUpdate', () => this.updateBlocker(true));
    P('hideRemove', (host, sel) => { const h = this.store.hides || {}; if (h[host]) { h[host] = sel === undefined ? [] : h[host].filter(s => s !== sel); if (!h[host].length) delete h[host]; } this.saveStore(); return h; });
    // téléchargements du navigateur
    P('ocrLangs', () => ({ langs: M.OCR_LANGS, have: M.ocrDownloaded() }));
    P('providers', () => M.PROVIDERS);
    P('shortcutPasswords', () => this.main.passwordShortcut?.());
  }
  async extRemove(id) {
    const ses = session.fromPartition(PART);
    const dis = (this.store.extDisabled || []).find(d => d.id === id);
    if (dis) { this.store.extDisabled = this.store.extDisabled.filter(d => d.id !== id); this.saveStore(); if (dis.path && dis.path.startsWith(this.extDir)) await fsp.rm(dis.path, { recursive: true, force: true }).catch(() => {}); return this.extList(); }
    try { const { uninstallExtension } = require('electron-chrome-web-store'); await uninstallExtension(id, { session: ses, extensionsPath: this.extDir }); }
    catch { const x = (ses.extensions || ses).getExtension(id); (ses.extensions || ses).removeExtension(id); if (x && x.path && x.path.startsWith(this.extDir)) await fsp.rm(x.path, { recursive: true, force: true }).catch(() => {}); }
    this.wc?.send('ext-changed');
    return this.extList();
  }
  async extInstall(v) {
    const tr = x => (global.DRYAE_T || (y => y))(x);
    const m = String(v || '').match(/(?:^|[/=])([a-p]{32})(?:[/?#&]|$)/i);
    if (!m) throw new Error(tr('Lien ou identifiant non reconnu (32 lettres de a à p).'));
    const { installExtension } = require('electron-chrome-web-store');
    try {
      const x = await installExtension(m[1].toLowerCase(), { session: session.fromPartition(PART), extensionsPath: this.extDir });
      try { this.wc?.send('ext-changed'); } catch {}
      return { id: x.id, name: x.name };
    } catch (e) { throw new Error(tr("Impossible d'installer l'extension : {0}").replace('{0}', e.message)); }
  }
  async extLoadDir() {
    const r = await dialog.showOpenDialog(this.win, { title: "Dossier de l'extension (contenant manifest.json)", properties: ['openDirectory'] });
    if (r.canceled) return null;
    const src = r.filePaths[0];
    if (!fs.existsSync(path.join(src, 'manifest.json'))) throw new Error('Ce dossier ne contient pas de manifest.json');
    const dst = path.join(this.extDir, 'local-' + path.basename(src).replace(/[^\w.-]/g, '_'));
    await fsp.rm(dst, { recursive: true, force: true }).catch(() => {});
    await fsp.cp(src, dst, { recursive: true });
    const ses = session.fromPartition(PART);
    await (ses.extensions || ses).loadExtension(dst, { allowFileAccess: true });
    this.wc?.send('ext-changed');
    return this.extList();
  }

  setupIpc() {
    // 1.7.5 : liste des pages déjà visitées dans un onglet (pour l'appui long sur Précédent / Suivant)
    ipcMain.handle('br:navEntries', (_e, wcId) => {
      try {
        const wc = webContents.fromId(wcId); if (!wc || wc.isDestroyed()) return null;
        const h = wc.navigationHistory;
        const entries = h.getAllEntries().map((en, i) => ({ i, url: en.url, title: en.title || en.url }));
        return { entries, active: h.getActiveIndex() };
      } catch { return null; }
    });
    ipcMain.handle('br:navGoTo', (_e, wcId, index) => {
      try {
        const wc = webContents.fromId(wcId); if (!wc || wc.isDestroyed()) return;
        const h = wc.navigationHistory;
        if (index >= 0 && index < h.length()) h.goToIndex(index);
      } catch {}
    });
    ipcMain.handle('br:store', () => this.store);
    ipcMain.handle('br:settings', () => this.cfg());
    ipcMain.handle('br:setSettings', (_e, patch) => { this.settings.set({ browser: patch }); if (patch && 'adblock' in patch) this.settings.set({ browser: { modules: { adblock: { enabled: !!patch.adblock, ...(patch.adblock ? { installed: true } : {}) } } } }); return this.cfg(); });
    ipcMain.handle('br:fav', (_e, cands, pageUrl, incognito) => this.favFor(cands, pageUrl, incognito));
    ipcMain.handle('br:history', (_e, { url, title, fav, favOnly }) => {
      if (!/^https?:/.test(url)) return;
      if (fav && fav.startsWith('data:')) fav = ''; // l'icône est gardée une seule fois par site (store.favs)
      const h = this.store.history;
      if (h[0]?.url === url) { h[0].title = title || h[0].title; if (fav) h[0].fav = fav; } else if (favOnly) return; else h.unshift({ url, title, t: Date.now(), ...(fav ? { fav } : {}) });
      if (h.length > 10000) h.length = 10000;
      this.saveStore();
      clearTimeout(this._hb); this._hb = setTimeout(() => this.histChanged(), 1500);
    });
    ipcMain.handle('br:clearHistory', () => { this.store.history = []; this.store.typed = []; this.saveStore(); this.histChanged(); this.htClear?.(); });
    ipcMain.handle('br:typed', (_e, text) => {
      text = String(text || '').trim(); if (!text || text.length > 500) return;
      this.store.typed = [{ text, t: Date.now(), n: ((this.store.typed.find(x => x.text === text) || {}).n || 0) + 1 }, ...this.store.typed.filter(x => x.text !== text)].slice(0, 500);
      this.saveStore();
    });
    ipcMain.handle('br:closed', (_e, list) => { this.store.closed = (list || []).filter(c => c && /^https?:/.test(c.url)).slice(-25).reverse(); this.saveStore(); pages.broadcast('closed'); });
    ipcMain.handle('br:suggest', (_e, q) => {
      q = String(q || '').trim().toLowerCase(); if (!q) return [];
      const out = [], seen = new Set();
      const add = (o) => { const k = (o.url || o.text).toLowerCase(); if (seen.has(k)) return; seen.add(k); out.push(o); };
      this.store.typed.filter(x => x.text.toLowerCase().includes(q)).sort((a, b) => (b.text.toLowerCase().startsWith(q) - a.text.toLowerCase().startsWith(q)) || b.n - a.n || b.t - a.t).slice(0, 4).forEach(x => add({ kind: isUrlLike(x.text) ? 'url' : 'search', text: x.text, url: isUrlLike(x.text) ? x.text : '' }));
      this.store.bookmarks.filter(b => (b.title + ' ' + b.url).toLowerCase().includes(q)).slice(0, 3).forEach(b => add({ kind: 'bookmark', text: b.title || b.url, url: b.url }));
      const counts = new Map();
      for (const h of this.store.history) { if (!(h.title + ' ' + h.url).toLowerCase().includes(q)) continue; const c = counts.get(h.url); if (c) c.n++; else counts.set(h.url, { ...h, n: 1 }); }
      [...counts.values()].sort((a, b) => (hostOf(b.url).startsWith(q) - hostOf(a.url).startsWith(q)) || b.n - a.n || b.t - a.t).slice(0, 6).forEach(h => add({ kind: 'history', text: h.title || h.url, url: h.url }));
      return out.slice(0, 9);
    });
    // 1.7.0 : déplacer un onglet vers une autre fenêtre DrYAE (menu de l'onglet, ou glisser l'onglet sur l'autre fenêtre)
    ipcMain.handle('br:windows', e => {
      const T = global.DRYAE_T || (x => x); const me = this.extraOf(e.sender), out = [];
      if (this.win && !this.win.isDestroyed() && me) out.push({ id: this.win.id, title: T('Fenêtre principale') });
      let n = 1; for (const w of this.extraWins || []) { if (w.isDestroyed()) continue; n++; if (w !== me) out.push({ id: w.id, title: T('Fenêtre {0}').replace('{0}', n) }); }
      return out;
    });
    ipcMain.handle('br:moveTo', (e, id, url, inc) => {
      if (typeof url !== 'string' || !/^(https?|dryae|file):/.test(url)) return false;
      if (this.win && !this.win.isDestroyed() && this.win.id === id) { this.open(url, { incognito: !!inc }); this.win.focus(); return true; }
      const w = [...(this.extraWins || [])].find(x => !x.isDestroyed() && x.id === id); if (!w) return false;
      this.extraShow(w, true, url, !!inc); return true;
    });
    // 1.7.1 : déplacer un onglet à la souris (vignette qui suit, autre fenêtre, nouvelle fenêtre)
    require('./tab-drag')(this);
    // onglet lâché hors de toute fenêtre : nouvelle fenêtre à cet endroit
    ipcMain.handle('br:tearOff', (e, url, inc, x, y) => { if (typeof url !== 'string' || !url) return; const w = this.newWindow(url, { incognito: !!inc, free: true }); try { if (w && Number.isFinite(x) && Number.isFinite(y)) { const b = w.getBounds(); w.setBounds({ ...b, x: Math.round(x - 120), y: Math.round(y - 20) }); } } catch {} });
    // 1.7.3 : bibliothèque « Mes BD » (panneau latéral) et séries suivies
    const L = () => require('./library');
    ipcMain.handle('br:lib', () => L().view());
    ipcMain.handle('br:libCover', (_e, k) => L().cover(k));
    ipcMain.handle('br:libOpen', (e, f) => (f && fs.existsSync(f) ? this.openComic(f, e.sender) : (this.wc?.send('toast', (global.DRYAE_T || (x => x))('Fichier introuvable : il a été déplacé ou supprimé')), null)).then(r => !!r));
    ipcMain.handle('br:libShow', (_e, f) => { try { shell.showItemInFolder(f); } catch {} });
    ipcMain.handle('br:libFolderAdd', async () => { const T = global.DRYAE_T || (x => x); const r = await dialog.showOpenDialog(this.win, { title: T('Dossier de BD, mangas ou livres'), properties: ['openDirectory'] }); if (r.canceled || !r.filePaths[0]) return null; L().addFolder(r.filePaths[0]); return L().view(); });
    ipcMain.handle('br:libFolderRemove', (_e, p) => { L().removeFolder(p); return L().view(); });
    ipcMain.handle('br:libRefresh', () => { L().refresh(); return L().view(); });
    ipcMain.handle('br:libRead', (_e, k, read) => { L().setRead(k, read); return L().view(); });
    ipcMain.handle('br:libForget', (_e, k) => { L().forget(k); return L().view(); });
    // suivre la série de la page affichée : liste des chapitres lue dans la page (rendue), nouveaux chapitres repérés ensuite
    ipcMain.handle('br:follow', async (_e, wcId) => {
      let wc; try { wc = webContents.fromId(wcId); } catch {} if (!wc || wc.isDestroyed()) return null;
      const r = await wc.executeJavaScript(L().CHAP_JS).catch(() => null); if (!r) return null;
      return L().follow(wc.getURL().split('#')[0], r.title || wc.getTitle(), r.img, r.list);
    });
    ipcMain.handle('br:unfollow', (_e, id) => { L().unfollow(id); return L().view(); });
    ipcMain.handle('br:followRead', (_e, id) => { L().readNews(id); return L().view(); });
    ipcMain.handle('br:followNews', (_e, id) => (L().followsList().find(x => x.id === id) || {}).news || []);
    ipcMain.handle('br:followCheck', () => this.checkFollows(true));
    ipcMain.handle('br:pdfComic', (e, url) => this.pdfAsComic(url, e.sender));
    // 1.7.4 : outils du lecteur PDF, documents récents et recherche dans tous les PDF
    require('./pdftools')({ win: () => this.win, open: (url, from) => this.open(url, { from }), library: L(), asComic: (u, from, page) => this.pdfAsComic(u, from, page),
      ocr: (img, owner, opts) => require('./ocr-pool').readBubbles(img, opts || {}, owner) });
    ipcMain.handle('br:docOpen', (e, u, page) => {
      u = String(u || ''); if (!/^(https?|file):/i.test(u) && path.isAbsolute(u)) u = require('url').pathToFileURL(u).href; // résultat de recherche : chemin du fichier
      if (/^(https?|file):/i.test(u)) this.open(u.replace(/#.*$/, '') + (page > 1 ? '#page=' + (page | 0) : ''), { from: e.sender }); return true;
    });
    ipcMain.handle('br:docForget', (_e, u) => { L().docForget(u); return L().view(); });
    ipcMain.handle('br:docSearch', async (_e, q) => {
      const v = L().view(), seen = new Set(), files = [];
      for (const d of v.docs) if (d.local) { try { const f = require('url').fileURLToPath(d.u); if (!seen.has(f) && fs.existsSync(f)) { seen.add(f); files.push({ file: f, title: d.title || path.basename(f) }); } } catch {} }
      for (const x of v.items) if (/\.pdf$/i.test(x.file || '') && !seen.has(x.file) && fs.existsSync(x.file)) { seen.add(x.file); files.push({ file: x.file, title: x.name }); }
      return require('./pdftools').searchAll(files, String(q || ''), path.join(app.getPath('userData'), 'doc-text'));
    });
    // le lecteur de BD → « Lire comme un document » (même page), retenu pour ce fichier
    global.DRYAE_ASDOC = (file, page) => { try { require('./library').setReader(file, 'pdf'); this.open(require('url').pathToFileURL(file).href + (page > 1 ? '#page=' + page : '')); } catch {} };
    ipcMain.handle('br:openComic', (e, kind) => kind === 'dir' ? this.pickComicDir(e.sender) : this.pickComic(e.sender));
    ipcMain.handle('br:newWindow', (_e, url, inc) => { this.newWindow(typeof url === 'string' ? url : '', { incognito: !!inc }); });
    ipcMain.handle('br:session', (_e, sess) => { if (this.isExtraUi(_e.sender)) { const x = this.extraOf(_e.sender); if (x && sess && Array.isArray(sess.tabs)) { const all = this.store.extraSessions || (this.store.extraSessions = {}); all[x._sid] = { tabs: sess.tabs.filter(t => /^(https?|dryae):/.test(t.url)).slice(0, 50), active: sess.active | 0, b: x.getBounds() }; if (!all[x._sid].tabs.length) delete all[x._sid]; this.saveStore(); } return; } if (sess && Array.isArray(sess.tabs)) { this.store.session = { tabs: sess.tabs.filter(t => /^(https?|dryae):/.test(t.url)).slice(0, 50), active: sess.active | 0 }; this.saveStore(); } });
    ipcMain.handle('br:torCancel', (_e, h) => { if (h) this.main.manager.torrents.probeCancel.add(String(h).toLowerCase()); });
    ipcMain.handle('br:torTrackers', (_e, id, list) => this.main.manager.get(id)?.addTrackers(list || []));
    ipcMain.handle('br:firewall', () => require('child_process').spawn('control.exe', ['/name', 'Microsoft.WindowsFirewall', '/page', 'pageConfigureApps'], { detached: true }));
    ipcMain.handle('br:torInspect', async (_e, src, o) => { try { return { ok: true, info: await this.main.torrentInspect(src, o) }; } catch (e) { return { ok: false, error: String(e.message || e) }; } });
    ipcMain.handle('br:torAdd', (_e, o) => { this.main.torrentAdd(o); return true; });
    // 1.7.1 : dossiers proposés pour un torrent (les mêmes que dans le gestionnaire) et réglages de la fenêtre
    // 1.7.1 : dernier onglet de la fenêtre principale fermé : tout le navigateur se ferme et la fenêtre va près de l'heure
    ipcMain.handle('br:lastTab', e => { if (e.sender !== this.mainWc) return false; this.closeMain(); this.main.hideWindow?.(); return true; });
    ipcMain.handle('br:diskFree', (_e, d) => this.main.ipc('disk:free', d));
    ipcMain.handle('br:torSaveFile', async (e, file, name) => {
      const fs = require('fs'), path = require('path');
      if (!file || !fs.existsSync(file)) throw new Error('Fichier .torrent introuvable');
      const base = String(name || 'torrent').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) || 'torrent';
      const w = BrowserWindow.fromWebContents(e.sender) || this.win;
      const r = await dialog.showSaveDialog(w, { defaultPath: path.join(app.getPath('downloads'), base + '.torrent'), filters: [{ name: 'Torrent', extensions: ['torrent'] }] });
      if (r.canceled || !r.filePath) return null;
      await fs.promises.copyFile(file, r.filePath); return r.filePath;
    });
    ipcMain.handle('br:torDirs', () => { const r = this.main.torrentDirs(); return { ...r, askAdd: this.settings.get().torrent?.askAdd !== false }; });
    ipcMain.handle('br:torPrefs', (_e, o) => { const t = this.settings.get().torrent || {}; const n = { ...t }; if (o && 'remember' in o) n.rememberDir = !!o.remember; if (o?.lastDir) n.lastDir = String(o.lastDir); if (o?.noAsk) n.askAdd = false; this.settings.set({ torrent: n }); return true; });
    ipcMain.handle('br:torQuick', (_e, src) => this.main.torrentQuick(src));
    // 1.7.0 : l'analyse d'une vidéo (formats, tailles) est gardée 10 minutes et lancée à l'avance dès qu'une
    // vidéo est repérée dans la page : la fenêtre « Choisir un format » s'ouvre alors avec les choix tout de suite
    const ytCache = new Map();
    const inspect = (url, page) => {
      const k = url + '|' + (page || ''), c = ytCache.get(k);
      // 1.7.1 : un échec est aussi gardé (2 min) : la fenêtre ne relance pas une analyse qui a déjà échoué
      if (c && Date.now() - c.t < (c.ttl || 600e3)) return c.p;
      // 1.7.4 : Vimeo qui demande une connexion à yt-dlp : configuration publique du lecteur (voir vimeo.js)
      const p = (async () => { try { return { ok: true, v: await require('./vimeo').inspectWithFallback(this.main.manager.ytdl, url, { 'User-Agent': this.ua(), ...(page && page !== url ? { Referer: page } : {}) }, await this.cookieFile(page || url), session.fromPartition(PART), this.ua()) }; } catch (e) { const x = ytCache.get(k); if (x) x.ttl = 120e3; return { ok: false, error: e.message }; } })();
      ytCache.set(k, { t: Date.now(), p }); if (ytCache.size > 40) ytCache.delete(ytCache.keys().next().value);
      return p;
    };
    // 1.7.4 : derniers morceaux de vidéo reçus par un onglet (pour trouver la vidéo en cours de lecture)
    ipcMain.handle('br:lastSegs', (_e, wcId) => (this._segs?.get(wcId) || []).filter(x => Date.now() - x.t < 20000).map(x => x.url));
    ipcMain.handle('br:ytInspect', (_e, url, page) => {
      // 1.7.2 : diaporama TikTok : ouvert dans la fenêtre d'ajout du gestionnaire, où l'on coche les images
      const TP = require('./tiktok-photos'), tp = [page, url].find(u => typeof u === 'string' && TP.isTikTokPhoto(u));
      if (tp) { this.onDownload({ url: tp, kind: 'ytdl', page: tp }); return { ok: false, error: 'Publication de photos : choisis les images dans la fenêtre de DrYAE qui vient de s\'ouvrir.' }; }
      return inspect(url, page);
    });
    // 1.7.1 : aussi la vidéo trouvée dans la page (avec la page comme origine), comme le fera la fenêtre
    ipcMain.handle('br:ytPrefetch', (_e, url, page) => { if (typeof url === 'string' && /^https?:/.test(url)) inspect(url, typeof page === 'string' && /^https?:/.test(page) ? page : undefined).catch(() => {}); });
    ipcMain.handle('br:ytQuick', (_e, o) => {
      const v = this.main.manager.add({ type: 'ytdl', url: o.url, title: o.title || null, thumbnail: o.thumbnail || '', duration: o.duration || 0, mode: o.mode, quality: o.quality || 'best',
        audioFormat: o.audioFormat || 'mp3', audioBitrate: o.audioBitrate || '320', pageUrl: o.page || o.url, headers: { 'User-Agent': this.ua() }, startNow: true });
      this.main.notify('Ajouté à DrYAE', `${o.title || o.url}`);
      return v;
    });
    ipcMain.handle('br:hlsInfo', async (_e, { url, page, incognito }) => {
      const ses = session.fromPartition(incognito ? PART_PRIV : PART);
      try { return { ok: true, ...(await this.main.manager.hlsInfo(url, { Cookie: await this.cookieHeader(ses, url), 'User-Agent': this.ua(), Referer: page || '' })) }; }
      catch (e) { return { ok: false, error: String(e.message || e) }; }
    });
    // menu du navigateur
    ipcMain.handle('br:print', (_e, wcId) => { try { webContents.fromId(wcId)?.print({}); } catch {} });
    ipcMain.handle('br:savePage', async (_e, wcId) => {
      const wc = webContents.fromId(wcId); if (!wc) return false;
      const name = (wc.getTitle() || 'page').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) || 'page';
      const r = await dialog.showSaveDialog(this.win, { defaultPath: path.join(this.settings.get().dir, name + '.html'), filters: [{ name: 'Page web complète', extensions: ['html'] }, { name: 'Page web (HTML seul)', extensions: ['htm'] }] });
      if (r.canceled) return false;
      await wc.savePage(r.filePath, /\.htm$/i.test(r.filePath) ? 'HTMLOnly' : 'HTMLComplete'); return true;
    });
    ipcMain.handle('br:fullscreen', e => { const w = require('electron').BrowserWindow.fromWebContents(e.sender) || this.win; if (w) w.setFullScreen(!w.isFullScreen()); });
    ipcMain.handle('br:devtools', (_e, wcId) => { try { webContents.fromId(wcId)?.toggleDevTools(); } catch {} });
    ipcMain.handle('br:mute', (_e, wcId) => { try { const wc = webContents.fromId(wcId); wc.setAudioMuted(!wc.isAudioMuted()); return wc.isAudioMuted(); } catch { return false; } });
    ipcMain.handle('br:quit', () => this.main.quit?.());
    ipcMain.handle('br:hlsConvert', (_e, v) => { if (typeof v === 'boolean') this.settings.set({ hls: { convert: v } }); return !!this.settings.get().hls.convert; });
    ipcMain.handle('br:setRestore', (_e, v) => { this.settings.set({ restoreSession: !!v }); return !!v; });
    ipcMain.handle('br:openSettingsMain', (_e, sec) => this.main.openSettings?.(sec));
    // 1.7.5 : « Ressources de la page » : ce que l'onglet a chargé (et ce qui a été bloqué)
    // 1.7.5 : mode HTTPS uniquement : la page sécurisée n'a pas pu s'ouvrir → avertissement (demandé par l'onglet avant
    // d'afficher sa propre page d'erreur). -105 : adresse introuvable, -106 : pas d'internet (http ne marcherait pas non plus)
    ipcMain.handle('br:httpsFallback', (_e, wcId, url, code) => {
      const http = this.httpsTried.get(wcId); if (!http || code === -3 || code === -105 || code === -106 || !/^https:/i.test(url || '') || hostOf(http) !== hostOf(url)) return false;
      this.httpsTried.delete(wcId);
      const wc = webContents.fromId(wcId); if (!wc || wc.isDestroyed()) return false;
      wc.loadURL('dryae://https/?u=' + encodeURIComponent(http)).catch(() => {});
      return true;
    });
    ipcMain.handle('br:resources', (_e, wcId) => (this.res.get(wcId) || []).slice(-2000));
    // 1.7.5 : liens du site sur 1 à 3 niveaux (pages du même site lues sans être affichées, au plus 80)
    ipcMain.handle('br:grabDeep', async (_e, { wcId, page, level, sameSite, filesSameSite, maxPages, incognito }) => {
      const wc = webContents.fromId(wcId); if (!/^https?:/.test(page || '')) return { links: [], pages: 0 };
      const ses = session.fromPartition(incognito ? PART_PRIV : PART);
      let first = null; try { if (wc && !wc.isDestroyed()) first = await wc.executeJavaScript('document.documentElement.outerHTML'); } catch {}
      const job = (this._grabJob = { stop: false });
      const fetchPage = async u => {
        this.ownFetch = this.ownFetch || new Set(); this.ownFetch.add(u);
        try {
          const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 15000);
          const r = await ses.fetch(u, { headers: { Referer: page }, signal: ac.signal, bypassCustomProtocolHandlers: true }); clearTimeout(t);
          if (!r.ok || !/html|xml/i.test(r.headers.get('content-type') || '')) return null;
          const len = +(r.headers.get('content-length') || 0); if (len > 5e6) return null;
          return (await r.text()).slice(0, 3e6);
        } finally { this.ownFetch.delete(u); }
      };
      const r = await GRAB.crawl(fetchPage, page, { level, sameSite, filesSameSite, maxPages, firstHtml: first, stop: () => job.stop, progress: (n, m) => this.wc?.send('grab-progress', { n, m }) });
      return r;
    });
    ipcMain.handle('br:grabStop', () => { if (this._grabJob) this._grabJob.stop = true; return true; });
    ipcMain.handle('br:sizes', async (_e, { urls, page, incognito }) => {
      const ses = session.fromPartition(incognito ? PART_PRIV : PART);
      const cookie = urls[0] ? await this.cookieHeader(ses, urls[0]) : '';
      return this.main.manager.probeSizes(urls.slice(0, 300), { Cookie: cookie, 'User-Agent': this.ua(), Referer: page || '' });
    });
    ipcMain.handle('br:openExternal', (_e, url) => { if (/^https?:/.test(url)) shell.openExternal(url); });
    // favoris
    ipcMain.handle('br:bookmark', (_e, { url, title, remove, fav }) => {
      if (remove) { this.bmRemove(this.bmFlat().filter(b => b.url === url).map(b => b.id)); return this.store.bookmarks; }
      if (!this.bmFlat().some(b => b.url === url)) this.bmAdd({ parentId: 'bar', url, title, fav });
      return this.store.bookmarks;
    });
    ipcMain.handle('br:bmTree', () => this.store.bm);
    ipcMain.handle('br:bmAdd', (_e, o) => this.bmAdd(o));
    ipcMain.handle('br:bmUpdate', (_e, id, patch) => this.bmUpdate(id, patch));
    ipcMain.handle('br:bmRemove', (_e, ids) => this.bmRemove(ids));
    ipcMain.handle('br:bmMove', (_e, ids, parentId, index) => this.bmMove(ids, parentId, index));
    ipcMain.handle('br:bmAddAll', (_e, tabs, title) => {
      const f = this.bmAdd({ parentId: 'bar', type: 'folder', title: title || 'Onglets' });
      for (const t of tabs || []) if (/^https?:/.test(t.url)) f.children.push({ id: uid(), type: 'url', url: t.url, title: t.title || t.url, t: Date.now() });
      this.bmChanged(); return f;
    });
    ipcMain.handle('br:bmImport', async () => {
      const r = await dialog.showOpenDialog(this.win, { properties: ['openFile'], filters: [{ name: 'HTML', extensions: ['html', 'htm'] }] });
      if (r.canceled || !r.filePaths[0]) return null;
      return this.bmImportHtml(await fsp.readFile(r.filePaths[0], 'utf8'));
    });
    ipcMain.handle('br:clearCookies', async () => { await session.fromPartition(PART).clearStorageData({ storages: ['cookies'] }); });
    ipcMain.handle('br:clearCache', async () => { await session.fromPartition(PART).clearCache(); await session.fromPartition(PART).clearStorageData({ storages: ['cachestorage', 'serviceworkers', 'shadercache'] }); });
    ipcMain.handle('br:attach', (_e, wcId) => { const wc = webContents.fromId(wcId); if (wc) this.attachWebview(wc); });
    ipcMain.handle('br:download', async (_e, { url, name, page, wcId, kind, incognito, allowPage }) => {
      const ses = session.fromPartition(incognito ? PART_PRIV : PART);
      const cookie = await this.cookieHeader(ses, url);
      if (/^magnet:/i.test(url) || /\.torrent(\?|$)/i.test(url)) return this.onTorrent(url, { cookie, page });
      if (kind === 'ytdl') { this.wc?.send('quick-video', { page: url, wcId }); return; }
      return this.quickFile({ url, name, page, kind, allowPage, incognito, headers: { Cookie: cookie, 'User-Agent': this.ua(), Referer: page } });
    });
    ipcMain.handle('br:downloadMany', async (_e, { urls, page, incognito, dupAction, names }) => {
      const ses = session.fromPartition(incognito ? PART_PRIV : PART);
      const cookie = urls[0] ? await this.cookieHeader(ses, urls[0]) : '';
      const MG = this.main.manager; let added = 0; const dups = [];
      for (const url of urls) {
        if (/^magnet:/i.test(url)) { this.onTorrent(url, {}); continue; }
        if (!/^https?:/i.test(url)) continue;
        // 1.7.5 (perso) : nom choisi d'après le texte du lien (option de « Liens et ressources »)
        const name = names && names[url] ? GRAB.nameFromText(names[url], url) : null;
        const r = MG.add({ type: /\.m3u8(\?|$)/i.test(url) ? 'hls' : 'http', url, pageUrl: page || '', pageTitle: page ? this.pageTitle(page) : '', headers: { Cookie: cookie, 'User-Agent': this.ua(), ...(page ? { Referer: page } : {}) }, dupAction, ...(name ? { name } : {}) });
        if (r && r.duplicate) dups.push({ url, name: r.duplicate.name }); else if (r) added++;
      }
      return { added, dups };
    });
    ipcMain.handle('br:openDl', (_e, id) => { const d = this.main.manager.get(id); const p = d?.type === 'torrent' ? d.rootPath() : d?.file; if (p) shell.openPath(p); });
    ipcMain.handle('br:setDupDefault', (_e, v) => { if (['rename', 'overwrite'].includes(v)) this.settings.set({ duplicate: v }); });
    ipcMain.handle('br:quickAdd', async (_e, o) => {
      const ses = session.fromPartition(o.incognito ? PART_PRIV : PART);
      const MG = this.main.manager;
      const headers = { 'User-Agent': this.ua(), ...(o.headers || {}) };
      if (o.page && !headers.Referer) headers.Referer = o.page;
      if (!headers.Cookie && /^https?:/.test(o.url)) headers.Cookie = await this.cookieHeader(ses, o.url);
      const common = { url: o.url, dir: o.dir || '', pageUrl: o.page || '', pageTitle: o.pageTitle || o.tabTitle || this.pageTitle(o.page), headers, startNow: o.startNow !== false, schedule: !!o.schedule, speedLimit: o.speedLimit || 0, dupAction: o.dupAction };
      if (o.kind === 'torrent' || /^magnet:/i.test(o.url)) { this.onTorrent(o.url, { cookie: headers.Cookie, page: o.page }); return null; }
      if (o.kind === 'ytdl') return MG.add({ ...common, type: 'ytdl', title: o.name || o.title || null, thumbnail: o.thumbnail || '', duration: o.duration || 0, mode: o.mode || 'video', quality: o.quality || 'best', audioFormat: o.audioFormat || 'mp3', audioBitrate: o.audioBitrate || '320' });
      const hls = o.kind === 'hls' || /\.m3u8(\?|$)/i.test(o.url);
      return MG.add({ ...common, type: hls ? 'hls' : 'http', name: o.name || null, allowPage: !!o.allowPage });
    });
    ipcMain.handle('br:pickDir', async (_e, def) => {
      const r = await dialog.showOpenDialog(this.win, { properties: ['openDirectory', 'createDirectory'], defaultPath: def || this.settings.get().dir });
      return r.canceled ? null : r.filePaths[0];
    });
    ipcMain.handle('br:defaults', () => { const S = this.settings.get(); return { dir: S.dir, ytdl: S.ytdl, categorize: S.categorize, tempDir: S.tempDir || '', torrentSeq: !!S.torrent?.sequential, torrentSeed: S.torrent?.seed !== false }; });
    // 1.7.2 : « utiliser ce dossier pour les prochains téléchargements » (case sous le dossier) ; '' = retour aux dossiers des paramètres
    ipcMain.handle('br:tempDir', (_e, d) => { this.settings.set({ tempDir: typeof d === 'string' ? d.trim() : '' }); return this.settings.get().tempDir; });
    // 1.7.2 : nouveau signalement (menu, Alt+Maj+I) : contexte de l'onglet pris avant d'ouvrir la page
    ipcMain.handle('br:repNew', async () => { const R = this.main.reports; if (!R) return null; const h = await this.reportHere().catch(() => ({})); const x = await R.add({ kind: 'bug', section: 'other', report: require('./log').report({ Langue: this.settings.get().lang }), page: h.page || '', shot: h.shot || null, sig: require('crypto').randomBytes(6).toString('hex') }); this.openReports(x.id); return x.id; });
    ipcMain.handle('br:selectTab', (_e, wcId) => { this.curWcId = wcId; try { const wc = webContents.fromId(wcId); if (wc && this.ext) this.ext.selectTab(wc); } catch {} });
    ipcMain.handle('br:extTabCreated', (_e, { reqId, wcId }) => { const r = this.extWaiters.get(reqId); if (r) { this.extWaiters.delete(reqId); r(wcId); } });
    ipcMain.handle('br:extList', () => this.extList());
    ipcMain.handle('br:extEnable', async (_e, id, on) => { await this.extSetEnabled(id, !!on); return this.extList(); });
    // capture d'une vidéo (lumières tamisées) : image de la zone, enregistrée dans « Images\DrYAE »
    ipcMain.handle('br:shot', async (_e, wcId, r) => {
      try {
        const wc = webContents.fromId(wcId); if (!wc || !r) return '';
        let img = await wc.capturePage({ x: Math.max(0, Math.round(r.x)), y: Math.max(0, Math.round(r.y)), width: Math.max(1, Math.round(r.w)), height: Math.max(1, Math.round(r.h)) });
        img = unveil(img, r.veil);
        if (img.isEmpty()) return '';
        const dir = path.join(app.getPath('pictures'), 'DrYAE'); await fsp.mkdir(dir, { recursive: true });
        const d = new Date(), pad = n => String(n).padStart(2, '0');
        const f = path.join(dir, `capture-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`);
        await fsp.writeFile(f, img.toPNG()); clipboard.writeImage(img);
        return f;
      } catch { return ''; }
    });
    ipcMain.handle('br:showItem', (_e, f) => { if (typeof f === 'string' && f.startsWith(path.join(app.getPath('pictures'), 'DrYAE'))) shell.showItemInFolder(f); });
    ipcMain.handle('br:ocrLangs', () => ({ langs: M.OCR_LANGS, have: M.ocrDownloaded() }));
    // installation par lien de la boutique ou identifiant (si la page de la boutique ne s'affiche pas)
    ipcMain.handle('br:extInstall', (_e, v) => this.extInstall(v));
    // 1.7.2 : image de page d'accueil du thème choisi (demandée à part : elle peut être grosse)
    ipcMain.handle('br:themeImage', () => { const t = this.theme(); const x = t.ntp?.image ? this.themeList().find(a => a.id === t.ntp.image) : null; return x ? require('./themes').dataUrl(x.theme.ntpImage) : ''; });
    ipcMain.handle('br:themes', () => this.themesInfo());
    ipcMain.handle('br:setRoot', (_e, patch = {}) => { if (patch.theme) this.settings.set({ theme: { ...(this.settings.get().theme || {}), mode: ['light', 'dark', 'system'].includes(patch.theme.mode) ? patch.theme.mode : 'dark' } }); this.sendTheme(); return this.cfg(); });
    ipcMain.handle('br:themeSet', (_e, id) => { const t = { ...(this.settings.get().theme || {}) }; t.custom = id && id !== 'default' ? String(id) : ''; this.settings.set({ theme: t }); this._thl = null; this.sendTheme(); this.pushCfg(); return this.themesInfo(); });
    ipcMain.handle('br:extRemove', async (_e, id) => { await this.extRemove(id); this.wc?.send('ext-changed'); return this.extList(); });
    ipcMain.handle('br:extLoadDir', () => this.extLoadDir());
    ipcMain.handle('br:whitelist', (_e, { host, add }) => {
      const w = new Set(this.B().whitelist);
      add ? w.add(host) : w.delete(host);
      this.settings.set({ browser: { whitelist: [...w] } });
      return [...w];
    });
    ipcMain.handle('br:loginReply', (_e, { id, user, pass, save, host }) => {
      const cb = this.pendingLogins.get(id); this.pendingLogins.delete(id);
      if (save && user) this.main.savePassword(host, user, pass);
      cb?.(user || undefined, pass || undefined);
    });
    ipcMain.handle('br:openMain', e => { const x = this.extraOf(e.sender); if (x) return this.extraShow(x, false); this.main.showMain(); });
    ipcMain.handle('br:openPage', (_e, name, hash) => this.openPage(name, hash));
    ipcMain.handle('br:feedback', () => this.main.openFeedback?.());
    ipcMain.handle('br:closeExtPopups', () => { try { if (this.extPopup && !this.extPopup.isDestroyed()) this.extPopup.destroy(); } catch {} this.extPopup = null; });
    ipcMain.handle('br:report', () => this.main.report?.());
    // ---- 1.6.9 : outils des onglets ----
    // mémoire et processeur par onglet (gestionnaire des tâches, aperçu au survol)
    ipcMain.handle('br:metrics', () => this.metrics());
    ipcMain.handle('br:importSources', () => { try { return require('./importer').detect().map(({ key, name, kind }) => ({ key, name, kind })); } catch { return []; } });
    ipcMain.handle('br:importFrom', (_e, key, o) => this.importFrom(key, o));
    ipcMain.handle('br:importAsked', () => { this.store.importAsked = true; this.saveStore(); });
    ipcMain.handle('br:historyRecent', (_e, n) => this.histDays('').slice(0, Math.min(200, +n || 50)));
    // 1.7.3 : historique du panneau latéral (recherche, tri par date, site, visites)
    ipcMain.handle('br:historySide', (_e, q) => this.histDays(q || '').slice(0, 3000).map(h => ({ url: h.url, title: h.title, fav: h.fav, t: h.t })));
    ipcMain.handle('br:trText', async (_e, text) => { const to = (this.B().translate || {}).target || this.settings.get().lang || 'fr'; const r = await M.translate([String(text || '').slice(0, 5000)], to, 'auto', this.B().translate || {}); return { text: r.texts[0], from: r.from }; });
    // premier lancement : proposer d'importer favoris et historique d'un autre navigateur
    ipcMain.handle('br:importOffer', () => { if (this.store.importAsked) return []; try { return require('./importer').detect().map(({ key, name }) => ({ key, name })); } catch { return []; } });
    ipcMain.handle('br:pickImage', async () => {
      const r = await dialog.showOpenDialog(this.win, { title: 'Image de fond', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }] });
      if (r.canceled || !r.filePaths[0]) return '';
      const { nativeImage } = require('electron'); let img = nativeImage.createFromPath(r.filePaths[0]); if (img.isEmpty()) return '';
      const sz = img.getSize(); if (sz.width > 1920) img = img.resize({ width: 1920, quality: 'good' });
      return 'data:image/jpeg;base64,' + img.toJPEG(82).toString('base64');
    });
    // petite image de l'onglet (aperçu au survol)
    ipcMain.handle('br:thumb', async (_e, wcId) => { try { const wc = webContents.fromId(wcId); if (!wc || wc.isDestroyed()) return ''; const img = await wc.capturePage(); return img.isEmpty() ? '' : img.resize({ width: 240, quality: 'good' }).toDataURL(); } catch { return ''; } });
    // capture nette d'une zone de la page (traducteur de scans) : la zone (en pixels de l'écran, zoom compris) est
    // redessinée à une échelle plus grande ; l'échelle vise la taille réelle de l'image affichée, entre 1,5 et 3
    this.hdCapture = async (wc, rect, natural) => {
      const z = wc.getZoomFactor() || 1;
      const [sx, sy] = await wc.executeJavaScript('[scrollX, scrollY]', true);
      const cw = rect.w / z, ch = rect.h / z;
      let s = natural && natural.w > 0 && natural.h > 0 ? Math.max(natural.w / cw, 1) : 2;
      s = Math.min(3, Math.max(1.5, s)); if (cw * ch * s * s > 5e6 * 1.5) s = Math.max(1, Math.sqrt(5e6 * 1.5 / (cw * ch)));
      const dbg = wc.debugger; let attached = false;
      try {
        if (!dbg.isAttached()) { dbg.attach('1.3'); attached = true; }
        const r = await dbg.sendCommand('Page.captureScreenshot', { format: 'png', clip: { x: rect.x / z + sx, y: rect.y / z + sy, width: cw, height: ch, scale: s } });
        const { nativeImage } = require('electron');
        return nativeImage.createFromBuffer(Buffer.from(r.data, 'base64'));
      } finally { if (attached) try { dbg.detach(); } catch {} }
    };
    // capture de la page entière (même la partie qu'il faut faire défiler)
    ipcMain.handle('br:fullshot', async (_e, wcId) => {
      const wc = webContents.fromId(wcId); if (!wc || wc.isDestroyed()) return '';
      const dbg = wc.debugger; let attached = false;
      try {
        if (!dbg.isAttached()) { dbg.attach('1.3'); attached = true; }
        const m = await dbg.sendCommand('Page.getLayoutMetrics');
        const cs = m.cssContentSize || m.contentSize; const W = Math.ceil(cs.width), H = Math.min(Math.ceil(cs.height), 16000);
        const r = await dbg.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
        const buf = Buffer.from(r.data, 'base64');
        const dir = path.join(app.getPath('pictures'), 'DrYAE'); await fsp.mkdir(dir, { recursive: true });
        const d = new Date(), pad = n => String(n).padStart(2, '0');
        const f = path.join(dir, `page-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`);
        await fsp.writeFile(f, buf);
        try { const { nativeImage } = require('electron'); clipboard.writeImage(nativeImage.createFromBuffer(buf)); } catch {}
        return f;
      } catch (e) { LOGW('capture', e.message); return ''; } finally { if (attached) try { dbg.detach(); } catch {} }
    });
    // page gardée pour la lire sans internet (un seul fichier .mhtml)
    ipcMain.handle('br:saveOffline', async (_e, wcId) => {
      const wc = webContents.fromId(wcId); if (!wc || wc.isDestroyed()) return null;
      const dir = path.join(this.userDir, 'offline'); await fsp.mkdir(dir, { recursive: true });
      const id = Date.now().toString(36); const f = path.join(dir, id + '.mhtml');
      await wc.savePage(f, 'MHTML');
      const st = await fsp.stat(f);
      const it = { id, url: wc.getURL(), title: wc.getTitle() || wc.getURL(), t: Date.now(), size: st.size, fav: (this.store.favs || {})[hostOf(wc.getURL())] || '' };
      this.store.offline = [it, ...(this.store.offline || [])].slice(0, 500); this.saveStore(); pages.broadcast('offline');
      return it;
    });
    ipcMain.handle('br:offlineList', () => this.store.offline || []);
    ipcMain.handle('br:offlineOpen', (_e, id) => { const it = (this.store.offline || []).find(x => x.id === id); return it ? pathToFileURL(path.join(this.userDir, 'offline', it.id + '.mhtml')).href : ''; });
    ipcMain.handle('br:offlineDel', async (_e, id) => { this.store.offline = (this.store.offline || []).filter(x => x.id !== id); await fsp.rm(path.join(this.userDir, 'offline', id + '.mhtml'), { force: true }).catch(() => {}); this.saveStore(); pages.broadcast('offline'); return true; });
    // code QR de l'adresse (ouvrir la page sur un téléphone)
    ipcMain.handle('br:qr', async (_e, text) => require('qrcode').toDataURL(String(text || '').slice(0, 2000), { margin: 1, width: 260, errorCorrectionLevel: 'M' }));
    // notes rapides liées aux pages (gardées sur ce PC)
    ipcMain.handle('br:notes', () => this.store.notes || {});
    ipcMain.handle('br:noteSet', (_e, url, text) => { const N = this.store.notes || (this.store.notes = {}); const k = String(url || '').split('#')[0]; if (!k) return; if (String(text || '').trim()) N[k] = { text: String(text).slice(0, 20000), t: Date.now(), title: webContents.getAllWebContents().find(w => !w.isDestroyed() && w.getURL().split('#')[0] === k)?.getTitle() || N[k]?.title || k }; else delete N[k]; this.saveStore(); return true; });
    // économiseur d'énergie : sur batterie ?
    ipcMain.handle('br:power', () => { try { const { powerMonitor } = require('electron'); return { battery: powerMonitor.isOnBatteryPower() }; } catch { return { battery: false }; } });
    ipcMain.handle('br:frameRate', (_e, wcIds, fps) => { for (const id of wcIds || []) { try { const wc = webContents.fromId(id); if (wc && !wc.isDestroyed()) wc.setFrameRate(fps); } catch {} } });
    for (const k of ['profiles', 'profileAdd', 'profileOpen', 'profileDelete']) ipcMain.handle('br:' + k, (_e, ...a) => this.main.ipc?.(k, ...a));
    ipcMain.handle('br:search', (_e, q) => this.searchUrl(q));
    ipcMain.handle('br:updateAdblock', () => this.updateBlocker(true));
    ipcMain.handle('br:setModule', (_e, id, patch) => { this.settings.set({ browser: { modules: { [id]: patch } } }); if (id === 'adblock' && 'enabled' in patch) this.settings.set({ browser: { adblock: !!patch.enabled } }); return this.cfg(); });
    ipcMain.handle('br:pip', (_e, wcId) => this.pipToggle(webContents.fromId(wcId)));
    // 1.7.3 : Contrôle multimédia sur tous les sites : la vidéo peut être dans un cadre (lecteur intégré d'un autre site).
    // L'état est lu dans la page et dans chaque cadre ; on garde le média principal (en lecture, puis le plus grand),
    // et l'action demandée est faite dans le cadre où il se trouve.
    ipcMain.handle('br:media', async (_e, wcId, stateJs, actJs) => {
      let wc; try { wc = webContents.fromId(wcId); } catch {} if (!wc || wc.isDestroyed()) return null;
      const within = (p, ms = 900) => Promise.race([p, new Promise(ok => setTimeout(() => ok(null), ms))]);
      let frames = []; try { frames = wc.mainFrame.framesInSubtree.filter(f => !f.detached).slice(0, 16); } catch { frames = []; }
      const res = await Promise.all(frames.map(f => within(f.executeJavaScript(stateJs, false).catch(() => null)).then(r => (r ? { f, r } : null))));
      const score = r => (r.paused ? 0 : 1e9) + (r.t > 0 ? 1e8 : 0) + (r.area || 0);
      const best = res.filter(Boolean).sort((a, b) => score(b.r) - score(a.r))[0];
      if (!best) return null;
      let r = best.r;
      if (actJs) r = (await within(best.f.executeJavaScript(actJs, true).catch(() => null), 2000)) || r;
      if (best.f !== wc.mainFrame && !r.mt) r.title = wc.getTitle() || r.title;
      r.frame = best.f === wc.mainFrame ? 0 : 1;
      return r;
    });
    // 1.7.3 : image de la vidéo à l'instant affiché (comme Chrome) : l'image de la vidéo elle-même quand le site le
    // permet (pleine qualité, sans les boutons du lecteur), sinon la zone de la vidéo à l'écran
    ipcMain.handle('br:frameShot', async (_e, wcId, stateJs) => {
      let wc; try { wc = webContents.fromId(wcId); } catch {} if (!wc || wc.isDestroyed()) return '';
      const within = (p, ms = 1500) => Promise.race([p, new Promise(ok => setTimeout(() => ok(null), ms))]);
      let frames = []; try { frames = wc.mainFrame.framesInSubtree.filter(f => !f.detached).slice(0, 16); } catch {}
      const res = await Promise.all(frames.map(f => within(f.executeJavaScript(stateJs, false).catch(() => null)).then(r => (r ? { f, r } : null))));
      const score = r => (r.paused ? 0 : 1e9) + (r.t > 0 ? 1e8 : 0) + (r.area || 0);
      const best = res.filter(Boolean).filter(x => x.r.video).sort((a, b) => score(b.r) - score(a.r))[0]; if (!best) return '';
      const SHOT = `(() => { const L = [...document.querySelectorAll('video')].filter(v => v.clientWidth > 40).sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight)); const v = L.find(v => !v.paused) || L[0]; if (!v) return null;
        const r = v.getBoundingClientRect(), t = v.currentTime;
        try { if (!v.videoWidth) throw 0; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); return { data: c.toDataURL('image/png'), t }; }
        catch { return { rect: { x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(innerWidth, r.right) - Math.max(0, r.left), h: Math.min(innerHeight, r.bottom) - Math.max(0, r.top) }, t }; } })()`;
      const o = await within(best.f.executeJavaScript(SHOT, false).catch(() => null), 4000); if (!o) return '';
      let img = null; const { nativeImage } = require('electron');
      if (o.data) img = nativeImage.createFromDataURL(o.data);
      if ((!img || img.isEmpty()) && o.rect) {
        let dx = 0, dy = 0;
        if (best.f !== wc.mainFrame) { // cadre : sa place dans la page
          const org = (() => { try { return new URL(best.f.url).origin; } catch { return ''; } })();
          const p = await wc.executeJavaScript(`(() => { const f = [...document.querySelectorAll('iframe')].filter(e => { try { return new URL(e.src, location.href).origin === ${JSON.stringify(org)}; } catch { return false; } }).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]; if (!f) return null; const r = f.getBoundingClientRect(); return { x: r.left + f.clientLeft, y: r.top + f.clientTop }; })()`).catch(() => null);
          if (p) { dx = p.x; dy = p.y; }
        }
        let z = 1; try { z = wc.getZoomFactor() || 1; } catch {}
        img = await wc.capturePage({ x: Math.round((o.rect.x + dx) * z), y: Math.round((o.rect.y + dy) * z), width: Math.max(1, Math.round(o.rect.w * z)), height: Math.max(1, Math.round(o.rect.h * z)) }).catch(() => null);
      }
      if (!img || img.isEmpty()) return '';
      const dir = path.join(app.getPath('pictures'), 'DrYAE'); await fsp.mkdir(dir, { recursive: true });
      const sec = Math.floor(o.t || 0), mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
      const title = String((best.f !== wc.mainFrame && !best.r.mt ? wc.getTitle() : best.r.title) || wc.getTitle() || 'video').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'video';
      let f = path.join(dir, `${title} - ${mm} min ${ss} s.png`), k = 2; while (fs.existsSync(f)) f = path.join(dir, `${title} - ${mm} min ${ss} s (${k++}).png`);
      await fsp.writeFile(f, img.toPNG()); try { clipboard.writeImage(img); } catch {}
      return f;
    });
    // commande envoyée à la page et à tous ses cadres (sous-titres instantanés : la vidéo peut être dans un cadre)
    ipcMain.handle('br:frameCmd', (_e, wcId, c) => { let wc; try { wc = webContents.fromId(wcId); } catch {} if (!wc || wc.isDestroyed()) return false; try { for (const f of wc.mainFrame.framesInSubtree) { try { if (!f.detached) f.send('dryae-cmd', c); } catch {} } } catch { try { wc.send('dryae-cmd', c); } catch {} } return true; });
    // téléchargements du navigateur (sans DrYAE)
    ipcMain.handle('br:nd', () => this.ndView());
    ipcMain.handle('br:ndAct', (_e, id, act) => {
      const d = this.nd.find(x => x.id === id); if (!d) return;
      if (act === 'pause') d.item?.pause(); else if (act === 'resume') d.item?.resume(); else if (act === 'cancel') d.item?.cancel();
      else if (act === 'open' && d.path) shell.openPath(d.path); else if (act === 'show' && d.path) shell.showItemInFolder(d.path);
      else if (act === 'remove') this.nd = this.nd.filter(x => x !== d);
      else if (act === 'retry') { try { webContents.fromId(this._lastWc || 0); } catch {} this.wc?.send('open-url', { url: d.url, background: true }); }
      this.sendNd();
    });
    ipcMain.handle('br:ndClear', () => { this.nd = this.nd.filter(d => d.state === 'progressing'); this.sendNd(); });
    ipcMain.handle('br:ndFolder', () => shell.openPath((this.B().nativeDl || {}).dir || app.getPath('downloads')));

    // ---- appels venant des pages (script page-preload) ----
    // réglages des extensions intégrées pour cette page
    ipcMain.on('click-info', (e, c) => { if (!c || typeof c !== 'object') return; (this.lastClick || (this.lastClick = new Map())).set(e.sender.id, { href: String(c.href || '').slice(0, 4000), overlay: !!c.overlay, t: Date.now() }); });
    ipcMain.on('page:init', e => {
      const f = e.senderFrame; let host = docHost(f?.url);
      const B = this.B();
      const T = global.DRYAE_T || (s => s);
      const keys = ['Sélectionnez d\'abord un passage.', 'Ce passage ne peut pas être surligné.', 'Gardé dans Signalements (menu ☰) : vous pourrez l\'envoyer quand vous voudrez', 'Traduction des pages… {0}/{1}', 'Télécharger cette vidéo', 'Masquer', 'Remplir avec mon profil', 'mon profil', '(sans identifiant)', '— mot de passe enregistré', 'Suggérer un mot de passe fort', 'Utiliser ce mot de passe', 'Carte enregistrée', 'Remplir avec la carte', 'Image dans l\'image', 'Masquer le bouton sur ce site', 'Placer le bouton à gauche', 'Placer le bouton à droite', 'Traduire', 'Copier', 'Écouter', 'Fermer', 'Traduction…', 'Traduit de {0}', 'Afficher l\'original', 'Masquer les traductions', 'Arrêter', 'Lecture des images…', '{0} bulle(s) traduite(s)', 'Aucun texte trouvé dans cette image', 'Cliquez sur un élément à masquer. Molette ou ↑ ↓ : agrandir / réduire. Échap : annuler.', 'Masquer cet élément', 'Annuler', 'Traduction impossible : {0}', 'Adresse', 'Cliquez à côté pour rallumer', 'Traducteur de scans', 'Texte d\'origine', 'Échap pour rallumer', 'Aucune vidéo sur cette page', 'Pas de sous-titres pour cette vidéo pour l\'instant', 'Le son de cette vidéo ne peut pas être lu par DrYAE (protégé par le site)', 'Modèle de reconnaissance de la voix : téléchargement impossible ({0})', 'Préparation de la reconnaissance de la voix (une seule fois, 45 Mo) : {0} %', 'Boucle activée', 'Boucle désactivée', 'Sans filtre', 'Opacité gardée : {0} %', 'Protection des yeux activée', 'Protection des yeux désactivée', 'Aucune image à traduire sur cette page', 'Afficher la traduction', 'Original / traduction', 'Comparer', 'Relire cette image', 'Copier le texte traduit', 'Retirer la traduction', 'Dessinez un rectangle autour du texte à traduire. Échap : annuler.', 'Traduire la zone', 'Compte enregistré', 'Garder cette image pour l\'améliorer', 'Enregistre l\'image dans un dossier de votre PC (rien n\'est envoyé)', 'Image gardée dans {0}', 'Image non disponible : relisez la page puis réessayez', 'Votre note sur ce passage…', 'Retirer le surlignage', 'Enregistrer', 'Mode présentation : maintenez Alt et bougez la souris pour montrer un passage. Échap pour quitter.', 'Texte lu', 'Traduction', 'Affiche le texte lu dans les bulles : sélectionnez un mot pour le corriger ou l\'ajouter au lexique', 'Sélectionnez un mot du texte lu : corriger, ajouter au lexique, ne jamais traduire', 'Ne jamais traduire', 'Corriger la bulle', 'Toujours traduire par', 'Ajouter au lexique', 'Retraduire', 'Mot d\'origine', 'C\'est la traduction : cliquez sur la bulle (ou « Texte lu ») pour sélectionner le texte d\'origine.', 'Voir le texte lu', 'Ne sera jamais traduit', 'Ajouté au lexique', 'Clic : original / traduction · clic droit : corriger', 'Ce mot ou ce nom ne sera plus jamais traduit', 'Ces images ne peuvent pas être recopiées (elles viennent d\'un autre site)', 'Couleurs', 'Enregistrement des pages…', 'Enregistré : {0} ({1} pages, dont {2} traduites)', 'Fermer le mode lecture (Échap)', 'IA : clé refusée, traduction habituelle', 'IA : limite gratuite du jour atteinte, traduction habituelle', 'IA : trop de pages d\'un coup, traduction habituelle pour cette page', 'IA indisponible pour cette page, traduction habituelle', 'Largeur', 'Lecture à voix haute', 'Lire à voix haute', 'Mode lecture', 'Mot ou nom à ne jamais traduire', 'Pas d\'article à afficher sur cette page', 'Pause', 'Plus lent', 'Plus rapide', 'Police', 'Rien à lire sur cette page', 'Texte plus grand', 'Texte plus petit', 'Traduction des images en cours : enregistrez quand la page est traduite', 'Traduction en cours (cela peut prendre quelques secondes)…', 'délai dépassé, image passée', '{0} image(s) impossibles à recopier', '« {0} » ne sera plus jamais traduit', 'Arrêter et enregistrer', 'Enregistrement de la vidéo… {0} / {1}', 'laisse-la jouer jusqu\'au bout', 'Vidéo protégée (DRM) : elle ne peut pas être enregistrée.', 'Cette vidéo ne peut pas être enregistrée : recharge la page puis réessaie.', 'Enregistrement annulé.', 'Enregistrement terminé : la vidéo est assemblée dans DrYAE.', 'Aucune vidéo trouvée sur la page.', 'Enregistrement impossible (réglage désactivé).'];
      const pip = B.pip || {};
      const isInt = pages.isPageUrl(f?.url) && !/^dryae:\/\/bd\//.test(f?.url || ''); // lecteur de BD : page « normale » (traducteur de scans)
      // 1.7.1 : lecteur PDF de DrYAE : lumières tamisées, protection des yeux et mode nuit seulement (fichiers de l'ordinateur, même sans connexion)
      const pdfDoc = /^dryae:\/\/pdf\//i.test(f?.url || '');
      if (pdfDoc) {
        const l = B.lights || {};
        // 1.7.4 : outils du lecteur (menu « Outils ») dans la langue de DrYAE ; traducteur de scans sur les pages du PDF
        // (« Traduire la page ») et traduction d'une sélection de texte
        const sc = B.scan || {}, t = B.translate || {};
        e.returnValue = { pt: Object.fromEntries(keys.map(k => [k, T(k)])), pdfStr: Object.fromEntries(require('./pdf-strings.json').map(k => [k, T(k)])), pdfKeys: (B.keyList || []).map(x => String(x.c || '')).filter(Boolean), internal: false, doc: 'pdf', lang: this.settings.get().lang, capture: false, pip: null,
          translate: this.modOn('translate') ? { selection: t.selection || 'button', off: false, hideSame: t.hideSame !== false, delay: Math.max(0, Math.min(3000, +t.delay || 0)), target: target(), second: t.second || '', pageAuto: false } : null,
          scan: this.modOn('scan') ? { auto: false, font: sc.font || 'auto', icons: sc.icons !== false, minSize: 250 } : null, hides: [], marks: [], speed: 1, a11y: {}, reader: {}, dataSaver: false, cookieRefuse: false,
          lights: this.modOn('lights') ? { ...l, global: !!this.lightsGlobal, night: (l.nightHosts || []).includes(host) || this.nightBySchedule(host), nightOff: (l.nightExcept || []).includes(host) } : null };
        return;
      }
      e.returnValue = {
        pt: Object.fromEntries(keys.map(k => [k, T(k)])),
        internal: isInt, lang: this.settings.get().lang,
        capture: this.modOn('capture') && !isInt, captureSubtitles: !!B.captureSubtitles,
        recorder: !isInt && !!(this.settings.get().recorder || {}).enabled, recorderSpeed: +(this.settings.get().recorder || {}).speed || 4,
        pip: this.modOn('pip') && !isInt && !(pip.hidden || []).includes(host) ? { side: pip.side || 'left' } : null,
        translate: this.modOn('translate') && !isInt ? (() => { const t = B.translate || {}; return { selection: t.selection || 'button', off: (t.offSites || []).includes(host), hideSame: t.hideSame !== false, delay: Math.max(0, Math.min(3000, +t.delay || 0)), target: target(), second: t.second || '', pageAuto: (t.autoSites || []).includes(host) }; })() : null,
        lights: this.modOn('lights') && !isInt ? (() => { const l = B.lights || {}; return { ...l, global: !!this.lightsGlobal, night: (l.nightHosts || []).includes(host) || this.nightBySchedule(host), nightOff: (l.nightExcept || []).includes(host) }; })() : null,
        scan: this.modOn('scan') && !isInt ? (() => { const sc = B.scan || {}; return { auto: false, font: sc.font || 'auto', icons: sc.icons !== false, minSize: 250 }; })() : null,
        hides: !this.loginTabs.has(e.sender.id) ? ((this.store.hides || {})[host] || []) : [],
        marks: !isInt ? this.marksFor?.(f.url) || [] : [],
        speed: (B.videoSpeed || {})[hostOf(e.sender.getURL())] || 1,
        a11y: this.main.a11y?.() || {},
        reader: B.reader || {},
        dataSaver: !!B.dataSaver,
        cookieRefuse: B.cookieRefuse !== false && !(B.cookieRefuseOff || []).includes(host),
      };
    });
    const target = () => { const B = this.B(); return (B.translate || {}).target || this.settings.get().lang || 'fr'; };
    // deuxième langue : celle choisie, sinon l'anglais (ou le français si la première langue est l'anglais)
    const second = to => { const s = (this.B().translate || {}).second; const base = String(to || '').split('-')[0]; return s && s.split('-')[0] !== base ? s : (base === 'en' ? 'fr' : 'en'); };
    const same = (a, b) => !!a && !!b && String(a).split('-')[0] === String(b).split('-')[0];
    this.trSecond = second; this.trSame = same;
    ipcMain.handle('tr:text', async (_e, texts, opts = {}) => {
      if (!this.modOn('translate') && !this.modOn('scan')) throw new Error('Traducteur désactivé');
      let to = opts.to || target();
      let r = await M.translate([].concat(texts).slice(0, 400), to, opts.from || 'auto', this.B().translate || {});
      // texte déjà dans la langue choisie (ex. français → français) : traduit automatiquement dans la 2e langue
      if (opts.auto2 && same(r.from, to)) { to = second(to); r = await M.translate([].concat(texts).slice(0, 400), to, r.from, this.B().translate || {}); }
      return { ...r, to };
    });
    ipcMain.handle('tr:target', () => target());
    // fenêtre du traducteur (barre d'outils) : traduction du texte saisi, avec 2e langue automatique
    ipcMain.handle('br:tr', async (_e, text, to) => {
      if (!this.modOn('translate')) throw new Error('Traducteur désactivé');
      text = String(text || '').slice(0, 5000); if (!text.trim()) return { text: '', from: '', to: to || target() };
      const T = this.B().translate || {}; let dest = to || target();
      let r = await M.translate([text], dest, 'auto', T);
      if (same(r.from, dest)) { dest = second(dest); r = await M.translate([text], dest, r.from, T); }
      return { text: r.texts[0] || '', from: r.from, to: dest };
    });
    // réglages par site (traducteur, traducteur de scans, bloqueur)
    ipcMain.handle('br:site', (_e, kind, host, val) => {
      host = String(host || '').toLowerCase(); if (!host) return this.cfg();
      const B = this.B();
      const toggle = (obj, key) => { const s = new Set((obj || {})[key] || []); val ? s.add(host) : s.delete(host); return [...s].slice(-500); };
      if (kind === 'trOff') this.settings.set({ browser: { translate: { ...(B.translate || {}), offSites: toggle(B.translate, 'offSites') } } });
      else if (kind === 'trAuto') this.settings.set({ browser: { translate: { ...(B.translate || {}), autoSites: toggle(B.translate, 'autoSites') } } });
      else if (kind === 'scanAuto') this.settings.set({ browser: { scan: { ...(B.scan || {}), autoSites: toggle(B.scan, 'autoSites') } } });
      else if (kind === 'nightExcept') this.settings.set({ browser: { lights: { ...(B.lights || {}), nightExcept: toggle(B.lights, 'nightExcept') } } });
      else if (kind === 'adMode') {
        const m = { ...(B.adModes || {}) }; if (['none', 'basic', 'optimal'].includes(val) && val !== (B.adDefaultMode || 'optimal')) m[host] = val; else m[host] = null; // null : retour au mode par défaut (les réglages sont fusionnés)
        const wl = (B.whitelist || []).filter(w => w !== host);
        this.settings.set({ browser: { adModes: m, whitelist: wl } });
      }
      return this.cfg();
    });
    ipcMain.handle('br:extPin', (_e, id, pin) => { const s = new Set(this.B().extUnpinned || []); pin ? s.delete(id) : s.add(id); this.settings.set({ browser: { extUnpinned: [...s] } }); return [...s]; });
    ipcMain.handle('br:extOptions', (_e, id) => { const x = this.extList().find(e => e.id === id); if (x?.options) this.open(x.options); });
    ipcMain.handle('br:stats', (_e, wcId) => ({ page: this.blockedCount.get(wcId) || 0, total: this.blockedTotal || 0 }));
    ipcMain.handle('pk:add', (e, sel) => {
      let host = ''; try { host = new URL(e.senderFrame.url).hostname; } catch {}
      if (!host || typeof sel !== 'string' || sel.length > 500) return;
      const h = this.store.hides || (this.store.hides = {});
      h[host] = [...new Set([...(h[host] || []), sel])].slice(-200);
      this.saveStore(); return true;
    });
    ipcMain.handle('pip:pref', (e, patch) => {
      let host = ''; try { host = new URL(e.senderFrame.url).hostname; } catch {}
      const P = { ...(this.B().pip || {}) };
      if (patch.hideHere && host) P.hidden = [...new Set([...(P.hidden || []), host])];
      if (patch.side) P.side = patch.side;
      this.settings.set({ browser: { pip: P } }); return true;
    });
    ipcMain.handle('lights:pref', (_e, patch = {}) => {
      const L = { ...(this.B().lights || {}) };
      if ('opacity' in patch) L.opacity = Math.max(30, Math.min(97, +patch.opacity || 85));
      if ('eye' in patch) L.eye = !!patch.eye;
      this.settings.set({ browser: { lights: L } }); this.pushCfg(); return true;
    });
    // « Lumières éteintes » pour toute l'application (tous les onglets, nouvelles pages) jusqu'à ce qu'on rallume
    ipcMain.handle('br:permReply', (_e, id, allow, remember) => { this.permWaiters?.get(id)?.(allow, remember); });
    // 1.7.5 (perso) : certificat d'un site : celui vu par Chromium, sinon lu directement (gardé 1 h)
    this.certOf = async host => {
      const c = this.certs.get(host); if (c && (c.ok === false || !c._t || Date.now() - c._t < 3600e3)) return c;
      if (!host || PROT.isLocal(host)) return null;
      const p = await PROT.probeCert(host).catch(() => null); if (p) { p._t = Date.now(); this.certs.set(host, p); }
      return p || c || null;
    };
    // 1.7.5 (perso) : « Autoriser cet élément sur ce site » (au lieu de couper tout le bloqueur)
    ipcMain.handle('br:adAllow', (_e, host, url, on = true) => {
      const h = String(host || '').replace(/^www\./, ''); const u = PROT.stripQ(url); if (!h || !/^https?:/.test(u)) return false;
      const m = { ...(this.B().adAllow || {}) }; const L = new Set(m[h] || []); on ? L.add(u) : L.delete(u);
      if (L.size) m[h] = [...L]; else delete m[h]; this.settings.data.browser.adAllow = m; this.settings.set({}); return true;
    });
    // 1.7.5 (perso) : onglets privés verrouillés (barre du navigateur)
    ipcMain.handle('br:lockState', () => { const L = this.lock.cfg(); return { on: !!L.on, private: this.lock.locked('private'), passwords: this.lock.locked('passwords'), history: this.lock.locked('history') }; });
    ipcMain.handle('br:lockTouch', (_e, kind) => { if (kind === 'private' && !this.lock.at.private) this.lock.touch('private'); return true; });
    // 1.7.5 (perso) : déverrouillage depuis le navigateur (onglets privés, et aussi mots de passe / historique du panneau latéral)
    ipcMain.handle('br:unlock', (_e, kind, pin) => { const k = ['private', 'passwords', 'history'].includes(kind) ? kind : 'passwords'; return this.lock.unlock(k, pin, TT('DrYAE veut afficher les onglets privés')); });
    if (!this._lockTimer) {
      const relock = () => { this.wc?.send('lock-changed'); try { this.uiAll?.().forEach(w => w !== this.wc && w.send('lock-changed')); } catch {}
        for (const wc of webContents.getAllWebContents()) { try { if (!wc.isDestroyed() && /^dryae:\/\/(passwords|history)/.test(wc.getURL())) wc.reload(); } catch {} } };
      this._lockTimer = setInterval(() => { let idle = 0; try { idle = require('electron').powerMonitor.getSystemIdleTime(); } catch {} if (this.lock.idle(idle)) relock(); }, 20e3); this._lockTimer.unref?.();
      try { require('electron').powerMonitor.on('lock-screen', () => { if (this.lock.cfg().on) { this.lock.relock(); relock(); } }); } catch {}
    }
    ipcMain.handle('br:certBadge', async (_e, host) => PROT.certBadge(await this.certOf(host)));
    ipcMain.handle('br:sitePerms', async (_e, host) => ({ host, cert: await this.certOf(host), perms: Object.fromEntries(PERM_KINDS.map(k => [k, k === 'popups' ? ((this.B().popupsAllowed || []).includes(host) ? 'allow' : this.B().blockPopups ? 'block' : 'allow') : this.permOf(host, k)])), cookieRefuse: !(this.B().cookieRefuseOff || []).includes(host), js: PROT.siteRule(this.B().siteJs, host) || 'allow', images: PROT.siteRule(this.B().siteImg, host) || 'allow', httpsOnly: !!this.B().httpsOnly, sniff: (this.B().siteSniff || {})[String(host).replace(/^www\./, '')] || '', tpcOn: !!this.B().blockThirdPartyCookies, tpcAllowed: (this.B().tpcAllow || []).includes(String(host).replace(/^www\./, '')) }));
    ipcMain.handle('br:setSitePerm', (_e, host, kind, v) => {
      if (kind === 'popups') { const s = new Set(this.B().popupsAllowed || []); v === 'allow' ? s.add(host) : s.delete(host); this.settings.set({ browser: { popupsAllowed: [...s] } }); return true; }
      // 1.7.5 : JavaScript et images, site par site
      if (kind === 'js' || kind === 'images') { const key = kind === 'js' ? 'siteJs' : 'siteImg'; const m = { ...(this.B()[key] || {}) }; const h = String(host).replace(/^www\./, ''); if (v === 'block') m[h] = 'block'; else delete m[h]; this.settings.data.browser[key] = m; this.settings.set({}); /* remplacement entier : set() fusionne et ne retirerait pas un site */ return true; }
      // 1.7.5 (perso) : types de fichiers à détecter sur ce site ; cookies des autres sites autorisés sur ce site
      if (kind === 'sniff') { const m = { ...(this.B().siteSniff || {}) }; const h = String(host).replace(/^www\./, ''); const t = String(v || '').toLowerCase().split(/[,\s.;]+/).filter(x => /^[a-z0-9]{1,8}$/.test(x)).join(','); if (t) m[h] = t; else delete m[h]; this.settings.data.browser.siteSniff = m; this.settings.set({}); return t; }
      if (kind === 'tpc') { const h = String(host).replace(/^www\./, ''); const s = new Set(this.B().tpcAllow || []); v ? s.add(h) : s.delete(h); this.settings.data.browser.tpcAllow = [...s]; this.settings.set({}); return true; }
      if (kind === 'cookieRefuse') { const s = new Set(this.B().cookieRefuseOff || []); v ? s.delete(host) : s.add(host); this.settings.set({ browser: { cookieRefuseOff: [...s] } }); return true; }
      this.setPerm(host, kind, v); return true;
    });
    ipcMain.handle('br:clearSiteData', async (_e, host, incognito) => {
      const ses = session.fromPartition(incognito ? PART_PRIV : PART);
      for (const o of [`https://${host}`, `http://${host}`]) await ses.clearStorageData({ origin: o }).catch(() => {});
      const cks = await ses.cookies.get({}).catch(() => []);
      for (const c of cks) if (c.domain && (host === c.domain.replace(/^\./, '') || host.endsWith(c.domain.startsWith('.') ? c.domain : '.' + c.domain))) await ses.cookies.remove(`http${c.secure ? 's' : ''}://${c.domain.replace(/^\./, '')}${c.path}`, c.name).catch(() => {});
      return true;
    });
    ipcMain.handle('reader:pref', (_e, p = {}) => { const R = { size: Math.max(13, Math.min(34, +p.size || 19)), theme: ['light', 'sepia', 'dark'].includes(p.theme) ? p.theme : 'light', width: Math.max(480, Math.min(1100, +p.width || 720)), font: ['sans', 'serif', 'easy'].includes(p.font) ? p.font : 'sans', rate: Math.max(0.5, Math.min(2.5, +p.rate || 1)) }; this.settings.set({ browser: { reader: R } }); return R; });
    // article de la page (mode lecture, lecture à voix haute) : Readability (Mozilla, Apache-2.0) exécuté à part de la page
    ipcMain.handle('br:article', async (_e, wcId) => {
      const wc = webContents.fromId(wcId); if (!wc || wc.isDestroyed()) return null;
      if (!this._rd) this._rd = fs.readFileSync(require.resolve('@mozilla/readability/Readability.js'), 'utf8');
      const code = this._rd + `;(() => { try { const a = new Readability(document.cloneNode(true), { charThreshold: 250 }).parse(); return a ? { title: a.title, html: a.content, text: a.textContent, byline: a.byline, site: a.siteName, lang: a.lang || document.documentElement.lang || '', dir: a.dir || '' } : null; } catch (e) { return null; } })()`;
      try { return await wc.executeJavaScriptInIsolatedWorld(1002, [{ code }]); } catch (e) { console.error("article", e.message); return null; }
    });
    ipcMain.handle('lights:global', (e, on) => {
      on = !!on; if (this.lightsGlobal === on) return on;
      this.lightsGlobal = on;
      for (const wc of webContents.getAllWebContents()) { try { if (wc !== e.sender && !wc.isDestroyed() && wc.getType() === 'webview' && /^https?:/.test(wc.getURL())) wc.send('dryae-cmd', { cmd: 'lights-sync', on }); } catch {} }
      this.wc?.send('lights-global', on);
      return on;
    });
    ipcMain.handle('lights:night', (e, on) => {
      const host = docHost(e.senderFrame.url);
      const L = { ...(this.B().lights || {}) }; const s = new Set(L.nightHosts || []);
      on ? s.add(host) : s.delete(host); L.nightHosts = [...s];
      this.settings.set({ browser: { lights: L } }); return on;
    });
    // traducteur de scans : lecture du texte d'une image puis traduction
    // modèles de lecture supplémentaires (coréen, russe, arabe, thaï, hindi…)
    require('./paddle-ocr').setDir(path.join(this.userDir, 'ocr-models')); require('./ocr-pool').setDir(path.join(this.userDir, 'ocr-models'));
    ipcMain.handle('scan:models', () => { const PO = require('./paddle-ocr'); const have = PO.installed(); return Object.entries(PO.EXTRA).map(([id, m]) => ({ id, label: m.label, size: m.size, installed: have.includes(id), busy: !!this.modelDl?.[id] })); });
    ipcMain.handle('scan:modelGet', async (e, id) => {
      const PO = require('./paddle-ocr'); this.modelDl = this.modelDl || {};
      if (this.modelDl[id]) return this.modelDl[id];
      const snd = v => { for (const w of [e.sender, this.wc]) try { if (w && !w.isDestroyed()) w.send('scan-model', { id, ...v }); } catch {} };
      this.modelDl[id] = PO.download(id, p => snd({ p })).then(() => { snd({ done: true }); return true; }, err => { snd({ error: String(err.message || err) }); throw err; }).finally(() => { delete this.modelDl[id]; });
      return this.modelDl[id];
    });
    ipcMain.handle('scan:modelDel', (_e, id) => { require('./paddle-ocr').removeModel(id); return true; });
    // correction d'une bulle à la main : gardée avec l'image (la page revue plus tard garde la correction)
    // image gardée pour améliorer le traducteur : enregistrée sur le PC (Documents\DrYAE\Images à améliorer), rien n'est envoyé
    ipcMain.handle('scan:keep', async (_e, key, blocks) => {
      const R = this._scanImgs || new Map(); const k0 = String(key).split('|')[0], it = R.get(String(key)) || [...R.entries()].reverse().find(([k]) => k0 && k.split('|')[0] === k0)?.[1];
      if (!it) return { ok: false };
      const dir = path.join(app.getPath('documents'), 'DrYAE', 'Images à améliorer');
      await fsp.mkdir(dir, { recursive: true });
      const st = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
      const ext = it.buf ? (it.buf[0] === 0xff ? 'jpg' : /^RIFF/.test(it.buf.subarray(0, 4).toString('latin1')) ? 'webp' : 'png') : 'png';
      await fsp.writeFile(path.join(dir, st + '.' + ext), it.buf || it.img.toPNG());
      const lines = (Array.isArray(blocks) ? blocks : []).slice(0, 200).map((b, i) => `${i + 1}. ${String(b && b.text || '').slice(0, 500)}\n   → ${String(b && b.tr || '').slice(0, 500)}`);
      await fsp.writeFile(path.join(dir, st + '.txt'), (it.page ? 'Page : ' + it.page + '\n\n' : '') + lines.join('\n') + '\n', 'utf8');
      return { ok: true, dir };
    });
    ipcMain.handle('scan:edit', (_e, key, i, patch) => {
      const c = this.scanCache().get(key); if (!c || !c.blocks[i]) return false;
      if (typeof patch.text === 'string') c.blocks[i].text = patch.text.slice(0, 2000);
      if (typeof patch.tr === 'string') c.blocks[i].tr = patch.tr.slice(0, 2000);
      c.blocks[i].edited = true;
      this.scanCache().set(key, c, true); return true;
    });
    // retraduire une bulle : avec le lexique et les mots « jamais traduits » (1.7.0)
    ipcMain.handle('scan:retranslate', async (_e, text, to, lang) => {
      const S = this.B().scan || {};
      // 1.7.2 : mots de jeux et de fantasy gardés tels quels sans avoir à les mettre dans le lexique (« MANA » devenait « MANIA »)
      const BASE_NEVER = ['MANA', 'HP', 'MP', 'EXP', 'XP', 'SP', 'NPC', 'PNJ', 'RPG', 'MMORPG', 'DPS', 'AOE', 'BUFF', 'DEBUFF', 'COOLDOWN'];
      const gl = (S.glossary || []).filter(x => x && x.s && x.t && !x.n), never = [...(S.glossary || []).filter(x => x && x.n && x.s).map(x => x.s), ...BASE_NEVER];
      const SQ = (() => { try { return require('./scan-fix').squeeze; } catch { return t => t; } })();
      const p = M.protect(SQ(String(text || ''), lang || ''), lang || 'en', never, gl);
      const r = (await M.translate([p.t], to || S.target || target(), 'auto', this.scanTr())).texts[0] || '';
      return M.unprotect(r, p.keep);
    });
    // 1.7.2 : « Signaler cette traduction » : signalement GitHub prérempli (texte lu et traduction seulement), envoyé par l'utilisateur
    // 1.7.3 : aucune image trouvée par le Traducteur de scans : signalement prérempli (relu par l'utilisateur avant l'envoi)
    ipcMain.handle('scan:noImages', async () => {
      const T = global.DRYAE_T || (x => x);
      try { await require('./bugreport').open(T('Traducteur de scans : aucune image trouvée sur cette page'), T('Le Traducteur de scans n\'a trouvé aucune image à traduire sur cette page.') + '\n\n' + T('Qu\'est-ce qui aurait dû être traduit ?') + '\n…\n\n' + T('Autre chose à savoir ?') + '\n…'); return true; } catch { return false; }
    });
    ipcMain.handle('scan:report', async (_e, o) => { try { const r = await require('./bugreport').translation(o || {}); return r?.kept ? 'kept' : !!r; } catch { return false; } });
    // lexique : « mot d'origine » -> « traduction voulue » (noms des personnages, mots de la série)
    ipcMain.handle('scan:glossary', (_e, list) => {
      if (Array.isArray(list)) this.settings.set({ browser: { scan: { ...(this.B().scan || {}), glossary: list.filter(x => x && x.s && x.t && !SCAN_COMMON.test(String(x.s).trim())).slice(0, 500).map(x => ({ s: String(x.s).slice(0, 100), t: String(x.t).slice(0, 100), ...(x.n ? { n: true } : {}) })) } } });
      if (Array.isArray(list)) this.pushCfg();
      return (this.B().scan || {}).glossary || [];
    });
    // traduction IA des scans : réglages (la clé est chiffrée par Windows quand c'est possible)
    // 1.7.0 : pages traduites enregistrées en .cbz ou en PDF (choix du fichier par l'utilisateur)
    ipcMain.handle('scan:export', async (e, o) => {
      if (!o || !Array.isArray(o.pages) || !o.pages.length || o.pages.length > 2000) return { error: 'rien à enregistrer' };
      const T = global.DRYAE_T || (x => x), fmt = o.fmt === 'pdf' ? 'pdf' : 'cbz';
      const base = String(o.name || 'chapitre').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) || 'chapitre';
      // 1.7.3 : « Dossier d'images » : un dossier « nom (traduit) » avec page 001.jpg, page 002.jpg…
      if (o.fmt === 'dir') {
        const r = await dialog.showOpenDialog(this.win, { title: T('Choisir où créer le dossier des images'), defaultPath: app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
        if (r.canceled || !r.filePaths?.[0]) return {};
        let dir = path.join(r.filePaths[0], base + ' (' + T(o.original ? 'original' : 'traduit') + ')');
        for (let k = 2; fs.existsSync(dir) && k < 100; k++) dir = path.join(r.filePaths[0], base + ' (' + T(o.original ? 'original' : 'traduit') + ') ' + k);
        await fsp.mkdir(dir, { recursive: true });
        const n = String(o.pages.length).length < 3 ? 3 : String(o.pages.length).length;
        for (let i = 0; i < o.pages.length; i++) { const b = Buffer.from(o.pages[i]), ext = b[0] === 0x89 && b[1] === 0x50 ? 'png' : 'jpg'; await fsp.writeFile(path.join(dir, T('page') + ' ' + String(i + 1).padStart(n, '0') + '.' + ext), b); }
        return { file: dir, dir: true };
      }
      const r = await dialog.showSaveDialog(this.win, { title: T(o.original ? 'Enregistrer les pages originales' : 'Enregistrer les pages traduites'), defaultPath: path.join(app.getPath('documents'), base + ' (' + T(o.original ? 'original' : 'traduit') + ').' + fmt), filters: [fmt === 'pdf' ? { name: 'PDF', extensions: ['pdf'] } : { name: 'BD (.cbz)', extensions: ['cbz'] }] });
      if (r.canceled || !r.filePath) return {};
      const bufs = o.pages.map(p => Buffer.from(p));
      if (fmt === 'cbz') { await fsp.writeFile(r.filePath, require('./docx-lite').zip(bufs.map((b, i) => [String(i + 1).padStart(4, '0') + '.jpg', b]))); }
      // 1.7.1 : une page par image, à la taille de l'image (avant : pages A4 avec une page blanche entre deux images)
      else await fsp.writeFile(r.filePath, require('./pdf-images').imagesToPdf(bufs).pdf);
      return { file: r.filePath };
    });
    // 1.7.1 : page d'un chapitre pas affichée par le lecteur (lecture page par page) : récupérée pour l'enregistrement
    ipcMain.handle('scan:page', async (e, o) => {
      if (!o || !/^https?:/.test(o.src || '')) return null;
      try {
        const ses = e.sender.session || this.win.webContents.session;
        const ac = new AbortController(), t = setTimeout(() => ac.abort(), 30000);
        (this.ownFetch ||= new Set()).add(o.src);
        const r = await ses.fetch(o.src, { signal: ac.signal, headers: { Referer: refFor(o.src, o.page) } }).finally(() => { clearTimeout(t); this.ownFetch.delete(o.src); });
        if (!r.ok || !/^image\//.test(r.headers.get('content-type') || 'image/')) return null;
        const b = Buffer.from(await r.arrayBuffer()); return b.length > 60 * 1024 * 1024 ? null : b;
      } catch { return null; }
    });
    // police « bande dessinée » des bulles traduites (Comic Neue, licence SIL OFL 1.1)
    ipcMain.handle('scan:font', () => { try { return fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'fonts', 'comic-neue', 'comic-neue-latin-700-normal.woff2')); } catch { return null; } });
    ipcMain.handle('scan:cancel', e => require('./ocr-pool').cancel(e.sender.id));
    ipcMain.handle('scan:image', async (e, o) => {
      if (!this.modOn('scan')) throw new Error('Traducteur de scans désactivé');
      if (o.region && o.rect) { o.src = ''; o.data = null; } // capture d'une zone choisie à l'écran
      const wc = e.sender; const S = this.B().scan || {};
      let buf = null, scale = 1;
      if (o.data) buf = Buffer.from(o.data);
      else if (/^https?:/i.test(o.src || '')) {
        try { const r = await wc.session.fetch(o.src, { headers: { Referer: refFor(o.src, o.page) } }); if (r.ok && /^image\//.test(r.headers.get('content-type') || 'image/')) buf = Buffer.from(await r.arrayBuffer()); } catch {}
      }
      const { nativeImage } = require('electron');
      let img = buf ? nativeImage.createFromBuffer(buf) : null;
      // WebP, AVIF… : décodés par le moteur du navigateur (l'image entière, pas seulement la partie visible)
      if (buf && (!img || img.isEmpty())) img = await this.decodeImage(buf).catch(() => null);
      if (!img || img.isEmpty()) {
        // image illisible directement (protection) : on lit la partie visible à l'écran
        if (!o.rect || o.rect.w < 50 || o.rect.h < 30) throw new Error('Image inaccessible');
        // 1.6.9 : capture haute définition — la zone est redessinée 2 à 3 fois plus grande par le moteur du navigateur
        // (l'image affichée est souvent réduite par le site : on retrouve presque la netteté du fichier d'origine)
        img = await this.hdCapture(wc, o.rect, o.natural).catch(() => null);
        if (!img || img.isEmpty()) img = await wc.capturePage({ x: Math.max(0, Math.round(o.rect.x)), y: Math.max(0, Math.round(o.rect.y)), width: Math.round(o.rect.w), height: Math.round(o.rect.h) });
        img = unveil(img, o.veil);
        if (img.isEmpty()) throw new Error('Image inaccessible');
        scale = 0;
      }
      let join = null;
      if (o.join && scale !== 0) { try { join = await this.scanJoin(wc, img, o); if (join) img = join.img; } catch (er) { LOGW('scan', 'tranches', er.message); join = null; } }
      const src = o.lang && /^[a-z_]+$/.test(o.lang) ? o.lang : (S.source || 'auto');
      const PO = require('./paddle-ocr'), OP = require('./ocr-pool'), owner = e?.sender?.id || 0;
      // image déjà traduite (même image, mêmes langues) : réponse immédiate, avec les corrections faites à la main
      // 1.7.2 : la clé tient aussi compte du lexique et du tutoiement : un changement est pris en compte tout de suite
      const glk = crypto.createHash('sha1').update(JSON.stringify(S.glossary || []) + (S.tutoie === false ? 'v' : 't')).digest('hex').slice(0, 8);
      const ckey = crypto.createHash('sha1').update(buf || img.toPNG()).digest('hex').slice(0, 20) + '|' + src + '|' + (o.to || S.target || target()) + '|' + glk + '|' + ((this.scanTr()).provider || 'google') + (join ? '|j' + join.key : '') + (S.erase !== false ? '|e' : '');
      // les 20 dernières images lues restent en mémoire (bouton « Garder cette image pour l'améliorer »)
      // 1.7.2 : 12 images au lieu de 20, et l'image décodée n'est gardée que si le fichier d'origine manque (moins de mémoire)
      { const R = this._scanImgs || (this._scanImgs = new Map()); R.delete(ckey); const fb = buf && scale !== 0 ? buf : null; R.set(ckey, { buf: fb, img: fb ? null : img, page: o.page || '' }); while (R.size > 12) R.delete(R.keys().next().value); }
      // 1.7.2 : traductions gardées d'avant la correction des codes « <0xC3><0x87> » : nettoyées à la lecture
      // 1.7.2 : traduction gardée d'avant la correction des mots anglais restés (WHAT, THERE, YOUR…) : refaite
      const stale = c => { if (c.v >= 2) return false; try { const SF = require('./scan-fix'); return (c.blocks || []).some(b => b && !b.edited && b.tr && b.tr !== b.text && SF.leftoverEn(b.text, b.tr).length); } catch { return false; } };
      if (!o.fresh) { const c = this.scanCache().get(ckey); if (c && !stale(c)) return { ...c, blocks: (c.blocks || []).map(b => b && /<0x[0-9a-f]{2}>/i.test(b.tr || '') ? { ...b, tr: require('./local-mt').bytesFix(b.tr) } : b), key: ckey, cached: true }; }
      const modelFor = MODEL_OF_SRC[src];
      let groups, w, needModel = '';
      if (modelFor && PO.installed().includes(modelFor)) {
        // coréen, russe, arabe, thaï… avec le modèle de cette écriture (téléchargé une fois)
        let sz = img.getSize();
        img = upscale(img); sz = img.getSize();
        const bm = img.toBitmap(); for (let i = 0; i < bm.length; i += 4) { const t = bm[i]; bm[i] = bm[i + 2]; bm[i + 2] = t; }
        groups = await OP.readBubbles({ width: sz.width, height: sz.height, data: bm }, { model: modelFor }, owner);
        w = sz.width;
      } else if (M.PADDLE_LANGS.includes(src)) {
        // lecture « automatique » (modèle multilingue) : la langue n'a pas besoin d'être choisie
        let sz = img.getSize();
        img = upscale(img); sz = img.getSize();
        const bm = img.toBitmap(); // BGRA
        for (let i = 0; i < bm.length; i += 4) { const t = bm[i]; bm[i] = bm[i + 2]; bm[i + 2] = t; }
        const RGBA = { width: sz.width, height: sz.height, data: bm };
        groups = await OP.readBubbles(RGBA, {}, owner);
        w = sz.width;
        // 1.7.0 : page en lettres latines (anglais, français…) et modèle « langues latines » absent : il est
        // téléchargé en arrière-plan une seule fois (8 Mo, même source que le modèle de base). Il lit bien mieux
        // ces bulles (« DOJO » au lieu de « 0O30 », moins de U/L et G/6) ; les pages suivantes l'utilisent.
        try {
          const lat = groups.filter(g => /[A-Za-z]{2}/.test(g.text) && !/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(g.text)).length;
          if (lat >= 2 && lat >= groups.length * 0.7 && !PO.installed().includes('latin') && !this._latinDl && this.B().scan?.autoLatin !== false) {
            this._latinDl = PO.download('latin').then(() => LOGW('ocr', 'modèle langues latines installé')).catch(e => { LOGW('ocr', 'latin', e.message); this._latinDl = null; });
          }
        } catch {}
        // langue reconnue → si le modèle multilingue ne connaît pas ses accents (vietnamien, coréen…),
        // les bulles sont relues avec les données de cette langue (téléchargées la première fois)
        if (groups.length && src === 'auto') {
          try {
            // 1.7.2 : langue reconnue sur le PC (avant : en envoyant le texte au traducteur en ligne)
            const guess = { from: require('./local-mt').detect(groups.map(g => g.text).join('\n').slice(0, 2000)) };
            const lg = String(guess.from || '').split('-')[0], xm = PO.EXTRA_OF[lg];
            const fix = M.OCR_FIX[lg];
            // écriture qui a son propre modèle (coréen, russe…) : relecture avec lui s'il est installé, sinon on le propose
            if (xm && groups.model !== xm && PO.installed().includes(xm)) { groups = await OP.readBubbles(RGBA, { model: xm }, owner); }
            else if (xm && groups.model !== xm) needModel = xm;
            if (fix && !(xm && PO.installed().includes(xm))) {
              const pad = 6, texts = await M.readRegions(img.toPNG(), fix, groups.map(g => ({ x0: g.x0 - pad, y0: g.y0 - pad, x1: g.x1 + pad, y1: g.y1 + pad })));
              groups = groups.map((g, i) => (texts[i] ? { ...g, text: texts[i] } : g));
              o.lang = fix;
            }
          } catch {}
        }
      } else {
        // autres écritures (coréen, thaï, arabe, cyrillique…) : lecture classique
        const sz = img.getSize();
        if (sz.width < 1100) img = img.resize({ width: sz.width * 2, quality: 'best' });
        w = img.getSize().width;
        groups = await M.readImage(img.toPNG(), src + (S.withEng && !/^eng/.test(src) ? '+eng' : ''));
      }
      // tranches de webtoon collées : seules les bulles dont le centre est dans cette tranche sont gardées
      if (join && groups.length) { const f = w / join.img.getSize().width, a = join.top * f, b = (join.top + join.h) * f; const kept = groups.filter(g => { const cy = (g.y0 + g.y1) / 2; return cy >= a && cy < b; }); for (const k of Object.keys(groups)) if (!/^\d+$/.test(k)) kept[k] = groups[k]; groups = kept; }
      if (!groups.length) return { blocks: [], w, needModel, ...(join ? { join: { top: join.top * (w / join.img.getSize().width), H: join.H * (w / join.img.getSize().width) } } : {}), unreadable: (groups.unread || 0) >= 3 && !groups.model };
      // 1.7.2 : page de texte (crédits, message hors bulles sur un fond de deux couleurs) : lignes reconstituées dans
      // l'ordre, paragraphes traduits en entier, chaque ligne réécrite à sa place, à sa taille et dans sa couleur
      try { const isz = img.getSize(); if (isz.width === w && scale !== 0) { const before = groups; groups = require('./textpage').relayout(groups, { width: isz.width, height: isz.height, data: img.toBitmap() }, nativeImage); if (groups !== before && groups.lang === 'en') { const SFp = require('./scan-fix'); groups = groups.map(g => g.layout === 'lines' ? { ...g, text: SFp.fixParts(g.parts) } : g); } } } catch (e) { LOGW('ocr', 'mise en page', e.message); }
      // 1.7.3 : texte écrit sur le dessin (hors bulle, fond qui n'est pas uni) : les lettres sont effacées et le dessin refait
      // dessous (réglage « Effacer le texte écrit sur le dessin », activé par défaut)
      if (S.erase !== false) try { const isz = img.getSize(); if (isz.width === w && scale !== 0) groups = require('./textpage').erasePatches(groups, { width: isz.width, height: isz.height, data: img.toBitmap() }, nativeImage); } catch (er) { LOGW('scan', 'effacement', er.message); }
      // 1.7.0 : page en anglais ou en français lue sans le modèle « langues latines » : DrYAE propose de le télécharger
      if (!needModel && (groups.lang === 'en' || groups.lang === 'fr') && !require('./paddle-ocr').installed().includes('latin')) needModel = 'latin';
      const usedModel = groups.model || '', quality = groups.quality ?? 1, odd = groups.odd || 0, pageLang = groups.lang || '', credPage = !!groups.credits;
      // couleurs des bulles telles que le navigateur les affiche (image avec un profil de couleur : ProPhoto, Adobe RGB…)
      if (buf && scale !== 0) { try { const dc = require('./icc').displayColor(buf); if (dc) for (const g of groups) if (g.bg) g.bg = dc(g.bg); } catch {} }
      groups = readingOrder(groups);
      // langue d'arrivée : celle choisie (par défaut celle du traducteur) ; texte déjà dans cette langue → 2e langue
      // toutes les bulles de l'image partent ensemble, dans l'ordre de lecture (le traducteur a le contexte),
      // et les mots du lexique sont remplacés avant (noms des personnages, mots propres à la série)
      // 1.7.2 : jamais « ne pas traduire » ni lexique pour les petits mots courants (THIS, THAT, WHAT, YOUR…) : sinon
      // « AT THIS RATE » devenait « Au taux THIS » (entrée ajoutée par erreur au lexique)
      const COMMON = SCAN_COMMON;
      const gl = (S.glossary || []).filter(x => x && x.s && x.t && !x.n && !COMMON.test(String(x.s).trim())), never = (S.glossary || []).filter(x => x && x.n && x.s && !COMMON.test(String(x.s).trim())).map(x => x.s);
      // 1.7.1 : mots entiers seulement (pour l'IA) ; pour la traduction habituelle, le lexique passe par protect()
      // 1.7.2 : mots du monde des scans vers le français : « SCAN » reste « SCAN » (pas « ANALYSE »), « SCANLATION » → SCANTRAD
      if (/^fr/.test(String(o.to || S.target || target()))) { for (const x of [{ s: 'scanlations', t: 'scantrads' }, { s: 'scanlation', t: 'scantrad' }, { s: 'this scan', t: 'ce scan' }, { s: 'these scans', t: 'ces scans' }]) if (!gl.some(y => y.s.toLowerCase() === x.s)) gl.push(x); for (const n of ['scans', 'scan']) if (!never.some(y => y.toLowerCase() === n)) never.push(n); }
      const prep = t => M.glossApply(t, gl);
      let to = o.to || S.target || target();
      // texte lu remis en forme (majuscules, points de suspension) ; pour la traduction, en minuscules « normales »
      const cl = groups.map(g => M.cleanScan(g.text));
      groups = groups.map((g, i) => ({ ...g, text: cl[i].text, caps: cl[i].caps }));
      // 1.7.2 : page en anglais : accents inventés par la lecture retirés (« DANTÓN » → DANTON)
      if (pageLang === 'en') { try { const EA = require('./scan-fix').enAccents; groups = groups.map(g => ({ ...g, text: EA(g.text) })); } catch {} }
      // 1.7.2 : mots coupés en fin de ligne au tiret mal lu (« SPIRI2 TUAL »), « MANIA » pour MANA
      if (pageLang === 'en') { try { const JB = require('./scan-fix').joinBroken; groups = groups.map(g => ({ ...g, text: JB(g.text) })); } catch {} }
      // 1.7.2 : fin de mot lue comme une petite zone à part (« CORE EXCI SPIRAL » + « TATION ») : remise dans son mot
      if (pageLang === 'en') { try { groups = require('./scan-fix').joinGroups(groups); } catch {} }
      let learnedNames = [];
      // noms de la série (appris sur ce site) : « TSUKLMOGAMI » → TSUKUMOGAMI quand ce nom a déjà été bien lu souvent
      try {
        const SF = require('./scan-fix'); const host = (() => { try { return new URL(o.page).hostname; } catch { return ''; } })();
        // 1.7.1 : aussi pour les BD et mangas en français (« TIFAlNE » → TIFAINE quand TIFAINE a déjà été bien lu souvent)
        if (host && (pageLang === 'en' || pageLang === 'fr')) { const NM = this.scanNames(); const names = NM.get(host); try { learnedNames = Object.keys(names || {}).filter(k => names[k] >= 4 && k.length >= 4 && !SF.badName(k) && !SCAN_COMMON.test(k)); } catch {} groups = groups.map(g => ({ ...g, text: SF.fixNames(g.text, names, pageLang) })); SF.learnNames(groups.map(g => g.text), names, pageLang); NM.save(); }
      } catch {}
      // cris et onomatopées (AHHH, HEHE, FUFU, HMM…) : gardés tels quels, pas traduits
      const keep = groups.map(g => M.interjection(g.text));
      // 1.7.1 : tableau ou liste de noms hors des bulles (résultats d'un tournoi, crédits en colonnes) : petites cases
      // alignées en colonne. Elles ne sont ni traduites ni recouvertes (avant : « FOX MASK » → « PURÉE DE RENARD »
      // et des cases grises posées les unes sur les autres)
      const table = M.tableCells(groups); table.forEach((t, i) => { if (t) keep[i] = true; });
      // 1.7.2 : crédits des équipes, adresses de sites et de Discord : toujours laissés en original ; page de crédits entière
      // aussi. Mais les notes pour le lecteur (« NB : », « N.B. », « T/N : », « TL NOTE ») sont toujours traduites.
      try {
        const SFc = require('./scan-fix');
        groups.forEach((g, i) => {
          // 1.7.2 : paragraphe d'une page de texte : traduit sauf liste de crédits (avant : un seul mot « SCANLATION » ou « credit » le gardait en anglais)
          const r = g.layout === 'lines' ? SFc.linesRule(g.text) : SFc.outsideRule(g.text, { credPage, bubble: !!g.bubble });
          if (r === 'note') { keep[i] = false; table[i] = null; } else if (r === 'keep') keep[i] = true;
        });
      } catch {}
      // cris et noms dans une phrase : marques [1], [2]… recopiées par le traducteur puis remplacées (jamais traduits)
      // 1.7.0 : lettres répétées pour crier (ATTENNNNNTION, VAAAAS Y, REAAALLY) ramenées au vrai mot avant
      // la traduction (sinon le mot inconnu était pris pour un nom et laissé tel quel)
      const SQ = (() => { try { return require('./scan-fix').squeeze; } catch { return t => t; } })();
      // 1.7.2 : noms des personnages appris sur ce site (vus souvent, absents du dictionnaire) : jamais traduits
      // 1.7.2 : honorifiques japonais traduits (-SAN, -KUN… retirés ; ONII-CHAN → grand frère ; SENSEI → professeur)
      const HON = t => (pageLang === 'en' && !/^ja/.test(String(to)) ? M.honorifics(t) : t);
      const prot = groups.map(g => M.protect(HON(SQ(g.text, /^(en|fr)$/.test(pageLang) ? pageLang : '')), pageLang, [...never, ...learnedNames.filter(n => !never.some(x => x.toUpperCase() === n)), ...(g.layout === 'lines' ? (() => { try { return require('./scan-fix').linkTerms(g.text); } catch { return []; } })() : [])], gl));
      // 1.7.2 : « & » entre deux mots anglais = « and » (le traducteur le comprenait mal : « THEIR WORK & STOP READING »)
      const mt = () => groups.map((g, i) => { const f = M.forMT(prot[i].t, g.caps, pageLang); return pageLang === 'en' ? f.replace(/(\p{L})\s+&\s+(\p{L})/gu, '$1 and $2').replace(/\bfan-worked\b/gi, m => m === m.toUpperCase() ? 'FAN-MADE' : 'fan-made') : f; });
      // 1.7.2 : la traduction IA (Gemini) est retirée : jamais de bons résultats
      let tr = null; const ai = '', aiWhy = '';
      if (!tr) {
        tr = await M.translate(mt(), to, 'auto', this.scanTr());
        if (!o.to && same(tr.from, to)) { to = second(to); tr = await M.translate(mt(), to, tr.from, this.scanTr()); }
      }
      // 1.7.2 (signalement de l'utilisateur) : mot anglais resté tel quel dans la traduction française (« THIS FORM IS
      // HARDER! » → « THIS La forme est plus dure ») : la bulle est retraduite phrase par phrase, et aussi en minuscules ;
      // on garde la version où il reste le moins de mots anglais
      if (String(to).split('-')[0] === 'fr' && (tr.from === 'en' || pageLang === 'en') && Array.isArray(tr.texts)) {
        try {
          const SF = require('./scan-fix');
          const kw = i => [...never, ...learnedNames, ...(prot[i].keep || [])];
          const left = (i, t) => SF.leftoverEn(groups[i].text, M.unprotect(t || '', prot[i].keep), kw(i)).length;
          const bad = groups.map((g, i) => keep[i] ? 0 : left(i, tr.texts[i]));
          const plan = [], pieces = [];
          bad.forEach((n, i) => {
            if (!n) return;
            const m = M.forMT(prot[i].t, groups[i].caps, pageLang);
            const ss = m.split(/(?<=[.!?…]+)\s+/).filter(x => x.trim());
            plan.push({ i, from: pieces.length, n: ss.length }); pieces.push(...ss, m.toLowerCase());
          });
          if (plan.length) {
            const r2 = await M.translate(pieces, to, tr.from || 'en', this.scanTr());
            for (const p of plan) {
              let best = tr.texts[p.i], bs = bad[p.i];
              for (const c of [r2.texts.slice(p.from, p.from + p.n).join(' '), r2.texts[p.from + p.n]]) { if (!c) continue; const k = left(p.i, c); if (k < bs) { best = c; bs = k; } }
              tr.texts[p.i] = best;
            }
          }
        } catch {}
      }
      const res = { blocks: groups.map((g, i) => ({ x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1, text: g.text, tr: keep[i] ? g.text : ai === 'ok' ? (tr.texts[i] || '') : M.unprotect(tr.texts[i] || '', prot[i].keep), vertical: g.vertical, bg: g.bg || '', bubble: g.bubble || null, caps: !!g.caps, lh: g.lh || 0, n: g.n || 1, ...(Array.isArray(g.boxes) && g.boxes.length > 1 ? { boxes: g.boxes } : {}), ...(table[i] ? { skip: true } : {}), ...(g.prose ? { prose: true } : {}), ...(g.layout === 'lines' ? { layout: 'lines', slots: g.slots, align: g.align } : {}), ...(g.patches ? { patches: g.patches, ink: g.ink } : {}) })), w, captured: scale === 0, from: tr.from, to, needModel, model: usedModel, ai, aiWhy };
      // 1.7.2 : « Tutoyer dans les scans » (activé par défaut) : vers le français, « vous » devient « tu » quand l'anglais parle à une seule personne
      if (String(to).split('-')[0] === 'fr' && S.tutoie !== false) { try { const TU = require('./tutoie'); res.blocks.forEach(b => { if (b.tr && b.tr !== b.text && b.layout !== 'lines') b.tr = TU.toTu(b.tr, b.text); }); } catch {} }
      // traduction habituelle après un échec de l'IA : gardée sous la clé du traducteur habituel (l'IA reprendra demain)
      const skey = ai && ai !== 'ok' ? ckey.replace(/\|ai$/, '|' + ((this.scanTr()).provider || 'google')) : ckey;
      // 1.7.2 : jamais de codes « <0x..> » dans une bulle, quel que soit le chemin de la traduction
      for (const b of res.blocks || []) if (b && /<0x[0-9a-f]{2}>/i.test(b.tr || '')) b.tr = require('./local-mt').bytesFix(b.tr);
      res.v = 2;
      if (join) { const f = w / join.img.getSize().width; res.join = { top: join.top * f, H: join.H * f }; }
      if (scale !== 0 && ai !== 'error') this.scanCache().set(skey, res, true);
      return { ...res, key: skey };
    });
  }
}

// petite image (page réduite, capture d'écran) : agrandie avant la lecture (lettres de 8 px illisibles sinon)
function upscale(img) {
  const { width: w, height: h } = img.getSize();
  if (w >= 1100) return img;
  // 1.7.2 : image très haute (webtoon) : agrandie moins, pour ne pas dépasser 40 millions de points (environ 160 Mo)
  const k = Math.min(3, 1400 / w, Math.sqrt(40e6 / Math.max(1, w * h)));
  if (k <= 1.05) return img;
  return img.resize({ width: Math.round(w * k), quality: 'best' });
}
// langue choisie pour les images -> modèle de lecture supplémentaire
const MODEL_OF_SRC = { kor: 'korean', kor_vert: 'korean', rus: 'eslav', ukr: 'eslav', bel: 'eslav', bul: 'cyrillic', srp: 'cyrillic', ara: 'arabic', fas: 'arabic', urd: 'arabic', tha: 'th', hin: 'devanagari', mar: 'devanagari', nep: 'devanagari' };
// ordre de lecture des bulles : de haut en bas ; dans une même rangée, de droite à gauche pour un manga
// (texte vertical), sinon de gauche à droite
function readingOrder(gs) {
  const rtl = gs.filter(g => g.vertical).length > gs.length / 2;
  // 1.7.2 : cases repérées sur la page : lecture case par case (bande par bande, de gauche à droite, ou de droite à
  // gauche pour un manga), puis dans chaque case comme avant ; propriétés du tableau (modèle, langue…) gardées
  const P = gs.panels;
  if (Array.isArray(P) && P.length > 1) {
    const cellOf = g => { const cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2; const i = P.findIndex(p => cx >= p.x0 && cx < p.x1 && cy >= p.y0 && cy < p.y1); return i < 0 ? null : P[i]; };
    const bands = new Map();
    for (const g of gs) { const c = cellOf(g); const key = c ? c.band + ':' + c.colIndex : 'x'; if (!bands.has(key)) bands.set(key, { c, items: [] }); bands.get(key).items.push(g); }
    const cells = [...bands.values()].sort((a, b) => { if (!a.c || !b.c) return (a.c ? a.c.y0 : Math.min(...a.items.map(g => g.y0))) - (b.c ? b.c.y0 : Math.min(...b.items.map(g => g.y0))); return a.c.band - b.c.band || (rtl ? b.c.colIndex - a.c.colIndex : a.c.colIndex - b.c.colIndex); });
    const out = cells.flatMap(c => rowsOrder(c.items, rtl));
    for (const k of Object.keys(gs)) if (!/^\d+$/.test(k)) out[k] = gs[k];
    return out;
  }
  const out = rowsOrder(gs, rtl); for (const k of Object.keys(gs)) if (!/^\d+$/.test(k)) out[k] = gs[k]; return out;
}
function rowsOrder(gs, rtl) {
  const s = gs.slice().sort((a, b) => a.y0 - b.y0), rows = [];
  for (const g of s) {
    const r = rows.find(r => g.y0 < r.y1 - Math.min(r.y1 - r.y0, g.y1 - g.y0) * 0.4);
    if (r) { r.items.push(g); r.y1 = Math.max(r.y1, g.y1); } else rows.push({ y0: g.y0, y1: g.y1, items: [g] });
  }
  return rows.flatMap(r => r.items.sort((a, b) => rtl ? b.x1 - a.x1 : a.x0 - b.x0));
}

const PERM_OF = { geolocation: 'geolocation', notifications: 'notifications', 'clipboard-read': 'clipboard', midi: 'midi', 'idle-detection': 'idle' };
const PERM_KINDS = ['camera', 'microphone', 'geolocation', 'notifications', 'clipboard', 'popups', 'midi', 'idle'];
// 1.7.1 : « site » d'une page pour le mode nuit : les fichiers ouverts depuis l'ordinateur comptent comme un seul site
function docHost(u) { u = String(u || ''); if (/^file:/i.test(u)) return 'fichiers'; try { return new URL(u).hostname; } catch { return ''; } }
function isUrlLike(s) { return /^(https?:\/\/|file:\/\/)/i.test(s) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(s); }

module.exports = { WebBrowser, PART, PART_PRIV, UA_DESKTOP, UA_MOBILE };
