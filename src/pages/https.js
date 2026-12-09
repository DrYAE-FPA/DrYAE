/* dryae://https — mode « HTTPS uniquement » : le site n'a pas de version sécurisée */
document.title = TR('Pas de connexion sécurisée') + ' — DrYAE';
const url = new URLSearchParams(location.search).get('u') || '';
let host = ''; try { host = new URL(url).hostname; } catch {}
$('#site').textContent = host || url;
$('#back').onclick = () => { if (history.length > 2) history.go(-2); else location.href = 'dryae://start'; };
$('#go').onclick = async () => { if (!/^http:/.test(url)) return; await D.call('httpsAllow', url); location.href = url; };
$('#always').onclick = async () => { if (!/^http:/.test(url)) return; await D.call('httpsAlways', url); location.href = url; };
setTimeout(() => $('#back').focus(), 50);
