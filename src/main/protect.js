// 1.7.5 : protections du navigateur (fonctions sans Electron : testées directement)
//  - mode HTTPS uniquement : les pages en « http:// » sont ouvertes en « https:// »
//  - JavaScript et images bloqués site par site (cadenas)
//  - résumé du certificat d'un site (cadenas → « Certificat »)

// adresses jamais passées en https : réseau local, ordinateur lui-même, box internet
function isLocal(host) {
  host = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  return !host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.lan') || host.endsWith('.home') || host.endsWith('.internal') || !host.includes('.') && !host.includes(':')
    || /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^169\.254\./.test(host) || host === '::1' || /^f[cd]/.test(host) && host.includes(':');
}

// adresse à ouvrir en https à la place (ou null)
function httpsUpgrade(url, o = {}) {
  if (!o.on || !/^http:\/\//i.test(url)) return null;
  let u; try { u = new URL(url); } catch { return null; }
  const h = u.hostname.replace(/^www\./, '');
  if (isLocal(u.hostname) || (o.except || []).some(x => x === h || x === u.hostname) || o.failed?.has?.(u.hostname)) return null;
  u.protocol = 'https:'; if (u.port === '80') u.port = '';
  return u.href;
}

// réglage d'un site : « block » si bloqué pour ce site (ou pour le domaine principal)
function siteRule(map, host) {
  if (!map || !host) return '';
  host = String(host).replace(/^www\./, '');
  if (map[host]) return map[host];
  const p = host.split('.'); for (let i = 1; i < p.length - 1; i++) { const d = p.slice(i).join('.'); if (map[d]) return map[d]; }
  return '';
}

// ajoute « pas de script » aux en-têtes d'une page (sans retirer ce que le site ou le bloqueur ont mis)
function addNoScript(headers) {
  const h = { ...(headers || {}) };
  const k = Object.keys(h).find(x => x.toLowerCase() === 'content-security-policy') || 'Content-Security-Policy';
  const cur = [].concat(h[k] || []);
  h[k] = [...cur, "script-src 'none'"];
  return h;
}

// certificat (objet Certificate d'Electron) → ce qu'on montre à l'utilisateur
function certSummary(c, verify) {
  if (!c) return null;
  const name = x => (x && (x.commonName || x.organizations?.[0])) || '';
  const d = s => (s ? new Date(s * 1000).toISOString().slice(0, 10) : '');
  return {
    subject: name(c.subject) || c.subjectName || '', issuer: name(c.issuer) || c.issuerName || '', org: c.issuer?.organizations?.[0] || '',
    from: d(c.validStart), to: d(c.validExpiry), fingerprint: String(c.fingerprint || '').replace(/^sha256\//, ''), ok: !verify || verify === 'net::OK', verify: verify || '',
    daysLeft: c.validExpiry ? Math.floor((c.validExpiry * 1000 - Date.now()) / 864e5) : null,
  };
}

// 1.7.5 (perso) : certificat lu par Node (tls) quand Chromium ne l'a pas transmis (connexion déjà ouverte, cache)
function certFromTls(pc, authorized, err) {
  if (!pc || !pc.valid_to) return null;
  const t = s => { const x = Date.parse(s); return isNaN(x) ? 0 : Math.floor(x / 1000); };
  return certSummary({ subject: { commonName: pc.subject?.CN, organizations: [].concat(pc.subject?.O || []) }, issuer: { commonName: pc.issuer?.CN, organizations: [].concat(pc.issuer?.O || []) },
    validStart: t(pc.valid_from), validExpiry: t(pc.valid_to), fingerprint: String(pc.fingerprint256 || '').replace(/:/g, '').toLowerCase() }, authorized ? 'net::OK' : String(err || 'invalid'));
}
function probeCert(host, { timeout = 6000, port = 443 } = {}) {
  return new Promise(res => {
    let done = false; const end = v => { if (!done) { done = true; try { s.destroy(); } catch {} res(v); } };
    let s; try { s = require('tls').connect({ host, port, servername: host, rejectUnauthorized: false, ALPNProtocols: ['http/1.1'] }, () => end(certFromTls(s.getPeerCertificate(), s.authorized, s.authorizationError))); } catch { return res(null); }
    s.on('error', () => end(null)); s.setTimeout(timeout, () => end(null));
  });
}
// 1.7.5 (perso) : pastille de la barre d'adresse : '' (rien), 'soon' (expire dans moins de 15 jours), 'bad' (problème)
function certBadge(c) { if (!c) return ''; if (!c.ok) return 'bad'; return c.daysLeft != null && c.daysLeft < 15 ? 'soon' : ''; }

// 1.7.5 (perso) : cookies des autres sites (« tiers ») : domaine principal d'une adresse (exemple.co.uk, site.ci…)
let TLD = null; try { TLD = require('tldts-experimental'); } catch {}
function siteOf(host) {
  host = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || /^[\d.]+$/.test(host) || host.includes(':')) return host;
  try { const d = TLD && TLD.getDomain(host, { allowPrivateDomains: false }); if (d) return d; } catch {}
  const p = host.split('.'); return p.length <= 2 ? host : (/^(co|com|org|net|gov|edu|ac|or|go)$/.test(p[p.length - 2]) ? p.slice(-3) : p.slice(-2)).join('.');
}
function hostIn(u) { try { return new URL(u).hostname; } catch { return ''; } }
// la requête part-elle vers un autre site que la page ouverte ?
function isThirdParty(reqUrl, pageUrl) {
  const a = hostIn(reqUrl), b = hostIn(pageUrl);
  if (!a || !b || !/^https?:/i.test(pageUrl)) return false;
  return siteOf(a) !== siteOf(b);
}
// retire les cookies (envoyés ou reçus) d'en-têtes HTTP
function dropCookies(headers, kind) {
  const h = { ...(headers || {}) }; const re = kind === 'set' ? /^set-cookie2?$/i : /^cookie$/i;
  let n = 0; for (const k of Object.keys(h)) if (re.test(k)) { delete h[k]; n++; }
  return n ? h : null;
}

// 1.7.5 (perso) : élément bloqué par le bloqueur de pubs mais autorisé à la main sur un site (« Chargé par la page »)
const stripQ = u => String(u || '').split(/[?#]/)[0];
function adAllowed(map, pageHost, url) {
  if (!map || !pageHost) return false;
  const h = String(pageHost).replace(/^www\./, ''); const L = map[h]; if (!L || !L.length) return false;
  const u = stripQ(url); return L.some(x => u === x || (x.endsWith('/') && u.startsWith(x)));
}

module.exports = { stripQ, adAllowed, isLocal, httpsUpgrade, siteRule, addNoScript, certSummary, certFromTls, probeCert, certBadge, siteOf, isThirdParty, dropCookies };
