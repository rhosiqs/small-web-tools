"""Build small RAW-shaped fixtures (CR3, RAF, ORF, NEF-style TIFF) with known metadata."""
import io, struct, sys
from PIL import Image

OUT = sys.argv[1]

def jpeg(w, h, colour, exif=None):
    buf = io.BytesIO()
    im = Image.new('RGB', (w, h), colour)
    if exif is not None:
        im.save(buf, 'JPEG', quality=80, exif=exif)
    else:
        im.save(buf, 'JPEG', quality=80)
    return buf.getvalue()

ASCII, SHORT, LONG, RATIONAL, UNDEF, BYTE = 2, 3, 4, 5, 7, 1
SIZE = {ASCII: 1, SHORT: 2, LONG: 4, RATIONAL: 8, UNDEF: 1, BYTE: 1}

class Tiff:
    def __init__(self, magic=b'II*\x00'):
        self.buf = bytearray(magic + b'\x00\x00\x00\x00')
    def append(self, data):
        if len(self.buf) % 2:
            self.buf += b'\x00'
        at = len(self.buf)
        self.buf += data
        return at
    def ifd(self, entries):
        entries = sorted(entries, key=lambda e: e[0])
        if len(self.buf) % 2:
            self.buf += b'\x00'
        at = len(self.buf)
        self.buf += b'\x00' * (2 + 12 * len(entries) + 4)
        packed = []
        for tag, typ, value in entries:
            if isinstance(value, tuple) and value[0] == 'ifd':
                packed.append((tag, LONG, 1, struct.pack('<I', self.ifd(value[1]))))
                continue
            if isinstance(value, tuple) and value[0] == 'blob':
                packed.append((tag, LONG, 1, struct.pack('<I', self.append(value[1]))))
                continue
            if typ == ASCII:
                raw = value.encode() + b'\x00'; count = len(raw)
            elif typ in (UNDEF, BYTE):
                raw = bytes(value); count = len(raw)
            elif typ == SHORT:
                vals = value if isinstance(value, list) else [value]
                raw = b''.join(struct.pack('<H', v) for v in vals); count = len(vals)
            elif typ == LONG:
                vals = value if isinstance(value, list) else [value]
                raw = b''.join(struct.pack('<I', v) for v in vals); count = len(vals)
            elif typ == RATIONAL:
                vals = value if isinstance(value, list) else [value]
                raw = b''.join(struct.pack('<II', n, d) for n, d in vals); count = len(vals)
            if len(raw) <= 4:
                field = raw.ljust(4, b'\x00')
            else:
                field = struct.pack('<I', self.append(raw))
            packed.append((tag, typ, count, field))
        struct.pack_into('<H', self.buf, at, len(packed))
        for i, (tag, typ, count, field) in enumerate(packed):
            struct.pack_into('<HHI', self.buf, at + 2 + 12 * i, tag, typ, count)
            self.buf[at + 2 + 12 * i + 8: at + 2 + 12 * i + 12] = field
        return at
    def root(self, entries):
        at = self.ifd(entries)
        struct.pack_into('<I', self.buf, 4, at)
        return bytes(self.buf)

def ifd0(make, model):
    return [(0x010F, ASCII, make), (0x0110, ASCII, model), (0x0132, ASCII, '2026:11:03 16:42:10'),
            (0x013B, ASCII, 'Alex Chen')]
EXIF = [(0x829A, RATIONAL, (1, 250)), (0x829D, RATIONAL, (4, 1)), (0x8827, SHORT, 400),
        (0x9003, ASCII, '2026:11:03 16:42:10'), (0x920A, RATIONAL, (50, 1)),
        (0xA431, ASCII, '012345678901'), (0xA434, ASCII, 'RF24-105mm F4 L IS USM')]
GPS = [(0x0000, BYTE, [2, 3, 0, 0]), (0x0001, ASCII, 'N'), (0x0002, RATIONAL, [(25, 1), (2, 1), (0, 1)]),
       (0x0003, ASCII, 'E'), (0x0004, RATIONAL, [(121, 1), (33, 1), (0, 1)])]

def box(kind, payload):
    return struct.pack('>I', 8 + len(payload)) + kind + payload
def uuid_box(uuid_hex, payload):
    return box(b'uuid', bytes.fromhex(uuid_hex) + payload)

# CR3: ISO base media with Canon's CMT1 (IFD0), CMT2 (Exif), CMT4 (GPS) TIFF boxes.
preview = jpeg(320, 213, (200, 120, 60))
thumb = jpeg(160, 120, (200, 120, 60))
cmt1 = Tiff().root(ifd0('Canon', 'Canon EOS R6'))
cmt2 = Tiff().root(EXIF)
cmt4 = Tiff().root(GPS)
thmb = box(b'THMB', struct.pack('>BBBBHHIHH', 0, 0, 0, 0, 160, 120, len(thumb), 1, 0) + thumb)
canon = uuid_box('85c0b687820f11e08111f4ce462b6a48',
                 box(b'CNCV', b'CanonCR3_001/01.09.00/00.00.00') + box(b'CMT1', cmt1) + box(b'CMT2', cmt2)
                 + box(b'CMT4', cmt4) + thmb)
prvw = uuid_box('eaf42b5e1c984b88b9fbb7dc406e4d16', struct.pack('>Q', 1)
                + box(b'PRVW', struct.pack('>IHHHHI', 0, 1, 320, 213, 1, len(preview)) + preview))
cr3 = (box(b'ftyp', b'crx ' + struct.pack('>I', 1) + b'crx isom') + box(b'moov', canon) + prvw
       + box(b'mdat', b'\x00' * 64))
open(f'{OUT}/canon.cr3', 'wb').write(cr3)

# NEF-style TIFF: preview JPEG in a SubIFD, Exif and GPS pointers in IFD0.
nef = Tiff()
nef_bytes = nef.root(ifd0('NIKON CORPORATION', 'NIKON Z 6') + [
    (0x8769, LONG, ('ifd', EXIF)), (0x8825, LONG, ('ifd', GPS)),
    (0x014A, LONG, ('ifd', [(0x0103, SHORT, 6), (0x0201, LONG, ('blob', preview)), (0x0202, LONG, len(preview))])),
])
open(f'{OUT}/nikon.nef', 'wb').write(nef_bytes)

# ORF: a TIFF whose magic is IIRO instead of II*.
orf = Tiff(b'IIRO').root(ifd0('OLYMPUS CORPORATION', 'E-M1MarkII') + [
    (0x8769, LONG, ('ifd', EXIF)), (0x8825, LONG, ('ifd', GPS)),
    (0x0201, LONG, ('blob', preview)), (0x0202, LONG, len(preview))])
open(f'{OUT}/olympus.orf', 'wb').write(orf)

# RAF: Fujifilm header pointing at an embedded JPEG that carries the EXIF.
exif_tiff = Tiff().root(ifd0('FUJIFILM', 'X-T5') + [(0x8769, LONG, ('ifd', EXIF)), (0x8825, LONG, ('ifd', GPS))])
app1 = b'Exif\x00\x00' + exif_tiff
base = jpeg(320, 213, (60, 120, 200))
emb = base[:2] + b'\xff\xe1' + struct.pack('>H', len(app1) + 2) + app1 + base[2:]
header = bytearray(b'FUJIFILMCCD-RAW 0201FF383501'.ljust(28, b'\x00'))
header += b'X-T5'.ljust(32, b'\x00')
header = header.ljust(148, b'\x00')
struct.pack_into('>II', header, 84, len(header), len(emb))
raf = bytes(header) + emb + b'\x00' * 64
open(f'{OUT}/fuji.raf', 'wb').write(raf)
print('ok', len(cr3), len(nef_bytes), len(orf), len(raf))
