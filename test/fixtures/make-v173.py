# Fichiers d'essai du lecteur de BD 1.7.3 (images unies dessinées ici, aucune œuvre réelle)
import io, os, sys, tarfile, zipfile, gzip, subprocess
from PIL import Image

D = sys.argv[1]
Z = subprocess.check_output(['node', '-p', "require('7zip-bin').path7za"], cwd=os.path.join(os.path.dirname(__file__), '..', '..')).decode().strip()
os.chmod(Z, 0o755)

def img(w, h, c, fmt='PNG'):
    b = io.BytesIO(); Image.new('RGB', (w, h), c).save(b, fmt); return b.getvalue()

def tar(path, files, mode='w'):
    with tarfile.open(path, mode) as t:
        for n, data in files:
            ti = tarfile.TarInfo(n); ti.size = len(data); t.addfile(ti, io.BytesIO(data))

pages = lambda n, w=300, h=420: [(f'p{i + 1}.png', img(w, h, (40 * i, 90, 200))) for i in range(n)]
tar(os.path.join(D, 'Tome 01.cbt'), pages(4))
tar(os.path.join(D, 'Tome 02.tar.gz'), pages(3), 'w:gz')
# .cab : fabriqué par 7-Zip ne sait pas écrire de cab ; on utilise gcab s'il existe, sinon lcab, sinon un cab minimal
cab = os.path.join(D, 'Tome 03.cab')
try:
    os.makedirs('/tmp/cabsrc', exist_ok=True)
    for n, d in pages(2): open('/tmp/cabsrc/' + n, 'wb').write(d)
    subprocess.check_call(['gcab', '-c', '-n', cab] + ['/tmp/cabsrc/' + n for n, _ in pages(2)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
except Exception:
    # cab minimal non compressé (une seule « folder », méthode 0)
    import struct
    files = pages(2)
    data = b''.join(d for _, d in files)
    hdr_size = 36; folder_size = 8
    names = [n.encode() + b'\0' for n, _ in files]
    files_size = sum(16 + len(n) for n in names)
    # blocs CFDATA de 32 Ko max
    blocks = [data[i:i + 32768] for i in range(0, len(data), 32768)]
    data_off = hdr_size + folder_size + files_size
    cfdata = b''.join(struct.pack('<IHH', 0, len(b), len(b)) + b for b in blocks)
    total = data_off + len(cfdata)
    out = b'MSCF' + struct.pack('<IIIIIBBHHHHH', 0, total, 0, hdr_size + folder_size, 0, 3, 1, 1, len(files), 0, 0, 0)
    out += struct.pack('<IHH', data_off, len(blocks), 0)
    off = 0
    for (n, d), nb in zip(files, names):
        out += struct.pack('<IIHHHH', len(d), off, 0, 0x5A21, 0, 0x20) + nb; off += len(d)
    out += cfdata
    open(cab, 'wb').write(out)
# TIFF à 3 pages
fr = [Image.new('RGB', (200, 280), c) for c in ((200, 30, 30), (30, 200, 30), (30, 30, 200))]
fr[0].save(os.path.join(D, 'scan.tif'), save_all=True, append_images=fr[1:], compression='tiff_lzw')
# intégrale : deux chapitres (.cbz) dans une archive, ComicInfo.xml en sens manga ; page 4 large (déjà une double page)
def cbz(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        for n, d in files: z.writestr(n, d)
    return b.getvalue()
ch1 = cbz(pages(3)); ch2 = cbz([('a.png', img(840, 420, (10, 10, 10))), ('b.png', img(300, 420, (90, 90, 90)))])
info = '<?xml version="1.0"?><ComicInfo><Series>Ma série</Series><Number>3</Number><Manga>YesAndRightToLeft</Manga></ComicInfo>'
with zipfile.ZipFile(os.path.join(D, 'Integrale.cbz'), 'w') as z:
    z.writestr('Chapitre 1.cbz', ch1); z.writestr('Chapitre 2.cbz', ch2); z.writestr('ComicInfo.xml', info)
# EPUB fait d'images
def epub(path, title, spine, extra, nav=''):
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr(zipfile.ZipInfo('mimetype'), 'application/epub+zip')
        z.writestr('META-INF/container.xml', '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        man = ''.join(f'<item id="i{k}" href="{h}" media-type="application/xhtml+xml"/>' for k, (h, _) in enumerate(spine))
        if nav: man += '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'
        man += ''.join(f'<item id="x{k}" href="{h}" media-type="image/png"/>' for k, (h, _) in enumerate(extra))
        z.writestr('OEBPS/content.opf', f'<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>{title}</dc:title><dc:creator>Auteur Test</dc:creator></metadata><manifest>{man}</manifest><spine>' + ''.join(f'<itemref idref="i{k}"/>' for k in range(len(spine))) + '</spine></package>')
        for h, x in spine: z.writestr('OEBPS/' + h, x)
        for h, x in extra: z.writestr('OEBPS/' + h, x)
        if nav: z.writestr('OEBPS/nav.xhtml', nav)
x = lambda body: f'<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>p</title></head><body>{body}</body></html>'
epub(os.path.join(D, 'BD.epub'), 'Ma BD', [(f'p{i}.xhtml', x(f'<img src="img/p{i}.png"/>')) for i in range(3)], [(f'img/p{i}.png', img(300, 420, (i * 60, 40, 90))) for i in range(3)])
long = '<p>' + 'Il était une fois un texte assez long pour être un vrai livre. ' * 40 + '</p>'
nav = x('<nav epub:type="toc" id="toc"><ol><li><a href="c1.xhtml">Un</a></li><li><a href="c2.xhtml">Deux</a></li></ol></nav>')
epub(os.path.join(D, 'Roman.epub'), 'Mon roman', [('c1.xhtml', x('<h1>Chapitre un</h1>' + long + '<script>window.EVIL=1</script>')), ('c2.xhtml', x('<h1>Chapitre deux</h1>' + long))], [], nav)
# PDF de 3 pages
pp = [Image.new('RGB', (300, 420), c) for c in ((250, 200, 0), (0, 200, 250), (250, 0, 200))]
pp[0].save(os.path.join(D, 'doc.pdf'), save_all=True, append_images=pp[1:])
# vieux format ACE
open(os.path.join(D, 'vieux.cba'), 'wb').write(b'\x00' * 7 + b'**ACE**' + b'\x00' * 40)
