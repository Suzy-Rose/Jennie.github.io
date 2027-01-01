#!/usr/bin/env python3
"""凌绝顶 · 服务器版。只用 Python 自带的库。

环境变量：
  PORT      端口，默认 1533
  DATA_DIR  数据目录，默认 ./data
  PLAN      学习内容文件，默认 ./my/plan.json，没有也能用
  PASSWORD  口令；不填的话第一次启动自动生成，存在数据目录的 password.txt
  ANKI      旁边那个 Anki 同步服务的主机名，不填或写 off 就没有这一项；ANKI_USER、ANKI_PASSWORD 是它的用户名和口令
"""
import gzip
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import threading
import time
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

from cards import PATH as SYNC, Cards
from news import CTX, News

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, 'web')
DATA = os.path.abspath(os.environ.get('DATA_DIR') or os.path.join(HERE, 'data'))
PLAN = os.environ.get('PLAN') or os.path.join(HERE, 'my', 'plan.json')
PORT = int(os.environ.get('PORT') or 1533)
STORE = os.path.join(DATA, 'data.json')
NEWS_STORE, BELL_STORE, ANKI_STORE = (os.path.join(DATA, n + '.json') for n in ('news', 'bell', 'anki'))
PHOTO = os.path.join(DATA, 'photo')
BARK = os.environ.get('BARK_URL') or 'https://api.day.app/push'
COLS = ('days', 'items', 'goals')
DOC = re.compile(r'^/api/(days|items|goals)/([\w-]{1,60})$', re.ASCII)
TYPES = {'.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'}
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
       "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
MAX_BODY, MAX_PHOTO, MAX_DOCS, KEEP = 64 << 10, 3 << 20, 5000, 14
LOCK = threading.Lock()
FAILS = {}  # 地址 -> [输错次数, 什么时候解除]
NEWS, CARDS, VER = None, None, ''

LOGIN = """<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="color-scheme" content="light dark"><meta name="theme-color" content="#ecab8f" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#340d0f" media="(prefers-color-scheme: dark)">
<title>凌绝顶</title><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png"><link rel="icon" href="icon-192.png"><style>
@font-face{font-family:Song;src:url(font/song.woff2) format("woff2");font-display:swap}
:root{--b:251 246 241;--ink:#2b1218;--r:160 26 54;--img:url(img/ldusk1.webp)}@media(prefers-color-scheme:dark){:root{--b:14 5 8;--ink:#f9ede7;--r:242 165 147;--img:url(img/dusk1.webp)}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;align-items:end;justify-items:center;padding:24px 26px max(56px,8vh);color:var(--ink);font:16px/1.6 "PingFang SC","Noto Sans SC",sans-serif;background:linear-gradient(rgb(var(--b)/.1),rgb(var(--b)/0) 42%,rgb(var(--b)/.9) 72%,rgb(var(--b)) 84%),var(--img) 76% 0/cover rgb(var(--b))}
form{display:grid;gap:16px;width:100%;max-width:340px}svg{width:118px;fill:rgb(var(--r));overflow:visible}h1{font:300 24px/1.6 Song,"Songti SC",serif;letter-spacing:.1em;margin:0 0 6px}
input,button{font:inherit;min-height:52px;width:100%;color:inherit}input{border:0;border-bottom:1px solid rgb(var(--r)/.6);border-radius:0;background:none;font-size:18px;padding:0 2px;-webkit-appearance:none}input:focus{outline:0;border-color:rgb(var(--r))}::placeholder{color:inherit;opacity:.6}
button{color:#fff;border:0;border-radius:27px;background:linear-gradient(#c32b49,#8c1630);box-shadow:inset 0 1px #ffc9bd59;letter-spacing:.1em}button:focus-visible{outline:1.5px solid rgb(var(--r));outline-offset:3px}p{margin:0;min-height:1.6em;color:rgb(var(--r))}
</style></head><body><form method="post" action="login">@FON@<h1>会当凌绝顶<br>一览众山小</h1><input id="p" name="password" type="password" aria-label="口令" placeholder="口令" autocomplete="current-password" required><button>进去</button><p role="alert">@@</p></form></body></html>"""


def write(path, text):
    """先写临时文件再改名，写到一半断电也不会弄坏旧数据。"""
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def static():
    """web 目录里能直接给出去的文件，启动时列好，网址里写别的一律没有。"""
    out = {}
    for folder, _, names in os.walk(WEB):
        for n in names:
            kind = TYPES.get(os.path.splitext(n)[1])
            if kind:
                f = os.path.join(folder, n)
                out['/' + os.path.relpath(f, WEB).replace(os.sep, '/')] = (f, kind)
    return out


def picture(data):
    return 'image/jpeg' if data[:3] == b'\xff\xd8\xff' else 'image/webp' if data[:4] == b'RIFF' and data[8:12] == b'WEBP' else 'image/png' if data[:8] == b'\x89PNG\r\n\x1a\n' else ''


def photo():
    """有没有换过背景，换的是哪一版。"""
    return format(os.stat(PHOTO).st_mtime_ns, 'x') if os.path.exists(PHOTO) else ''


def load_json(path):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def ring(text):
    """手机推送。锁屏上会被别人看见，所以只说有新公告，不写是什么。"""
    bell = load_json(BELL_STORE)
    if not bell:
        return False
    data = {'device_key': bell['key'], 'title': '凌绝顶', 'body': text, 'group': '凌绝顶', 'url': bell.get('home', '')}
    try:
        req = Request(BARK, json.dumps(data).encode(), {'Content-Type': 'application/json; charset=utf-8'})
        with urlopen(req, timeout=15, context=CTX) as r:
            return json.load(r).get('code') == 200
    except Exception as e:
        print('推送没发出去：%s' % e, flush=True)
        return False


def load_plan():
    try:
        with open(PLAN, encoding='utf-8') as f:
            plan = json.load(f)
        return plan if isinstance(plan, dict) else {}
    except FileNotFoundError:
        return {}
    except (OSError, ValueError) as e:
        print('学习内容文件读不了，先不用它：%s' % e, flush=True)
        return {}


def secret(name, make):
    path = os.path.join(DATA, name)
    try:
        with open(path, encoding='utf-8') as f:
            value = f.read().strip()
        if value:
            return value
    except FileNotFoundError:
        pass
    value = make()
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        f.write(value + '\n')
    return value


def blocked(who):
    with LOCK:
        return FAILS.get(who, (0, 0))[1] > time.time()


def failed(who):
    """连着输错八次，这个地址歇十分钟。"""
    with LOCK:
        if len(FAILS) > 1000:
            FAILS.clear()
        n, until = FAILS.get(who, (0, 0))
        n = 1 if until else n + 1
        FAILS[who] = (n, time.time() + 600 if n >= 8 else 0)


def start():
    global PASSWORD, TOKEN, STATE, STATIC, NEWS, CARDS, VER, LOGIN
    os.makedirs(DATA, exist_ok=True)
    PASSWORD = os.environ.get('PASSWORD', '').strip() or secret('password.txt', lambda: '-'.join(str(secrets.randbelow(9000) + 1000) for _ in range(3)))
    key = secret('key.txt', lambda: secrets.token_hex(32))
    TOKEN = hmac.new(key.encode(), PASSWORD.encode(), hashlib.sha256).hexdigest()  # 换口令后，旧登录自动失效
    if os.path.exists(STORE):
        with open(STORE, encoding='utf-8') as f:
            STATE = json.load(f)
        for c in COLS:
            STATE.setdefault(c, {})
    else:  # 第一次启动，把学习内容里的安排和目标放进来
        plan = load_plan()
        STATE = {c: dict(plan.get(c) or {}) for c in COLS}
        write(STORE, json.dumps(STATE, ensure_ascii=False))
    with open(os.path.join(WEB, 'index.html'), encoding='utf-8') as f:
        LOGIN = LOGIN.replace('@FON@', re.search(r'<svg class="fon".*?</svg>', f.read(), re.S)[0])
    STATIC, mark = static(), hashlib.sha1()
    for f in sorted([os.path.join(WEB, 'index.html')] + [v[0] for v in STATIC.values()]):
        with open(f, 'rb') as h:
            mark.update(h.read())
    VER = mark.hexdigest()[:8]  # 页面一改，网址后面的版本号就跟着变，手机不会拿到旧文件
    plan = load_plan()
    if os.environ.get('ANKI', 'off') not in ('', 'off') and os.environ.get('ANKI_PASSWORD'):
        CARDS = Cards(os.environ['ANKI'], plan.get('anki'), lambda: load_json(ANKI_STORE), lambda d: write(ANKI_STORE, json.dumps(d, ensure_ascii=False)),
                      int(os.environ.get('ANKI_SYNC_PORT') or 27701), int(os.environ.get('ANKI_PEEK_PORT') or 27702))
        CARDS.start()
    conf = plan.get('news') or {}
    if conf.get('sources'):
        NEWS = News(conf, lambda: load_json(NEWS_STORE), lambda d: write(NEWS_STORE, json.dumps(d, ensure_ascii=False)), ring)
        NEWS.start()


def save(col, name, value):
    with LOCK:
        new = {c: dict(STATE[c]) for c in COLS}
        if value is None:
            new[col].pop(name, None)
        else:
            if name not in new[col] and len(new[col]) >= MAX_DOCS:
                raise ValueError('too many')
            new[col][name] = value
        folder = os.path.join(DATA, 'backup')
        today = os.path.join(folder, time.strftime('%Y-%m-%d') + '.json')
        if not os.path.exists(today):  # 每天第一次改动前，留一份昨天的
            os.makedirs(folder, exist_ok=True)
            shutil.copyfile(STORE, today)
            for old in sorted(os.listdir(folder))[:-KEEP]:
                os.remove(os.path.join(folder, old))
        write(STORE, json.dumps(new, ensure_ascii=False))
        STATE.update(new)


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'lingjueding'
    sys_version = ''
    timeout = 30

    def log_message(self, *a):
        pass

    def send(self, code, body=b'', kind='application/json', **headers):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False)
        if isinstance(body, str):
            body = body.encode()
            if len(body) > 1024 and 'gzip' in self.headers.get('Accept-Encoding', ''):
                body = gzip.compress(body, 6)
                headers['Content_Encoding'] = 'gzip'
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', headers.pop('cache', 'no-store'))
        self.send_header('Content-Security-Policy', CSP)
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        if code >= 400:
            self.close_connection = True
            self.send_header('Connection', 'close')
        for k, v in headers.items():
            self.send_header(k.replace('_', '-'), v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def html(self, code, text):
        self.send(code, text, 'text/html; charset=utf-8')

    def authed(self):
        try:
            c = SimpleCookie(self.headers.get('Cookie', '')).get('climb')
        except CookieError:
            return False
        return bool(c) and hmac.compare_digest(c.value.encode(), TOKEN.encode())

    def raw(self, limit=MAX_BODY):
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            n = -1
        if not 0 <= n <= limit:
            raise ValueError('size')
        return self.rfile.read(n)

    def body(self):
        return self.raw().decode('utf-8')

    def sync(self):
        """手机上的 Anki 来同步。它用自己的用户名和口令，由同步服务去认。"""
        login, who = self.path.startswith('/sync/hostKey'), 'anki ' + self.client_address[0]
        if login and blocked(who):
            return self.send(403, {'error': 'later'})
        if CARDS.relay(self) == 403 and login:
            failed(who)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/health':
            return self.send(200, {'ok': True})
        if CARDS and SYNC.match(self.path):
            return self.sync()
        if path in STATIC:
            file, kind = STATIC[path]
            with open(file, 'rb') as f:
                data = f.read()
            return self.send(200, data.decode() if kind.startswith('text/') else data, kind, cache='max-age=%d' % (31536000 if 'v=' in self.path else 86400))
        if not self.authed():
            return self.html(200, LOGIN.replace('@@', '')) if path == '/' else self.send(401, {'error': 'login'})
        if path == '/':
            with open(os.path.join(WEB, 'index.html'), encoding='utf-8') as f:
                return self.html(200, re.sub(r'\?v=\w+', '?v=' + VER, f.read()))
        if path == '/plan.js':
            plan = {k: v for k, v in load_plan().items() if k not in COLS}
            plan['server'], plan['anki'] = True, bool(CARDS)
            if plan.get('news'):
                news = plan['news']
                plan['news'] = {k: news[k] for k in ('title', 'past', 'links') if k in news}
                plan['news']['kinds'] = list(news.get('kinds') or [])
            return self.send(200, 'window.PLAN=' + json.dumps(plan, ensure_ascii=False) + ';', 'text/javascript; charset=utf-8')
        if path == '/api/all':
            with LOCK:
                data = {c: STATE[c] for c in COLS}
            return self.send(200, dict(data, news=NEWS.state.get('v') or '' if NEWS else '', anki=CARDS.version() if CARDS else '', photo=photo()))
        if path == '/api/news' and NEWS:
            return self.send(200, NEWS.view())
        if path == '/api/anki' and CARDS:
            return self.send(200, CARDS.view())
        if path == '/api/anki/key' and CARDS:
            return self.send(200, {'user': os.environ.get('ANKI_USER') or 'fon', 'password': os.environ['ANKI_PASSWORD']})
        if path == '/api/photo' and photo():
            with open(PHOTO, 'rb') as f:
                data = f.read()
            return self.send(200, data, picture(data), cache='private, max-age=31536000')
        self.send(404, {'error': 'not found'})

    do_HEAD = do_GET

    def do_POST(self):
        path = urlsplit(self.path).path
        if CARDS and SYNC.match(self.path):
            return self.sync()
        if path == '/api/check' and NEWS and self.authed():
            self.body()
            return self.send(200, {'go': NEWS.ask()})
        if path != '/login':
            return self.send(404, {'error': 'not found'})
        ip = self.client_address[0]
        if blocked(ip):
            return self.html(429, LOGIN.replace('@@', '输错太多次了，十分钟后再试'))
        try:
            given = parse_qs(self.body()).get('password', [''])[0].strip()
        except ValueError:
            return self.send(400, {'error': 'bad'})
        if not hmac.compare_digest(given.encode(), PASSWORD.encode()):
            failed(ip)
            return self.html(401, LOGIN.replace('@@', '口令不对，再试一次'))
        with LOCK:
            FAILS.pop(ip, None)
        safe = '; Secure' if self.headers.get('X-Forwarded-Proto') == 'https' else ''
        self.send(303, b'', Location='./', Set_Cookie='climb=%s; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax%s' % (TOKEN, safe))

    def change(self, put):
        if not self.authed():
            return self.send(401, {'error': 'login'})
        m = DOC.match(urlsplit(self.path).path)
        if not m:
            return self.send(404, {'error': 'not found'})
        value = None
        try:
            if put:
                value = json.loads(self.body())
                if not isinstance(value, dict):
                    raise ValueError('object')
            save(m[1], m[2], value)
        except (ValueError, RecursionError):
            return self.send(400, {'error': 'bad'})
        self.send(200, {'ok': True})

    def bell(self):
        try:
            text = str(json.loads(self.body()).get('key') or '').strip()
        except (ValueError, AttributeError):
            return self.send(400, {'error': 'bad'})
        if not text:
            if os.path.exists(BELL_STORE):
                os.remove(BELL_STORE)
            return self.send(200, {'off': True})
        m = re.search(r'api\.day\.app/([A-Za-z0-9_-]{8,64})', text) or re.fullmatch(r'([A-Za-z0-9_-]{8,64})', text)
        if not m:
            return self.send(400, {'error': 'bad'})
        safe = 'https' if self.headers.get('X-Forwarded-Proto') == 'https' else 'http'
        write(BELL_STORE, json.dumps({'key': m[1], 'home': '%s://%s/#news' % (safe, self.headers.get('Host', ''))}))
        self.send(200, {'sent': ring('以后有新公告，手机就这样响。')})

    def photo(self, put):
        """自己换的背景照片，只留一张。"""
        if put:
            try:
                data = self.raw(MAX_PHOTO)
            except ValueError:
                return self.send(400, {'error': 'size'})
            if not picture(data):
                return self.send(400, {'error': 'bad'})
            with open(PHOTO + '.tmp', 'wb') as f:
                f.write(data)
            os.replace(PHOTO + '.tmp', PHOTO)
        elif os.path.exists(PHOTO):
            os.remove(PHOTO)
        self.send(200, {'photo': photo()})

    def do_PUT(self):
        path = urlsplit(self.path).path
        if path == '/api/bell' and self.authed():
            return self.bell()
        if path == '/api/photo' and self.authed():
            return self.photo(True)
        self.change(True)

    def do_DELETE(self):
        if urlsplit(self.path).path == '/api/photo' and self.authed():
            return self.photo(False)
        self.change(False)


if __name__ == '__main__':
    start()
    srv = ThreadingHTTPServer(('0.0.0.0', PORT), Handler)
    srv.daemon_threads = True
    print('凌绝顶已启动，端口 %d。口令在 %s' % (PORT, '环境变量 PASSWORD' if os.environ.get('PASSWORD', '').strip() else os.path.join(DATA, 'password.txt')), flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
