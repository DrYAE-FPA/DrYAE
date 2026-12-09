// 1.7.4 : « Enregistrer la vidéo pendant sa lecture » (réglage avancé, désactivé par défaut).
// La page (page-preload.js) envoie une copie des morceaux de vidéo et d'audio que son lecteur reçoit ; ils sont
// écrits sur le disque au fur et à mesure (pas en mémoire), une piste par fichier, puis assemblés avec ffmpeg.
// Le fichier final est ajouté à la liste des téléchargements, comme un téléchargement terminé.
const { ipcMain, app } = require('electron');
const fs = require('fs');
const path = require('path');
const tools = require('./tools');
const { sanitize, uniquePath } = require('./util');

const MAX = 8 * 1024 ** 3; // 8 Go au plus par enregistrement
const extOf = mime => /webm/i.test(mime) ? 'webm' : /^audio\//i.test(mime) ? 'm4a' : 'mp4';

function setup({ settings, manager, notify, toast }) {
  const recs = new Map(); // id -> { wcId, dir, tracks: Map(sb -> { file, fd, mime, bytes }), bytes, t }
  const allowed = e => { try { return e.sender.getType() === 'webview' && !!(settings.get().recorder || {}).enabled; } catch { return false; } };
  const cleanup = r => { for (const t of r.tracks.values()) try { fs.closeSync(t.fd); } catch {} try { fs.rmSync(r.dir, { recursive: true, force: true }); } catch {} };

  ipcMain.handle('rec:begin', e => {
    if (!allowed(e)) return null;
    for (const [id, r] of recs) if (r.wcId === e.sender.id) { cleanup(r); recs.delete(id); } // un seul par onglet
    const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const dir = path.join(app.getPath('temp'), 'dryae-rec', id);
    fs.mkdirSync(dir, { recursive: true });
    recs.set(id, { wcId: e.sender.id, dir, tracks: new Map(), bytes: 0, t: Date.now() });
    return id;
  });

  ipcMain.on('rec:chunk', (e, id, sb, mime, data) => {
    const r = recs.get(id);
    if (!r || r.wcId !== e.sender.id || !(data instanceof Uint8Array) || r.bytes > MAX) return;
    let t = r.tracks.get(sb);
    if (!t) {
      if (r.tracks.size >= 4) return;
      const file = path.join(r.dir, `piste${r.tracks.size + 1}.${extOf(mime)}`);
      t = { file, fd: fs.openSync(file, 'a'), mime: String(mime || ''), bytes: 0 };
      r.tracks.set(sb, t);
    }
    try { fs.writeSync(t.fd, data); t.bytes += data.byteLength; r.bytes += data.byteLength; } catch {}
  });

  ipcMain.on('rec:end', async (e, id, o = {}) => {
    const r = recs.get(id);
    if (!r || r.wcId !== e.sender.id) return;
    recs.delete(id);
    for (const t of r.tracks.values()) try { fs.closeSync(t.fd); } catch {}
    const tracks = [...r.tracks.values()].filter(t => t.bytes > 1024);
    if (o.cancel || !tracks.length) { cleanup(r); if (!o.cancel) toast('Rien n\'a été enregistré : la vidéo n\'a pas été lue.'); return; }
    try {
      const S = settings.get();
      const vid = tracks.find(t => /^video\//i.test(t.mime)) || tracks[0];
      const aud = tracks.find(t => t !== vid && /^audio\//i.test(t.mime));
      const allWebm = [vid, aud].filter(Boolean).every(t => /webm/i.test(t.mime));
      const ext = aud ? (allWebm ? 'webm' : 'mkv') : (/^audio\//i.test(vid.mime) ? extOf(vid.mime) : extOf(vid.mime));
      const base = sanitize(String(o.title || 'Vidéo enregistrée').slice(0, 120)) || 'Vidéo enregistrée';
      const dir = S.dir; fs.mkdirSync(dir, { recursive: true });
      let out = uniquePath(dir, base + '.' + (tools.ffmpegPath() ? (ext === 'mkv' ? 'mp4' : ext) : ext));
      if (tools.ffmpegPath()) {
        // assemblage sans réencodage (rapide, même qualité) ; MP4 quand les pistes le permettent, sinon MKV
        const args = ['-y', '-loglevel', 'error', '-fflags', '+genpts', '-i', vid.file];
        if (aud) args.push('-i', aud.file, '-map', '0:v:0?', '-map', '1:a:0?');
        args.push('-c', 'copy');
        try { await tools.runFfmpeg([...args, out]); }
        catch { out = uniquePath(dir, base + '.mkv'); await tools.runFfmpeg([...args, out]); }
      } else if (!aud) fs.copyFileSync(vid.file, out);
      else { // sans ffmpeg : la vidéo et l'audio sont gardés séparément
        fs.copyFileSync(vid.file, out);
        fs.copyFileSync(aud.file, uniquePath(dir, base + ' (audio).' + extOf(aud.mime)));
      }
      cleanup(r);
      const st = fs.statSync(out);
      const d = manager.addFinishedFile ? manager.addFinishedFile({ file: out, url: o.page || '', pageUrl: o.page || '', title: o.title || '' }) : null;
      toast('Vidéo enregistrée : ' + path.basename(out) + ' (' + Math.round(st.size / 1048576) + ' Mo)');
      return d;
    } catch (err) {
      cleanup(r);
      toast('L\'enregistrement n\'a pas pu être assemblé : ' + (err.message || err));
    }
  });
}

module.exports = { setup };
