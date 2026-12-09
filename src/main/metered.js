// 1.7.5 (perso) : connexion limitée de Windows (partage de connexion du téléphone, forfait mobile)
// Windows le sait (Paramètres → Réseau → « Connexion limitée ») : on le lui demande toutes les 2 minutes.
const { execFile } = require('child_process');

// sortie du script → true (limitée), false (normale), null (inconnu)
function parseCost(out) {
  const m = /COST:(\w+):(\w+):(\w+)/.exec(String(out || ''));
  if (!m) return null;
  const [, type, roaming, over] = m;
  return /^(Fixed|Variable)$/i.test(type) || /^true$/i.test(roaming) || /^true$/i.test(over);
}
const PS = `$null = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]
$p = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
if (-not $p) { 'NONE'; exit }
$c = $p.GetConnectionCost()
'COST:' + $c.NetworkCostType + ':' + $c.Roaming + ':' + $c.OverDataLimit`;
function check() {
  if (process.platform !== 'win32') return Promise.resolve(null);
  return new Promise(res => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS], { windowsHide: true, timeout: 20000 }, (err, out) => res(err ? null : parseCost(out))));
}
function watch(onChange, every = 120e3) {
  let last = null;
  const tick = async () => { const v = await check().catch(() => null); if (v !== null && v !== last) { last = v; try { onChange(v); } catch {} } };
  setTimeout(tick, 25e3).unref?.(); const t = setInterval(tick, every); t.unref?.();
  return { now: tick };
}
module.exports = { parseCost, check, watch };
