// 1.7.5 (version perso) : les installateurs et programmes reçoivent bien leur extension (.exe, .msi…)
// Avant, un .exe sans extension dans l'adresse arrivait « en format fichier », non exécutable.
const { _electron } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = path.resolve(__dirname, '..');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 200) : '');
const wait = ms => new Promise(r => setTimeout(r, ms));

// --- 1) sans Electron : table MIME et déduction d'extension ---
const U = require(ROOT + '/src/main/util.js');
ok('type MIME programme -> exe', U.EXT_BY_MIME['application/x-msdownload'] === 'exe' && U.EXT_BY_MIME['application/x-msi'] === 'msi');
ok('nom depuis Content-Disposition garde .exe', U.nameFromHeaders('https://x/dl?id=5', { 'content-disposition': 'attachment; filename="Setup.exe"' }) === 'Setup.exe');
const FC = require(ROOT + '/src/main/filecheck.js');
ok('octets MZ -> extension exe', FC.sniff(Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.alloc(0x40)])).kind === 'program');

(async () => {
  const MZ = Buffer.concat([Buffer.from([0x4d, 0x5a, 0x90, 0]), Buffer.alloc(2 * 1048576, 7)]); // faux programme Windows
  const srv = http.createServer((q, res) => {
    if (q.url.startsWith('/getapp')) { // pas d'extension dans l'adresse, type « programme »
      res.writeHead(200, { 'content-type': 'application/x-msdownload', 'content-length': MZ.length, 'accept-ranges': 'bytes' }); return res.end(MZ);
    }
    if (q.url.startsWith('/dl')) { // type générique octet-stream, pas d'extension : reconnu par les octets (MZ)
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': MZ.length }); return res.end(MZ);
    }
    if (q.url.startsWith('/named')) { // nom donné par le site sans extension + Content-Disposition avec .exe
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="Installateur.exe"', 'content-length': MZ.length }); return res.end(MZ);
    }
    res.statusCode = 404; res.end();
  }).listen(0); const P = srv.address().port, url = p => `http://127.0.0.1:${P}${p}`;

  const HOME = '/tmp/claude-0/uihome-v175exe'; fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(HOME + '/.config/DrYAE', { recursive: true });
  const DL = HOME + '/dl'; fs.mkdirSync(DL, { recursive: true });
  fs.writeFileSync(HOME + '/.config/DrYAE/settings.json', JSON.stringify({ lang: 'fr', langChosen: true, startView: 'manager', dir: DL, categorize: false, duplicate: 'rename', security: { check: false }, maxRetries: 1, v175def: true }));
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, executablePath: ROOT + '/node_modules/electron/dist/electron', env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' } });
  const w = await app.firstWindow(); await wait(3000);
  const call = (ch, ...a) => w.evaluate(([ch, a]) => window.dryae.call(ch, ...a), [ch, a]);
  const done = async id => { for (let i = 0; i < 80; i++) { const d = await call('details', id); if (['done', 'error'].includes(d.status)) { await wait(400); return call('details', id); } await wait(250); } return call('details', id); };

  // a) type MIME « programme », pas d'extension dans l'adresse ni le nom
  let [a] = await call('add', { urls: [url('/getapp')], startNow: true }); let d = await done(a.id);
  ok('installateur (type MIME programme) nommé .exe', d.status === 'done' && /\.exe$/i.test(d.name), d.name);

  // b) nom donné par le site sans extension mais Content-Disposition .exe
  let [b] = await call('add', { urls: [url('/named')], name: 'Mon programme', startNow: true }); let db = await done(b.id);
  ok('nom du site + en-tête : extension .exe ajoutée', db.status === 'done' && /\.exe$/i.test(db.name), db.name);

  // c) aucune indication (octet-stream, pas d'extension) : reconnu par les octets réels après la vérification de sécurité
  let [c] = await call('add', { urls: [url('/dl')], name: 'truc', startNow: true }); let dc = await done(c.id);
  await wait(1500); dc = await call('details', c.id);
  ok('programme reconnu par ses octets -> renommé .exe', /\.exe$/i.test(dc.name) && fs.existsSync(dc.file), dc.name);

  await app.close(); srv.close(); process.exit(0);
})().catch(e => { console.log('ÉCHEC exception', e.message); process.exit(1); });
