/* 1.7.5 (perso) : page verrouillée (mots de passe, historique) : Windows Hello ou code de secours */
const page = location.hostname;
document.title = TR('Page verrouillée') + ' — DrYAE';
const res = r => {
  if (r && r.ok) return location.reload();
  if (r && r.needPin) { $('#pinRow').style.display = 'flex'; $('#go').style.display = 'none'; $('#p').textContent = TR('Windows Hello n\'est pas disponible sur ce PC : tapez votre code de secours DrYAE.'); setTimeout(() => $('#pin').focus(), 30); }
  $('#msg').textContent = r && r.bad ? TR('Code incorrect') : r && r.wait ? TR('Trop d\'essais : attendez {0} secondes.').replace('{0}', r.wait) : r && r.needPin ? '' : TR('Identité non confirmée');
};
$('#go').onclick = async () => res(await D.call('unlock', page).catch(() => null));
$('#ok').onclick = async () => { const v = $('#pin').value; $('#pin').value = ''; res(await D.call('unlock', page, v).catch(() => null)); };
$('#pin').onkeydown = e => { if (e.key === 'Enter') $('#ok').click(); };
setTimeout(() => $('#go').focus(), 50);
