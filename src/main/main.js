const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, Notification, nativeImage, Tray, Menu, safeStorage, webContents, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { Settings } = require('./settings');
const LOG = require('./log');
const I18N = require('../shared/i18n');
const LOCALES = require('../shared/locales');
const { Updater } = require('./updater');
let i18n = I18N.create('fr', LOCALES), updater = null;
const T = s => i18n.T(s);
global.DRYAE_T = T;
const { Manager } = require('./manager');
const { WebBrowser } = require('./browser');
const { HlsDownload } = require('./engine/hls');
const tools = require('./tools');
const { isOnlineVideo } = require('./engine/ytdl');
const http = require('http');
const EXT_ID = 'pbgpfnhoilokfcjmfamemnjaddkpmmhf';
const { expandBatch, hostOf, nameFromUrl } = require('./util');
const pages = require('./pages');
pages.registerScheme(); // pages internes dryae:// (à déclarer avant le démarrage)

app.setName('DrYAE');
app.setAppUserModelId('com.dryae.app');
// profils : « --profile=travail » = DrYAE avec ses propres favoris, mots de passe, cookies, historique et téléchargements
// (dossier %APPDATA%\DrYAE\profiles\travail). Le profil principal reste %APPDATA%\DrYAE.
const BASE_DIR = app.getPath('userData');
const PROFILE = (process.argv.find(a => /^--profile=/.test(a)) || '').slice(10).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
if (PROFILE) app.setPath('userData', path.join(BASE_DIR, 'profiles', PROFILE));
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const ASSETS = path.join(__dirname, '..', '..', 'assets');
const UI = path.join(__dirname, '..', 'ui');
let win, tray, settings, manager, browser, quitting = false, psb = null, turbo = null;
const pendingArgs = [];

const enc = s => { try { return safeStorage.isEncryptionAvailable() ? 'e:' + safeStorage.encryptString(s).toString('base64') : 'p:' + s; } catch { return 'p:' + s; } };
const dec = s => { if (!s) return ''; if (s.startsWith('p:')) return s.slice(2); try { return safeStorage.decryptString(Buffer.from(s.slice(2), 'base64')); } catch { return ''; } };

const api = {
  enc, dec,
  notify(title, body, onClick) {
    if (!settings.get().notify || !Notification.isSupported()) return;
    title = T(title); body = T(body);
    const n = new Notification({ title, body, icon: path.join(ASSETS, 'icon.png'), silent: !settings.get().sound });
    if (onClick) n.on('click', onClick);
    n.show();
  },
  async torrentInspect(src, opts) {
    let s = src;
    if (/^https?:/i.test(src) && opts?.cookie) {
      const r = await manager.fetch(src, { headers: manager.buildHeaders({ headers: { Cookie: opts.cookie, Referer: opts.page || '' }, url: src }, {}) });
      if (!r.ok) throw new Error(`Fichier torrent inaccessible (${r.status})`);
      s = Buffer.from(await r.arrayBuffer());
    }
    return manager.torrents.inspect(s, manager.torrentDir);
  },
  torrentAdd(o) {
    return manager.add({ type: 'torrent', url: o.magnet || ('magnet:?xt=urn:btih:' + o.infoHash), torrentFile: o.torrentFile, infoHash: o.infoHash, name: o.name,
      files: (o.files || []).map(f => ({ path: f.path, length: f.length })), selected: o.selected, dir: o.dir, sequential: o.sequential, seedAfter: o.seedAfter, firstLast: !!o.firstLast, top: !!o.top, startNow: o.startNow !== false, schedule: !!o.schedule });
    return true;
  },
  torrentDirs: () => torrentDirs(),
  torrentQuick(src) { const d = manager.add({ type: 'torrent', url: src }); return d && d.duplicate ? d : !!d; },
  quit() { quitting = true; app.quit(); },
  openSettings(sec) { api.showMain(); send('open-settings', sec || ''); },
  // écran d'ouverture choisi (navigateur par défaut, ou gestionnaire)
  showStart() { if (settings.get().startView === 'manager' || !browser) return api.showMain(); if (!win && !browser.lastExtra()) createWindow(); browser.open(); },
  showMain() { if (!win && browser?.lastExtra()) return browser.extraShow(browser.lastExtra(), false); if (!win) createWindow(); if (win.isMinimized()) win.restore(); win.show(); browser?.hideView(); win.focus(); },
  report() { return report(); },
  a11y() { return a11yEff(); },
  ipc(name, ...a) { return IPCF[name]?.(...a); },
  profile() { return PROFILE ? (readProfiles().find(p => p.id === PROFILE) || { id: PROFILE, name: PROFILE }) : null; },
  updateInfo() { try { return updater?.state || {}; } catch { return {}; } },
  openFeedback() { const u = updater?.info(); if (u) shell.openExternal(u.feedbackUrl || u.repoUrl || 'https://github.com'); },
  hasWindow() { return !!win && !win.isDestroyed(); },
  hostWindow() { if (!win) createWindow(); return win; },
  // 1.7.1 : dernier onglet du navigateur fermé : la fenêtre se ferme comme dans un navigateur normal
  // (DrYAE reste près de l'heure pour finir les téléchargements ; sans cette icône, la fenêtre va dans la barre des tâches)
  hideWindow() { if (!win || win.isDestroyed() || quitting) return; if (settings.get().tray && tray) win.hide(); else win.minimize(); },
  onModeChange(m) { send('mode', m); if (m === 'manager') send('reload', manager.views()); },
  setLang(l) { return setLang(l); },
  languages() { return Object.entries(I18N.LANGS).map(([code, v]) => ({ code, name: v.name })); },
  updateInfo() { return updater?.info(); },
  updateCheck() { return updater?.check(); },
  updateInstall() { return updater?.install(); },
  updateVersions() { return updater?.versions().catch(() => []); },
  updateRollback(v) { return updater?.rollback(v); },
  savePassword(host, user, pass) {
    const list = settings.get().passwords.filter(p => p.host !== host);
    list.push({ host, user, pass: enc(pass) });
    settings.set({ passwords: list });
  },
  getPassword(host) {
    const p = settings.get().passwords.find(x => x.host && (host === x.host || host.endsWith('.' + x.host)));
    return p ? { user: p.user, pass: dec(p.pass) } : null;
  },
};

// 1.7.0 : envoyé aussi au gestionnaire de chaque fenêtre ouverte avec « Nouvelle fenêtre » (mêmes données partout)
function send(ch, v) { if (win && !win.isDestroyed()) win.webContents.send(ch, v); try { for (const m of browser?.extraMgrWcs?.() || []) if (!m.isDestroyed()) m.send(ch, v); } catch {} }
// état de la mise à jour : envoyé au gestionnaire, au navigateur et aux pages internes (icône visible partout)
function sendUpd(ch, v) { send(ch, v); try { browser?.wc?.send(ch, v); } catch {} pages.broadcast(ch, v); }

// 1.7.5 : la position mémorisée peut être hors de tout écran (2e moniteur débranché, fenêtre remontée au-dessus du bord…).
// Sans ce garde-fou, la fenêtre revient hors champ à chaque lancement : barre de titre et croix inaccessibles, d'où
// « impossible de fermer, gestionnaire de tâches obligatoire ». On vérifie qu'une bonne partie de la barre de titre reste
// atteignable sur un écran ; sinon on oublie la position (x/y) et Windows recentre la fenêtre sur l'écran principal.
function saneBounds(b) {
  if (!b || typeof b.x !== 'number' || typeof b.y !== 'number') return b || null;
  try {
    const w = b.width || 1240;
    const ok = require('electron').screen.getAllDisplays().some(d => {
      const a = d.workArea;
      const overlapX = Math.min(a.x + a.width, b.x + w) - Math.max(a.x, b.x);
      return overlapX >= 200 && b.y >= a.y - 2 && b.y <= a.y + a.height - 120;
    });
    if (ok) return b;
  } catch {}
  return { width: b.width || 1240, height: b.height || 800, maximized: !!b.maximized };
}

function createWindow() {
  const b = saneBounds(settings.get().winBounds || null);
  win = new BrowserWindow({
    width: b?.width || 1240, height: b?.height || 800, x: b?.x, y: b?.y, minWidth: 480, minHeight: 400, title: 'DrYAE', backgroundColor: '#0d0f14',
    icon: nativeImage.createFromPath(path.join(ASSETS, process.platform === 'win32' ? 'icon.ico' : 'icon.png')), autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(UI, 'preload.js'), contextIsolation: true },
  });
  win.setMenu(null);
  win.loadFile(path.join(UI, 'index.html'));
  // lancé avec Windows (--hidden) : DrYAE reste caché dans les icônes de la barre des tâches, sans ouvrir de fenêtre
  win.once('ready-to-show', () => { try { applyA11y(); } catch {} });
  // 1.7.0 : « prêt à afficher » peut arriver avant la fin du chargement : les fichiers ouverts au lancement (PDF…) attendaient pour rien
  win.webContents.once('did-finish-load', () => setTimeout(flushArgs, 0));
  win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) { if (!browser || (settings.get().startView === 'manager' && !process.argv.includes('--browse') && !docArg(process.argv)) || (!process.argv.includes('--browse') && !docArg(process.argv) && process.argv.some(a => /^magnet:|\.torrent$|^https?:\/\//i.test(a)))) win.show(); else browser.open(); } flushArgs(); });
  win.on('focus', () => send('focus'));
  win.on('show', () => send('reload', manager.views()));
  win.on('restore', () => send('reload', manager.views()));
  // agrandir une fenêtre cachée l'afficherait : au démarrage caché, on agrandit seulement à la première ouverture
  if (b?.maximized) { if (process.argv.includes('--hidden')) win.once('show', () => win.maximize()); else win.maximize(); }
  const saveB = () => { if (!win || win.isMinimized()) return; settings.set({ winBounds: { ...(win.isMaximized() ? settings.get().winBounds || {} : win.getBounds()), maximized: win.isMaximized() } }); };
  win.on('resized', saveB); win.on('moved', saveB); win.on('maximize', saveB); win.on('unmaximize', saveB);
  // 1.7.1 : fermer la fenêtre pendant qu'on est dans le navigateur ferme aussi ses onglets (plus de son en arrière-plan)
  // 1.7.5 : croix du gestionnaire de téléchargements : on revient au navigateur s'il a des onglets, au lieu de tout fermer
  win.on('close', e => {
    if (!quitting && browser?.mainWc && !browser.browserShown) { e.preventDefault(); return browser.showView(); }
    if (!quitting && settings.get().tray && tray) { e.preventDefault(); if (browser?.browserShown) browser.closeMain(); win.hide(); }
  });
  win.on('restore', () => { if (browser?.reopenStart) { browser.reopenStart = false; setTimeout(() => api.showStart(), 0); } });
  win.on('closed', () => { win = null; if (browser) { const wc = browser.mainWc; browser.view = null; browser.win = null; browser._uiReady = false; browser._shown = false; try { wc?.close(); } catch {} } });
}

function createTray() {
  if (tray || !settings.get().tray) return;
  tray = new Tray(nativeImage.createFromPath(path.join(ASSETS, 'tray.png')));
  tray.setToolTip('DrYAE');
  const menu = () => Menu.buildFromTemplate(trMenu([
    { label: 'Ouvrir DrYAE', click: () => api.showStart() },
    { label: 'Gestionnaire de téléchargements', click: () => api.showMain() },
    { label: 'Navigateur DrYAE', click: () => browser.open() },
    { type: 'separator' },
    { label: 'Ajouter depuis le presse-papiers', click: async () => { api.showMain(); let t = ''; try { t = String(await clipboard.readText() || '').trim(); } catch {} send('prompt-add', { url: t }); } },
    { label: 'Tout reprendre', click: () => manager.resumeAll() },
    { label: 'Tout mettre en pause', click: () => manager.pauseAll() },
    { label: 'Limiter la vitesse', type: 'checkbox', checked: settings.get().speedLimitOn, click: i => settings.set({ speedLimitOn: i.checked }) },
    { type: 'separator' },
    { label: 'Quitter', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.setContextMenu(menu());
  settings.on('change', () => tray && tray.setContextMenu(menu()));
  // clic sur l'icône (zone de notification) : ouvre directement le navigateur
  // 1.7.1 : navigateur fermé (dernier onglet ou fenêtre fermée) : on rouvre comme au démarrage (écran choisi dans les paramètres)
  tray.on('click', () => { if (!win || !win.isVisible() || !browser?.mainWc) { if (browser) browser.reopenStart = false; return api.showStart(); } browser.open(); });
}

// --- arguments : magnet:, fichiers .torrent, liens http ---
function handleArgs(argv) {
  for (const a of argv.slice(1)) {
    if (/^magnet:/i.test(a)) pendingArgs.push({ torrent: a });
    else if (/\.torrent$/i.test(a) && fs.existsSync(a)) pendingArgs.push({ torrent: a });
    // 1.7.0 : lien envoyé par Windows (DrYAE navigateur par défaut) : ouvert dans un onglet, pas proposé en téléchargement
    else if (/^https?:\/\//i.test(a) && argv.includes('--browse')) pendingArgs.push({ browse: a });
    // PDF ou page enregistrée ouverts depuis l'Explorateur (« Ouvrir avec », application par défaut) : même sans --browse
    else if (/\.(html?|xhtml|svg|pdf)$/i.test(a) && !a.startsWith('-') && fs.existsSync(a)) pendingArgs.push({ browse: require('url').pathToFileURL(a).href });
    // 1.7.0 : BD et mangas (.cbz, .cbr, .cb7) ouverts avec DrYAE : lecteur de BD
    // 1.7.3 : aussi .cbt, archives (.tar, .gz, .bz2, .lzh, .arj, .cab…), .epub, .tif ; .zip / .rar / .7z seulement par « Ouvrir avec »
    else if (/\.(cb[zr7ta]|zip|rar|7z|tar|tgz|tbz2?|txz|gz|bz2|xz|cab|lzh|lha|arj|epub|tiff?)$/i.test(a) && !a.startsWith('-') && fs.existsSync(a)) pendingArgs.push({ comic: a });
    // 1.7.1 : images ouvertes avec DrYAE (Explorateur, « Ouvrir avec ») : visionneuse des BD, avec les images du même dossier
    else if (/\.(jpe?g|jfif|png|webp|gif|bmp|avif)$/i.test(a) && !a.startsWith('-') && fs.existsSync(a)) pendingArgs.push({ comic: a });
    else if (/^https?:\/\//i.test(a)) pendingArgs.push({ url: a });
    else if (/^--open=dryae:\/\/\w+/i.test(a)) pendingArgs.push({ page: a.slice(7) });
  }
  flushArgs();
}
function flushArgs() {
  if (!win || win.webContents.isLoading()) return;
  while (pendingArgs.length) {
    const a = pendingArgs.shift();
    if (a.page) { const m = /^dryae:\/\/(\w+)/i.exec(a.page); if (m) browser?.openPage(m[1].toLowerCase()); continue; }
    if (a.browse) { browser?.open(a.browse); continue; }
    if (a.comic) { browser?.openComic(a.comic); continue; }
    api.showMain();
    if (a.torrent) send('prompt-torrent', { src: a.torrent });
    else send('prompt-add', { url: a.url });
  }
}
// clic sur l'icône alors que DrYAE tourne déjà : écran d'ouverture choisi ; un lien ou un torrent ouvre le gestionnaire
const docArg = argv => argv.slice(1).some(a => /\.(html?|xhtml|svg|pdf|cb[zr7ta]|zip|rar|7z|tar|tgz|tbz2?|txz|gz|bz2|xz|cab|lzh|lha|arj|epub|tiff?|jpe?g|jfif|png|webp|gif|bmp|avif)$/i.test(a) && !a.startsWith('-'));
app.on('second-instance', (_e, argv) => { if (argv.includes('--browse') || docArg(argv)) { handleArgs(argv); return; } if (argv.slice(1).some(a => /^magnet:|\.torrent$|^https?:\/\//i.test(a))) api.showMain(); else api.showStart(); handleArgs(argv); });
app.on('open-url', (e, url) => { e.preventDefault(); pendingArgs.push({ torrent: url }); flushArgs(); });

// 1.7.5 (perso) : sons au choix (début, fin, erreur) : bip de DrYAE, son de Windows ou fichier à soi
const soundCache = new Map();
function playSound(kind) {
  const S = settings.get(); if (!S.sound) return;
  const v = (S.sounds || {})[kind] ?? (kind === 'done' ? 'beep' : 'none');
  if (!v || v === 'none') return;
  if (v === 'beep') return send('sound', { beep: kind });
  try {
    if (!soundCache.has(v)) { const st = fs.statSync(v); if (st.size > 5 * 1048576) return; const ext = path.extname(v).slice(1).toLowerCase(); soundCache.set(v, `data:audio/${ext === 'mp3' ? 'mpeg' : ext === 'm4a' ? 'mp4' : ext || 'wav'};base64,` + fs.readFileSync(v).toString('base64')); }
    send('sound', { url: soundCache.get(v) });
  } catch { send('sound', { beep: kind }); }
}
// --- presse-papiers ---
let lastClip = '';
function clipWatch() {
  // Electron 44 : la lecture du presse-papiers est asynchrone (une promesse) dans le processus principal
  setInterval(async () => {
    if (!settings.get().clipboard) return;
    let t = '';
    try { t = String(await clipboard.readText() || '').trim(); } catch { return; }
    if (t === lastClip) return;
    lastClip = t;
    // 1.7.5 (perso) : plusieurs liens copiés d'un coup (liste reçue par WhatsApp, e-mail…) : « Télécharger ces N liens »
    if (t.length < 200000 && !/^(https?:\/\/\S+|magnet:\?\S+)$/i.test(t)) {
      const L = require('./grab').linksInText(t).filter(u => !manager.list.some(d => d.url === u)).slice(0, 500);
      if (L.length >= 2) {
        if (browser?.visible() && browser.wc) browser.wc.send('clip-links', L);
        else api.notify(T('{0} liens copiés').replace('{0}', L.length), 'Cliquez pour choisir ceux à télécharger.', () => { browser.open?.(null, {}); setTimeout(() => browser.wc?.send('clip-links-open', L), 1200); });
      }
      return;
    }
    if (!/^(https?:\/\/\S+|magnet:\?\S+)$/i.test(t) || t.length > 4000) return;
    if (manager.list.some(d => d.url === t)) return;
    send('clip', t);
    // 1.7.5 (perso) : si le navigateur DrYAE est au premier plan, proposer le lien là aussi (toast), pas seulement dans le gestionnaire
    if (browser?.visible() && browser.wc) browser.wc.send('clip-one', t);
    if (!win || !win.isVisible() || !win.isFocused() || browser.visible()) {
      api.notify('Lien copié détecté', t.length > 80 ? t.slice(0, 80) + '…' : t, () => { api.showMain(); t.startsWith('magnet:') ? send('prompt-torrent', { src: t }) : send('prompt-add', { url: t }); });
    }
  }, 1200);
}

// copie de sécurité des données (réglages, liste des téléchargements, historique, favoris, mots de passe)
// faite juste avant une mise à jour ; si un fichier manque ou est illisible au démarrage, il est repris de la copie
const DATA_FILES = ['settings.json', 'downloads.json', 'browser.json', 'web-passwords.json'];
function backupData() {
  const u = app.getPath('userData'), b = path.join(u, 'backup');
  try { fs.mkdirSync(b, { recursive: true }); for (const f of DATA_FILES) { try { JSON.parse(fs.readFileSync(path.join(u, f), 'utf8')); fs.copyFileSync(path.join(u, f), path.join(b, f)); } catch {} } } catch {}
}
function restoreData() {
  const u = app.getPath('userData'), b = path.join(u, 'backup');
  for (const f of DATA_FILES) {
    let ok = false; try { JSON.parse(fs.readFileSync(path.join(u, f), 'utf8')); ok = true; } catch {}
    if (!ok) { try { JSON.parse(fs.readFileSync(path.join(b, f), 'utf8')); fs.copyFileSync(path.join(b, f), path.join(u, f)); } catch {} }
  }
}

app.whenReady().then(async () => {
  LOG.init(app.getPath('userData'), app.getVersion());
  restoreData();
  settings = new Settings(app);
  resolveLanguage();
  i18n = I18N.create(settings.get().lang, LOCALES);
  // 1.7.3 : DrYAE déjà choisi pour les images et les BD : nouveaux formats ajoutés à « Ouvrir avec » (une seule fois)
  try { const df = settings.get().browser?.defaultFiles; if (df && (df.images || df.torrent) && settings.get().filesReg !== '1.7.3') setTimeout(() => require('./defaultbrowser').registerFiles(df).then(() => settings.set({ filesReg: '1.7.3' })).catch(() => {}), 8000); } catch {}
  const userDir = app.getPath('userData');
  // 1.7.3 : sous-titres instantanés (reconnaissance de la parole sur le PC)
  try { require('./asr').init(); } catch (e) { console.error('asr', e.message); }
  // 1.7.3 : bibliothèque « Mes BD » (panneau latéral du navigateur)
  try { let lt = 0; require('./library').init(userDir, () => { clearTimeout(lt); lt = setTimeout(() => { try { browser?.wc?.send('lib-changed'); } catch {} }, 300); }); } catch {}
  manager = new Manager({ userDir, settings, decrypt: dec });
  api.manager = manager;
  // mode turbo : toute la connexion pour DrYAE pendant les gros téléchargements
  turbo = new (require('./turbo').Turbo)(settings, path.join(userDir, 'turbo.json'));
  browser = new WebBrowser({
    main: api, settings, userDir, assetsDir: ASSETS, getPassword: api.getPassword,
    onDownload: (o) => { api.showMain(); send('prompt-add', o); },
    // torrent cliqué dans le navigateur : la fenêtre de choix s'ouvre sur la page, sans quitter le navigateur
    onTorrent: (src, o) => { if (browser?.visible() && browser.wc) browser.wc.send('quick-torrent', { src, ...o }); else { api.showMain(); send('prompt-torrent', { src, ...o }); } },
  });
  await browser.init();
  manager.cookieFileFor = url => browser.cookieFile(url);
  // 1.7.4 : enregistrement d'une vidéo pendant sa lecture (réglage avancé)
  require('./recorder').setup({ settings, manager, notify: () => {}, toast: m => { const t = T(m) !== m ? T(m) : T(m.split(' : ')[0]) + (m.includes(' : ') ? ' : ' + m.split(' : ').slice(1).join(' : ') : ''); send('toast', t); try { browser?.uiAll?.().forEach(w => w.send('toast', t)); } catch {} } });
  manager.online = () => { try { return require('electron').net.isOnline(); } catch { return true; } };
  manager.trash = f => shell.trashItem(f);
  startExtensionServer();
  // 1.7.2 : aider à améliorer DrYAE (avec l'accord de l'utilisateur, question posée une seule fois)
  const BR = require('./bugreport');
  // 1.7.2 : centre des signalements (boîte gardée sur le PC, envoi validé par l'utilisateur, suivi des réponses)
  const RP = new (require('./reports').Reports)({ dir: app.getPath('userData'), settings, T, version: app.getVersion(), online: () => require('electron').net.isOnline(), open: async u => { if (browser?.wc) { browser.open(u); } else shell.openExternal(u); } });
  api.reports = RP;
  const repPush = () => { const c = RP.counts(); browser?.uiAll?.().forEach(w => w.send('reports', c)); try { win?.webContents.send('reports', c); } catch {} try { require('./pages').broadcast('reports', c); } catch {} };
  RP.on('changed', () => { clearTimeout(repPush._t); repPush._t = setTimeout(repPush, 200); });
  const openReports = id => { if (!win) createWindow(); browser.open(); browser.openReports(id); };
  api.openReports = openReports;
  BR.init({ settings, T, version: app.getVersion(), reports: RP, openReports, here: () => browser?.reportHere?.() || Promise.resolve({}), notice: (t, b) => api.notify(t, b, () => openReports()), extra: () => ({ Langue: settings.get().lang, 'Démarrage sur': settings.get().startView }) });
  // connexion revenue : proposer d'envoyer ce qui attendait (jamais tout seul) ; une vérification des réponses par jour
  let wasOnline = true;
  setInterval(() => {
    const on = require('electron').net.isOnline();
    if (on && !wasOnline && RP.list.some(x => x.state === 'queued')) { const n = RP.list.filter(x => x.state === 'queued').length; api.notify(T('Internet est revenu'), T('{0} signalement(s) prêt(s) à envoyer — cliquez pour les voir.').replace('{0}', n), () => openReports()); }
    wasOnline = on;
  }, 30e3).unref?.();
  setTimeout(() => RP.check(false).catch(() => {}), 90e3).unref?.();
  setInterval(() => RP.check(false).catch(() => {}), 3600e3).unref?.();
  setTimeout(() => BR.ask(win && !win.isDestroyed() && win.isVisible() ? win : (BrowserWindow.getFocusedWindow() || null)).catch(() => {}), 6000);
  updater = new Updater({ send: sendUpd, notify: api.notify, T, beforeInstall: () => { browser?.saveStoreSync(); manager?.saveSync(); settings?.save?.(); backupData(); }, auto: () => settings.get().autoUpdateCheck !== false, prefs: { get: () => settings.get().updSkip || null, set: v => settings.set({ updSkip: v }) } });
  updater.init();
  settings.on('change', (_d, patch) => { if (patch.theme) { browser.sendTheme(); try { win?.webContents.send('theme-changed'); } catch {} } if (patch.a11y) applyA11y(); });
  require('electron').nativeTheme.on('updated', () => applyA11y());
  applyA11y();

  manager.on('changed', v => send('changed', v));
  manager.on('progress', v => { if (win && win.isVisible() && !win.isMinimized() && !browser.visible()) send('progress', v); updateTray(v); });
  manager.on('reload', () => send('reload', manager.views()));
  manager.on('torrentPort', p => send('torrent-port', p));
  // mode turbo : s'arrête tout seul quand plus rien ne se télécharge ; peut aussi se lancer tout seul (réglage)
  const busy = () => manager.list.some(d => ['running', 'queued', 'merging'].includes(d.status));
  let turboIdle = 0;
  setInterval(async () => {
    if (!turbo) return; const C = turbo.cfg();
    if (turbo.st.on) {
      global.DRYAE_TURBO = true;
      if (C.stopWhenDone && !busy()) { if (++turboIdle >= 3) { turboIdle = 0; send('turbo', await turbo.stop()); send('toast', T('Mode turbo terminé : tout est revenu comme avant.')); global.DRYAE_TURBO = false; } } else turboIdle = 0;
    } else { global.DRYAE_TURBO = false; if (C.auto && manager.list.some(d => d.status === 'running' && (d.type === 'torrent' || d.size > 300 * 1048576))) send('turbo', await turbo.start()); }
  }, 10000).unref?.();
  manager.on('torrentProbe', p => { send('torrent-probe', p); browser?.wc?.send('torrent-probe', p); });
  manager.on('notice', n => { const body = n.n !== undefined ? T(n.body).replace('{0}', n.n) : n.body; api.notify(n.n !== undefined ? T(n.title) : n.title, body); send('toast', body); });
  manager.on('itemFinished', d => {
    if (d.status === 'done' || d.status === 'seeding') fixDownloadExtension(d).catch(() => {})
      .then(() => securityCheck(d)).catch(e => LOG.write('sécurité', 'erreur', String(e?.message || e)))
      // 1.7.5 (perso) : fichier terminé déplacé vers le dossier choisi (après la vérification de sécurité)
      .then(() => manager.moveFinished(d)).catch(e => LOG.write('déplacer', 'erreur', String(e?.message || e)));
    if (d.status === 'done' && !d._notified) {
      d._notified = true;
      api.notify('Téléchargement terminé', d.name, () => { api.showMain(); });
      playSound('done');
    } else if (d.status === 'error') {
      LOG.write('téléchargement', d.type, `${d.errorCode || ''} ${d.error} (${d.host || ''})`);
      // 1.7.2 : lien qui demande la session du site (pièce jointe de messagerie…) : relancé une fois par le navigateur
      const k = d.view().errKind;
      if (['auth', 'denied', 'webpage', 'gone', 'other'].includes(k) && browser?.nativeFallback?.(d)) send('toast', T('Le navigateur reprend ce téléchargement lui-même.'));
      // gardé dans Signalements (sauf coupures d'Internet et pannes passagères du site, réessayées toutes seules)
      else if (!require('./errors').AUTO.has(k) && settings.get().browser?.bugHelp === true) {
        const host = d.host || (() => { try { return new URL(d.url).host; } catch { return ''; } })();
        require('./bugreport').detected({ sig: require('./reports').sigOf('dl|' + host + '|' + k + '|' + (d.errorCode || '')), section: d.type === 'torrent' ? 'torrents' : 'downloads', where: 'téléchargement', title: `Téléchargement échoué (${host || d.type}) : ${d.errorCode || k}`, msg: T(d.type === 'torrent' ? 'Le torrent ne démarre pas.' : 'Le téléchargement ne démarre pas.'), site: host, page: d.page || d.headers?.Referer || '', shot: null }).catch(() => {});
      }
    }
    if (d.status === 'error' && !d._retryAt) { const v = d.view(); if (!require('./errors').AUTO.has(v.errKind) || !manager.online()) { api.notify('Échec du téléchargement', `${d.name || d.url}\n${T(v.errText || d.error)}`); playSound('error'); } }
    else if (d.status === 'seeding') api.notify('Torrent terminé', `${d.name} — partage en cours`);
  });
  manager.on('itemAdded', () => playSound('start'));
  // 1.7.5 (perso) : connexion limitée de Windows (forfait du téléphone)
  try { require('./metered').watch(on => { global.DRYAE_METERED = on; manager.setMetered(on); }); } catch {}
  manager.on('allDone', () => {
    const S = settings.get();
    if (S.shutdownWhenDone || manager._schedShutdown) {
      manager._schedShutdown = false;
      api.notify('Arrêt de l\'ordinateur', 'Tous les téléchargements sont terminés. Arrêt dans 60 secondes.');
      send('shutdown-countdown', 60);
      tools.shutdown('shutdown');
    }
  });
  // 1.7.5 : pause des téléchargements sur batterie (réglage), nettoyage de la liste des terminés (réglage)
  try { const { powerMonitor } = require('electron'); powerMonitor.on('on-battery', () => manager.batteryChange(true)); powerMonitor.on('on-ac', () => manager.batteryChange(false)); } catch {}
  global.DRYAE_POWER = on => manager.batteryChange(!!on); global.DRYAE_METER = on => manager.setMetered(!!on); global.DRYAE_MGR = () => manager; global.DRYAE_AUTOCLEAN = now => manager.autoClean(now);
  setTimeout(() => { try { if (require('electron').powerMonitor.isOnBatteryPower()) manager.batteryChange(true); } catch {} }, 15e3).unref?.();
  setTimeout(() => { try { manager.autoClean(); } catch {} }, 20e3).unref?.();
  setInterval(() => { try { manager.autoClean(); } catch {} }, 6 * 3600e3).unref?.();
  // empêcher la mise en veille pendant les téléchargements
  setInterval(() => {
    const busy = manager.list.some(d => d.status === 'running');
    if (busy && psb === null) psb = powerSaveBlocker.start('prevent-app-suspension');
    else if (!busy && psb !== null) { powerSaveBlocker.stop(psb); psb = null; }
  }, 5000);

  app.on('render-process-gone', (_e, wc, det) => LOG.write('erreur', 'page plantée', `${det.reason} ${det.exitCode} ${wc?.getType?.() || ''} ${wc?.getURL?.() || ''}`));
  app.on('child-process-gone', (_e, det) => { if (det.reason !== 'clean-exit') LOG.write('erreur', 'processus', `${det.type} ${det.reason} ${det.name || ''}`); });
  app.on('web-contents-created', (_e, wc) => {
    if (wc.getType() === 'webview') browser.attachWebview(wc);
    else if (wc.getType() === 'window') setImmediate(() => { try { if (!wc.isDestroyed() && browser.isWebSession(wc.session)) browser.attachPopup(wc); } catch {} });
  });
  app.on('login', (e, wc, details, authInfo, cb) => {
    if (wc && wc.getType && wc.getType() === 'webview') { e.preventDefault(); browser.handleLogin(wc, details, authInfo, cb); }
  });

  if (settings.get().startWithWindows) app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] });
  createWindow();
  createTray();
  clipWatch();
  handleArgs(process.argv);
  manager.schedule();
});

function updateTray(active) {
  if (!tray) return;
  const sp = active.reduce((a, d) => a + (d.speed || 0), 0);
  tray.setToolTip(active.length ? T(`DrYAE — ${active.length} actif(s) · ${(sp / 1048576).toFixed(2)} Mo/s`) : 'DrYAE');
  if (win) {
    const run = active.filter(d => d.size > 0 && d.status === 'running');
    const p = run.length ? run.reduce((a, d) => a + d.downloaded, 0) / run.reduce((a, d) => a + d.size, 0) : -1;
    win.setProgressBar(p >= 0 ? p : -1);
  }
}

app.on('before-quit', () => { quitting = true; try { turbo?.stop(); } catch {} try { require('./ocr-pool').stop(); } catch {} browser?.onQuit(); manager?.shutdownAll(); });
app.on('window-all-closed', () => { if (!settings.get().tray) app.quit(); });

// ================= IPC =================
// accessibilité : réglages effectifs (contraste « automatique » = celui de Windows)
function a11yEff() {
  const A = settings.get().a11y || {};
  let hc = false; try { hc = A.contrast === 'on' || (A.contrast !== 'off' && require('electron').nativeTheme.shouldUseHighContrastColors); } catch {}
  return { hc, easy: !!A.easy, rm: A.motion === 'on', motion: A.motion || 'auto', simple: !!A.simple, scale: Math.max(80, Math.min(200, +A.scale || 100)) };
}
function applyA11y() {
  const e = a11yEff();
  try { if (win && !win.isDestroyed()) win.webContents.setZoomFactor(e.scale / 100); } catch {}
  send('a11y', e); browser?.applyA11y?.(e);
}
async function report() {
  if (api.openReports) {
    const here = await browser?.reportHere?.().catch(() => ({})) || {};
    const S = settings.get();
    const x = await api.reports.add({ kind: 'bug', section: 'other', report: LOG.report({ Langue: S.lang, 'Démarrage sur': S.startView, 'Téléchargements': manager.list.length + ' (' + manager.list.filter(d => d.status === 'error').length + ' en erreur)', 'Erreurs en cours': manager.list.filter(d => d.status === 'error').slice(0, 15).map(d => `${d.type} ${d.errorCode || ''} ${d.error}`) }), page: here.page || '', shot: here.shot || null, sig: require('crypto').randomBytes(6).toString('hex') });
    api.openReports(x.id); return x.id;
  }
  return reportOld();
}
async function reportOld() {
  const S = settings.get();
  const txt = LOG.report({ Langue: S.lang, 'Démarrage sur': S.startView, Proxy: S.proxy?.enabled ? 'oui' : 'non', 'Téléchargements': manager.list.length + ' (' + manager.list.filter(d => d.status === 'error').length + ' en erreur)', 'Erreurs en cours': manager.list.filter(d => d.status === 'error').slice(0, 15).map(d => `${d.type} ${d.errorCode || ''} ${d.error}`), 'Moteur torrent': manager.torrents.proc ? 'lancé' : 'arrêté', Extensions: (browser?.extList?.() || []).length });
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const f = path.join(app.getPath('desktop'), `DrYAE-rapport-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.txt`);
  await fsp.mkdir(path.dirname(f), { recursive: true }).catch(() => {});
  await fsp.writeFile(f, '\ufeff' + txt, 'utf8');
  shell.showItemInFolder(f);
  // 1.7.2 : signalement GitHub déjà rempli avec le rapport (aussi copié dans le presse-papiers) ; le fichier reste sur le Bureau
  try { require('./bugreport').open(T('Problème signalé depuis DrYAE'), '', txt.replace(/^\ufeff/, '')); } catch { const u = updater?.info(); if (u?.repoUrl) shell.openExternal(u.repoUrl + '/issues/new?template=rapport.yml'); }
  return f;
}
const IPCF = {}; // fonctions IPC appelables aussi depuis le navigateur
const H = (ch, fn) => { IPCF[ch] = fn; return H0(ch, fn); };
const H0 = (ch, fn) => ipcMain.handle(ch, async (_e, ...a) => { global.DRYAE_SENDER = _e.sender; try { return { ok: true, v: await fn(...a) }; } catch (e) { return { ok: false, error: e.message || String(e) }; } });

H('list', () => manager.views());
H('undoRemove', () => manager.undoRemove());
// Ctrl+C : copie les fichiers terminés dans le presse-papiers (on peut ensuite les coller dans un dossier Windows)
H('copyFiles', async ids => {
  const files = [].concat(ids).map(id => manager.get(id)).filter(d => d && d.status === 'done').map(d => d.fileForOpen || d.file).filter(f => f && fs.existsSync(f));
  if (!files.length) return 0;
  if (process.platform === 'win32') {
    const lit = files.map(f => "'" + f.replace(/'/g, "''") + "'").join(',');
    await new Promise(res => require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Set-Clipboard -LiteralPath ${lit}`], { windowsHide: true }, () => res()));
  } else clipboard.writeText(files.join('\n'));
  return files.length;
});
// glisser un fichier terminé hors de DrYAE (vers le Bureau, un dossier, une autre appli)
ipcMain.on('drag-out', (e, ids) => {
  const files = [].concat(ids).map(id => manager.get(id)).filter(d => d && d.status === 'done').map(d => d.fileForOpen || d.file).filter(f => f && fs.existsSync(f));
  if (!files.length) return;
  const icon = nativeImage.createFromPath(path.join(ASSETS, 'logo.png')).resize({ width: 48, height: 48 });
  try { e.sender.startDrag({ file: files[0], files, icon }); } catch {}
});
H('accentColor', () => { try { const { systemPreferences } = require('electron'); const c = systemPreferences.getAccentColor?.(); return c ? '#' + c.slice(0, 6) : null; } catch { return null; } });
H('add', async (o) => {
  // o : { urls[], dir, connections, startNow, schedule, name, headers, page, speedLimit, kind, quality }
  const out = [];
  let urls = (o.urls || []).flatMap(u => (o.batch ? expandBatch(u.trim()) : [u.trim()])).filter(Boolean);
  if (o.kind === 'ytdl') {
    const Y = o.ytdl || {};
    const entries = o.entries && o.entries.length ? o.entries : urls.map(u => ({ url: u, title: o.title || null }));
    for (const e of entries) {
      if (!/^https?:\/\//i.test(e.url || '')) continue;
      const vr = require('./vimeo').real.get(e.url); // 1.7.4 : flux Vimeo trouvé à l'analyse
      out.push(manager.add({ type: 'ytdl', url: vr || e.url, dir: o.dir, startNow: o.startNow !== false, schedule: !!o.schedule, title: e.title || o.name || null,
        thumbnail: e.thumbnail || o.thumbnail || '', duration: e.duration || 0, mode: Y.mode || 'video', quality: Y.quality || 'best', audioFormat: Y.audioFormat || 'mp3', audioBitrate: Y.audioBitrate || '320',
        headers: o.headers || {}, pageUrl: o.page || (vr ? e.url : ''), speedLimit: o.speedLimit || 0, dupAction: o.dupAction }));
    }
    return out;
  }
  for (const url of urls) {
    if (/^magnet:/i.test(url)) { send('prompt-torrent', { src: url }); continue; }
    if (!/^https?:\/\//i.test(url)) continue;
    const isHls = o.kind === 'hls' || /\.m3u8(\?|$)/i.test(url);
    const v = manager.add({
      type: isHls ? 'hls' : 'http', url, dir: o.dir, connections: o.connections, startNow: o.startNow !== false, schedule: !!o.schedule,
      name: (o.names && o.names[urls.indexOf(url)]) || (urls.length === 1 ? o.name : null), headers: o.headers || {}, pageUrl: o.page || '', pageTitle: o.pageTitle || (browser && browser.pageTitle ? browser.pageTitle(o.page) : ''), speedLimit: o.speedLimit || 0, quality: o.quality || null, allowPage: !!o.allowPage, dupAction: o.dupAction,
    });
    out.push(v);
  }
  return out;
});
H('ytdl:inspect', async (url, headers) => {
  // 1.7.2 : diaporama TikTok (images + son) : liste des images, chacune téléchargeable seule
  const TP = require('./tiktok-photos');
  if (browser && (TP.isTikTokPhoto(url) || TP.isTikTokShort(url))) {
    try { const r = await browser.tiktokPhotos(url); if (r.photos) return r; if (r.webpage) url = r.webpage; }
    catch (e) { if (TP.isTikTokPhoto(url)) throw e; }
  }
  // 1.7.4 : Vimeo qui demande une connexion : flux public du lecteur Vimeo
  return require('./vimeo').inspectWithFallback(manager.ytdl, url, headers, await browser.cookieFile(url), require('electron').session.fromPartition('persist:dryae-web'), headers?.['User-Agent'] || browser.ua());
});
H('ytdl:update', () => manager.ytdl.update());
H('ytdl:version', () => manager.ytdl.version());
H('isOnlineVideo', url => isOnlineVideo(url));
H('sizes', (urls, headers) => manager.probeSizes(urls.slice(0, 200), headers || {}));
H('hls:inspect', (url, headers) => HlsDownload.inspect(manager, url, headers));
H('probe', async (url, headers) => {
  const r = await manager.fetch(url, { headers: manager.buildHeaders({ headers: headers || {}, url }, { Range: 'bytes=0-0' }) });
  const { nameFromHeaders } = require('./util');
  let size = -1; const cr = r.headers.get('content-range');
  if (cr && /\/(\d+)/.test(cr)) size = +cr.match(/\/(\d+)/)[1]; else if (r.headers.get('content-length') && r.status === 200) size = +r.headers.get('content-length');
  try { await r.body?.cancel(); } catch {}
  return { status: r.status, size, resumable: r.status === 206, name: nameFromHeaders(r.url || url, r.headers), type: (r.headers.get('content-type') || '').split(';')[0] };
});
H('pause', id => manager.pause(id));
H('resume', id => manager.resume(id));
H('restart', id => manager.restart(id));
H('remove', (ids, del) => manager.remove(ids, del));
H('refresh', (id, url) => manager.refresh(id, url));
// analyse par Microsoft Defender (MpCmdRun) : 0 = rien trouvé, 2 = menace
function defenderScan(f) {
  if (global.DRYAE_TEST_AV) return Promise.resolve(global.DRYAE_TEST_AV(f));
  if (!f || !fs.existsSync(f) || process.platform !== 'win32') return Promise.resolve({ state: 'error', detail: 'fichier introuvable' });
  const exe = [process.env.ProgramFiles, process.env.ProgramW6432].filter(Boolean).map(p => path.join(p, 'Windows Defender', 'MpCmdRun.exe')).find(p => fs.existsSync(p));
  if (!exe) return Promise.resolve({ state: 'error', detail: 'Microsoft Defender absent' });
  return new Promise(res => require('child_process').execFile(exe, ['-Scan', '-ScanType', '3', '-File', f, '-DisableRemediation'], { windowsHide: true, timeout: 600000 }, (err, out) => {
    const code = err ? err.code : 0;
    LOG.write('antivirus', path.extname(f), `code ${code}`);
    res(code === 0 ? { state: 'clean' } : code === 2 || /threat|menace/i.test(out || '') ? { state: 'threat' } : { state: 'error', detail: 'code ' + code });
  }));
}
H('avScan', async id => {
  const d = manager.get(id); const f = d?.type === 'torrent' ? d.rootPath() : d?.file;
  const r = await defenderScan(f);
  if (d && r.state !== 'error') { d.security = { ...(d.security || {}), av: r.state, avAt: Date.now() }; d.changed(); }
  return r;
});
// 1.7.4 : vérification de sécurité d'un téléchargement terminé (voir filecheck.js)
const FC = require('./filecheck');
// 1.7.5 (perso) : un fichier terminé sans extension (ex. installateur .exe arrivé « en format fichier ») reçoit la bonne
// extension d'après ses octets réels, pour être exécutable. Indépendant de la vérification de sécurité (marche même si
// elle est désactivée). Fichier simple seulement (pas un torrent), et seulement les types reconnus sans ambiguïté.
async function fixDownloadExtension(d) {
  if (d.type === 'torrent' || !d.file || d.status !== 'done') return;
  if (/\.[a-z0-9]{1,8}$/i.test(d.name || '')) return;
  if (!fs.existsSync(d.file)) return;
  const ext = await FC.extForFile(d.file).catch(() => '');
  if (!ext) return;
  const dest = require('./util').uniquePath(path.dirname(d.file), path.basename(d.file) + '.' + ext);
  await fs.promises.rename(d.file, dest);
  d.file = dest; d.name = path.basename(dest); d.changed();
  LOG.write('téléchargement', 'extension', `${d.name} (type détecté : .${ext})`);
}
global.DRYAE_FIX_EXT = fixDownloadExtension;
async function securityCheck(d) {
  const S = settings.get().security || {};
  if (S.check === false || !['done', 'seeding'].includes(d.status) || d.security?.checked) return;
  const root = d.type === 'torrent' ? d.rootPath() : d.file;
  if (!root || !fs.existsSync(root)) return;
  // fichiers à vérifier (un torrent peut en contenir beaucoup : 500 au plus)
  const files = [];
  const walk = p => { if (files.length >= 500) return; let st; try { st = fs.statSync(p); } catch { return; } if (st.isDirectory()) { for (const n of fs.readdirSync(p)) walk(path.join(p, n)); } else files.push(p); };
  walk(root);
  const found = [];
  let level = 'ok', real = '';
  const rank = { ok: 0, info: 1, warn: 2, danger: 3 };
  for (const f of files) {
    let v; try { v = await FC.checkFile(f, path.basename(f)); } catch { continue; }
    if (files.length === 1) real = v.real;
    if (v.level !== 'ok') found.push({ file: path.relative(path.dirname(root), f) || path.basename(f), level: v.level, why: v.why, whyT: v.whyT, real: v.real });
    if (rank[v.level] > rank[level]) level = v.level;
  }
  const sec = { checked: Date.now(), level, real, found: found.slice(0, 20) };
  // faux fichier : renommé en « .bloque » (un torrent garde ses fichiers pour le partage, mais ils sont signalés)
  if (level === 'danger' && S.block !== false && d.type !== 'torrent' && d.file) {
    try { const dest = await FC.quarantine(d.file); sec.blocked = dest; d.file = dest; d.name = path.basename(dest); } catch {}
  }
  if (S.motw !== false) for (const f of sec.blocked ? [sec.blocked] : files) FC.markOfWeb(f, d.url, d.pageUrl || d.headers?.Referer || '');
  d.security = sec; d.changed();
  LOG.write('sécurité', d.type, `${level} ${found.map(x => x.real).join(', ')}`);
  if (level === 'danger') {
    api.notify('Fichier dangereux bloqué', `${d.name}\n${found[0]?.why?.[0] || ''}`);
    send('security-alert', { id: d.id, name: d.name, sec });
  } else if (level === 'warn') send('toast', T('Attention : « {0} » n\'est pas ce qu\'il prétend être. Ouvre ses informations pour en savoir plus.').replace('{0}', d.name));
  // programmes et archives : analyse automatique par l'antivirus de Windows
  if (S.autoScan !== false && (level === 'info' || level === 'danger' || found.some(x => /archive/.test(x.real)) || /^(zip|rar|7z|iso)$/i.test(path.extname(root).slice(1)))) {
    const r = await defenderScan(d.file || root);
    if (r.state !== 'error') {
      d.security = { ...d.security, av: r.state, avAt: Date.now() }; d.changed();
      if (r.state === 'threat') { api.notify('Menace détectée', d.name); send('security-alert', { id: d.id, name: d.name, sec: d.security }); }
    }
  }
}
global.DRYAE_SECURITY_CHECK = securityCheck;
H('changeDir', (id, dir) => manager.changeDir(id, dir));
H('openFirewall', () => require('child_process').spawn('control.exe', ['/name', 'Microsoft.WindowsFirewall', '/page', 'pageConfigureApps'], { detached: true, windowsHide: false }));
H('rename', (id, name) => manager.rename(id, name));
H('move', async id => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); if (!r.canceled) await manager.move(id, r.filePaths[0]); });
H('itemSpeed', (id, kb) => manager.get(id)?.setSpeedLimit(kb));
H('itemConnections', (id, n) => { const d = manager.get(id); if (d && d.type === 'http') { d.connections = Math.max(1, Math.min(32, n | 0)); d.changed(); } });
H('setScheduled', (ids, on) => manager.setScheduled(ids, on));
H('pauseAll', () => manager.pauseAll());
H('resumeAll', () => manager.resumeAll());
H('clearFinished', () => manager.clearFinished());
H('details', id => {
  const d = manager.get(id);
  if (!d) return null;
  const base = { ...d.view() };
  if (d.type === 'torrent') base.torrent = d.details();
  if (d.type === 'http') base.segs = d.segments.map(s => ({ start: s.start, end: s.end, done: s.done, active: !!s.active }));
  return base;
});
H('open', (id, force) => { const d0 = manager.get(id); if (!force && (d0?.security?.level === 'danger' || d0?.security?.av === 'threat')) { send('security-alert', { id, name: d0.name, sec: d0.security, onOpen: true }); return; } const d = d0; const p = d?.type === 'torrent' ? d.rootPath() : d?.file; if (p) return shell.openPath(p); });
H('openWith', async (id, force) => { const d = manager.get(id); if (!force && (d?.security?.level === 'danger' || d?.security?.av === 'threat')) { send('security-alert', { id, name: d.name, sec: d.security, onOpen: true }); return; } if (d?.file && process.platform === 'win32') require('child_process').spawn('rundll32.exe', ['shell32.dll,OpenAs_RunDLL', d.file], { detached: true }); });
H('showInFolder', id => {
  const d = manager.get(id);
  if (!d) return;
  const p = d.partPath && d.partPath();
  if (p && fs.existsSync(p)) shell.showItemInFolder(p); else shell.openPath(d.dir || settings.get().dir);
});
H('openDir', async () => { await fsp.mkdir(settings.get().dir, { recursive: true }); shell.openPath(settings.get().dir); });
H('pickDir', async (def) => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: def || settings.get().dir }); return r.canceled ? null : r.filePaths[0]; });
H('pickFile', async (filters) => { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: filters || [] }); return r.canceled ? null : r.filePaths[0]; });
H('saveFile', async (name, filters) => { const r = await dialog.showSaveDialog(win, { defaultPath: name, filters: filters || [] }); return r.canceled ? null : r.filePath; });
H('getSettings', () => ({ ...settings.get(), passwords: settings.get().passwords.map(p => ({ host: p.host, user: p.user })) }));
H('setSettings', s => {
  if (s.passwords) delete s.passwords;
  const r = settings.set(s);
  if ('startWithWindows' in s) app.setLoginItemSettings({ openAtLogin: !!s.startWithWindows, args: ['--hidden'] });
  if ('tray' in s) { if (s.tray) createTray(); else if (tray) { tray.destroy(); tray = null; } }
  manager.schedule();
  return { ...r, passwords: r.passwords.map(p => ({ host: p.host, user: p.user })) };
});
H('resetSettings', () => settings.reset());
H('passwords:add', (host, user, pass) => api.savePassword(host, user, pass));
H('passwords:remove', host => settings.set({ passwords: settings.get().passwords.filter(p => p.host !== host) }));
// 1.7.5 (perso) : sons de Windows proposés (C:\\Windows\\Media) et essai d'un son
H('winSounds', () => { const d = path.join(process.env.SystemRoot || 'C:\\Windows', 'Media'); try { return fs.readdirSync(d).filter(f => /\.wav$/i.test(f)).sort().map(f => ({ name: f.replace(/\.wav$/i, ''), path: path.join(d, f) })); } catch { return []; } });
H('meteredNow', () => global.DRYAE_METERED ?? null);
H('testSound', kind => { const S = settings.get(); if (!S.sound) return false; playSound(kind); return true; });
H('clipboard', () => clipboard.readText());
H('copy', t => clipboard.writeText(String(t)));
H('version', () => app.getVersion());
H('languages', () => Object.entries(I18N.LANGS).map(([code, v]) => ({ code, name: v.name })));
function setLang(lang) {
  lang = I18N.normalize(lang);
  settings.set({ lang, langChosen: true });
  i18n = I18N.create(lang, LOCALES);
  if (tray) { tray.destroy(); tray = null; createTray(); }
  win?.webContents.reload();
  if (browser?.wc) browser.wc.reload();
  return lang;
}
H('setLang', setLang);
H('upd:info', () => updater.info());
H('themeEff', () => browser?.theme?.() || null);
H('upd:check', () => updater.check());
H('upd:install', () => updater.install());
H('upd:versions', () => updater.versions().catch(() => []));
H('upd:rollback', (_e, v) => updater.rollback(v));
// « Signaler un problème » : rapport texte sur le Bureau (rien n'est envoyé), puis la page GitHub des signalements
H('report', async () => report());
H('openReports', (_e, id) => api.openReports?.(id));
H('repCounts', () => api.reports?.counts?.() || null);
H('a11y', () => a11yEff());
// ---- profils ----
const PROFILES_FILE = path.join(BASE_DIR, 'profiles.json');
const readProfiles = () => { let l = []; try { l = JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf8')); } catch {} return [{ id: '', name: 'Principal' }, ...l.filter(p => p && /^[a-z0-9_-]{1,40}$/.test(p.id))]; };
H('profiles', () => ({ list: readProfiles(), current: PROFILE }));
H('profileAdd', name => {
  name = String(name || '').trim().slice(0, 40); if (!name) throw new Error('Nom vide');
  const id = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'profil';
  const l = readProfiles().slice(1); let k = id, n = 2; while (l.some(p => p.id === k)) k = id + '-' + n++;
  l.push({ id: k, name }); fs.writeFileSync(PROFILES_FILE, JSON.stringify(l)); return k;
});
H('profileOpen', id => { const args = [...(process.defaultApp ? [path.resolve(process.argv[1])] : []), ...(id ? ['--profile=' + id] : [])]; require('child_process').spawn(process.execPath, args, { detached: true, stdio: 'ignore' }).unref(); });
H('profileDelete', async id => {
  if (!id || id === PROFILE) throw new Error('Impossible de supprimer le profil ouvert');
  const l = readProfiles().slice(1).filter(p => p.id !== id); fs.writeFileSync(PROFILES_FILE, JSON.stringify(l));
  await fsp.rm(path.join(BASE_DIR, 'profiles', id), { recursive: true, force: true }).catch(() => {}); return true;
});
H('openPage', (name, hash) => { if (/^\w+$/.test(name || '')) browser?.openPage(name, hash || ''); });
H('openFeedback', () => { const u = updater.info(); shell.openExternal(u.feedbackUrl || u.repoUrl || 'https://github.com'); });
H('openRepo', () => { const u = updater.info(); if (u.repoUrl) shell.openExternal(u.repoUrl); });
H('openDonate', () => { const u = updater.info(); if (u.donateUrl) shell.openExternal(u.donateUrl); });
H('openNotices', () => {
  for (const p of [path.join(process.resourcesPath || '', 'THIRD_PARTY_NOTICES.txt'), path.join(__dirname, '..', '..', 'THIRD_PARTY_NOTICES.txt')]) if (fs.existsSync(p)) return shell.openPath(p);
});
H('openExternal', u => { if (/^(https?:|mailto:|ms-settings:)/i.test(String(u))) shell.openExternal(u); });
H('openBrowser', (url, incognito) => browser.open(url, { incognito, from: global.DRYAE_SENDER }));
H('cancelShutdown', () => tools.cancelShutdown());
H('registerMagnet', async () => {
  const ok = process.defaultApp ? app.setAsDefaultProtocolClient('magnet', process.execPath, [path.resolve(process.argv[1])]) : app.setAsDefaultProtocolClient('magnet');
  // 1.7.1 : DrYAE déclaré à Windows pour les liens magnet et les fichiers .torrent, puis la page des Paramètres où le choisir
  const D = require('./defaultbrowser');
  if (D.supported()) {
    const c = { ...(settings.get().browser?.defaultFiles || {}), torrent: true };
    settings.set({ browser: { defaultFiles: c } }); await D.registerFiles(c).catch(() => {}); await D.openFilesSettings().catch(() => {});
  }
  return ok;
});
H('isMagnetDefault', () => require('./defaultbrowser').isTorrentDefault().catch(() => app.isDefaultProtocolClient('magnet')));

// torrents
H('torrent:inspect', async (src, opts) => {
  let s = src;
  if (/^https?:/i.test(src) && opts?.cookie) {
    const r = await manager.fetch(src, { headers: manager.buildHeaders({ headers: { Cookie: opts.cookie, Referer: opts.page || '' }, url: src }, {}) });
    if (!r.ok) throw new Error(`Fichier torrent inaccessible (${r.status})`);
    s = Buffer.from(await r.arrayBuffer());
  }
  return manager.torrents.inspect(s, manager.torrentDir);
});
H('torrent:add', o => manager.add({ type: 'torrent', url: o.magnet || ('magnet:?xt=urn:btih:' + o.infoHash), torrentFile: o.torrentFile, infoHash: o.infoHash, name: o.name,
  files: (o.files || []).map(f => ({ path: f.path, length: f.length })), selected: o.selected, dir: o.dir, sequential: o.sequential, seedAfter: o.seedAfter, firstLast: !!o.firstLast, top: !!o.top, startNow: o.startNow !== false, schedule: !!o.schedule }));
// 1.7.1 : fenêtre d'ajout de torrent : dossiers proposés (Torrents par défaut, dossier de chaque catégorie, dossier du moment,
// dernier dossier choisi), place libre sur le disque, copie du fichier .torrent
H('torrent:dirs', () => torrentDirs());
function torrentDirs() {
  const S = settings.get(), U = require('./util'), out = [], seen = new Set();
  const put = (key, label, dir) => { if (!dir) return; const k = path.resolve(dir).toLowerCase(); if (seen.has(k) && key !== 'auto') return; seen.add(k); out.push({ key, label, dir }); };
  put('auto', 'Torrents', U.autoFolder(S, 'torrent'));
  if (S.tempDir) put('temp', 'Dossier du moment', S.tempDir);
  for (const c of Object.keys(U.CATS)) put(c, U.CATS[c].label, (S.catDirs || {})[c] || (S.categorize ? path.join(S.dir, U.catFolder(c)) : S.dir));
  put('other', 'Autres', (S.categorize ? path.join(S.dir, 'Autres') : S.dir));
  if (S.torrent?.lastDir) put('last', 'Dernier dossier choisi', S.torrent.lastDir);
  return { list: out, remember: !!S.torrent?.rememberDir };
}
H('disk:free', async dir => {
  let d = dir; for (let i = 0; i < 30 && d && !fs.existsSync(d); i++) { const up = path.dirname(d); if (up === d) break; d = up; }
  try { const st = await fs.promises.statfs(d); return st.bavail * st.bsize; } catch { return -1; }
});
H('torrent:saveFile', async (file, name) => {
  if (!file || !fs.existsSync(file)) throw new Error('Fichier .torrent introuvable');
  const base = String(name || 'torrent').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) || 'torrent';
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), base + '.torrent'), filters: [{ name: 'Torrent', extensions: ['torrent'] }] });
  if (r.canceled || !r.filePath) return null;
  await fs.promises.copyFile(file, r.filePath); return r.filePath;
});
H('torrent:addQuick', src => manager.add({ type: 'torrent', url: src }));
// 1.7.1 : voyant « connexion entrante » des torrents (porte ouverte sur la box, pare-feu Windows)
H('torrent:portStatus', retry => manager.torrents.portStatus(!!retry));
H('torrent:allowFirewall', () => manager.torrents.allowFirewall());
H('turbo:status', () => turbo?.status());
H('turbo:set', async on => { const st = on ? await turbo.start() : await turbo.stop(); global.DRYAE_TURBO = !!st.on; send('turbo', st); return st; });
H('torrent:cancelProbe', hash => { if (hash) manager.torrents.probeCancel.add(String(hash).toLowerCase()); });
H('torrent:select', (id, sel) => manager.get(id)?.setSelection(sel));
H('torrent:sequential', (id, v) => manager.get(id)?.setSequential(v));
H('torrent:trackers', (id, list) => manager.get(id)?.addTrackers(list));
H('torrent:seed', (id, v) => { const d = manager.get(id); if (d) { d.seedAfter = !!v; d.changed(); } });
H('torrent:ratio', (id, r) => { const d = manager.get(id); if (d) { d.ratio = Math.max(0, +r || 0); d.changed(); } });
H('torrent:seedTime', (id, m) => { const d = manager.get(id); if (d) { d.seedTime = Math.max(0, Math.round(+m || 0)); d.changed(); } });
H('torrent:stream', async (id, index) => {
  const d = manager.get(id);
  if (!d) throw new Error('Introuvable');
  if (d.status !== 'running' && d.status !== 'seeding') { d.status = 'queued'; manager.resume(id); await d.start(); }
  const s = await d.streamUrl(index);
  openPlayer(s.url, s.name);
});
H('torrent:create', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'openDirectory'] });
  if (r.canceled) return null;
  const ct = (await import('create-torrent')).default;
  const buf = await new Promise((res, rej) => ct(r.filePaths[0], { announceList: [manager.torrents.trackers()] }, (e, b) => (e ? rej(e) : res(b))));
  const out = await dialog.showSaveDialog(win, { defaultPath: path.basename(r.filePaths[0]) + '.torrent', filters: [{ name: 'Torrent', extensions: ['torrent'] }] });
  if (out.canceled) return null;
  await fsp.writeFile(out.filePath, buf);
  return out.filePath;
});

// outils
H('checksum', async (idOrPath, algo) => {
  const d = manager.get(idOrPath);
  const file = d ? d.file : idOrPath;
  if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) throw new Error('Fichier introuvable');
  const h = await tools.checksum(file, algo || 'md5', p => send('checksum-progress', { id: idOrPath, p }));
  if (d && (algo || 'md5') === 'md5') { d.md5 = h; d.changed(); }
  return h;
});
H('extract', async (idOrPath, pass) => {
  const d = manager.get(idOrPath);
  const file = d ? d.file : idOrPath;
  const out = path.join(path.dirname(file), path.basename(file).replace(/\.(zip|rar|7z|tar|gz|tgz|bz2|xz|iso)(\.\w+)?$/i, ''));
  await tools.extract(file, out, pass);
  shell.openPath(out);
  return out;
});
H('merge', async (video, audio, out) => { await tools.mergeAV(video, audio, out); return out; });
H('convert', async (input, out) => { await tools.convert(input, out); return out; });
H('hasFfmpeg', () => !!tools.ffmpegPath());
H('br:updateAdblockProxy', () => browser.updateBlocker(true));
H('exportList', async () => {
  const r = await dialog.showSaveDialog(win, { defaultPath: 'DrYAE-liens.txt', filters: [{ name: 'Texte', extensions: ['txt'] }] });
  if (r.canceled) return null;
  await fsp.writeFile(r.filePath, manager.list.filter(d => d.status !== 'done').map(d => d.url).join('\r\n'));
  return r.filePath;
});
H('importList', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Texte', extensions: ['txt', 'csv', 'lst'] }] });
  if (r.canceled) return null;
  return (await fsp.readFile(r.filePaths[0], 'utf8')).split(/\r?\n/).map(s => s.trim()).filter(s => /^(https?:\/\/|magnet:)/i.test(s));
});
H('stats', () => {
  const L = manager.list;
  const done = L.filter(d => d.status === 'done');
  return { total: L.length, done: done.length, bytes: done.reduce((a, d) => a + Math.max(0, d.size), 0), dataToday: manager._data?.used || settings.get().dataLimit.used || 0 };
});

function openPlayer(src, title) {
  const p = new BrowserWindow({ width: 1000, height: 620, title: title || 'Lecteur DrYAE', backgroundColor: '#000', icon: path.join(ASSETS, 'icon.png'), autoHideMenuBar: true });
  p.setMenu(null);
  p.loadFile(path.join(UI, 'player.html'), { query: { src, title: title || '', err: T('Lecture impossible ici (format non pris en charge). Ouvre le fichier avec ton lecteur habituel une fois téléchargé.'), buf: T('Mise en mémoire tampon…'), lp: T('Lecteur'), sp: T('Vitesse') } });
}
H('play', id => { const d = manager.get(id); if (d?.file) openPlayer('file:///' + d.file.replace(/\\/g, '/'), d.name); });


// ================= Extension Chrome =================
// Petit serveur local (127.0.0.1) qui n'accepte que les requêtes de l'extension DrYAE (identifiant fixe).
let extPort = 0;
function startExtensionServer() {
  const ok = o => o === 'chrome-extension://' + EXT_ID || o === 'extension://' + EXT_ID;
  const srv = http.createServer((req, res) => {
    const origin = req.headers.origin || '';
    if (!ok(origin)) { res.writeHead(403); return res.end(); }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const json = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.method === 'GET' && req.url === '/ping') return json(200, { app: 'DrYAE', version: app.getVersion() });
    if (req.method === 'POST' && req.url === '/add') {
      let body = '';
      req.on('data', d => { body += d; if (body.length > 2e6) req.destroy(); });
      req.on('end', () => {
        let o; try { o = JSON.parse(body); } catch { return json(400, { error: 'json' }); }
        const url = String(o.url || '');
        const headers = {};
        if (o.cookie) headers.Cookie = String(o.cookie);
        if (o.ua) headers['User-Agent'] = String(o.ua);
        if (o.referer) headers.Referer = String(o.referer);
        api.showMain();
        if (/^magnet:/i.test(url) || o.kind === 'torrent') send('prompt-torrent', { src: url, cookie: headers.Cookie, page: o.referer || '' });
        else if (Array.isArray(o.urls)) send('prompt-add', { urls: o.urls.map(String), page: o.referer || '', headers });
        else if (o.kind === 'page' || o.kind === 'ytdl' || isOnlineVideo(url)) send('prompt-add', { url, kind: 'ytdl', page: o.referer || url, headers });
        else send('prompt-add', { url, name: o.name || '', page: o.referer || '', pageTitle: String(o.title || ''), headers, kind: o.kind === 'hls' ? 'hls' : undefined });
        json(200, { ok: true });
      });
      return;
    }
    json(404, { error: 'not found' });
  });
  const tryPort = p => {
    srv.once('error', () => { if (p < 47325) tryPort(p + 1); });
    srv.listen(p, '127.0.0.1', () => { extPort = p; });
  };
  tryPort(47321);
}
H('extInfo', () => ({ port: extPort, id: EXT_ID, folder: path.join(path.dirname(process.execPath), 'Extension Chrome DrYAE') }));
H('openExtFolder', () => { const f = path.join(path.dirname(process.execPath), 'Extension Chrome DrYAE'); if (fs.existsSync(f)) shell.openPath(f); else shell.openPath(path.join(__dirname, '..', '..', 'extension')); });
H('openChromeExt', () => shell.openExternal('chrome://extensions'));


// ---------- langue ----------
function trMenu(items) { return items.map(i => (i && i.label ? { ...i, label: T(i.label), submenu: i.submenu ? trMenu(i.submenu) : undefined } : i)); }
global.DRYAE_TRMENU = trMenu;
function resolveLanguage() {
  const S = settings.get();
  // langue choisie dans l'installateur (lang.txt, écrit seulement lors d'une installation manuelle)
  let fileVal = '', fileLang = '';
  for (const f of [path.join(path.dirname(process.execPath), 'lang.txt'), path.join(process.resourcesPath || '', 'lang.txt')]) {
    try { const v = fs.readFileSync(f, 'utf8').trim(); const l = I18N.LCID[parseInt(v, 10)] || (I18N.LANGS[v] ? v : ''); if (l) { fileVal = v; fileLang = l; break; } } catch {}
  }
  if (fileLang && fileVal !== S.langFileSeen) return settings.set({ lang: fileLang, langChosen: true, langFileSeen: fileVal });
  if (S.langChosen && S.lang) return;
  const loc = (app.getLocale() || 'en').slice(0, 2);
  settings.set({ lang: I18N.LANGS[loc] ? loc : 'en', langChosen: true });
}
ipcMain.on('i18n:lang', e => { e.returnValue = i18n.lang; });
ipcMain.on('i18n:page', e => {
  const keys = ['Télécharger cette vidéo', 'Masquer', 'Remplir avec mon profil', 'mon profil', '(sans identifiant)', '— mot de passe enregistré'];
  e.returnValue = Object.fromEntries(keys.map(k => [k, T(k)]));
});
