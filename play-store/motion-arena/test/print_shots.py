"""Prints small copies of the emulator screenshots into the log, so they can be looked at without downloading artifacts."""
import base64, glob, io
from PIL import Image

for f in sorted(glob.glob('shots/*.png')):
    im = Image.open(f).convert('RGB'); im.thumbnail((640, 640))
    o = io.BytesIO(); im.save(o, 'JPEG', quality=55)
    print('SHOT', f.split('/')[-1], base64.b64encode(o.getvalue()).decode())
