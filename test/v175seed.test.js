// 1.7.5 (proposition n° 15) : arrêt du partage d'un torrent après un temps choisi (en plus du ratio).
// Test rapide, sans Electron : on construit un torrent et on vérifie les options passées à aria2.
const { TorrentDownload } = require('../src/main/engine/torrent');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x) : '');

const ctx = { settings: { get: () => ({ dir: '/tmp', torrent: { sequential: false, seed: true, ratio: 1, seedTime: 0 } }) }, torrents: { trackers: () => [] } };
const mk = extra => new TorrentDownload({ infoHash: 'a'.repeat(40), files: [{ path: 'film.mp4', length: 100 }], seedAfter: true, ...extra }, ctx);

// 1) temps choisi (30 min) → aria2 reçoit seed-time=30, et garde le ratio
const o1 = mk({ seedTime: 30 }).options();
ok('arrêt après 30 min : seed-time = 30 et seed-ratio gardé', o1['seed-time'] === '30' && o1['seed-ratio'] === '1', { t: o1['seed-time'], r: o1['seed-ratio'] });

// 2) temps à 0 → pas de limite de temps (seulement le ratio), comme avant
const o2 = mk({ seedTime: 0 }).options();
ok('temps 0 : aucune limite de temps (seulement le ratio)', !('seed-time' in o2), { has: 'seed-time' in o2 });

// 3) la valeur est bien gardée (toJSON) pour être retrouvée au redémarrage
ok('temps gardé dans l\'enregistrement du torrent', mk({ seedTime: 45 }).toJSON().seedTime === 45);

// 4) valeur par défaut reprise des réglages (ici 0 = illimité)
ok('valeur par défaut reprise des réglages', mk({}).seedTime === 0);

process.exit(0);
