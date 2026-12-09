// Vérification de sécurité d'un fichier téléchargé, faite sur le PC (rien n'est envoyé).
// Le vrai type est lu dans les premiers octets du fichier (pas dans son nom ni dans ce que dit le site) :
// un programme déguisé en vidéo (« film.mp4 » qui est en réalité un .exe, « film.mp4.exe », nom inversé
// par le caractère U+202E…) est repéré et rendu inoffensif avant que l'utilisateur ne l'ouvre.
const fs = require('fs');
const path = require('path');

// extensions « sans danger » attendues pour un média ou un document
const MEDIA = /^(mp4|m4v|mkv|webm|mov|avi|wmv|flv|ts|mts|m2ts|3gp|ogv|mpg|mpeg|mp3|m4a|aac|ogg|oga|opus|wav|flac|wma|jpg|jpeg|png|gif|webp|bmp|avif|heic|tif|tiff|srt|vtt|ass|txt|pdf|epub|cbz|cbr)$/i;
// extensions qui lancent un programme sous Windows
const RUN = /^(exe|scr|com|pif|cpl|msi|msix|msixbundle|appx|appxbundle|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|lnk|jar|reg|dll|sys|inf|scf|url|application|gadget|msc|chm)$/i;

function startsWith(b, sig, off = 0) { if (b.length < off + sig.length) return false; for (let i = 0; i < sig.length; i++) if (sig[i] !== null && b[off + i] !== sig[i]) return false; return true; }
const ascii = (b, a, n) => b.slice(a, a + n).toString('latin1');

// type réel d'après le contenu : { kind: 'program'|'script'|'shortcut'|'web'|'archive'|'media'|'image'|'doc'|'text'|'unknown', what }
function sniff(b) {
  if (!b || !b.length) return { kind: 'empty', what: 'vide' };
  if (startsWith(b, [0x4d, 0x5a])) {
    const pe = b.length >= 0x40 ? b.readUInt32LE(0x3c) : 0;
    return { kind: 'program', what: pe && pe + 4 <= b.length && ascii(b, pe, 4) === 'PE\0\0' ? 'programme Windows (.exe/.dll)' : 'programme MS-DOS/Windows' };
  }
  if (startsWith(b, [0x7f, 0x45, 0x4c, 0x46])) return { kind: 'program', what: 'programme Linux' };
  if (startsWith(b, [0xcf, 0xfa, 0xed, 0xfe]) || startsWith(b, [0xca, 0xfe, 0xba, 0xbe])) return { kind: 'program', what: 'programme macOS / Java' };
  if (startsWith(b, [0x4c, 0x00, 0x00, 0x00, 0x01, 0x14, 0x02, 0x00])) return { kind: 'shortcut', what: 'raccourci Windows (.lnk)' };
  if (startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return { kind: 'doc', what: 'document Office ancien ou installateur .msi' };
  // médias
  if (ascii(b, 4, 4) === 'ftyp') return { kind: 'media', what: 'vidéo/audio MP4' };
  if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) return { kind: 'media', what: 'vidéo MKV/WebM' };
  if (ascii(b, 0, 4) === 'RIFF') return { kind: 'media', what: 'fichier RIFF (' + ascii(b, 8, 4).trim() + ')' };
  if (ascii(b, 0, 4) === 'OggS' || ascii(b, 0, 4) === 'fLaC' || ascii(b, 0, 3) === 'ID3' || ascii(b, 0, 3) === 'FLV') return { kind: 'media', what: 'audio/vidéo' };
  if (startsWith(b, [0x30, 0x26, 0xb2, 0x75])) return { kind: 'media', what: 'vidéo/audio Windows Media' };
  if (b[0] === 0x47 && (b.length < 189 || b[188] === 0x47)) return { kind: 'media', what: 'flux vidéo MPEG-TS' };
  if (startsWith(b, [0x00, 0x00, 0x01, 0xba]) || startsWith(b, [0x00, 0x00, 0x01, 0xb3])) return { kind: 'media', what: 'vidéo MPEG' };
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return { kind: 'media', what: 'audio MP3/AAC' };
  // images, documents, archives
  if (startsWith(b, [0xff, 0xd8, 0xff]) || startsWith(b, [0x89, 0x50, 0x4e, 0x47]) || ascii(b, 0, 4) === 'GIF8' || ascii(b, 0, 2) === 'BM' && b.length > 14 && b.readUInt32LE(2) > 14
    || startsWith(b, [0x49, 0x49, 0x2a, 0x00]) || startsWith(b, [0x4d, 0x4d, 0x00, 0x2a])) return { kind: 'image', what: 'image' };
  if (ascii(b, 0, 5) === '%PDF-') return { kind: 'doc', what: 'PDF' };
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06])) return { kind: 'archive', what: 'archive ZIP (ou document Office, .cbz, .apk…)' };
  if (ascii(b, 0, 4) === 'Rar!') return { kind: 'archive', what: 'archive RAR' };
  if (startsWith(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return { kind: 'archive', what: 'archive 7z' };
  if (startsWith(b, [0x1f, 0x8b])) return { kind: 'archive', what: 'archive gzip' };
  if (ascii(b, 0x8001, 5) === 'CD001') return { kind: 'archive', what: 'image disque ISO' };
  // texte : page web, script ou texte simple
  let t = b.slice(0, 4096).toString('utf8').replace(/^\uFEFF/, '');
  if (/^\s*(<!doctype html|<html|<head|<body|<script|<meta|<iframe)/i.test(t)) return { kind: 'web', what: 'page web (HTML)' };
  if (/^#EXTM3U/.test(t)) return { kind: 'text', what: 'liste de lecture .m3u8' };
  if (/^\s*WEBVTT/.test(t) || /^\s*\d+\s*\r?\n\d\d:\d\d:\d\d[,.]\d+ -->/.test(t)) return { kind: 'text', what: 'sous-titres' };
  if (/^#!\s*\//.test(t)) return { kind: 'script', what: 'script' };
  if (/^\s*@?echo\s+off/im.test(t) || /\b(powershell(\.exe)?\s+-(e|enc|encodedcommand|nop|w\s+hidden|windowstyle)\b|Invoke-Expression|IEX\s*\(|DownloadString\(|FromBase64String\(|Start-Process\b)/i.test(t)) return { kind: 'script', what: 'script de commandes Windows' };
  if (/\b(CreateObject\s*\(\s*"(WScript|Shell|Scripting)\.|WScript\.Shell|ActiveXObject\s*\()/i.test(t)) return { kind: 'script', what: 'script Windows (VBS/JS)' };
  if (/^\s*\[(InternetShortcut|Shell)\]/im.test(t)) return { kind: 'shortcut', what: 'raccourci Internet' };
  if (/^\s*Windows Registry Editor/i.test(t)) return { kind: 'script', what: 'fichier du registre Windows' };
  // binaire inconnu ou texte
  const bin = [...b.slice(0, 512)].filter(c => c === 0 || (c < 9) || (c > 13 && c < 32)).length;
  return bin > 8 ? { kind: 'unknown', what: 'binaire inconnu' } : { kind: 'text', what: 'texte' };
}

// phrase en français + modèle à traduire dans l'interface ([texte, arguments…])
const W = (t, ...a) => ({ text: a.reduce((s, v, i) => s.split('{' + i + '}').join(v), t), t: [t, ...a] });
// pièges dans le nom : caractère qui inverse l'écriture, double extension, espaces avant l'extension
function nameTraps(name, raw) {
  const why = [];
  const n = String(name || '');
  if (/[\u202a-\u202e\u2066-\u2069\u200e\u200f]/.test(n)) why.push(W('nom qui contient un caractère invisible inversant l\'écriture (« fichier‮4pm.exe » s\'affiche « fichierexe.mp4 »)'));
  const parts = n.toLowerCase().split('.');
  if (parts.length >= 3) {
    const last = parts[parts.length - 1], prev = parts[parts.length - 2].trim();
    if (RUN.test(last) && MEDIA.test(prev)) why.push(W('double extension « .{0}.{1} » : c\'est un programme qui se fait passer pour un fichier .{0}', prev, last));
  }
  if (/\s{4,}\.[a-z0-9]{2,5}$/i.test(n)) why.push(W('beaucoup d\'espaces avant l\'extension (pour la cacher)'));
  return raw ? why : why.map(x => x.text);
}

// verdict : level 'ok' | 'info' | 'warn' | 'danger' ; why = phrases claires ; real = vrai type
function verdict(name, head) {
  const ext = (/\.([a-z0-9]+)$/i.exec(String(name || '')) || [])[1] || '';
  const real = sniff(head);
  const why = nameTraps(name, true);
  let level = why.length ? 'danger' : 'ok';
  const dangerous = real.kind === 'program' || real.kind === 'script' || real.kind === 'shortcut';
  if (MEDIA.test(ext) && dangerous) { level = 'danger'; why.push(W('le fichier s\'appelle « .{0} » mais c\'est en réalité : {1}', ext, real.what)); }
  else if (MEDIA.test(ext) && real.kind === 'web' && !/^(txt)$/i.test(ext)) { level = level === 'danger' ? level : 'warn'; why.push(W('le site a envoyé une page web au lieu du fichier (lien expiré, page de pub ou de connexion)')); }
  else if (MEDIA.test(ext) && real.kind === 'archive' && !/^(cbz|cbr|epub)$/i.test(ext)) { level = level === 'danger' ? level : 'warn'; why.push(W('le fichier s\'appelle « .{0} » mais c\'est en réalité : {1}. Ne l\'ouvre pas sans l\'analyser.', ext, real.what)); }
  else if (RUN.test(ext) || dangerous) { if (level === 'ok') level = 'info'; why.push(W('type : {0}. Ne l\'ouvre que s\'il vient d\'un site de confiance.', real.kind === 'unknown' ? 'programme' : real.what)); }
  return { level, why: why.map(x => x.text), whyT: why.map(x => x.t), real: real.what, kind: real.kind, ext };
}

async function readHead(file, n = 0x8010) {
  const fh = await fs.promises.open(file, 'r');
  try { const b = Buffer.alloc(n); const { bytesRead } = await fh.read(b, 0, n, 0); return b.subarray(0, bytesRead); } finally { await fh.close(); }
}
async function checkFile(file, name) { return verdict(name || path.basename(file), await readHead(file)); }

// 1.7.5 (perso) : extension sûre d'après les octets du fichier, seulement pour les types reconnaissables sans ambiguïté
// (un .exe sans extension arrivait « en format fichier » et ne pouvait pas être exécuté). On NE devine PAS les formats
// basés sur ZIP (apk, cbz, docx…) pour ne pas mettre une mauvaise extension.
const UNAMBIGUOUS_EXT = {
  'programme Windows (.exe/.dll)': 'exe', 'programme MS-DOS/Windows': 'exe',
  PDF: 'pdf', 'archive RAR': 'rar', 'archive 7z': '7z', 'archive gzip': 'gz', 'image disque ISO': 'iso',
};
function extFromBytes(b) { const s = sniff(b); return UNAMBIGUOUS_EXT[s.what] || ''; }
async function extForFile(file) { try { return extFromBytes(await readHead(file, 0x8010)); } catch { return ''; } }

// « marque du web » de Windows : l'Explorateur, SmartScreen et Office savent que le fichier vient d'Internet
// (mêmes avertissements qu'avec Chrome ou Edge). Écrite dans le flux NTFS « Zone.Identifier ».
function zoneText(url, page) {
  const clean = u => { try { const x = new URL(u); if (!/^https?:$/.test(x.protocol)) return ''; x.username = ''; x.password = ''; return x.href; } catch { return ''; } };
  const lines = ['[ZoneTransfer]', 'ZoneId=3'];
  if (clean(page)) lines.push('ReferrerUrl=' + clean(page));
  if (clean(url)) lines.push('HostUrl=' + clean(url));
  return lines.join('\r\n') + '\r\n';
}
function markOfWeb(file, url, page) {
  if (process.platform !== 'win32' && !process.env.DRYAE_MOTW_TEST) return false;
  try { fs.writeFileSync(file + (process.platform === 'win32' ? ':Zone.Identifier' : '.Zone.Identifier'), zoneText(url, page)); return true; } catch { return false; }
}

// fichier dangereux rendu inoffensif : « film.mp4 » → « film.mp4.bloque » (Windows ne l'ouvre plus d'un double-clic)
async function quarantine(file) {
  let dest = file + '.bloque', i = 2;
  while (fs.existsSync(dest)) dest = file + '.' + i++ + '.bloque';
  await fs.promises.rename(file, dest);
  return dest;
}

module.exports = { sniff, nameTraps, verdict, checkFile, readHead, extForFile, zoneText, markOfWeb, quarantine, RUN, MEDIA };
