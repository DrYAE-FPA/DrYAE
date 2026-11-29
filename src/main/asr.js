// DrYAE 1.7.3 — sous-titres instantanés sur toutes les vidéos : reconnaissance de la parole sur le PC.
// Modèle Whisper « tiny » multilingue (OpenAI, licence MIT ; fichiers ONNX de Hugging Face « Xenova/whisper-tiny »,
// environ 45 Mo, téléchargés une seule fois au premier usage, dans le dossier de DrYAE). Le son de la vidéo est
// découpé en morceaux de quelques secondes et lu ici ; rien n'est envoyé sur Internet.
const { BrowserWindow, ipcMain, session, app } = require('electron');
const fs = require('fs'); const path = require('path');
// « rapide » (tiny, ~45 Mo) ou « précis » (base, ~95 Mo, un peu plus lent)
const MODELS = { tiny: { id: 'Xenova/whisper-tiny', size: 45e6 }, base: { id: 'Xenova/whisper-base', size: 95e6 } };
const MODEL = MODELS.tiny.id;
const M = k => MODELS[k] || MODELS.tiny;
const FILES = ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'special_tokens_map.json', 'added_tokens.json', 'vocab.json', 'merges.txt', 'normalizer.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'];
let win = null, winReady = null, seq = 0; const jobs = new Map();
const dls = new Map(); let progress = { state: 'idle', done: 0, total: 0 };
const listeners = new Set();
const modelsDir = () => path.join(app.getPath('userData'), 'asr-models');
const modelDir = (k = 'tiny') => path.join(modelsDir(), M(k).id);
function haveModel(k = 'tiny') { try { return FILES.every(f => fs.statSync(path.join(modelDir(k), f)).size > 0); } catch { return false; } }
function emit() { for (const f of listeners) try { f(progress); } catch {} }
// téléchargement du modèle (une fois) : fichier par fichier, reprend ceux qui manquent
function download(k = 'tiny') {
  if (haveModel(k)) { progress = { state: 'ready', done: 1, total: 1 }; return Promise.resolve(true); }
  if (dls.has(k)) return dls.get(k);
  const BASE = 'https://huggingface.co/' + M(k).id + '/resolve/main/', TOT = M(k).size;
  const dl = (async () => {
    progress = { state: 'download', done: 0, total: TOT }; emit();
    const ses = session.fromPartition('persist:dryae-asr');
    let done = 0;
    for (const f of FILES) {
      const out = path.join(modelDir(k), f);
      if (fs.existsSync(out) && fs.statSync(out).size > 0) { done += fs.statSync(out).size; continue; }
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const r = await ses.fetch(BASE + f); if (!r.ok) throw new Error('HTTP ' + r.status + ' (' + f + ')');
      const parts = []; const rd = r.body.getReader();
      for (;;) { const { done: end, value } = await rd.read(); if (end) break; parts.push(Buffer.from(value)); done += value.length; progress = { state: 'download', done, total: Math.max(done, TOT) }; emit(); }
      fs.writeFileSync(out + '.part', Buffer.concat(parts)); fs.renameSync(out + '.part', out);
    }
    progress = { state: 'ready', done: 1, total: 1 }; emit(); return true;
  })().catch(e => { progress = { state: 'error', error: String(e.message || e), done: 0, total: 0 }; emit(); return false; }).finally(() => { dls.delete(k); });
  dls.set(k, dl); return dl;
}
function ensureWin() {
  if (win && !win.isDestroyed()) return winReady;
  const ses = session.fromPartition('dryae-asr');
  try { require('./pages').handleSession(ses); } catch {}
  win = new BrowserWindow({ show: false, width: 320, height: 200, webPreferences: { session: ses, preload: path.join(__dirname, 'asr-preload.js'), contextIsolation: true, sandbox: false, backgroundThrottling: false } });
  winReady = new Promise(ok => { const f = e => { if (e.sender === win.webContents) { ipcMain.removeListener('asr-ready', f); ok(true); } }; ipcMain.on('asr-ready', f); });
  win.loadURL('dryae://asr/index.html');
  win.on('closed', () => { win = null; for (const [, j] of jobs) j({ error: 'fermée' }); jobs.clear(); });
  return winReady;
}
ipcMain.on('asr-done', (_e, id, r) => { const j = jobs.get(id); if (j) { jobs.delete(id); j(r); } });
let busy = 0;
// un morceau de son (16 kHz, mono) → texte ; les morceaux en trop sont ignorés pour rester à l'heure
async function transcribe(audio, lang, k = 'tiny') {
  if (!MODELS[k]) k = 'tiny';
  if (!haveModel(k)) { download(k); return { wait: true, progress }; }
  if (busy >= 2) return { skipped: true };
  busy++;
  try {
    await ensureWin();
    const id = ++seq;
    return await new Promise(ok => { jobs.set(id, ok); win.webContents.send('asr-job', { id, audio, lang, model: M(k).id }); setTimeout(() => { if (jobs.has(id)) { jobs.delete(id); ok({ error: 'trop lent' }); } }, 30000); });
  } finally { busy--; }
}
// fenêtre arrêtée après 5 minutes sans sous-titres (libère la mémoire)
let idleT = 0;
function touch() { clearTimeout(idleT); idleT = setTimeout(() => { try { win?.destroy(); } catch {} win = null; }, 5 * 60e3); }
function init() {
  ipcMain.handle('asr:chunk', async (_e, audio, lang, k) => { touch(); return transcribe(audio, lang, k); });
  ipcMain.handle('asr:state', () => ({ ...progress, have: haveModel() }));
}
module.exports = { init, download, haveModel, transcribe, onProgress: f => listeners.add(f), MODEL };
