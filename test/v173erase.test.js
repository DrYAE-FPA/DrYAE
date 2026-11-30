// 1.7.3 : texte écrit sur le dessin — seules les lettres sont effacées et le dessin est refait dessous
// (image faite pour le test : dégradé + rayures, texte noir dessus ; aucun vrai scan)
const TP = require('../src/main/textpage');
const ok = (n, v, x) => console.log((v ? 'OK  ' : 'ÉCHEC ') + n, x !== undefined ? JSON.stringify(x).slice(0, 300) : '');
const W = 400, H = 240, bm = Buffer.alloc(W * H * 4);
const bgAt = (x, y) => [Math.round(60 + x * 0.4), Math.round(120 + y * 0.3 + (((x + y) >> 3) & 1) * 40), 200]; // r, g, b
const set = (x, y, c) => { const i = (y * W + x) * 4; bm[i] = c[2]; bm[i + 1] = c[1]; bm[i + 2] = c[0]; bm[i + 3] = 255; };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) set(x, y, bgAt(x, y));
// « lettres » : traits noirs épais dans la zone 120..280 × 100..140
const ink = new Set();
for (let k = 0; k < 6; k++) for (let y = 100; y < 140; y++) for (let x = 122 + k * 26; x < 132 + k * 26; x++) { set(x, y, [10, 10, 10]); ink.add(y * W + x); }
for (let y = 100; y < 108; y++) for (let x = 122; x < 278; x++) { set(x, y, [10, 10, 10]); ink.add(y * W + x); }
const orig = Buffer.from(bm);
const patches = [];
const NI = { createFromBitmap: (buf, o) => { patches.push({ buf: Buffer.from(buf), ...o }); return { toPNG: () => Buffer.from('png') }; } };
const groups = [{ x0: 120, y0: 98, x1: 280, y1: 142, text: 'BOOM', bubble: null }, { x0: 10, y0: 10, x1: 60, y1: 30, text: 'HI', bubble: { x0: 0, y0: 0, x1: 70, y1: 40 } }];
TP.erasePatches(groups, { width: W, height: H, data: bm }, NI);
ok('texte sur le dessin : une pièce « dessin refait » est préparée', groups[0].patches && groups[0].patches.length === 1, groups[0].patches && groups[0].patches.map(p => [p.x0, p.y0, p.x1, p.y1]));
ok('texte dans une bulle : rien (gomme habituelle)', !groups[1].patches);
// la pièce : sous les lettres, couleur proche du dessin d'origine ; hors lettres, rien n'est posé (transparent)
const p = groups[0].patches[0], pb = patches[0], pw = pb.width;
let n = 0, err = 0, over = 0, out = 0;
for (let y = p.y0; y < p.y1; y++) for (let x = p.x0; x < p.x1; x++) {
  const i = ((y - p.y0) * pw + (x - p.x0)) * 4, a = pb.buf[i + 3];
  if (ink.has(y * W + x)) { if (!a) { over++; continue; } const c = bgAt(x, y); err += Math.abs(pb.buf[i + 2] - c[0]) + Math.abs(pb.buf[i + 1] - c[1]) + Math.abs(pb.buf[i] - c[2]); n++; }
  else if (a && Math.hypot(x - 200, y - 120) > 110) out++;
}
ok('toutes les lettres sont couvertes', over === 0, { over });
ok('le dessin refait ressemble au dessin autour (écart moyen < 45 sur 765)', n > 0 && err / n < 45, { moyenne: Math.round(err / n) });
ok('loin des lettres, rien n\'est touché', out === 0, { out });
ok('l\'image d\'origine n\'est pas modifiée', orig.equals(bm));
process.exit(0);
