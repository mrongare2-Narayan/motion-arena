"""Smoke test on an emulator: install, first-run notice, camera permission, AI start, menu, a game, leave/return, back button.
Talks to the page through the WebView's DevTools socket (debug build only)."""
import base64, json, os, re, socket, struct, subprocess, sys, time, urllib.request

PKG = 'com.motionarena.bodygame.test'
os.makedirs('shots', exist_ok=True)


def adb(*a, check=True):
    return subprocess.run(['adb', *a], check=check, capture_output=True, text=True).stdout


def shot(name):
    png = subprocess.run(['adb', 'exec-out', 'screencap', '-p'], check=True, capture_output=True).stdout
    with open(f'shots/{name}.png', 'wb') as f:
        f.write(png)


class Page:
    """Minimal DevTools client (WebSocket over an adb forward), enough for Runtime.evaluate."""
    def __init__(self):
        pid = adb('shell', 'pidof', PKG).strip()
        adb('forward', 'tcp:9222', f'localabstract:webview_devtools_remote_{pid}')
        pages = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=10))
        path = next(p for p in pages if p['type'] == 'page')['webSocketDebuggerUrl'].split('/', 3)[3]
        self.s = socket.create_connection(('127.0.0.1', 9222), timeout=60)
        self.s.sendall((f'GET /{path} HTTP/1.1\r\nHost: 127.0.0.1:9222\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                        f'Sec-WebSocket-Key: {base64.b64encode(os.urandom(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n').encode())
        self.f = self.s.makefile('rb')
        while self.f.readline() not in (b'\r\n', b''):
            pass
        self.n = 0

    def js(self, code):
        self.n += 1
        data = json.dumps({'id': self.n, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'returnByValue': True, 'awaitPromise': True}}).encode()
        mask = os.urandom(4)
        head = bytes([0x81, 0x80 | len(data)]) if len(data) < 126 else bytes([0x81, 0xFE]) + struct.pack('>H', len(data))
        self.s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))
        while True:
            _, n = self.f.read(2)
            if n == 126: n = struct.unpack('>H', self.f.read(2))[0]
            elif n == 127: n = struct.unpack('>Q', self.f.read(8))[0]
            m = json.loads(self.f.read(n))
            if m.get('id') == self.n:
                r = m['result']
                assert 'exceptionDetails' not in r, r
                return r['result'].get('value')


def js(code):
    p = Page()
    try: return p.js(code)
    finally: p.s.close()


def until(what, fn, secs=90):
    end, last = time.time() + secs, None
    while time.time() < end:
        try:
            last = fn()
            if last: print('ok:', what, '->', last); return last
        except Exception as e: last = repr(e)
        time.sleep(1)
    try: shot('FAILED'); print(adb('logcat', '-d', '-t', '400'))
    except subprocess.CalledProcessError: print('the emulator itself is not answering')
    sys.exit(f'FAILED: {what} (last: {last})')


def tap_text(pattern):
    adb('shell', 'uiautomator', 'dump', '/sdcard/u.xml')
    m = re.search(rf'text="{pattern}"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', adb('shell', 'cat', '/sdcard/u.xml'), re.I)
    if not m: return False
    a, b, c, d = map(int, m.groups()); adb('shell', 'input', 'tap', str((a + c) // 2), str((b + d) // 2)); return True


adb('install', '-r', sys.argv[1])
adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed')  # no 'Viewing full screen' hint over the app
adb('logcat', '-c')
adb('shell', 'am', 'start', '-W', '-n', f'{PKG}/com.motionarena.bodygame.MainActivity')
until('start page', lambda: js("document.getElementById('first').style.display=='block' && navigator.userAgent.match(/Chrome.\\d+/)[0]"))
time.sleep(2); shot('1-first-run')
js("document.getElementById('ok').click()"); time.sleep(1); shot('2-start-page')
js("document.getElementById('play').click()")
until('camera question', lambda: tap_text('While using the app'), 60)
until('camera + AI running', lambda: js("__ma.camStatus=='ok' && __ma.ARENA.length+' games'"), 150)
time.sleep(2); shot('3-game-menu')
js("__ma.go('arena')"); time.sleep(1); shot('4-games')
until('voice bridge', lambda: js("typeof MANative.speak+' '+typeof speechSynthesis.speak"))
adb('shell', 'input', 'keyevent', 'HOME'); time.sleep(3)
until('camera off in background', lambda: 'yes' if PKG not in re.sub(r'(?s)== Camera service events log.*', '', adb('shell', 'dumpsys', 'media.camera')) else '', 15)
adb('shell', 'am', 'start', '-W', '-n', f'{PKG}/com.motionarena.bodygame.MainActivity')
until('camera back after return', lambda: js("document.querySelector('canvas') && !document.hidden && __ma.camStatus=='ok'"), 30)
time.sleep(3); shot('5-returned')
adb('shell', 'input', 'keyevent', 'BACK'); until('back: games -> menu', lambda: js("__ma.state=='home'"), 10)
adb('shell', 'input', 'keyevent', 'BACK'); until('back: menu -> start page', lambda: js("location.pathname=='/index.html'"), 10)
js("location.href='camera.html'"); until('TV camera page + AI', lambda: js("window.__cam && __cam.tracker"), 90)
time.sleep(1); shot('6-connect-tv')
adb('shell', 'input', 'keyevent', 'BACK'); until('back: camera page -> start page', lambda: js("location.pathname=='/index.html'"), 10)
adb('shell', 'input', 'keyevent', 'BACK')
until('back: start page -> leaves app', lambda: 'yes' if PKG not in adb('shell', 'dumpsys activity activities | grep -E "ResumedActivity"') else '', 15)
crash = adb('logcat', '-d', '-b', 'crash')
assert PKG not in crash, crash
print('ALL OK')
