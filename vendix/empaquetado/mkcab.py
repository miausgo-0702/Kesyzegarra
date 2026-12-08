import sys, struct, zlib, os, time
out, files = sys.argv[1], sys.argv[2:]
def dos(t):
    lt = time.localtime(t)
    return ((lt.tm_year - 1980) << 9) | (lt.tm_mon << 5) | lt.tm_mday, (lt.tm_hour << 11) | (lt.tm_min << 5) | (lt.tm_sec // 2)
blob = b''; entries = []
for f in files:
    d = open(f, 'rb').read(); dd, tt = dos(os.path.getmtime(f))
    entries.append((len(d), len(blob), dd, tt, os.path.basename(f).encode('ascii')))
    blob += d
blocks = []
for i in range(0, len(blob), 32768):
    u = blob[i:i + 32768]
    c = zlib.compressobj(9, zlib.DEFLATED, -15); comp = b'CK' + c.compress(u) + c.flush()
    blocks.append(struct.pack('<IHH', 0, len(comp), len(u)) + comp)
cffiles = b''.join(struct.pack('<IIHHHH', sz, off, 0, dd, tt, 0x20) + name + b'\0' for sz, off, dd, tt, name in entries)
coffFiles = 36 + 8
coffCabStart = coffFiles + len(cffiles)
data = b''.join(blocks)
total = coffCabStart + len(data)
hdr = struct.pack('<4sIIIIIBBHHHHH', b'MSCF', 0, total, 0, coffFiles, 0, 3, 1, 1, len(entries), 0, 0, 0)
folder = struct.pack('<IHH', coffCabStart, len(blocks), 1)
open(out, 'wb').write(hdr + folder + cffiles + data)
print('cab', total, 'bytes,', len(blocks), 'bloques, total sin comprimir', len(blob))
