// 1.7.5 (proposition n° 1) : rouvrir un PDF à la dernière page lue.
// La position est déjà enregistrée par le lecteur ; on vérifie ici que la bibliothèque la retrouve bien.
const fs = require('fs');
const L = require('../src/main/library');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x) : '');

const dir = '/tmp/claude-0/lib-v175resume'; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
L.init(dir);

const u = 'file:///C:/Docs/rapport.pdf';
L.docOpened(u, 'Rapport', 120, 1);
L.docPos(u, 42);
ok('un PDF arrêté page 42 : rouvert page 42', L.docPageOf(u) === 42, { page: L.docPageOf(u) });

const u1 = 'file:///C:/Docs/debut.pdf';
L.docOpened(u1, 'Début', 10, 1);
ok('arrêté page 1 : pas de saut (0)', L.docPageOf(u1) === 0, { page: L.docPageOf(u1) });

ok('PDF jamais ouvert : pas de saut (0)', L.docPageOf('file:///C:/jamais.pdf') === 0);

process.exit(0);
