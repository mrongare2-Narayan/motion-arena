"""Rebuilds app-release.aab from a build log (print_bundle.py) plus this repository, checks every file, and signs it.
Usage: sign_bundle.py <build log> <upload.jks> <password file> <out.aab>"""
import base64, hashlib, io, os, re, subprocess, sys, tempfile, zipfile

log, jks, pw, out = sys.argv[1:]
here = os.path.dirname(os.path.abspath(__file__))
text = open(log, encoding='utf-8', errors='replace').read()
sums = {n.strip(): h for h, n in re.findall(r'SUM ([0-9a-f]{64}) (.+)', text)}
skel = zipfile.ZipFile(io.BytesIO(base64.b64decode(''.join(re.findall(r'B64 (\S+)', text)))))
with tempfile.TemporaryDirectory() as tmp:
    web = os.path.join(tmp, 'www')
    subprocess.run(['bash', os.path.join(here, 'build-web.sh'), web], check=True)
    files = {n: skel.read(n) for n in skel.namelist()}
    for d, _, fs in os.walk(web):
        for f in fs:
            p = os.path.join(d, f)
            files['base/assets/www/' + os.path.relpath(p, web)] = open(p, 'rb').read()
assert files.keys() == sums.keys(), files.keys() ^ sums.keys()
for n, data in files.items():
    assert hashlib.sha256(data).hexdigest() == sums[n], n
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for n in sums:
        z.writestr(n, files[n])
subprocess.run(['jarsigner', '-keystore', jks, '-storepass:file', pw, '-sigalg', 'SHA256withRSA', '-digestalg', 'SHA-256', out, 'upload'], check=True, stdout=subprocess.DEVNULL)
subprocess.run(['jarsigner', '-verify', out], check=True)
print('ok:', len(sums), 'files identical to the tested build,', round(os.path.getsize(out) / 1e6, 1), 'MB')
