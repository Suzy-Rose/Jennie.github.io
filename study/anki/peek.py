#!/usr/bin/env python3
"""跑 Anki 官方自带的同步服务，再在容器内部回答一个问题：今天还剩多少张，哪天学了什么。

手机上的 Anki 把这里当同步服务器用。读进度时先复制一份再打开，绝不碰原件。
"""
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import ProxyHandler, build_opener

from anki.collection import Collection

USER, WORD = os.environ.get('ANKI_USER') or 'fon', os.environ.get('ANKI_PASSWORD') or ''
BASE = os.environ.get('SYNC_BASE') or '/anki'
COL = os.path.join(BASE, USER, 'collection.anki2')
SYNC, PEEK = int(os.environ.get('SYNC_PORT') or 27701), int(os.environ.get('PEEK_PORT') or 27702)
LOCK, CACHE = threading.Lock(), {}
# 收到 Ctrl-C 时由官方服务自己收尾，不要 Python 再报一串错
RUN = 'import signal;signal.signal(signal.SIGINT,signal.SIG_IGN);from anki.syncserver import run_sync_server;run_sync_server()'


def stamp():
    """库文件现在的样子。复制前后对一遍，变了就说明正好在同步，重来。"""
    return [(s.st_size, s.st_mtime_ns) for s in (os.stat(COL + x) for x in ('', '-wal') if os.path.exists(COL + x))]


def day(ts):
    """凌晨四点前算前一天，跟 Anki 的默认设置一样。"""
    return time.strftime('%Y-%m-%d', time.localtime(ts - 4 * 3600))


def walk(node, path=()):
    for c in node.children:
        here = path + (c.name,)
        yield c, '::'.join(here)
        yield from walk(c, here)


def read(path):
    col = Collection(path)
    try:
        home = 'case when c.odid then c.odid else c.did end'
        have = {d: (new or 0, seen or 0) for d, new, seen in col.db.all(
            'select %s, sum(c.type=0 and c.queue!=-1), sum(c.type!=0) from cards c group by 1' % home)}
        decks = []
        for n, name in walk(col.sched.deck_due_tree()):
            new, seen = have.get(n.deck_id, (0, 0))
            decks.append({'id': n.deck_id, 'n': name, 'leaf': 0 if n.children else 1, 'due': [n.new_count, n.learn_count, n.review_count],
                          'fresh': new, 'seen': seen})
        log = {}
        for ts, did, cid, ease, ms in col.db.execute(
                'select r.id/1000, %s, r.cid, r.ease, r.time from revlog r left join cards c on c.id=r.cid where r.id>? and r.ease>0' % home,
                int((time.time() - 200 * 86400) * 1000)):
            row = log.setdefault((day(ts), did or 0), [set(), 0, 0, 0])
            row[0].add(cid)
            row[1] += min(ms, 120000)
            row[2] += 1
            row[3] += ease == 1
        return {'decks': decks, 'log': [[d, k, len(v[0]), round(v[1] / 1000), v[2], v[3]] for (d, k), v in sorted(log.items())]}
    finally:
        col.close()


def progress():
    with LOCK:
        for _ in range(8):
            if not os.path.exists(COL):
                return {'decks': [], 'log': []}
            was = stamp()
            key = (was, int(time.time() // 600))
            if CACHE.get('key') == key:
                return CACHE['data']
            with tempfile.TemporaryDirectory() as tmp:
                copy = os.path.join(tmp, 'collection.anki2')
                try:
                    for x in ('', '-wal'):
                        if os.path.exists(COL + x):
                            shutil.copyfile(COL + x, copy + x)
                    if stamp() == was:
                        CACHE.update(key=key, data=read(copy))
                        return CACHE['data']
                except Exception as e:
                    print('这次没读成，再来：%r' % e, flush=True)
            time.sleep(1)
        raise OSError('一直在同步，稍后再读')


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        try:
            if self.path == '/health':
                build_opener(ProxyHandler({})).open('http://127.0.0.1:%d/health' % SYNC, timeout=3).close()
                code, data = 200, {'ok': True}
            else:
                code, data = (200, progress()) if self.path == '/progress' else (404, {})
        except Exception as e:
            code, data = 503, {'error': str(e)}
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == '__main__':
    if not WORD:
        sys.exit('没有设 ANKI_PASSWORD，同步服务不启动。运行 install.sh 会自动设好。')
    child = subprocess.Popen([sys.executable, '-c', RUN], env=dict(
        os.environ, SYNC_USER1='%s:%s' % (USER, WORD), SYNC_BASE=BASE, SYNC_HOST=os.environ.get('SYNC_HOST') or '0.0.0.0', SYNC_PORT=str(SYNC),
        MAX_SYNC_PAYLOAD_MEGS=os.environ.get('MAX_SYNC_PAYLOAD_MEGS') or '300', RUST_LOG=os.environ.get('RUST_LOG') or 'anki=warn'))
    srv = ThreadingHTTPServer((os.environ.get('SYNC_HOST') or '0.0.0.0', PEEK), Handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    print('Anki 同步服务已启动，用户名 %s' % USER, flush=True)
    for s in (signal.SIGTERM, signal.SIGINT):  # 关的时候先让同步服务把库收好
        signal.signal(s, lambda *a: child.send_signal(signal.SIGINT))
    sys.exit(child.wait())
