#!/usr/bin/env python3
"""小厨房点菜 · 服务器版。只用 Python 自带的库（3.6 以上），直接运行：python3 server.py

可以用环境变量调整：
  PORT              端口，默认 8080
  HOST              监听地址，默认 0.0.0.0；前面有 nginx 时可以设成 127.0.0.1
  DATA_DIR          数据目录，默认是本文件旁边的 data
  KITCHEN_PASSWORD  口令；不设的话第一次启动会自动生成，存在数据目录的 password.txt
"""
import gzip
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import sys
import threading
import time
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, HTTPServer
from socketserver import ThreadingMixIn
from urllib.parse import parse_qs, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(os.path.dirname(HERE), 'docs')
DATA = os.path.abspath(os.environ.get('DATA_DIR') or os.path.join(HERE, 'data'))
PHOTOS = os.path.join(DATA, 'photos')
BACKUPS = os.path.join(DATA, 'backup')
STATE = os.path.join(DATA, 'kitchen.json')
PORT = int(os.environ.get('PORT') or 8080)
HOST = os.environ.get('HOST') or '0.0.0.0'

TYPES = {'.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
         '.png': 'image/png', '.webmanifest': 'application/manifest+json'}
ID = re.compile(r'^[\w-]{1,40}$', re.ASCII)
LISTS = ('dishes', 'orders', 'fridge', 'shots', 'rates')  # 按 id 合并的列表；shots 是自己做的菜的照片清单，rates 是评分
VALUES = {'name': str, 'slogan': str, 'avoid': str, 'chef': str, 'ava': str, 'cats': list, 'gone': list}  # 整个替换的值
BAD_KEYS = ('__proto__', 'constructor', 'prototype')
MAX_JSON, MAX_PHOTO, KEEP_BACKUPS = 4 << 20, 4 << 20, 14
DAY, KEEP_PHOTO_DAYS = 86400, 30


class Bad(Exception):
    pass


def write_file(path, data):
    """先写临时文件再改名，写到一半断电也不会弄坏旧数据。"""
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def private(name, make):
    """读取数据目录里的小文件；没有就生成一个，只有当前用户能读。"""
    path = os.path.join(DATA, name)
    if not os.path.exists(path):
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w') as f:
            f.write(make() + '\n')
    with open(path, encoding='utf-8') as f:
        return f.read().strip()


def check_id(i):
    if not isinstance(i, str) or not ID.fullmatch(i) or i in BAD_KEYS:
        raise Bad('id')


def apply_patch(state, patch):
    """把手机发来的改动合并进去，规则和 docs/app.js 里的 applyPatch 一致。返回新状态，不改旧的。"""
    if not isinstance(patch, dict):
        raise Bad('patch')
    new = dict(state)
    for key, val in patch.items():
        if key in VALUES:
            if not isinstance(val, VALUES[key]) or (key == 'cats' and not val):
                raise Bad(key)
            new[key] = val
        elif key in LISTS:
            if not isinstance(val, dict):
                raise Bad(key)
            items = {x['id']: x for x in new.get(key, [])}
            for i, change in val.items():
                check_id(i)
                if change is None:
                    items.pop(i, None)
                elif not isinstance(change, dict) or change.get('id', i) != i:
                    raise Bad(key)
                elif i in items:
                    items[i] = dict(items[i], **change)
                elif 'id' in change:  # 不带 id 的是局部修改，对方已经删掉就不用管了
                    items[i] = change
            if len(items) > 20000:
                raise Bad('too many')
            new[key] = list(items.values())
        elif key == 'bought':
            if not isinstance(val, dict):
                raise Bad(key)
            m = dict(new.get(key, {}))
            for k, v in val.items():
                if k in BAD_KEYS or len(k) > 60 or not (v is None or isinstance(v, str)):
                    raise Bad(key)
                if v is None:
                    m.pop(k, None)
                else:
                    m[k] = v
            new[key] = m
        else:
            raise Bad('unknown ' + str(key)[:20])
    return new


def used_photos(state):
    """菜单里还在用的照片：头像、菜的封面、自己做的菜。"""
    s = state or {}
    ids = [s.get('ava')] + [d.get('cover') for d in s.get('dishes', [])] + [x.get('id') for x in s.get('shots', [])]
    return {i for i in ids if isinstance(i, str) and i}


class Store:
    """菜单存在这里；照片不存，只帮两台手机转手。

    files  正在等对方来取的照片：{id: {at 什么时候放进来的, held 哪些手机已经有了, ask 哪些手机在等}}
    want   有手机缺、但这里已经没有的照片：{id: [哪些手机在等]}。有这张照片的手机看到后会再传一次
    """
    def __init__(self):
        self.cond = threading.Condition()
        self.doc = {'rev': 0, 'state': None, 'files': {}, 'want': {}}
        if os.path.exists(STATE):
            with open(STATE, encoding='utf-8') as f:
                self.doc = json.load(f)  # 文件坏了就直接报错停下，绝不拿空数据覆盖
        with self.cond:
            if 'files' not in self.doc:
                self._adopt()
            elif self.doc['files']:
                self._commit()  # 顺便清掉放太久的
            for name in os.listdir(PHOTOS):  # 写到一半断电留下的
                path = os.path.join(PHOTOS, name)
                if name not in self.doc['files'] and time.time() - os.path.getmtime(path) > DAY:
                    remove(path)

    def _adopt(self):
        """旧版把照片一直放在服务器上。现在先当成“等手机来取”，两台手机都拿到了再删。"""
        old = self.doc.pop('photos', {})
        files = {i: {'at': int(time.time()), 'held': [], 'ask': []} for i in old if os.path.exists(os.path.join(PHOTOS, i))}
        state = self.doc['state']
        if state:  # 旧版的封面是按菜的 id 存的，头像固定叫 _ava
            state = dict(state, ava='_ava' if '_ava' in old else '',
                         dishes=[dict(d, cover=d.get('cover') or (d['id'] if d['id'] in old else '')) for d in state['dishes']])
        self._commit(state=state, files=files, want={})

    def _tidy(self, doc):
        """照片只是路过：两台手机都有了就删；一直没人来取的，最多放一个月；菜单里用不到的，只放一天。"""
        now, used, keep = time.time(), used_photos(doc['state']), {}
        for i, f in doc['files'].items():
            age, waiting = now - f['at'], [d for d in f['ask'] if d not in f['held']]
            done = len(f['held']) >= 2 and not waiting
            if not done and (i in used or age < DAY) and (age < KEEP_PHOTO_DAYS * DAY or not f['held']):
                keep[i] = f
        drop = [i for i in doc['files'] if i not in keep]
        doc['files'], doc['want'] = keep, {i: w for i, w in doc['want'].items() if i in used and i not in keep}
        return drop

    def _commit(self, **changes):  # 调用时必须已经拿着锁
        doc = dict(self.doc, **changes)
        doc['rev'] = max(self.doc['rev'] + 1, int(time.time() * 1000))
        drop = self._tidy(doc)
        daily = os.path.join(BACKUPS, time.strftime('kitchen-%Y%m%d.json'))
        if os.path.exists(STATE) and not os.path.exists(daily):
            shutil.copyfile(STATE, daily)
            for old in sorted(f for f in os.listdir(BACKUPS) if re.match(r'^kitchen-\d{8}\.json$', f))[:-KEEP_BACKUPS]:
                os.remove(os.path.join(BACKUPS, old))
        write_file(STATE, json.dumps(doc, separators=(',', ':')).encode())
        self.doc = doc
        for i in drop:
            remove(os.path.join(PHOTOS, i))
        self.cond.notify_all()
        return doc['rev']

    def patch(self, patch):
        with self.cond:
            if self.doc['state'] is None:
                raise Bad('empty')
            return self._commit(state=apply_patch(self.doc['state'], patch))

    def init(self, patch):
        """第一台手机打开时，把默认菜单放进来。已经有数据就什么都不做。"""
        with self.cond:
            if self.doc['state'] is None:
                state = apply_patch({}, patch)
                if not state.get('cats') or 'dishes' not in state:
                    raise Bad('init')
                self._commit(state=state)
            return self.doc['rev']

    def wait(self, rev, seconds):
        """有新内容就马上返回，没有就最多等这么久。"""
        with self.cond:
            self.cond.wait_for(lambda: self.doc['rev'] != rev, seconds)
            d = self.doc
        return {'rev': d['rev'], 'state': d['state'], 'app': VERSION, 'want': d['want'], 'files': {i: f['held'] for i, f in d['files'].items()},
                'photos': {}}  # photos 是给还没刷新的旧网页看的

    def put_photo(self, i, data, dev):
        """一台手机把照片放过来，等对方取。"""
        with self.cond:
            f = self.doc['files'].get(i)
            if f:  # 两台手机同时应了：照片一样，不用再存
                f = dict(f, held=f['held'] + [dev] * (dev not in f['held']))
            else:
                write_file(os.path.join(PHOTOS, i), data)
                f = {'at': int(time.time()), 'held': [dev], 'ask': self.doc['want'].get(i, [])}
            return self._commit(files=dict(self.doc['files'], **{i: f}))

    def get_photo(self, i):
        try:
            with open(os.path.join(PHOTOS, i), 'rb') as f:
                return f.read()
        except FileNotFoundError:
            with self.cond:  # 清单里有、文件却没了：改正清单，缺照片的手机才会去问对方要
                if i in self.doc['files'] and not os.path.exists(os.path.join(PHOTOS, i)):
                    self._commit(files={k: v for k, v in self.doc['files'].items() if k != i})
            return None

    def tell(self, dev, held, need):
        """手机来报告：哪些照片已经收到了，哪些还缺。"""
        with self.cond:
            files, want = dict(self.doc['files']), dict(self.doc['want'])
            for i in held:
                if i in files and dev not in files[i]['held']:
                    files[i] = dict(files[i], held=files[i]['held'] + [dev])
            for i in need:
                if i not in files and dev not in want.get(i, []):
                    want[i] = want.get(i, []) + [dev]
            if files == self.doc['files'] and want == self.doc['want']:
                return self.doc['rev']
            return self._commit(files=files, want=want)


def remove(path):
    try:
        os.remove(path)
    except FileNotFoundError:
        pass


def web_version():
    """网页文件的指纹。升级以后它会变，开着的手机看到就自己刷新。"""
    d = hashlib.sha256()
    for name in sorted(os.listdir(WEB)):
        if os.path.splitext(name)[1] in TYPES:
            with open(os.path.join(WEB, name), 'rb') as f:
                d.update(name.encode() + f.read())
    return d.hexdigest()[:12]


def image_type(b):
    if b[:3] == b'\xff\xd8\xff':
        return 'image/jpeg'
    if b[:8] == b'\x89PNG\r\n\x1a\n':
        return 'image/png'
    if b[:4] == b'RIFF' and b[8:12] == b'WEBP':
        return 'image/webp'
    return None


class Guard:
    """输错口令的次数限制：同一个地址 10 分钟内最多错 10 次。"""
    def __init__(self):
        self.lock, self.fails = threading.Lock(), {}

    def blocked(self, ip):
        with self.lock:
            now = time.time()
            self.fails = {k: r for k, r in ((k, [t for t in v if now - t < 600]) for k, v in self.fails.items()) if r}
            return len(self.fails.get(ip, [])) >= 10

    def fail(self, ip):
        with self.lock:
            self.fails.setdefault(ip, []).append(time.time())


class Handler(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version = 'kitchen', '', 'HTTP/1.1'
    timeout = 60  # 连着不说话的连接，一分钟后断开

    def log_message(self, *a):
        pass

    def ip(self):
        a = self.client_address[0]
        return self.headers.get('X-Real-IP', a) if a in ('127.0.0.1', '::1') else a

    def send(self, code, body=b'', ctype='application/json; charset=utf-8', headers=()):
        if not isinstance(body, bytes):
            body = json.dumps(body, separators=(',', ':')).encode()
        self.send_response(code)
        if len(body) > 1000 and not ctype.startswith('image/') and 'gzip' in self.headers.get('Accept-Encoding', ''):
            body = gzip.compress(body, 5)
            self.send_header('Content-Encoding', 'gzip')
        if code != 204:
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(body)))
        names = {k for k, _ in headers}
        for k, v in list(headers) + [
                ('X-Content-Type-Options', 'nosniff'),
                ('Referrer-Policy', 'no-referrer'),
                ('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")]:
            self.send_header(k, v)
        if 'Cache-Control' not in names:
            self.send_header('Cache-Control', 'no-cache' if ctype.startswith('text/') else 'no-store')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def body(self, limit):
        try:
            n = int(self.headers.get('Content-Length', ''))
        except ValueError:
            n = -1
        if n < 0 or n > limit:
            self.close_connection = True
            raise Bad('size')
        data = self.rfile.read(n)
        if len(data) != n:
            raise Bad('short')
        return data

    def json(self, limit=MAX_JSON):
        try:
            return json.loads(self.body(limit).decode())
        except (ValueError, RecursionError):
            raise Bad('json')

    def authed(self):
        try:
            c = SimpleCookie(self.headers.get('Cookie', '')).get('kitchen')
        except Exception:
            return False
        return bool(c) and hmac.compare_digest(c.value.encode(), TOKEN.encode())

    def handle_all(self):
        url = urlsplit(self.path)
        try:
            if url.path.startswith('/api/'):
                self.api(url.path[5:], parse_qs(url.query))
            elif self.command in ('GET', 'HEAD'):
                self.static(url.path)
            else:
                self.close_connection = True
                self.send(405)
        except Bad as e:
            self.close_connection = True
            self.send(400, {'error': str(e)})
        except OSError as e:
            self.close_connection = True
            if e.errno == 28:
                print('磁盘满了，数据没有写进去', file=sys.stderr, flush=True)
                self.send(507, {'error': 'disk'})
            elif not isinstance(e, (ConnectionError, TimeoutError)):
                print('出错：%r' % e, file=sys.stderr, flush=True)
                self.send(500, {'error': 'server'})

    do_GET = do_HEAD = do_POST = do_PUT = do_DELETE = handle_all

    def static(self, path):
        name = path.lstrip('/') or 'index.html'
        ctype = TYPES.get(os.path.splitext(name)[1])
        if not ctype or name not in os.listdir(WEB):  # 只给 docs 里直接列出的文件
            return self.send(404, b'404', 'text/plain')
        with open(os.path.join(WEB, name), 'rb') as f:
            data = f.read()
        if name == 'index.html':
            data = data.replace(b'<head>', b'<head>\n<meta name="kitchen-server" content="%s">' % VERSION.encode(), 1)
        self.send(200, data, ctype, [('Cache-Control', 'no-cache')])

    def api(self, path, query):
        m = self.command
        # 自定义请求头：别的网站没法替你的手机发出带它的请求
        if m not in ('GET', 'HEAD') and self.headers.get('X-Kitchen') != '1':
            raise Bad('header')
        if path == 'login' and m == 'POST':
            ip = self.ip()
            given = self.json(2000)
            if GUARD.blocked(ip):
                return self.send(429, {'error': 'slow down'})
            word = given.get('password') if isinstance(given, dict) else None
            if not isinstance(word, str) or not hmac.compare_digest(word.strip().encode('utf-8', 'replace'), PASSWORD.encode()):
                GUARD.fail(ip)
                return self.send(403, {'error': 'password'})
            secure = '; Secure' if self.headers.get('X-Forwarded-Proto') == 'https' else ''
            return self.send(200, {'ok': 1}, headers=[('Set-Cookie', 'kitchen=%s; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax%s' % (TOKEN, secure))])
        if not self.authed():
            self.close_connection = True
            return self.send(401, {'error': 'login'})
        if path == 'logout' and m == 'POST':
            self.body(2000)
            return self.send(200, {'ok': 1}, headers=[('Set-Cookie', 'kitchen=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax')])
        if path == 'state' and m == 'GET':
            rev = query.get('rev', [''])[0]
            if not rev.isdigit():
                return self.send(200, STORE.wait(None, 0))
            doc = STORE.wait(int(rev), 25)
            return self.send(204) if doc['rev'] == int(rev) else self.send(200, doc)
        if path in ('patch', 'init') and m == 'POST':
            return self.send(200, {'rev': getattr(STORE, path)(self.json())})
        if path.startswith('photo/'):
            i = path[6:]
            check_id(i)
            if m == 'GET':
                data = STORE.get_photo(i)
                if data is None:
                    return self.send(404)
                return self.send(200, data, image_type(data) or 'application/octet-stream')
            if m == 'PUT':
                dev = self.headers.get('X-Device')
                check_id(dev)
                data = self.body(MAX_PHOTO)
                if not image_type(data):
                    raise Bad('image')
                return self.send(200, {'rev': STORE.put_photo(i, data, dev)})
        if path == 'photos' and m == 'POST':
            dev, told = self.headers.get('X-Device'), self.json()
            check_id(dev)
            lists = [told.get(k, []) for k in ('held', 'need')] if isinstance(told, dict) else [None]
            for ids in lists:
                if not isinstance(ids, list):
                    raise Bad('photos')
                for i in ids:
                    check_id(i)
            return self.send(200, {'rev': STORE.tell(dev, *lists)})
        self.close_connection = True
        self.send(404, {'error': 'path'})


class Server(ThreadingMixIn, HTTPServer):
    daemon_threads, request_queue_size = True, 64

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):
            super().handle_error(request, client_address)


if __name__ == '__main__':
    if not os.path.isfile(os.path.join(WEB, 'index.html')):
        sys.exit('找不到网页文件，docs 文件夹要和 server 文件夹放在一起：' + WEB)
    os.umask(0o077)
    for d in (DATA, PHOTOS, BACKUPS):
        os.makedirs(d, exist_ok=True)
    PASSWORD = (os.environ.get('KITCHEN_PASSWORD') or private('password.txt', lambda: ''.join(secrets.choice('abcdefghjkmnpqrstuvwxyz23456789') for _ in range(10)))).strip()
    if not PASSWORD:
        sys.exit('口令是空的，请在 %s 里写一个' % os.path.join(DATA, 'password.txt'))
    # 换口令后，以前登录过的手机都要重新输入
    TOKEN = hmac.new(private('secret.txt', lambda: secrets.token_hex(32)).encode(), PASSWORD.encode(), hashlib.sha256).hexdigest()
    VERSION, STORE, GUARD = web_version(), Store(), Guard()
    srv = Server((HOST, PORT), Handler)
    print('小厨房已启动，端口 %d，数据在 %s' % (PORT, DATA), flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print('已停止')
