// Liste des textes du menu « Outils » du lecteur PDF (assets/pdfjs/web/dryae-pdf.js) → src/main/pdf-strings.json
// DrYAE les traduit avant de les donner au lecteur. Lancer après avoir changé dryae-pdf.js :  node tools/pdf-strings.js
// (« --check » : vérifie seulement que la liste est complète, pour les tests)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'assets/pdfjs/web/dryae-pdf.js'), 'utf8');
const lit = "'((?:[^'\\\\]|\\\\.)*)'";
const un = s => s.replace(/\\'/g, "'");
const set = new Set();
const CODE = /^(arrow\w+|home|dark|normal|sepia|theme|cont|page|two|book|n|Alt|Ctrl|Maj|Shift)$/; // identifiants, pas des textes
const add = s => { s = un(s); if (s && /\p{L}/u.test(s) && !CODE.test(s)) set.add(s); };
for (const m of src.matchAll(new RegExp('\\bTF?\\(' + lit, 'g'))) add(m[1]);
// it('id', 'texte') et it('id', S.trim ? 'a' : 'b')
for (const m of src.matchAll(new RegExp("\\bit\\('\\w+', (?:[\\w.]+ \\? )?" + lit + "(?: : " + lit + ')?', 'g'))) { add(m[1]); if (m[2]) add(m[2]); }
// listes d'outils : ['id', 'texte', ...]
for (const m of src.matchAll(new RegExp("\\['\\w+', " + lit + ', ', 'g'))) add(m[1]);
// petites listes de choix : [['cont', 'Continu'], …]
for (const m of src.matchAll(new RegExp("\\['\\w+', " + lit + '\\]', 'g'))) add(m[1]);
// tables de noms : { 3: 'Texte', … } (MODE_NAMES, TYPE_NAMES, droits)
for (const m of src.matchAll(/const (?:MODE_NAMES|TYPE_NAMES|F) = \{([^}]*)\}/g)) for (const x of m[1].matchAll(new RegExp('\\d+: ' + lit, 'g'))) add(x[1]);
const out = [...set].sort((a, b) => a.localeCompare(b, 'fr'));
const file = path.join(ROOT, 'src/main/pdf-strings.json');
if (process.argv.includes('--check')) {
  const have = new Set(JSON.parse(fs.readFileSync(file, 'utf8')));
  const miss = out.filter(s => !have.has(s));
  if (miss.length) { console.log('Manquants dans pdf-strings.json :', miss); process.exit(1); }
  console.log('pdf-strings.json complet (' + out.length + ')');
} else { fs.writeFileSync(file, JSON.stringify(out, null, 0) + '\n'); console.log(out.length + ' textes'); }
