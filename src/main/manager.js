const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { EventEmitter } = require('events');
const undici = require('undici');
const { HttpDownload } = require('./engine/http');
const { HlsDownload, parseMaster, parseMedia } = require('./engine/hls');
const { TorrentDownload, TorrentHub } = require('./engine/torrent');
const { YtdlHub, YtdlDownload } = require('./engine/ytdl');
const { Limiter } = require('./limiter');
const tools = require('./tools');
const { classify, AUTO } = require('./errors');

const UA_DEFAULT = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${(process.versions.chrome || '152').split('.')[0]}.0.0.0 Safari/537.36`;
const ACTIVE = ['running', 'merging'];

class Manager extends EventEmitter {
  constructor({ userDir, settings, decrypt }) {
    super();
    this.settings = settings;
    this.decrypt = decrypt || (x => x);
    this.storeFile = path.join(userDir, 'downloads.json');
    this.torrentDir = path.join(userDir, 'torrents');
    fs.mkdirSync(this.torrentDir, { recursive: true });
    this.limiter = new Limiter();
    this.torrents = new TorrentHub(this);
    this.ytdl = new YtdlHub(this, userDir);
    this.cookieFileFor = null; // fourni par le processus principal (cookies du navigateur)
    this.list = [];
    this.makeDispatcher();
    this.applySpeed();
    settings.on('change', (_d, patch) => {
      if (patch.proxy) this.makeDispatcher();
      if ('speedLimit' in patch || 'speedLimitOn' in patch || patch.torrent) { this.applySpeed(); }
      this.schedule();
    });
    try { JSON.parse(fs.readFileSync(this.storeFile, 'utf8')).forEach(d => this.attach(this.create(d))); } catch {}
    this._wasBusy = false;
    setInterval(() => this.loop(), 500);
    setInterval(() => this.schedulerTick(), 15000);
    setInterval(() => this.autoRetry(), 3000);
    this.online = () => true; // remplacé par le processus principal (état de la connexion de Windows)
    setTimeout(() => this.torrents.refreshTrackerList(u => this.fetch(u)), 4000);
    // yt-dlp : vérifié 90 s après le démarrage puis toutes les heures (mis à jour au plus une fois par jour)
    const ytCheck = () => this.ytdl.dailyCheck(() => this.list.some(d => d.type === 'ytdl' && ['running', 'merging'].includes(d.status)), () => this.online()).catch(() => {});
    setTimeout(ytCheck, 90e3); setInterval(ytCheck, 3600e3);
  }

  // --- réseau ---
  makeDispatcher() {
    const p = this.settings.get().proxy;
    const opts = { connect: { timeout: 20000 }, headersTimeout: 30000, bodyTimeout: 60000, connections: 64 };
    try {
      this.dispatcher = p.enabled && p.url ? new undici.ProxyAgent({ uri: p.url.includes('://') ? p.url : 'http://' + p.url, ...opts }) : new undici.Agent(opts);
    } catch { this.dispatcher = new undici.Agent(opts); }
  }
  fetch(url, opts = {}) { return undici.fetch(url, { redirect: 'follow', dispatcher: this.dispatcher, ...opts }); }
  buildHeaders(item, extra) {
    const S = this.settings.get();
    const h = { 'User-Agent': S.userAgent || UA_DEFAULT, Accept: '*/*', 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8' };
    const ih = item.headers || {};
    for (const k in ih) if (ih[k]) h[k] = ih[k];
    if (item.pageUrl && !h.Referer) h.Referer = item.pageUrl;
    let host = '';
    try { host = new URL(item.url).hostname; } catch {}
    const cred = S.passwords.find(p => p.host && (host === p.host || host.endsWith('.' + p.host)));
    if (cred && !h.Authorization) h.Authorization = 'Basic ' + Buffer.from(`${cred.user}:${this.decrypt(cred.pass)}`).toString('base64');
    return { ...h, ...extra };
  }
  // taille d'un fichier distant sans le télécharger (-1 = inconnue)
  async probeSize(url, headers = {}) {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 12000);
    try {
      const r = await this.fetch(url, { headers: this.buildHeaders({ headers, url }, { Range: 'bytes=0-0' }), signal: ac.signal });
      let size = -1; const cr = r.headers.get('content-range');
      if (cr && /\/(\d+)/.test(cr)) size = +cr.match(/\/(\d+)/)[1]; else if (r.status === 200 && r.headers.get('content-length')) size = +r.headers.get('content-length');
      const type = (r.headers.get('content-type') || '').split(';')[0];
      try { await r.body?.cancel(); } catch {}
      return { url, size, type, status: r.status };
    } catch { return { url, size: -1, type: '', status: 0 }; } finally { clearTimeout(t); ac.abort(); }
  }
  // flux HLS (m3u8) : taille estimée (~), nombre de morceaux, résolution et durée, sans rien télécharger
  async hlsInfo(url, headers = {}) {
    const get = async u => {
      const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 15000);
      try { const r = await this.fetch(u, { headers: this.buildHeaders({ headers, url: u }, {}), signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return { text: await r.text(), url: r.url || u }; } finally { clearTimeout(t); }
    };
    const estimate = async media => {
      const segs = media.segs; if (!segs.length) return 0;
      if (segs.every(s => s.url === segs[0].url)) { const p = await this.probeSize(segs[0].url, headers); return p.size > 0 ? p.size : 0; }
      const idx = [...new Set([0, segs.length >> 1, segs.length - 1].filter(i => i >= 0 && i < segs.length))];
      const sz = (await this.probeSizes(idx.map(i => segs[i].url), headers)).map(p => p.size).filter(x => x > 0);
      return sz.length ? Math.round(sz.reduce((a, b) => a + b, 0) / sz.length * segs.length) : 0;
    };
    let top = await get(url), width = 0, height = 0, bw = 0, variants = 0, audioSize = 0;
    if (/#EXT-X-STREAM-INF/i.test(top.text)) {
      const m = parseMaster(top.text, top.url);
      const v = m.variants[0]; if (!v) throw new Error('Aucune variante vidéo dans la liste');
      variants = m.variants.length; bw = v.bandwidth;
      [width, height] = (v.resolution || '').split('x').map(n => +n || 0);
      const au = v.audio && m.audios.find(a => a.group === v.audio && a.def) || (v.audio && m.audios.find(a => a.group === v.audio));
      if (au) { try { audioSize = await estimate(parseMedia((await get(au.url)).text, au.url)); } catch {} }
      top = await get(v.url);
    }
    const media = parseMedia(top.text, top.url);
    let size = await estimate(media).catch(() => 0);
    if (!size && bw && media.total) size = Math.round(bw * media.total / 8);
    return { size: size ? size + audioSize : -1, approx: true, pieces: media.segs.length, duration: Math.round(media.total), width, height, variants, encrypted: media.segs.some(s => s.key) };
  }
  async probeSizes(urls, headers) {
    const out = new Array(urls.length); let i = 0;
    await Promise.all(Array.from({ length: Math.min(6, urls.length) }, async () => { while (i < urls.length) { const k = i++; out[k] = await this.probeSize(urls[k], headers); } }));
    return out;
  }
  applySpeed() {
    const S = this.settings.get();
    this.limiter.setRate(S.speedLimitOn && S.speedLimit > 0 ? S.speedLimit * 1024 : 0);
    this.torrents.applyLimits();
  }
  ffmpeg() { return tools.ffmpegPath(); }
  runFfmpeg(a) { return tools.runFfmpeg(a); }

  countData(n) {
    const L = this.settings.get().dataLimit;
    if (!L.enabled || !L.mb) return;
    const day = new Date().toISOString().slice(0, 10);
    this._data = this._data || { day: L.day, used: L.used || 0 };
    if (this._data.day !== day) this._data = { day, used: 0 };
    this._data.used += n;
    if (this._data.used > L.mb * 1024 * 1024 && !this._dataHit) {
      this._dataHit = true;
      this.pauseAll();
      this.emit('notice', { title: 'Limite de données atteinte', body: `Les ${L.mb} Mo autorisés aujourd'hui sont consommés. Téléchargements mis en pause.` });
      this.settings.set({ dataLimit: { used: this._data.used, day } });
    }
  }

  // place libre avant de commencer (taille connue) : erreur claire au lieu d'un disque plein à 95 %
  async checkSpace(dir, size) {
    if (!(size > 0) || !fsp.statfs) return;
    let st; try { st = await fsp.statfs(dir); } catch { return; }
    const free = Number(st.bavail) * Number(st.bsize), need = size + 50 * 1024 * 1024;
    if (free < need) throw Object.assign(new Error(`Espace disque insuffisant : ${Math.ceil(size / 1048576)} Mo nécessaires, ${Math.floor(free / 1048576)} Mo libres`), { code: 'ENOSPC' });
  }
  // reprise automatique : internet coupé ou site en panne passagère -> nouvel essai, attente qui grandit (15 s … 5 min)
  autoRetry() {
    const now = Date.now();
    for (const d of this.list) {
      if (d.status !== 'error') { if (d.status === 'done') d._autoTries = 0; continue; }
      if (!AUTO.has(classify(d.error, d.errorCode)) || (d._autoTries || 0) >= 40) continue;
      if (!d._retryAt) { d._retryAt = now + Math.min(300000, 15000 * 2 ** Math.min(5, d._autoTries || 0)); d.changed(); continue; }
      if (now < d._retryAt || !this.online()) continue;
      d._autoTries = (d._autoTries || 0) + 1; d._retryAt = 0;
      d.status = 'queued'; d.error = null; d.errorCode = null; d.changed();
    }
    this.schedule();
  }

  // --- éléments ---
  create(d) {
    if (d.type === 'torrent') return new TorrentDownload(d, this);
    if (d.type === 'hls') return new HlsDownload(d, this);
    if (d.type === 'ytdl') return new YtdlDownload(d, this);
    return new HttpDownload(d, this);
  }
  attach(d) {
    d.on('update', () => { this.emit('changed', d.view()); this.save(); });
    d.on('finished', () => {
      if (d.errorCode === 'ishls' && d.type === 'http') return this.convertToHls(d);
      // 1.7.5 (perso) : lien qui ne permet pas la reprise : recommencé une fois depuis le début (réglage)
      if (d.type === 'http' && d.status === 'error' && ['norange', 'sizechanged'].includes(d.errorCode) && this.settings.get().restartNoResume !== false && !d._restarted) {
        d._restarted = true; const T = global.DRYAE_T || (x => x);
        Promise.resolve(d.reset()).then(() => { d.status = 'queued'; d.error = null; d.errorCode = null; d.resumable = false; d.changed(); this.save(); this.schedule(); });
        this.emit('notice', { title: T('Reprise impossible'), body: T('« {0} » recommence depuis le début : le site ne permet pas de reprendre.').replace('{0}', d.name || d.url) });
        return;
      }
      this.emit('itemFinished', d); this.schedule();
    });
    this.list.push(d);
  }
  add(opts) {
    const S = this.settings.get();
    this._lastAdded = Math.max(Date.now(), (this._lastAdded || 0) + 1);
    const data = { ...opts, added: this._lastAdded, dir: opts.dir || '', autoDir: !opts.dir };
    // titre lisible plutôt qu'un lien : nom générique (master.m3u8…) -> titre de la page
    const { isGenericName, cleanTitle, nameFromUrl, extOf, sanitize } = require('./util');
    const pt = cleanTitle(opts.pageTitle || '');
    if (pt && !opts.title && (opts.type === 'hls' || opts.type === 'http')) {
      const cur = opts.name || (opts.url ? nameFromUrl(opts.url) : '');
      if (!cur || isGenericName(cur)) {
        const ext = opts.type === 'http' ? (extOf(cur) || extOf(opts.url || '')) : '';
        data.name = sanitize(pt) + (ext && /^(mp4|webm|mkv|mov|m4a|mp3|ts|flv|avi)$/i.test(ext) ? '.' + ext : '');
      }
    }
    // torrent déjà présent (même empreinte) : jamais en double ; l'interface propose d'ajouter ses trackers
    if (opts.type === 'torrent') {
      const h = String(opts.infoHash || (/xt=urn:btih:([a-z0-9]+)/i.exec(opts.url || '') || [])[1] || '').toLowerCase();
      const ex = h && this.list.find(d => d.type === 'torrent' && String(d.infoHash || (/xt=urn:btih:([a-z0-9]+)/i.exec(d.url || '') || [])[1] || '').toLowerCase() === h);
      if (ex) { const tr = (String(opts.url || '').match(/[?&]tr=([^&]+)/g) || []).map(x => decodeURIComponent(x.replace(/^[?&]tr=/, ''))).filter(x => /^(udp|https?):\/\//.test(x)); return { duplicate: { id: ex.id, name: ex.name || decodeURIComponent(((/[?&]dn=([^&]+)/.exec(ex.url || '') || [])[1] || '').replace(/\+/g, ' ')) || ex.infoHash || h, torrent: true, trackers: tr, newTrackers: tr.filter(x => !(ex.trackersExtra || []).includes(x)).length } }; }
    }
    // doublon : même lien ou même titre déjà dans la liste -> on demande quoi faire
    if (opts.type !== 'torrent') {
      const act = opts.dupAction || (S.duplicate === 'ask' ? '' : S.duplicate);
      const dup = this.findDuplicate(data);
      if (dup) {
        if (!act) return { duplicate: { id: dup.id, url: data.url, name: dup.name || dup.title || dup.url, status: dup.status, file: dup.file && fs.existsSync(dup.file) ? dup.file : '' } };
        if (act === 'skip') return null;
        if (act === 'overwrite') { data.onExist = 'overwrite'; if (!data.name && (dup.name || dup.title)) data.name = dup.type === data.type ? (dup.name || null) : data.name; this.remove([dup.id], true); }
      }
    }
    delete data.dupAction;
    data.status = opts.schedule ? 'scheduled' : opts.startNow === false ? 'paused' : 'queued';
    if (S.scheduler.enabled && S.scheduler.addNew && !opts.startNow && !opts.schedule) data.status = 'scheduled';
    const d = this.create(data);
    if (opts.type === 'http' && opts.connections) d.connections = opts.connections;
    this.attach(d);
    this.save();
    this.emit('changed', d.view());
    this.emit('itemAdded', d);
    this.schedule();
    return d.view();
  }
  // 1.7.4 : fichier déjà prêt sur le disque (vidéo enregistrée pendant sa lecture) : ajouté comme téléchargement terminé
  addFinishedFile({ file, url, pageUrl, title }) {
    const st = fs.statSync(file);
    this._lastAdded = Math.max(Date.now(), (this._lastAdded || 0) + 1);
    const d = this.create({ type: 'http', url: url || 'file:///' + file.replace(/\\/g, '/'), dir: path.dirname(file), autoDir: false, file, name: path.basename(file), size: st.size, status: 'done', added: this._lastAdded, finished: Date.now(), pageUrl: pageUrl || '', title: title || '' });
    this.attach(d);
    this.save();
    this.emit('changed', d.view());
    this.emit('itemFinished', d);
    return d.view();
  }
  get(id) { return this.list.find(d => d.id === id); }
  // un lien http qui s'avère être une playlist m3u8 devient un téléchargement de flux vidéo
  convertToHls(d) {
    const i = this.list.indexOf(d);
    if (i < 0) return;
    const j = d.toJSON();
    const h = this.create({ ...j, type: 'hls', status: 'queued', error: null, errorCode: null, file: null, size: -1,
      name: j.name && !/\.m3u8$/i.test(j.name) ? j.name : (j.name || '').replace(/\.m3u8$/i, '') || null });
    d.removeAllListeners();
    this.list.splice(i, 1);
    this.attach(h);
    this.list.splice(this.list.length - 1, 1); this.list.splice(i, 0, h);
    this.emit('reload'); this.save(); this.schedule();
  }
  findDuplicate(data) {
    const norm = s => String(s || '').toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').replace(/\s*\(\d+\)$/, '').replace(/\s+/g, ' ').trim();
    const ext = s => (/\.([a-z0-9]{2,4})$/i.exec(String(s || '')) || [])[1]?.toLowerCase() || '';
    const nm = norm(data.name || data.title), u = String(data.url || '');
    return this.list.find(d => {
      if (d.type === 'torrent') return false;
      if (d.type === 'ytdl' && data.type === 'ytdl' && (d.mode || 'video') !== (data.mode || 'video')) return false;
      if (u && d.url === u) return true;
      const dn = norm(d.name || d.title);
      if (!nm || nm.length < 3 || dn !== nm) return false;
      const a = ext(data.name), b = ext(d.name);
      return !a || !b || a === b;
    });
  }
  findDup(url) { return this.list.find(d => d.url === url && d.status !== 'done'); }

  schedule() {
    const S = this.settings.get();
    const max = S.parallel || 3;
    // 1.7.1 : les torrents ont leur propre file (3 en même temps par défaut) ; un torrent bloqué (aucune donnée
    // depuis 3 min) ne compte pas, pour ne pas faire attendre les autres ; le plus avancé passe en premier
    const tmax = Math.max(1, +S.torrent?.maxActive || 3);
    const isT = d => d.type === 'torrent';
    const stalled = d => d.status === 'running' && d._slowSince && Date.now() - d._slowSince > 180000;
    const running = this.list.filter(d => ACTIVE.includes(d.status));
    let n = running.filter(d => !isT(d)).length, nt = running.filter(d => isT(d) && !stalled(d)).length;
    const perHost = {};
    running.forEach(d => (perHost[d.host] = (perHost[d.host] || 0) + 1));
    const prog = d => (d.size > 0 ? (d.downloaded?.() || 0) / d.size : 0);
    const queued = this.list.filter(d => d.status === 'queued');
    const order = [...queued.filter(d => !isT(d)), ...queued.filter(isT).sort((a, b) => (!!b.top - !!a.top) || prog(b) - prog(a))];
    for (const d of order) {
      if (isT(d)) { if (nt >= tmax) continue; nt++; d._slowSince = 0; d._slowFreed = false; d.start(); continue; }
      if (n >= max) continue;
      const h = d.host;
      const lim = (S.siteLimits.find(x => x.host && (h === x.host || h.endsWith('.' + x.host))) || {}).max || S.perSite || 0;
      if (h && lim && (perHost[h] || 0) >= lim) continue;
      n++; perHost[h] = (perHost[h] || 0) + 1;
      d.start();
    }
  }

  loop() {
    const act = this.list.filter(d => ACTIVE.includes(d.status) || d.status === 'seeding');
    act.forEach(d => d.tick());
    // 1.7.1 : torrent qui ne reçoit plus rien → il libère sa place dans la file
    let freed = false;
    for (const d of act) if (d.type === 'torrent' && d.status === 'running') {
      if (d.speed > 1024) d._slowSince = 0; else if (!d._slowSince) d._slowSince = Date.now();
      else if (Date.now() - d._slowSince > 180000 && !d._slowFreed) { d._slowFreed = true; freed = true; }
      if (d.speed > 1024) d._slowFreed = false;
    }
    if (freed && this.list.some(d => d.type === 'torrent' && d.status === 'queued')) this.schedule();
    if (act.length) { this.emit('progress', act.map(d => d.view())); this.save(); }
    const busy = this.list.some(d => ACTIVE.includes(d.status) || d.status === 'queued');
    if (this._wasBusy && !busy) this.emit('allDone', this.list.some(d => d.status === 'error'));
    this._wasBusy = busy;
  }

  schedulerTick() {
    const C = this.settings.get().scheduler;
    if (!C.enabled) return;
    const now = new Date();
    const hm = now.toTimeString().slice(0, 5);
    const day = now.toISOString().slice(0, 10);
    if (!C.days.includes(now.getDay())) return;
    const inWindow = C.stop ? (C.start <= C.stop ? hm >= C.start && hm < C.stop : hm >= C.start || hm < C.stop) : hm >= C.start;
    if (inWindow && this._schedDay !== day + C.start) {
      this._schedDay = day + C.start;
      let k = 0;
      this.list.forEach(d => { if (d.status === 'scheduled') { d.status = 'queued'; d._fromSched = true; d.changed(); k++; } });
      if (k) { this.emit('notice', { title: 'Planificateur', body: `${k} téléchargement(s) démarré(s)` }); this._schedShutdown = C.shutdown; }
      this.schedule();
    }
    if (C.stop && !inWindow && this.list.some(d => d._fromSched && ['running', 'queued'].includes(d.status))) {
      this.list.forEach(d => { if (d._fromSched && ['running', 'queued'].includes(d.status)) { d.pause(); d.status = 'scheduled'; d.changed(); } });
      this.emit('notice', { title: 'Planificateur', body: 'Plage horaire terminée : téléchargements arrêtés' });
    }
  }

  resume(id) {
    const d = this.get(id);
    if (!d) return;
    if (d.meterHold) { d.meterHold = false; d.meterOk = true; }
    if (['paused', 'error', 'scheduled'].includes(d.status)) { d.status = 'queued'; d.error = null; d._retryAt = 0; d._autoTries = 0; d.changed(); this.schedule(); }
    else if (d.status === 'done' && d.type === 'torrent') d.start(); // repartager
  }
  pause(id) { this.get(id)?.pause(); }
  pauseAll() { this.list.forEach(d => d.pause()); }
  resumeAll() { this._dataHit = false; this.list.forEach(d => { if (['paused', 'error'].includes(d.status)) { d.status = 'queued'; d.error = null; d.changed(); } }); this.schedule(); }
  setScheduled(ids, on) {
    ids.forEach(id => { const d = this.get(id); if (!d) return; if (on && ['paused', 'queued', 'error'].includes(d.status)) { d.pause(); d.status = 'scheduled'; d.changed(); } else if (!on && d.status === 'scheduled') { d.status = 'paused'; d.changed(); } });
  }
  async remove(ids, deleteFiles) {
    // mémorisé pour Ctrl+Z (seulement si les fichiers restent sur le disque)
    this.lastRemoved = deleteFiles ? [] : [].concat(ids).map(id => this.get(id)).filter(Boolean).map(d => { const j = d.toJSON(); if (['running', 'queued', 'merging', 'seeding'].includes(j.status)) j.status = 'paused'; return j; });
    for (const id of [].concat(ids)) {
      const d = this.get(id);
      if (!d) continue;
      d.pause?.();
      d.stop?.();
      this.list = this.list.filter(x => x !== d);
      // fichier(s) de l'ordinateur : vers la Corbeille de Windows quand c'est possible (récupérables)
      const target = deleteFiles ? (d.type === 'torrent' ? (d.files?.length ? d.rootPath() : '') : d.file) : '';
      let trashed = false;
      if (target && this.trash && fs.existsSync(target)) { try { await this.trash(target); trashed = true; } catch {} }
      await d.removeFiles(deleteFiles && !trashed).catch(() => {});
      if (d.type === 'torrent' && d.torrentFile) fsp.rm(d.torrentFile, { force: true }).catch(() => {});
    }
    this.save(); this.emit('reload');
  }
  // Ctrl+Z : remet dans la liste les éléments retirés juste avant
  undoRemove() {
    const back = (this.lastRemoved || []).filter(j => !this.get(j.id));
    this.lastRemoved = [];
    for (const j of back) { const d = this.create(j); this.attach(d); this.list.push(d); }
    if (back.length) { this.save(); this.emit('reload'); }
    return back.length;
  }
  async restart(id) {
    const d = this.get(id);
    if (!d) return;
    d.pause?.();
    await d.reset();
    d.status = 'queued'; d.changed(); this.schedule();
  }
  refresh(id, url) {
    const d = this.get(id);
    if (!d || !d.refreshUrl) return;
    d.pause();
    d.refreshUrl(url);
    d.status = 'queued'; d.changed(); this.schedule();
  }
  rename(id, name) {
    const d = this.get(id);
    if (!d) return false;
    const { sanitize } = require('./util');
    name = sanitize(name);
    if (d.status === 'done' && d.file && d.type !== 'torrent') {
      const np = path.join(path.dirname(d.file), name);
      if (fs.existsSync(np)) throw new Error('Un fichier porte déjà ce nom');
      fs.renameSync(d.file, np); d.file = np; d.name = name;
    } else if (!d.file) d.name = name;
    else throw new Error('Le renommage est possible avant le démarrage ou une fois le fichier terminé');
    d.changed(); return true;
  }
  async move(id, dir) {
    const d = this.get(id);
    if (!d || d.status !== 'done') throw new Error('Seuls les fichiers terminés peuvent être déplacés');
    const src = d.type === 'torrent' ? d.rootPath() : d.file;
    const dst = path.join(dir, path.basename(src));
    await fsp.mkdir(dir, { recursive: true });
    try { await fsp.rename(src, dst); } catch { await fsp.cp(src, dst, { recursive: true }); await fsp.rm(src, { recursive: true, force: true }); }
    d.dir = dir; d.autoDir = false; if (d.type !== 'torrent') d.file = dst;
    d.changed();
  }
  // autre dossier d'enregistrement (disque plein, dossier interdit ou disparu) : la partie déjà reçue suit si possible
  async changeDir(id, dir) {
    const d = this.get(id);
    if (!d || d.status === 'done' || !dir) return;
    d.pause?.();
    await fsp.mkdir(dir, { recursive: true });
    if (d.type !== 'torrent' && d.file) {
      const nf = path.join(dir, path.basename(d.file));
      for (const ext of ['.dryae', '']) { try { if (fs.existsSync(d.file + ext)) await fsp.rename(d.file + ext, nf + ext); } catch { try { await fsp.cp(d.file + ext, nf + ext); await fsp.rm(d.file + ext, { force: true }); } catch {} } }
      d.file = fs.existsSync(nf + '.dryae') || fs.existsSync(nf) ? nf : null;
    }
    d.dir = dir; d.autoDir = false; d.error = null; d.errorCode = null;
    d.status = 'paused'; d.changed(); this.save();
  }
  // ---- 1.7.5 (perso) : limites par site (vitesse, connexions) ----
  siteRule(host) { const S = this.settings.get(); host = String(host || ''); return (S.siteLimits || []).find(x => x.host && (host === x.host || host.endsWith('.' + x.host))) || null; }
  siteConns(host) { return +(this.siteRule(host)?.conns) || 0; }
  siteLimiter(host) {
    const r = this.siteRule(host); if (!r || !(+r.speed > 0)) return null;
    const m = this._siteLim || (this._siteLim = new Map()); let L = m.get(r.host); if (!L) { L = new Limiter(); m.set(r.host, L); }
    if (L.rate !== r.speed * 1024) L.setRate(r.speed * 1024); return L;
  }
  // ---- 1.7.5 (perso) : connexion limitée (Windows : « connexion limitée », partage de connexion du téléphone) ----
  meterCfg() { return { enabled: true, askMb: 100, torrents: true, ...(this.settings.get().metered || {}) }; }
  meterBlock(d, size) { const M = this.meterCfg(); return !!(M.enabled && this.metered && !d.meterOk && size > Math.max(1, +M.askMb || 100) * 1048576); }
  meterAsk(d, size) { const T = global.DRYAE_T || (x => x); this.emit('notice', { title: T('Connexion limitée'), body: T('« {0} » ({1} Mo) attend votre accord : cliquez sur Reprendre pour le télécharger quand même.').replace('{0}', d.name || d.url).replace('{1}', Math.round(size / 1048576)) }); }
  setMetered(on) {
    on = !!on; if (on === !!this.metered) return 0; this.metered = on; const M = this.meterCfg();
    if (on) {
      if (!M.enabled || !M.torrents) return 0;
      const ids = this.list.filter(d => d.type === 'torrent' && ['running', 'queued', 'seeding'].includes(d.status)).map(d => d.id);
      ids.forEach(id => this.pause(id)); this._meterPaused = new Set([...(this._meterPaused || []), ...ids]);
      if (ids.length) this.emit('notice', { title: 'Connexion limitée', body: '{0} torrent(s) en pause pour ne pas vider votre forfait. Ils reprendront sur une connexion normale.', n: ids.length });
      return ids.length;
    }
    const ids = [...(this._meterPaused || [])].filter(id => this.get(id)?.status === 'paused'); this._meterPaused = new Set();
    this.list.forEach(d => { if (d.meterHold && d.status === 'paused') ids.push(d.id); });
    ids.forEach(id => this.resume(id));
    if (ids.length) this.emit('notice', { title: 'Connexion normale', body: '{0} téléchargement(s) reprennent.', n: ids.length });
    return ids.length;
  }
  // ---- 1.7.5 (perso) : fichier terminé déplacé vers un autre dossier (autre disque) ----
  async moveFinished(d) {
    const S = this.settings.get(), M = S.moveDone || {};
    if (!M.enabled || !M.dir || !d || d.type === 'torrent' || d.status !== 'done' || !d.file || !fs.existsSync(d.file)) return null;
    const base = path.resolve(S.dir || ''), src = path.resolve(d.file), dest0 = path.resolve(M.dir);
    if (src.startsWith(dest0 + path.sep)) return null; // déjà dans le dossier choisi
    let rel = path.relative(base, src); if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) rel = path.basename(src);
    const dir = path.dirname(path.join(dest0, rel)); await fsp.mkdir(dir, { recursive: true });
    const { uniquePath } = require('./util'); const to = uniquePath(dir, path.basename(src));
    try { await fsp.rename(src, to); } catch { await fsp.copyFile(src, to); await fsp.rm(src, { force: true }); }
    d.file = to; d.dir = dir; d.name = path.basename(to); d.changed(); this.save();
    return to;
  }
  // 1.7.5 : PC portable sur batterie : les téléchargements en cours sont mis en pause, puis repris sur secteur
  // (seulement ceux que DrYAE a mis en pause lui-même ; jamais ceux que l'utilisateur a arrêtés)
  batteryChange(onBattery) {
    const P = this.settings.get().power || {};
    if (onBattery) {
      if (!P.pauseOnBattery) return 0;
      // les torrents continuent (choix de l'utilisateur) ; réglage power.torrents = false pour les mettre aussi en pause
      const ids = this.list.filter(d => ['running', 'queued'].includes(d.status) && d.type !== 'torrent' || P.torrents === false && d.type === 'torrent' && ['running', 'queued', 'seeding'].includes(d.status)).map(d => d.id);
      ids.forEach(id => this.pause(id)); this._battPaused = new Set([...(this._battPaused || []), ...ids]);
      if (ids.length) this.emit('notice', { title: 'Sur batterie', body: '{0} téléchargement(s) en pause pour économiser la batterie. Ils reprendront quand le PC sera branché.', n: ids.length });
      return ids.length;
    }
    const ids = [...(this._battPaused || [])].filter(id => this.get(id)?.status === 'paused'); this._battPaused = new Set();
    ids.forEach(id => this.resume(id));
    if (ids.length) this.emit('notice', { title: 'Sur secteur', body: '{0} téléchargement(s) reprennent.', n: ids.length });
    return ids.length;
  }
  // 1.7.5 : téléchargements terminés depuis plus de N jours retirés de la liste (les fichiers restent sur le disque)
  autoClean(now = Date.now()) {
    const days = +this.settings.get().autoClean || 0; if (days <= 0) return 0;
    const old = this.list.filter(d => d.status === 'done' && d.type !== 'torrent' && (d.finished || d.added || now) < now - days * 864e5);
    if (!old.length) return 0;
    this.list = this.list.filter(d => !old.includes(d)); this.save(); this.emit('reload');
    return old.length;
  }
  clearFinished() { this.list = this.list.filter(d => d.status !== 'done'); this.save(); this.emit('reload'); }
  views() { return this.list.map(d => d.view()); }
  save() {
    if (this._t) return;
    this._t = setTimeout(() => { this._t = null; this._flush(); }, 3000);
  }
  _flush() {
    fsp.writeFile(this.storeFile + '.tmp', JSON.stringify(this.list.map(d => d.toJSON()))).then(() => fsp.rename(this.storeFile + '.tmp', this.storeFile)).catch(() => {});
  }
  saveSync() { try { fs.writeFileSync(this.storeFile, JSON.stringify(this.list.map(d => d.toJSON()))); } catch {} }
  shutdownAll() {
    this.list.forEach(d => { if (ACTIVE.includes(d.status) || d.status === 'seeding') { const st = d.status === 'seeding' ? 'seeding' : 'queued'; d.stop?.(); d.status = st; } });
    this.saveSync();
    try { this.torrents.client?.destroy(); } catch {}
  }
}

module.exports = { Manager, UA_DEFAULT };
