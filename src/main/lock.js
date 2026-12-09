// 1.7.5 (perso) : verrou des éléments privés (onglets privés, mots de passe, cartes, adresses, historique)
// Windows Hello (empreinte, visage, code PIN de Windows) ; sinon le code de secours choisi dans DrYAE.
// Fonctions sans Electron (testées directement) + petit état « déverrouillé à telle heure ».
const crypto = require('crypto');

// éléments que l'on peut verrouiller, et la page interne de chacun
const KINDS = { private: '', passwords: 'passwords', history: 'history' };

function hashPin(pin, salt = crypto.randomBytes(8).toString('hex')) {
  return salt + ':' + crypto.scryptSync(String(pin), salt, 32).toString('hex');
}
function checkPin(pin, stored) {
  if (!stored || !String(stored).includes(':')) return false;
  const [salt, h] = String(stored).split(':');
  const x = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return x.length === h.length && crypto.timingSafeEqual(Buffer.from(x), Buffer.from(h));
}
// code accepté : 4 à 12 chiffres
const pinOk = p => /^\d{4,12}$/.test(String(p || ''));

class Lock {
  constructor(getCfg, hello, now = () => Date.now()) { this.getCfg = getCfg; this.hello = hello; this.now = now; this.at = {}; this.fails = 0; this.waitUntil = 0; }
  cfg() { return { on: false, minutes: 5, private: true, passwords: true, history: false, pin: '', ...(this.getCfg() || {}) }; }
  // cet élément est-il verrouillé en ce moment ? (verrouillé au démarrage, puis après N minutes sans activité)
  locked(kind) {
    const L = this.cfg(); if (!L.on || !L[kind]) return false;
    return !(kind in this.at);
  }
  // temps d'inactivité du PC (secondes) : au-delà du délai choisi, tout se reverrouille ; renvoie true si reverrouillé
  idle(sec) { const L = this.cfg(); if (!L.on || !Object.keys(this.at).length) return false; if (sec >= Math.max(1, +L.minutes || 5) * 60) { this.relock(); return true; } return false; }
  // page interne verrouillée (dryae://passwords…)
  pageLocked(page) { const k = Object.keys(KINDS).find(x => KINDS[x] && KINDS[x] === page); return !!k && this.locked(k); }
  touch(kind) { if (kind === 'all') { for (const k of Object.keys(KINDS)) this.at[k] = this.now(); } else this.at[kind] = this.now(); }
  // le PC est resté inactif ou l'écran a été verrouillé : tout se reverrouille
  relock() { this.at = {}; }
  // { ok } ; { needPin } quand Windows Hello n'existe pas sur ce PC et qu'un code de secours est choisi
  async unlock(kind, pin, msg) {
    const L = this.cfg();
    if (!this.locked(kind)) return { ok: true };
    if (pin != null) {
      if (this.now() < this.waitUntil) return { ok: false, wait: Math.ceil((this.waitUntil - this.now()) / 1000) };
      if (checkPin(pin, L.pin)) { this.fails = 0; this.touch(kind); return { ok: true }; }
      if (++this.fails >= 5) { this.waitUntil = this.now() + 30e3; this.fails = 0; }
      return { ok: false, bad: true };
    }
    const r = await this.hello(msg || 'DrYAE');
    if (r && r.ok && !r.unavailable) { this.touch(kind); return { ok: true }; }
    if (r && r.unavailable) { if (L.pin) return { ok: false, needPin: true }; this.touch(kind); return { ok: true, noProtection: true }; }
    return { ok: false };
  }
}

module.exports = { Lock, hashPin, checkPin, pinOk, KINDS };
