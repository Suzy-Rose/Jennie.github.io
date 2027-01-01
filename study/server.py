#!/usr/bin/env python3
"""凌绝顶 · 服务器版。只用 Python 自带的库。

环境变量：
  PORT      端口，默认 1533
  DATA_DIR  数据目录，默认 ./data
  PLAN      学习内容文件，默认 ./my/plan.json，没有也能用
  PASSWORD  口令；不填的话第一次启动自动生成，存在数据目录的 password.txt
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

from news import CTX, News

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, 'web')
DATA = os.path.abspath(os.environ.get('DATA_DIR') or os.path.join(HERE, 'data'))
PLAN = os.environ.get('PLAN') or os.path.join(HERE, 'my', 'plan.json')
PORT = int(os.environ.get('PORT') or 1533)
STORE = os.path.join(DATA, 'data.json')
NEWS_STORE, BELL_STORE = os.path.join(DATA, 'news.json'), os.path.join(DATA, 'bell.json')
BARK = os.environ.get('BARK_URL') or 'https://api.day.app/push'
COLS = ('days', 'items', 'goals')
DOC = re.compile(r'^/api/(days|items|goals)/([\w-]{1,60})$', re.ASCII)
TYPES = {'.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'}
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
MAX_BODY, MAX_DOCS, KEEP = 64 << 10, 5000, 14
LOCK = threading.Lock()
FAILS = {}  # 地址 -> [输错次数, 什么时候解除]
NEWS, VER = None, ''

LOGIN = """<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#1d070f">
<title>凌绝顶</title><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png"><link rel="icon" href="icon-192.png"><style>
@font-face{font-family:Song;src:url(font/song.woff2) format("woff2");font-display:swap}
*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;align-items:end;justify-items:center;padding:24px 26px max(56px,8vh);color:#f9ede7;color-scheme:dark;font:16px/1.6 "PingFang SC","Noto Sans SC",sans-serif;background:linear-gradient(#0e050833,#0e050800 30%,#0e0508d9 72%,#0e0508),url(img/dusk1.webp) 62% 0/cover #0e0508}
form{display:grid;gap:16px;width:100%;max-width:340px}h1{font:300 30px/1.5 Song,"Songti SC",serif;letter-spacing:.1em;margin:0 0 10px;text-shadow:0 0 24px #0e0508}
input,button{font:inherit;min-height:52px;width:100%;color:#fff}input{border:0;border-bottom:1px solid #f2a59399;border-radius:0;background:none;font-size:18px;padding:0 2px;-webkit-appearance:none}input:focus{outline:0;border-color:#f2a593}input::placeholder{color:#e6cbc4b3}
button{border:0;border-radius:27px;background:linear-gradient(#c32b49,#8c1630);box-shadow:inset 0 1px #ffc9bd59;letter-spacing:.1em}button:focus-visible{outline:1.5px solid #f2a593;outline-offset:3px}p{margin:0;min-height:1.6em;color:#ffb3a3}
</style></head><body><form method="post" action="login"><h1>会当凌绝顶<br>一览众山小</h1><input id="p" name="password" type="password" aria-label="口令" placeholder="口令" autocomplete="current-password" required><button>进去</button><p role="alert">@@</p></form></body></html>"""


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


def start():
    global PASSWORD, TOKEN, STATE, STATIC, NEWS, VER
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
    STATIC, mark = static(), hashlib.sha1()
    for f in sorted([os.path.join(WEB, 'index.html')] + [v[0] for v in STATIC.values()]):
        with open(f, 'rb') as h:
            mark.update(h.read())
    VER = mark.hexdigest()[:8]  # 页面一改，网址后面的版本号就跟着变，手机不会拿到旧文件
    conf = load_plan().get('news') or {}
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

    def body(self):
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            n = -1
        if not 0 <= n <= MAX_BODY:
            raise ValueError('size')
        return self.rfile.read(n).decode('utf-8')

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/health':
            return self.send(200, {'ok': True})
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
            plan['server'] = True
            if plan.get('news'):
                news = plan['news']
                plan['news'] = {k: news[k] for k in ('title', 'past', 'links') if k in news}
                plan['news']['kinds'] = list(news.get('kinds') or [])
            return self.send(200, 'window.PLAN=' + json.dumps(plan, ensure_ascii=False) + ';', 'text/javascript; charset=utf-8')
        if path == '/api/all':
            with LOCK:
                data = {c: STATE[c] for c in COLS}
            return self.send(200, dict(data, news=NEWS.state.get('v') or '' if NEWS else ''))
        if path == '/api/news' and NEWS:
            return self.send(200, NEWS.view())
        self.send(404, {'error': 'not found'})

    do_HEAD = do_GET

    def do_POST(self):
        path = urlsplit(self.path).path
        if path == '/api/check' and NEWS and self.authed():
            self.body()
            return self.send(200, {'go': NEWS.ask()})
        if path != '/login':
            return self.send(404, {'error': 'not found'})
        ip, now = self.client_address[0], time.time()
        with LOCK:
            n, until = FAILS.get(ip, (0, 0))
        if until > now:
            return self.html(429, LOGIN.replace('@@', '输错太多次了，十分钟后再试'))
        try:
            given = parse_qs(self.body()).get('password', [''])[0].strip()
        except ValueError:
            return self.send(400, {'error': 'bad'})
        if not hmac.compare_digest(given.encode(), PASSWORD.encode()):
            with LOCK:
                if len(FAILS) > 1000:
                    FAILS.clear()
                n = 1 if until else n + 1
                FAILS[ip] = (n, now + 600 if n >= 8 else 0)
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

    def do_PUT(self):
        if urlsplit(self.path).path == '/api/bell' and self.authed():
            return self.bell()
        self.change(True)

    def do_DELETE(self):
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
