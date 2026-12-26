"""Prints the bundle's file list (SHA-256) and, as base64, everything except the game assets.
With this log and the repository, anyone can rebuild the exact same bundle: see sign_bundle.py."""
import base64, hashlib, io, sys, zipfile

src = zipfile.ZipFile(sys.argv[1])
buf = io.BytesIO()
with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as out:
    for i in src.infolist():
        data = src.read(i)
        print('SUM', hashlib.sha256(data).hexdigest(), i.filename)
        if not i.filename.startswith('base/assets/www/'):
            out.writestr(i.filename, data)
b = base64.b64encode(buf.getvalue()).decode()
for k in range(0, len(b), 4000):
    print('B64', b[k:k + 4000])
