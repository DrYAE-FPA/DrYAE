// 1.7.4 : vidéos Vimeo publiques quand yt-dlp demande une connexion (« The web client only works when logged-in »).
// DrYAE lit la configuration publique du lecteur Vimeo (la même que lit le lecteur intégré aux sites) avec la
// session du navigateur, et récupère le flux HLS de la vidéo. Rien n'est contourné : c'est la vidéo que le site
// montre à tout le monde ; une vidéo privée ou payante reste refusée par Vimeo.
const idOf = u => {
  try {
    const x = new URL(u);
    if (!/(^|\.)vimeo\.com$/i.test(x.hostname)) return null;
    const p = x.pathname.split('/').filter(Boolean);
    // player.vimeo.com/video/123?h=abc ; vimeo.com/123 ; vimeo.com/123/abc ; vimeo.com/channels/x/123 ; vimeo.com/groups/x/videos/123
    const i = p.findIndex(s => /^\d{5,}$/.test(s));
    if (i < 0) return null;
    const h = x.searchParams.get('h') || (/^[0-9a-f]{6,}$/i.test(p[i + 1] || '') ? p[i + 1] : '');
    return { id: p[i], h };
  } catch { return null; }
};
const isVimeo = u => !!idOf(u);
const BASE = () => process.env.DRYAE_VIMEO_PLAYER || 'https://player.vimeo.com';

// renvoie { hls, title, thumbnail, duration } ou lance une erreur claire
async function fromPlayer(url, ses, ua) {
  const v = idOf(url);
  if (!v) throw new Error('adresse Vimeo non reconnue');
  const cfgUrl = `${BASE()}/video/${v.id}/config${v.h ? '?h=' + encodeURIComponent(v.h) : ''}`;
  const r = await ses.fetch(cfgUrl, { headers: { Referer: 'https://vimeo.com/', 'User-Agent': ua || '' } });
  if (r.status === 403 || r.status === 401) throw new Error('vidéo Vimeo privée ou réservée (Vimeo refuse de la montrer hors de son site)');
  if (!r.ok) throw new Error('Vimeo a répondu ' + r.status);
  const j = await r.json();
  const files = j?.request?.files || {};
  const pick = f => f && f.cdns && (f.cdns[f.default_cdn]?.url || Object.values(f.cdns).find(c => c && c.url)?.url);
  const hls = pick(files.hls);
  if (!hls) throw new Error('aucun flux trouvé dans la configuration Vimeo');
  const thumbs = j?.video?.thumbs || {};
  return { hls, title: j?.video?.title || '', thumbnail: thumbs.base ? thumbs.base + '_640' : thumbs['640'] || '', duration: +j?.video?.duration || 0 };
}

// adresse de la page Vimeo → flux trouvé (pour que l'ajout depuis le gestionnaire utilise le même flux)
const real = new Map();
async function inspectWithFallback(ytdl, url, headers, cookieFile, ses, ua) {
  try { return await ytdl.inspect(url, headers, cookieFile); }
  catch (e) {
    if (!isVimeo(url) || !/logged-in|login|cookies|connexion/i.test(e.message || '')) throw e;
    const c = await fromPlayer(url, ses, ua);
    const v = await ytdl.inspect(c.hls, { 'User-Agent': ua, Referer: 'https://player.vimeo.com/' });
    real.set(url, c.hls); if (real.size > 50) real.delete(real.keys().next().value);
    return { ...v, title: c.title || v.title, thumbnail: c.thumbnail || v.thumbnail, duration: c.duration || v.duration, realUrl: c.hls, extractor: 'Vimeo' };
  }
}

module.exports = { idOf, isVimeo, fromPlayer, inspectWithFallback, real };
