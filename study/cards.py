"""Anki：把手机的同步请求转给旁边的官方同步服务；同步完问一次进度，整理成手机上要看的几个数。

my/plan.json 里的 anki 说明哪个牌组是什么，都是正则，不写就只当普通牌组：
  poem   诗词牌组，里面一个小牌组算一首
  skip   诗词牌组里不算一首的小牌组，比如总复习
  study  算「学习」的牌组，当天做满十分钟就算学过
"""
import http.client
import json
import re
import threading
import time
from datetime import date, datetime, timedelta, timezone

PATH = re.compile(r'^/m?sync/[A-Za-z0-9]{1,40}(\?|$)')
HOP = {'host', 'connection', 'keep-alive', 'transfer-encoding', 'content-length', 'upgrade', 'te', 'trailer', 'cookie', 'expect', 'proxy-authorization', 'proxy-connection'}
MAX = 400 << 20


def chunks(h):
    """手机发来的内容。Anki 用分块的方式传，这里一块一块读，不整个放进内存。"""
    if 'chunked' in h.headers.get('Transfer-Encoding', '').lower():
        total = 0
        while True:
            size = int(h.rfile.readline(1024).split(b';')[0].strip() or b'x', 16)
            total += size
            if size < 0 or total > MAX:
                raise ValueError('size')
            left = size
            while left:
                data = h.rfile.read(min(left, 65536))
                if not data:
                    raise ValueError('cut')
                left -= len(data)
                yield data
            h.rfile.readline(1024)
            if not size:
                return
    left = int(h.headers.get('Content-Length') or 0)
    if not 0 <= left <= MAX:
        raise ValueError('size')
    while left:
        data = h.rfile.read(min(left, 65536))
        if not data:
            raise ValueError('cut')
        left -= len(data)
        yield data


def split(name):
    """「第03周::13 某某《某诗》」-> 排序用的键、序号、干净的名字。"""
    last = name.split('::')[-1].strip()
    m = re.match(r'第?\s*(\d{1,3})\s*[首课]?[\s.、．:：·_-]*(?=\D)(.+)', last)
    key = [[int(x) if x.isdigit() else x for x in re.split(r'(\d+)', part)] for part in name.split('::')]
    return key, int(m[1]) if m else 0, (m[2] if m else last).strip()


def digest(raw, conf, today):
    """把每个牌组的细数并成：今天还剩什么、下一首诗、每天学了多少、哪里错得多。"""
    is_ = lambda k, s: bool(conf.get(k)) and bool(re.search(conf[k], s))
    decks, by = raw.get('decks') or [], {d['id']: d for d in raw.get('decks') or []}
    top = lambda d: d['n'].split('::')[0]
    kind = lambda d: 'poem' if is_('poem', top(d)) else 'study' if is_('study', top(d)) else ''
    days, used, weak, first = {}, {}, {}, {}
    month, fort = (today - timedelta(days=30)).isoformat(), (today - timedelta(days=14)).isoformat()
    for d, did, cards, sec, n, bad in raw.get('log') or []:
        it, row = by.get(did), days.setdefault(d, {'n': 0, 'sec': 0, 's': 0, 'p': []})
        row['n'] += cards
        row['sec'] += sec
        if not it:
            continue
        if kind(it) == 'study':
            row['s'] += sec
        if kind(it) == 'poem' and it['leaf'] and not is_('skip', it['n'].split('::')[-1]):
            row['p'].append((it['n'], first.setdefault(did, d) == d))  # 第一次碰这首，就是当天新学的
        if d >= month:
            u = used.setdefault(top(it), [0, 0])
            u[0] += sec
            u[1] += cards
        if d >= fort:
            w = weak.setdefault(did, [0, 0])
            w[0] += bad
            w[1] += n
    one = lambda name: dict(zip('it', split(name)[1:]))
    songs = sorted((d for d in decks if kind(d) == 'poem' and d['leaf'] and d['n'] != top(d) and not is_('skip', d['n'].split('::')[-1])), key=lambda d: [[str(type(x)), x] for p in split(d['n'])[0] for x in p])
    poem = None
    if songs:
        left = lambda some, n: [dict(one(d['n']), left=d['fresh']) for d in some][:n]
        poem = {'done': sum(1 for d in songs if d['seen']), 'all': len(songs),
                'todo': left((d for d in songs if not d['seen'] and d['fresh']), 12), 'half': left((d for d in songs if d['seen'] and d['fresh']), 3)}
    out = []
    for d in decks:
        if '::' in d['n']:
            continue
        k, (new, learn, rev) = kind(d), d['due']
        u = used.get(d['n']) or [0, 0]
        sec = min(60, max(4, u[0] / u[1])) if u[1] >= 5 else 12
        if k == 'poem' and poem:  # 一天只学一首，新卡不按牌组的上限算
            new = 0
        bad = sorted(((b / n, by[i]) for i, (b, n) in weak.items() if i in by and top(by[i]) == d['n'] and '::' in by[i]['n'] and n >= 10 and b / n >= .3), key=lambda x: -x[0])
        if new + learn + rev or u[1]:
            out.append({'n': d['n'], 'k': k, 'new': new, 'rev': learn + rev, 'sec': round(sec, 1),
                        'weak': [split(bad[0][1]['n'])[2], round(bad[0][0] * 100)] if bad and k != 'poem' else None})
    for row in days.values():
        row['m'], row['s'] = round(row.pop('sec') / 60), round(row['s'] / 60)
        row['p'] = [dict(one(n), new=int(new)) for n, new in row['p']]
    return {'decks': out, 'poem': poem, 'days': days}


class Cards(threading.Thread):
    def __init__(self, host, conf, load, save, port=27701, peek=27702):
        super().__init__(daemon=True)
        self.host, self.conf, self.store, self.port, self.peek = host, conf or {}, save, port, peek
        self.state = load() or {'at': '', 'v': '', 'raw': None}
        self.go, self.up = threading.Event(), False

    def view(self):
        today = datetime.fromtimestamp(time.time() - 4 * 3600).date()
        out = {'at': self.state['at'], 'day': self.state.get('day', ''), 'up': int(self.up)}
        return dict(out, **digest(self.state['raw'], self.conf, today)) if self.state['raw'] else out

    def version(self):
        return '%s.%d' % (self.state['v'], self.up)

    def synced(self):
        self.state = dict(self.state, at=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))
        self.go.set()

    def ask(self):
        c = http.client.HTTPConnection(self.host, self.peek, timeout=30)
        try:
            c.request('GET', '/progress')
            r = c.getresponse()
            data = json.loads(r.read())
            if r.status != 200:
                raise OSError(data.get('error'))
            return data
        finally:
            c.close()

    def run(self):
        while True:
            try:
                raw = self.ask()
                self.up = True
                if raw['decks'] and (raw != self.state['raw'] or self.state['at'] != self.state.get('kept')):
                    day = datetime.fromtimestamp(time.time() - 4 * 3600).date().isoformat()
                    self.state = dict(self.state, raw=raw, day=day, v=str(time.time()), kept=self.state['at'])
                    self.store(self.state)
            except Exception as e:
                if self.up:
                    print('Anki 进度没读到：%s' % e, flush=True)
                self.up = False
            if self.go.wait(600 if self.up else 60):  # 同步一次会来好几个请求，等它们都过去再读
                self.go.clear()
                time.sleep(1)

    def relay(self, h):
        """原样转发一次同步请求。返回状态码，连不上就是 502。"""
        c = http.client.HTTPConnection(self.host, self.port, timeout=120)
        sent = False
        try:
            try:
                c.putrequest(h.command, h.path, skip_accept_encoding=True)
                for k, v in h.headers.items():
                    if k.lower() not in HOP:
                        c.putheader(k, v)
                if h.command == 'POST':
                    c.putheader('Transfer-Encoding', 'chunked')
                c.endheaders()
                if h.command == 'POST':
                    for data in chunks(h):
                        c.send(b'%x\r\n%s\r\n' % (len(data), data))
                    c.send(b'0\r\n\r\n')
                r = c.getresponse()
            except ValueError:
                h.send(400, {'error': 'bad'})
                return 400
            sent = True
            size = r.getheader('Content-Length')
            h.send_response(r.status)
            for k, v in r.getheaders():
                if k.lower() not in HOP and k.lower() not in ('date', 'server'):
                    h.send_header(k, v)
            h.send_header('Content-Length', size) if size else h.send_header('Transfer-Encoding', 'chunked')
            h.end_headers()
            while True:
                data = r.read(65536)
                if not data:
                    break
                h.wfile.write(data if size else b'%x\r\n%s\r\n' % (len(data), data))
            if not size:
                h.wfile.write(b'0\r\n\r\n')
            if r.status == 200 and re.match(r'/sync/(meta|finish|upload)$', h.path):
                self.synced()
            return r.status
        except OSError as e:
            print('同步请求没转过去：%s' % e, flush=True)
            h.close_connection = True
            if not sent:
                h.send(502, {'error': 'anki'})
            return 502
        finally:
            c.close()
