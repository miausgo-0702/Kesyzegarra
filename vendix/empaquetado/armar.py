import sys, os, json, hashlib, zipfile, datetime
app, out = sys.argv[1], sys.argv[2]
ver = open(os.path.join(app, 'version.txt'), encoding='utf-8').read().strip()
files = {}
for d, _, fs in os.walk(app):
    for f in fs:
        full = os.path.join(d, f); rel = os.path.relpath(full, app).replace(os.sep, '/')
        files[rel] = hashlib.sha256(open(full, 'rb').read()).hexdigest()
files = dict(sorted(files.items(), key=lambda x: x[0].lower()))
man = json.dumps({'version': ver, 'date': datetime.datetime.now().astimezone().isoformat(), 'files': files}, indent=4, ensure_ascii=False).replace('\n', '\r\n').encode('utf-8')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('manifest.json', man)
    for rel in files: z.write(os.path.join(app, rel), 'app/' + rel)
print(ver, len(files), 'archivos')
