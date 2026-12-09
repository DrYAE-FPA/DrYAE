// Mises à jour en un clic (GitHub Releases) + liens « Donner mon avis » / « Faire un don »
const fs = require('fs');
const path = require('path');
const { app, shell } = require('electron');

// date de construction de cette copie de DrYAE (écrite par la construction sur GitHub) :
// une construction plus récente avec le même numéro est reconnue comme une mise à jour
function buildDate() {
  try { const d = Date.parse(require('../../package.json').dryaeBuild || ''); if (!isNaN(d)) return d; } catch {}
  // copie construite avant cette option (1.6.9 d'origine) : date d'installation de l'application
  try { return fs.statSync(path.join(process.resourcesPath || '', 'app.asar')).mtimeMs || 0; } catch { return 0; }
}
// version publiée plus récente : numéro plus grand, ou même numéro construit au moins 30 minutes après cette copie
function rebuilt(version, date) {
  const b = buildDate(), d = Date.parse(date || '');
  return !!(b && !isNaN(d) && version === app.getVersion() && d > b + 30 * 60e3);
}
function readConfig() {
  for (const p of [path.join(process.resourcesPath || '', 'dryae.config.json'), path.join(__dirname, '..', '..', 'dryae.config.json')]) {
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch {}
  }
  return { github: { owner: '', repo: '' }, donateUrl: '' };
}

class Updater {
  constructor({ send, notify, T, auto, beforeInstall, prefs }) {
    this.send = send; this.notify = notify; this.T = T; this.auto = auto || (() => true); this.beforeInstall = beforeInstall || (() => {});
    // réglages gardés : version écartée après un retour en arrière ({ v, at })
    this.prefs = prefs || { get: () => null, set: () => {} };
    this.target = null; // retour à une version précédente en cours
    this.cfg = readConfig();
    this.state = { status: 'idle', version: null, progress: 0, error: null };
    this.au = null;
  }
  get repoUrl() { const g = this.cfg.github || {}; return g.owner && g.repo ? `https://github.com/${g.owner}/${g.repo}` : ''; }
  info() {
    return { configured: !!this.repoUrl, repoUrl: this.repoUrl, feedbackUrl: this.repoUrl ? this.repoUrl + '/issues/new/choose' : '', releasesUrl: this.repoUrl ? this.repoUrl + '/releases' : '',
      donateUrl: this.cfg.donateUrl || '', current: app.getVersion(), installed: this.isInstalled(), ...this.state };
  }
  // la version portable (zip) ne peut pas se remplacer elle-même : on ouvre alors la page des versions
  isInstalled() { try { return fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall DrYAE.exe')); } catch { return false; } }
  // 1.7.4 : pendant le téléchargement, au plus 2 annonces par seconde (avant : des dizaines, et la page des
  // Paramètres se redessinait à chaque fois, ce qui faisait ramer DrYAE)
  set(s) {
    const prev = this.state.status; Object.assign(this.state, s);
    if (s.status === 'downloading' && prev === 'downloading') {
      const now = Date.now(); if (now - (this._lastSend || 0) < 500) { clearTimeout(this._sendT); this._sendT = setTimeout(() => { this._lastSend = Date.now(); this.send('update-state', this.info()); }, 500); return; }
      this._lastSend = now;
    }
    clearTimeout(this._sendT); this.send('update-state', this.info());
  }
  init() {
    if (!this.repoUrl || !app.isPackaged) return;
    try {
      const { autoUpdater } = require('electron-updater');
      autoUpdater.autoDownload = false;
      autoUpdater.autoInstallOnAppQuit = true;
      autoUpdater.disableWebInstaller = true;
      // electron-updater a besoin du fichier app-update.yml : s'il manque (ancienne construction), on le crée
      const g = this.cfg.github;
      const yml = `provider: github\nowner: ${g.owner}\nrepo: ${g.repo}\nupdaterCacheDirName: dryae-updater\n`;
      const own = path.join(process.resourcesPath || '', 'app-update.yml');
      if (!fs.existsSync(own)) {
        const alt = path.join(app.getPath('userData'), 'app-update.yml');
        try { fs.writeFileSync(alt, yml); autoUpdater.updateConfigPath = alt; } catch {}
      }
      autoUpdater.setFeedURL({ provider: 'github', owner: g.owner, repo: g.repo });
      // même numéro de version mais construction plus récente : proposée aussi
      const orig = autoUpdater.isUpdateAvailable.bind(autoUpdater);
      autoUpdater.isUpdateAvailable = info => this.wanted(info, orig);
      autoUpdater.on('checking-for-update', () => this.set({ status: 'checking', error: null }));
      autoUpdater.on('update-available', i => {
        if (this.target) { this.set({ status: 'downloading', version: i.version, rollback: true, progress: 0 }); autoUpdater.downloadUpdate().catch(e => this.set({ status: 'error', error: e.message })); return; }
        const fix = i.version === app.getVersion(); this.set({ status: 'available', version: i.version, rebuilt: fix, rollback: false }); this.notify(this.T('Mise à jour disponible'), 'DrYAE ' + i.version + '');
      });
      autoUpdater.on('update-not-available', () => this.set({ status: 'latest' }));
      autoUpdater.on('download-progress', p => this.set({ status: 'downloading', progress: p.percent || 0, transferred: p.transferred || 0, total: p.total || 0, speed: p.bytesPerSecond || 0 }));
      autoUpdater.on('update-downloaded', i => this.set({ status: 'ready', version: i.version, progress: 100, speed: 0 }));
      autoUpdater.on('error', e => this.set({ status: 'error', error: String(e && e.message || e).split('\n')[0] }));
      this.au = autoUpdater;
      // vérification automatique (désactivable dans Paramètres → À propos)
      setTimeout(() => this.auto() && this.check(), 4000); // tôt : l'icône de mise à jour s'affiche dès l'ouverture
      setInterval(() => this.auto() && this.check(), 6 * 3600 * 1000);
    } catch (e) { console.error('updater', e.message); }
  }
  // version proposée ? (retour en arrière choisi, version écartée, construction plus récente avec le même numéro)
  async wanted(info, orig) {
    // retour à une version précédente choisie dans les Paramètres : c'est elle qu'on veut
    if (this.target) return !!info && info.version === this.target;
    // version écartée après un retour en arrière : plus proposée, sauf si elle est republiée plus tard (même numéro refait)
    const sk = this.prefs.get();
    if (info && sk && sk.v === info.version && !(Date.parse(info.releaseDate || '') > Date.parse(sk.at || '') + 30 * 60e3)) return false;
    return (orig ? await orig(info) : false) || rebuilt(info && info.version, info && info.releaseDate);
  }
  // feed GitHub habituel (après un retour en arrière annulé ou terminé)
  normalFeed() {
    if (!this.au || !this.target) return;
    this.target = null; this.au.allowDowngrade = false;
    try { const g = this.cfg.github; this.au.setFeedURL({ provider: 'github', owner: g.owner, repo: g.repo }); } catch {}
  }
  // versions publiées (pour revenir à une version précédente) : les plus récentes d'abord
  async versions() {
    if (!this.repoUrl) return [];
    const g = this.cfg.github;
    const r = await fetch(`https://api.github.com/repos/${g.owner}/${g.repo}/releases?per_page=30`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('GitHub ' + r.status);
    const list = (await r.json()).filter(x => !x.draft && !x.prerelease && (x.assets || []).some(a => /^DrYAE-Setup.*\.exe$/i.test(a.name)))
      .map(x => ({ version: String(x.tag_name || '').replace(/^v/, ''), date: x.published_at || x.created_at || '' }))
      .filter(x => /^\d+\.\d+\.\d+$/.test(x.version));
    list.sort((a, b) => newer(a.version, b.version) ? -1 : newer(b.version, a.version) ? 1 : 0);
    return list;
  }
  // 1.7.2 : revenir à une version précédente (en cas de problème avec une mise à jour) : elle est téléchargée puis
  // installée au redémarrage, avec vos réglages ; la version quittée n'est plus proposée (sauf si elle est republiée)
  async rollback(version) {
    version = String(version || '').replace(/^v/, '');
    if (!/^\d+\.\d+\.\d+$/.test(version) || !this.repoUrl) return this.info();
    let cur = null; try { cur = (await this.versions()).find(x => x.version === app.getVersion()); } catch {}
    this.prefs.set({ v: app.getVersion(), at: cur ? cur.date : new Date().toISOString() });
    if (!this.au) { shell.openExternal(`${this.repoUrl}/releases/tag/v${version}`); return this.info(); }
    this.target = version;
    this.au.allowDowngrade = true;
    this.au.setFeedURL({ provider: 'generic', url: `${this.repoUrl}/releases/download/v${version}` });
    this.set({ status: 'checking', version, rollback: true, error: null });
    try { await this.au.checkForUpdates(); } catch (e) { this.set({ status: 'error', error: e.message }); this.normalFeed(); }
    return this.info();
  }
  async check() {
    if (!this.repoUrl) return this.info();
    if (this.state.status !== 'downloading' && this.state.status !== 'ready') this.normalFeed();
    if (!this.au) { // version non installée : on lit simplement la dernière version publiée
      try {
        const r = await fetch(`https://api.github.com/repos/${this.cfg.github.owner}/${this.cfg.github.repo}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
        if (r.ok) { const j = await r.json(); const v = String(j.tag_name || '').replace(/^v/, ''); const fix = rebuilt(v, j.published_at || j.created_at); this.set({ status: v && (newer(v, app.getVersion()) || fix) ? 'available' : 'latest', version: v, rebuilt: fix }); }
        else this.set({ status: 'error', error: 'GitHub ' + r.status });
      } catch (e) { this.set({ status: 'error', error: e.message }); }
      return this.info();
    }
    try { await this.au.checkForUpdates(); } catch (e) { this.set({ status: 'error', error: e.message }); }
    return this.info();
  }
  async install() {
    if (!this.au) { if (this.repoUrl) shell.openExternal(this.repoUrl + '/releases/latest'); return; }
    // installation silencieuse (sans fenêtre d'installation ni choix de langue), puis DrYAE se rouvre tout seul
    if (this.state.status === 'ready') {
      try { this.beforeInstall(); } catch {}
      // 1.7.4 : l'installation se fait sans fenêtre : un message dit d'attendre (relancer DrYAE pendant qu'il est
      // remplacé donnait « Cannot find module … main.js »)
      try { this.notify(this.T('Installation de la mise à jour'), this.T('DrYAE se rouvre tout seul dans moins d\'une minute. Ne le relance pas pendant ce temps.')); } catch {}
      return setTimeout(() => this.au.quitAndInstall(true, true), 1500);
    }
    this.set({ status: 'downloading', progress: 0 });
    try { await this.au.downloadUpdate(); } catch (e) { this.set({ status: 'error', error: e.message }); }
  }
}
function newer(a, b) {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0), pb = b.split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) > (pb[i] || 0)) return true; if ((pa[i] || 0) < (pb[i] || 0)) return false; }
  return false;
}
module.exports = { Updater, rebuilt, buildDate };
