const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

const DEFAULT_TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.demonii.com:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'udp://exodus.desync.com:6969/announce',
  'udp://tracker.dler.org:6969/announce',
  'udp://explodie.org:6969/announce',
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.btorrent.xyz',
];

function defaults(app) {
  return {
    dir: path.join(app.getPath('downloads'), 'DrYAE'),
    categorize: true,
    // 1.7.2 : dossier choisi pour chaque catégorie (vide = dossier principal) et « dossier du moment » (vide = éteint)
    catDirs: {}, tempDir: '',
    connections: 8,
    parallel: 3,
    perSite: 0,
    speedLimit: 0,            // Ko/s, 0 = illimité
    speedLimitOn: false,
    maxRetries: 10,
    userAgent: '',
    proxy: { enabled: false, url: '' },
    // 1.7.2 : mode turbo (OneDrive et Windows Update mis en pause pendant les gros téléchargements)
    turbo: { auto: false, stopWhenDone: true, onedrive: true, winupdate: true },
    // accessibilité : taille du texte de DrYAE (%), contraste élevé, lecture facilitée, animations, mode simple
    a11y: { scale: 100, contrast: 'auto', easy: false, motion: 'auto', simple: false },
    rmFiles: false,           // case « Supprimer aussi le fichier » (dernier choix)
    // 1.7.4 : vérification de sécurité des fichiers terminés (vrai type, faux fichiers bloqués, marque du web, antivirus)
    security: { check: true, block: true, motw: true, autoScan: true },
    // 1.7.4 : enregistrer une vidéo pendant sa lecture (lecteurs sans fichier, « blob: ») : désactivé par défaut
    recorder: { enabled: false, speed: 4 },
    duplicate: 'ask',         // ask | rename | overwrite (doublon : même lien ou même titre)
    confirmClear: true,
    autoUpdateCheck: true,    // vérifier automatiquement les nouvelles versions sur GitHub (désactivable)       // demander avant de vider la liste des terminés
    notify: true,
    sound: true,
    clipboard: true,
    tray: true,
    startWithWindows: false,
    // 1.6.8 : DrYAE s'ouvre sur le navigateur (ou sur le gestionnaire, au choix)
    startView: 'browser',
    startMinimized: false,
    shutdownWhenDone: false,
    autoOpenWebpage: true,
    hls: { connections: 6, convert: true, quality: 'best' },
    ytdl: { mode: 'video', quality: '1080', audioFormat: 'mp3', audioBitrate: '320', updated: 0 },
    restoreSession: false,
    winBounds: null,
    torrent: {
      enabled: true, seed: true, ratio: 1.0, seedTime: 0, uploadLimit: 0, downloadLimit: 0, dht: true, lsd: true, port: 0, autoPort: 0, maxActive: 3,
      useDefaultTrackers: true, alwaysAllTrackers: true, trackersUrl: 'https://raw.githubusercontent.com/ngosang/trackerslist/master/trackers_best.txt',
      trackers: DEFAULT_TRACKERS.join('\n'), fetchMetadata: true, sequential: false, maxConns: 150, folderView: false, rememberDir: false, lastDir: '', askAdd: true,
    },
    browser: {
      home: 'dryae://start', search: 'google', adblock: true, whitelist: [], blockPopups: true,
      // listes en plus des listes intégrées (EasyList, EasyPrivacy, uBlock, Peter Lowe)
      filterLists: ['https://easylist-downloads.adblockplus.org/liste_fr.txt'],
      adblockUpdated: 0,
      hostsSources: [], customFilters: '',
      ua: 'desktop', clearOnExit: false, sniffExtra: 'zip,rar,7z,apk,exe,pdf', captureSubtitles: true,
      doh: '', extractLinks: true, cookies: true,
      vault: { offer: true, autofill: true, hello: false, payments: true, paymentsHello: true, addresses: true, suggest: true },
      autofillProfile: { enabled: false, profile: {} },
      // 1.6.4 : extensions intégrées (activables, masquables dans la barre d'outils, retirables)
      modules: {
        adblock: { installed: true, enabled: true, pinned: true },
        capture: { installed: true, enabled: true, pinned: true },
        translate: { installed: true, enabled: true, pinned: true },
        scan: { installed: true, enabled: true, pinned: true },
        lights: { installed: true, enabled: true, pinned: false },
        pip: { installed: true, enabled: true, pinned: true },
      },
      adLists: { privacy: true, cookies: false, annoyances: false, regional: true, malware: true, peterLowe: true },
      adModes: {}, adDefaultMode: 'optimal', extUnpinned: [], tbOrder: [],
      translate: { target: '', provider: 'google', selection: 'button', deeplKey: '', libreUrl: '', libreKey: '', second: '', hideSame: false, delay: 0, offSites: [], autoSites: [] },
      scan: { source: 'auto', target: '', font: 'auto', icons: true, withEng: false, autoSites: [], tutoie: true },
      lights: { opacity: 85, auto: false, color: '#000000', fade: true, clickOff: false, eye: false, eyeLevel: 30, glow: false, wheelVolume: false, stopAutoplay: false, videoTools: true, nightAll: false, nightSchedule: false, nightFrom: '20:00', nightTo: '07:00', nightHosts: [], nightExcept: [] },
      pip: { side: 'right', hidden: [] },
      showBookmarksBar: false, showHome: true, startup: 'newtab', startupPages: [],
      nativeDl: { ask: false, dir: '' },
      zoomDefault: 0,
      // 1.7.5 : protections : HTTPS uniquement (sites autorisés en http), adresse IP protégée (WebRTC),
      // « ne pas me suivre » (GPC + DNT), JavaScript et images bloqués site par site
      httpsOnly: true, httpsExcept: [], webrtcProtect: true, gpc: true, siteJs: {}, siteImg: {},
      // 1.7.5 (perso) : cookies des autres sites refusés (sites autorisés à part), types de fichiers à détecter par site
      blockThirdPartyCookies: false, tpcAllow: [], siteSniff: {}, adAllow: {},
      // 1.7.5 (perso) : verrou (Windows Hello ou code de secours) des onglets privés, mots de passe et historique
      menuTiles: ['newtab', 'newwin', 'private'],
      lock: { on: false, minutes: 5, private: true, passwords: true, history: false, pin: '' },
    },
    scheduler: { enabled: false, start: '02:00', stop: '', days: [0, 1, 2, 3, 4, 5, 6], addNew: false, shutdown: false },
    dataLimit: { enabled: false, mb: 0, used: 0, day: '' },
    // 1.7.5 : téléchargements mis en pause quand le PC portable passe sur batterie (repris sur secteur)
    power: { pauseOnBattery: false },
    // 1.7.5 : téléchargements terminés retirés de la liste après N jours (0 = jamais ; les fichiers restent sur le disque)
    autoClean: 0,
    theme: { mode: 'dark', accent: 'system' }, // 'system' = couleur d'accent de Windows
    passwords: [],            // [{host, user, pass(enc)}]
    siteLimits: [],           // [{host, max, speed (Ko/s), conns}]
    // 1.7.5 (perso) : connexion limitée de Windows (forfait du téléphone) : demander avant les gros fichiers, torrents en pause
    metered: { enabled: true, askMb: 100, torrents: true },
    // 1.7.5 (perso) : déplacer les fichiers terminés (autre dossier ou autre disque) ; relancer de zéro les liens sans reprise
    moveDone: { enabled: false, dir: '' }, restartNoResume: true,
    // 1.7.5 (perso) : sons : 'none', 'beep' (DrYAE), ou chemin d'un fichier son (sons de Windows ou fichier à soi)
    sounds: { start: 'none', done: 'beep', error: 'none' },
    lang: '',
    langChosen: false,
  };
}

function deepMerge(base, over) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined ? base : over;
  const out = { ...base };
  for (const k in over || {}) out[k] = k in base ? deepMerge(base[k], over[k]) : over[k];
  return out;
}

class Settings extends EventEmitter {
  constructor(app) {
    super();
    this.file = path.join(app.getPath('userData'), 'settings.json');
    this.def = defaults(app);
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch {}
    this.data = deepMerge(this.def, saved);
    // 1.7.1 : torrents plus rapides — l'ancien réglage par défaut (55 pairs) passe à 150
    // 1.7.2 : au démarrage, DrYAE ouvre la page d'accueil ; les anciens onglets reviennent seulement si on l'a choisi soi-même
    if (!saved.v172) { const b = this.data.browser || {}; if (!b.startupChosen && b.startup === 'restore') { b.startup = 'newtab'; this.data.restoreSession = false; } this.data.v172 = true; try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch {} }
    // 1.7.2 : « Image dans l'image » devient « Contrôle multimédia » : son bouton se montre dans la barre (seulement
    // quand un onglet a une vidéo ou un son, comme dans Chrome)
    if (!saved.v172media) { const m = this.data.browser?.modules?.pip; if (m) m.pinned = true; this.data.v172media = true; try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch {} }
    // 1.7.5 : « HTTPS uniquement » et « ne pas me suivre » activés par défaut ; nettoyage de la liste désactivé par défaut
    if (!saved.v175def) { const b = this.data.browser || {}; b.httpsOnly = true; b.gpc = true; this.data.autoClean = 0; this.data.v175def = true; try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch {} }
    if (!saved.v171) { if (this.data.torrent && this.data.torrent.maxConns === 55) this.data.torrent.maxConns = 150; this.data.v171 = true; }
    // 1.7.2 : traduction IA retirée : la clé Gemini enregistrée est effacée de ce PC
    if (this.data.browser && this.data.browser.scan && this.data.browser.scan.ai) { delete this.data.browser.scan.ai; try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch {} }
    // 1.6.1 : on demande désormais quoi faire en cas de doublon (l'ancien réglage par défaut était « renommer »)
    if (!saved.v161) { this.data.duplicate = 'ask'; this.data.v161 = true; }
    // 1.6.4 : le bloqueur devient une extension intégrée ; la liste française passe dans les listes proposées
    if (!saved.v164) {
      const b = this.data.browser;
      b.modules.adblock.enabled = b.adblock !== false;
      const FR = 'https://easylist-downloads.adblockplus.org/liste_fr.txt';
      if ((b.filterLists || []).includes(FR)) { b.filterLists = b.filterLists.filter(u => u !== FR); b.adLists.regional = true; }
      b.startup = this.data.restoreSession === false ? 'newtab' : 'restore';
      this.data.v164 = true;
      try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch {}
    }
    // 1.6.6 : le bouton de traduction s'affiche aussi pour un texte déjà dans votre langue (il est traduit dans la 2e langue)
    if (!saved.v166) {
      const t = this.data.browser.translate || {}; t.hideSame = false;
      // lecture automatique de la langue des images (nouveau moteur)
      if (this.data.browser.scan) this.data.browser.scan.source = 'auto';
      this.data.v166 = true;
      try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch {}
    }
    // 1.6.8 : les lumières restent éteintes quand on clique dans la page (les clics passent à travers la zone sombre)
    if (!saved.v168) {
      if (this.data.browser.lights) this.data.browser.lights.clickOff = false;
      this.data.v168 = true;
      try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch {}
    }
    // 1.6.9 : le traducteur de scans ne démarre plus jamais tout seul (seulement quand on clique dessus)
    if (!saved.v169b) {
      if (this.data.browser.scan) this.data.browser.scan.autoSites = [];
      this.data.v169b = true;
      try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch {}
    }
  }
  get() { return this.data; }
  set(patch) {
    this.data = deepMerge(this.data, patch);
    try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch {}
    this.emit('change', this.data, patch);
    return this.data;
  }
  reset() { this.data = JSON.parse(JSON.stringify(this.def)); this.set({}); return this.data; }
}

module.exports = { Settings, DEFAULT_TRACKERS };
