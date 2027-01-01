#!/usr/bin/env python3
"""凌绝顶 · 服务器版。只用 Python 自带的库。

环境变量：
  PORT      端口，默认 8090
  DATA_DIR  数据目录，默认 ./data
  PLAN      学习内容文件，默认 ./my/plan.json，没有也能用
  PASSWORD  口令；不填的话第一次启动自动生成，存在数据目录的 password.txt
"""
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

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, 'web')
DATA = os.path.abspath(os.environ.get('DATA_DIR') or os.path.join(HERE, 'data'))
PLAN = os.environ.get('PLAN') or os.path.join(HERE, 'my', 'plan.json')
PORT = int(os.environ.get('PORT') or 8090)
STORE = os.path.join(DATA, 'data.json')
COLS = ('days', 'items', 'goals')
DOC = re.compile(r'^/api/(days|items|goals)/([\w-]{1,60})$', re.ASCII)
STATIC = {'/manifest.webmanifest': 'application/manifest+json', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png'}
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; "
       "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
MAX_BODY, MAX_DOCS, KEEP = 64 << 10, 5000, 14
LOCK = threading.Lock()
FAILS = {}  # 地址 -> [输错次数, 什么时候解除]

LOGIN = """<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>凌绝顶</title><link rel="apple-touch-icon" href="icon-192.png"><link rel="icon" href="icon-192.png"><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;color:#fff;font:17px/1.6 "PingFang SC","Noto Sans SC",sans-serif;background:linear-gradient(#22689b,#4fa88c 60%,#eef7ee)}
form{display:grid;gap:14px;width:100%;max-width:320px;text-align:center}h1{font:900 34px/1.3 "Songti SC","Noto Serif SC",serif;margin:0}
input,button{font:inherit;min-height:50px;border-radius:25px;border:0;padding:0 20px;width:100%}input{background:#fff;color:#14302f;text-align:center}button{background:#c23a22;color:#fff;font-weight:700}p{margin:0;min-height:1.6em}
</style></head><body><form method="post" action="login"><h1>会当凌绝顶<br>一览众山小</h1><input id="p" name="password" type="password" aria-label="口令" placeholder="输入口令" autocomplete="current-password" autofocus required><button>上山</button><p role="alert">@@</p></form></body></html>"""


def write(path, text):
    """先写临时文件再改名，写到一半断电也不会弄坏旧数据。"""
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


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
    global PASSWORD, TOKEN, STATE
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
            with open(os.path.join(WEB, path[1:]), 'rb') as f:
                return self.send(200, f.read(), STATIC[path], cache='max-age=86400')
        if not self.authed():
            return self.html(200, LOGIN.replace('@@', '')) if path == '/' else self.send(401, {'error': 'login'})
        if path == '/':
            with open(os.path.join(WEB, 'index.html'), encoding='utf-8') as f:
                return self.html(200, f.read())
        if path == '/plan.js':
            plan = {k: v for k, v in load_plan().items() if k not in COLS}
            plan['server'] = True
            return self.send(200, 'window.PLAN=' + json.dumps(plan, ensure_ascii=False) + ';', 'text/javascript; charset=utf-8')
        if path == '/api/all':
            with LOCK:
                return self.send(200, {c: STATE[c] for c in COLS})
        self.send(404, {'error': 'not found'})

    do_HEAD = do_GET

    def do_POST(self):
        if urlsplit(self.path).path != '/login':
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

    def do_PUT(self):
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
