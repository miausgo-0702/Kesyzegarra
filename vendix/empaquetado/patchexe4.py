import sys, struct, math, pefile
src, cabf, out, *files = sys.argv[1:]
cab = open(cabf, 'rb').read()
orig = open(src, 'rb').read()
pe = pefile.PE(data=orig)
FA, SA = pe.OPTIONAL_HEADER.FileAlignment, pe.OPTIONAL_HEADER.SectionAlignment
al = lambda v, a: (v + a - 1) // a * a
rs, rl = pe.sections[-2], pe.sections[-1]
assert rs.Name.startswith(b'.rsrc') and rl.Name.startswith(b'.reloc')
assert len(orig) == rl.PointerToRawData + rl.SizeOfRawData, 'datos extra al final'
def leaves(p):
    out = []
    def w(d):
        for e in d.entries:
            if hasattr(e, 'directory'): w(e.directory)
            else: out.append(e)
    w(p.DIRECTORY_ENTRY_RESOURCE); return out
lv = leaves(pe)
cab_rva = [e for t in pe.DIRECTORY_ENTRY_RESOURCE.entries for e0 in t.directory.entries if str(e0.name) == 'CABINET' for e in e0.directory.entries][0].data.struct.OffsetToData
old_tail_rva = min(e.data.struct.OffsetToData for e in lv if e.data.struct.OffsetToData > cab_rva)
# todas las estructuras del directorio estan antes del CAB
assert max(e.data.struct.get_file_offset() for e in lv) < pe.get_offset_from_rva(cab_rva)
new_tail_rva = al(cab_rva + len(cab), 16)
delta = new_tail_rva - old_tail_rva
assert delta % 16 == 0 or (old_tail_rva % 16) == (new_tail_rva % 16)
off = lambda rva: rva - rs.VirtualAddress + rs.PointerToRawData
rs_used_end = rs.VirtualAddress + rs.Misc_VirtualSize
new_rsrc = orig[rs.PointerToRawData:off(cab_rva)] + cab + b'\0' * (new_tail_rva - cab_rva - len(cab)) + orig[off(old_tail_rva):off(rs_used_end)]
new_vsize = rs.Misc_VirtualSize + delta
assert len(new_rsrc) == new_vsize
new_raw = al(new_vsize, FA)
new_rsrc += b'\0' * (new_raw - new_vsize)
new_reloc_rva = al(rs.VirtualAddress + new_vsize, SA)
data = orig[:rs.PointerToRawData] + new_rsrc + orig[rl.PointerToRawData:]
# fast_load: los encabezados todavia apuntan a la ubicacion vieja de .reloc (si el CAB se achica)
q = pefile.PE(data=data, fast_load=True)
q.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_RESOURCE']])
for e in leaves(q):
    ds = e.data.struct
    if ds.OffsetToData == cab_rva: ds.Size = len(cab)
    elif ds.OffsetToData > cab_rva: ds.OffsetToData += delta
for s in q.sections:
    if s.Name.startswith(b'.rsrc'): s.Misc_VirtualSize = new_vsize; s.SizeOfRawData = new_raw
    if s.Name.startswith(b'.reloc'): s.VirtualAddress = new_reloc_rva; s.PointerToRawData = rs.PointerToRawData + new_raw
q.OPTIONAL_HEADER.DATA_DIRECTORY[2].Size += delta
q.OPTIONAL_HEADER.DATA_DIRECTORY[5].VirtualAddress = new_reloc_rva
q.OPTIONAL_HEADER.SizeOfImage = al(new_reloc_rva + rl.Misc_VirtualSize, SA)
q.OPTIONAL_HEADER.SizeOfInitializedData += new_raw - rs.SizeOfRawData
q.write(out)
r = pefile.PE(out)
sizes = [len(open(f, 'rb').read()) for f in files]
fs = struct.pack('<9I', *([sum(math.ceil(s / c) * c for s in sizes) // 1024 for c in [512, 1024, 2048, 4096, 8192, 16384, 32768, 65536]] + [sum(sizes)]))
for t in r.DIRECTORY_ENTRY_RESOURCE.entries:
    for e0 in t.directory.entries:
        if str(e0.name) == 'FILESIZES':
            for e in e0.directory.entries: assert e.data.struct.Size == 36; r.set_bytes_at_rva(e.data.struct.OffsetToData, fs)
r.OPTIONAL_HEADER.CheckSum = 0; r.OPTIONAL_HEADER.CheckSum = r.generate_checksum()
r.write(out)
print('ok delta', delta)
