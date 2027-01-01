"""资讯：隔一会儿去看几个公告栏，把新的、相关的挑出来。只用 Python 自带的库。

来源和关键词写在 my/plan.json 的 news 里，关键词都是正则：
  every    几分钟查一次，默认 20，夜里两小时一次
  sources  [{"n": "名字", "u": "列表页网址", "off": 1 表示官方}]，也可以带自己的 want 和 skip
  want     标题里要有的词            skip   标题里有就不要的词
  hot      重点公告，会上首页        kinds  {"分类": "关键词"}，按顺序取第一个对上的
  dates    {"报名": "关键词"}，从重点公告的正文里摘这些时间
"""
import hashlib
import json
import re
import ssl
import threading
import time
import zlib
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.error import URLError
from urllib.parse import urldefrag, urljoin, urlsplit
from urllib.request import Request, urlopen

UA = 'Mozilla/5.0 (compatible; lingjueding/3)'
CN = timezone(timedelta(hours=8))
CTX = ssl.create_default_context()
CTX.options |= getattr(ssl, 'OP_LEGACY_SERVER_CONNECT', 4)  # 有些老网站握手方式旧，证书照样要验到根
CTX.verify_flags &= ~(getattr(ssl, 'VERIFY_X509_PARTIAL_CHAIN', 0) | getattr(ssl, 'VERIFY_X509_STRICT', 0))
BLOCK = {'p', 'div', 'li', 'tr', 'br', 'h1', 'h2', 'h3', 'h4', 'table', 'section', 'dd', 'dt'}
YMD = re.compile(r'(20\d\d)\s*[-./年]\s*(\d{1,2})\s*[-./月]\s*(\d{1,2})')
MD = re.compile(r'(?<![\d.])(\d{1,2})\s*[-/.月]\s*(\d{1,2})(?!\d)')
IN_URL = (re.compile(r'/t(20\d\d)(\d\d)(\d\d)_'), re.compile(r'/(20\d\d)/?-?(\d\d)/?-?(\d\d)/'))
SPAN = re.compile(r'(?:(20\d\d)\s*年)?\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日'
                  r'(?:[^。；月日]{0,16}?(?:至|到|—|－|-|~|～)+\s*(?:20\d\d\s*年)?\s*(?:(\d{1,2})\s*月)?\s*(\d{1,2})\s*日)?')


class Page(HTMLParser):
    """一遍读出两样东西：链接（连同旁边的文字），和正文。"""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self.text, self.a, self.mute = [], [], None, 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.mute += 1
        elif tag == 'a':
            d = dict(attrs)
            self.a = {'href': d.get('href') or '', 'title': d.get('title') or '', 'text': '', 'after': '', 'before': self.tail()}
            self.links.append(self.a)
        if tag in BLOCK:
            self.text.append('\n')

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.mute = max(0, self.mute - 1)
        elif tag == 'a':
            self.a = None
        if tag in BLOCK:
            self.text.append('\n')

    def handle_data(self, data):
        if self.mute:
            return
        self.text.append(data)
        if self.a is not None:
            self.a['text'] += data
        elif self.links and len(self.links[-1]['after']) < 80:
            self.links[-1]['after'] += data

    def tail(self):
        return self.links[-1]['after'][-40:] if self.links else ''.join(self.text)[-40:]


def squeeze(s):
    return re.sub(r'\s+', ' ', s or '').strip()


def day(y, m, d):
    try:
        return date(int(y), int(m), int(d))
    except ValueError:
        return None


def fetch(url):
    req = Request(url, headers={'User-Agent': UA, 'Accept': 'text/html,*/*;q=0.5', 'Accept-Language': 'zh-CN,zh;q=0.9', 'Accept-Encoding': 'gzip'})
    try:
        return urlopen(req, timeout=20, context=CTX)
    except URLError as e:
        if isinstance(e.reason, ssl.SSLCertVerificationError) and e.reason.verify_code in (20, 21) and fill_chain(url):
            return urlopen(req, timeout=20, context=CTX)
        raise


def fill_chain(url):
    """有些网站漏发中间证书，浏览器会自己补，这里也照着补一张。

    补来的只用来搭桥，最后还得连到系统信任的根证书才算数。"""
    try:
        u = urlsplit(url)
        der = ssl.PEM_cert_to_DER_cert(ssl.get_server_certificate((u.hostname, u.port or 443), timeout=15))
        for _ in range(3):
            m = re.search(rb'\x2b\x06\x01\x05\x05\x07\x30\x02\x86(?:\x81.|[\x01-\x7f])(http://[\x21-\x7e]+?\.(?:crt|cer|der))', der, re.S)
            if not m:
                break
            with urlopen(m[1].decode(), timeout=15) as r:
                der = r.read(1 << 16)
            if der.startswith(b'-----'):
                der = ssl.PEM_cert_to_DER_cert(der.decode())
            CTX.load_verify_locations(cadata=der)
        return True
    except (OSError, ValueError) as e:
        print('证书没补上：%s' % e, flush=True)
        return False


def get(url, limit=3 << 20):
    with fetch(url) as r:
        raw, url, enc = r.read(limit), r.geturl(), r.headers.get_content_charset()
        if r.headers.get('Content-Encoding') == 'gzip':
            raw = zlib.decompressobj(47).decompress(raw, limit * 3)
    if not enc:
        m = re.search(rb'charset=["\']?\s*([\w-]+)', raw[:4096])
        enc = m[1].decode() if m else 'utf-8'
    try:
        text = raw.decode('gb18030' if enc.lower() in ('gb2312', 'gbk') else enc, 'replace')
    except LookupError:
        text = raw.decode('utf-8', 'replace')
    page = Page()
    page.feed(text)
    return url, page


def when(link, url, today):
    """公告日期：先看网址，再看标题旁边的字。只写月日的，取最近的过去那一年。"""
    for p in IN_URL:
        m = p.search(url)
        if m and day(*m.groups()):
            return day(*m.groups())
    near = (link['text'], link['after'], link['before'])
    for s in near:
        m = YMD.search(s)
        if m and day(*m.groups()):
            return day(*m.groups())
    for s in near[1:]:
        m = MD.search(s)
        d = m and day(today.year, *m.groups())
        if d:
            return d if d <= today + timedelta(days=1) else day(d.year - 1, d.month, d.day)
    return None


def same(a, b):
    """列表里的标题有时被截成「…」，前半截一样就算同一条。"""
    if a['id'] == b['id']:
        return True
    x, y = a['t'], b['t']
    return x.endswith('…') and y.startswith(x[:-1]) or y.endswith('…') and x.startswith(y[:-1])


def read_list(src, conf, today):
    """一个来源的列表页 -> 相关的条目。一条都没认出来就当作没读到。"""
    url, page = get(src['u'])
    want, skip = re.compile(src.get('want') or conf.get('want') or '.'), re.compile(src.get('skip') or conf.get('skip') or '(?!)')
    out, seen = [], set()
    for a in page.links:
        text, full = re.sub(r'\s*(\.{2,}|…+)$', '…', squeeze(a['text'])), squeeze(a['title'])
        title = full if len(full) >= len(text.rstrip('…')) else text
        title = re.sub(r'^[·•\-\s]+|^\[?20\d\d-\d\d-\d\d\]?\s*|\s*\[?20\d\d-\d\d-\d\d\]?$', '', title)
        href = urldefrag(urljoin(url, a['href'].strip()))[0]
        if not 9 <= len(title) <= 120 or urlsplit(href).scheme not in ('http', 'https') or href in seen:
            continue
        if not want.search(title) or skip.search(title):
            continue
        seen.add(href)
        d = when(a, href, today)
        kind = next((k for k, p in (conf.get('kinds') or {}).items() if re.search(p, title)), '')
        out.append({'id': hashlib.sha1(re.sub(r'\W', '', title).encode()).hexdigest()[:12], 't': title, 'u': href, 's': src['n'],
                    'off': 1 if src.get('off') else 0, 'd': d.isoformat() if d else '', 'k': kind,
                    'hot': 1 if any(re.search(p, title) for p in conf.get('hot') or []) else 0})
    if not out:
        raise ValueError('页面打开了，但没认出公告列表')
    return out


def read_dates(item, conf):
    """从公告正文里摘出报名、笔试这些时间，原句一起留着，方便核对。"""
    page = get(item['u'])[1]
    base = date.fromisoformat(item['d']) if item['d'] else datetime.now(CN).date()
    lines = [squeeze(x) for x in re.split(r'[。；;\n]', ''.join(page.text))]
    out = []
    for name, pat in (conf.get('dates') or {}).items():
        for s in lines:
            k = re.search(pat, s)
            m = k and (SPAN.search(s, k.start()) or SPAN.search(s))
            if not m:
                continue
            y, a, b, c, e = m.groups()
            d = day(y or base.year, a, b)
            if d and not y and d < base - timedelta(days=60):
                d = day(d.year + 1, d.month, d.day)
            if not d:
                continue
            w = '%s 月 %s 日' % (d.month, d.day) + ('到 %s%s 日' % ('%s 月 ' % int(c) if c and int(c) != d.month else '', int(e)) if e else '')
            out.append({'n': name, 'w': w, 'd': d.isoformat(), 'x': s if len(s) <= 90 else s[max(0, k.start() - 10):][:88] + '…'})
            break
    return out


class News(threading.Thread):
    def __init__(self, conf, load, save, ring):
        super().__init__(daemon=True)
        self.conf, self.save, self.ring = conf, save, ring
        self.state = load() or {'at': '', 'items': [], 'src': []}
        self.go, self.busy, self.last = threading.Event(), False, 0

    def view(self):
        """给手机看的：最近一年，最多 80 条。"""
        return {'at': self.state['at'], 'src': self.state['src'], 'items': [{k: v for k, v in i.items() if k != 'try'} for i in self.state['items'][:80]]}

    def ask(self):
        """手动查一次。刚查过的话就不再去打扰人家网站。"""
        if not self.busy and time.time() - self.last < 30:
            return False
        self.go.set()
        return True

    def run(self):
        while True:
            try:
                fine = self.check()
            except Exception as e:  # 一次出错不该让以后都不查
                print('资讯这次没查成：%r' % e, flush=True)
                fine = False
            every = max(5, int(self.conf.get('every') or 20))
            hour = datetime.now(CN).hour
            self.go.wait(60 * (min(every, 5) if not fine else every if 7 <= hour < 23 else max(every, 120)))
            self.go.clear()

    def check(self):
        self.busy = True
        try:
            return self._check()
        finally:
            self.busy, self.last = False, time.time()

    def _check(self):
        now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        today = datetime.now(CN).date()
        have = {i['id']: dict(i) for i in self.state['items']}
        first, fresh, src = not have, [], []
        for s in self.conf.get('sources') or []:
            row = {'n': s['n'], 'ok': 1}
            try:
                for i in read_list(s, self.conf, today):
                    old = have.get(i['id']) or next((h for h in have.values() if same(h, i)), None)
                    if not old:
                        have[i['id']] = dict(i, at=now)
                        fresh.append(i['id'])
                    else:  # 同一条公告几个地方都有，留官方的
                        if i['off'] >= old['off']:
                            old.update({k: i[k] for k in ('u', 's', 'off')})
                        if not i['t'].endswith('…'):
                            old.update(t=i['t'], k=i['k'], hot=i['hot'])
                        old['d'] = old['d'] or i['d']
            except Exception as e:
                row['ok'] = 0
                print('%s 没读到：%s' % (s['n'], e), flush=True)
            twin = next((r for r in src if r['n'] == s['n']), None)  # 同名的几个栏目算一个来源
            if twin:
                twin['ok'] = twin['ok'] and row['ok']
            else:
                src.append(row)
        items = [i for i in have.values() if not i['d'] or i['d'] >= (today - timedelta(days=400)).isoformat()]
        items.sort(key=lambda i: (i['d'] or i['at'][:10], i['off'], i['hot'], i['id']), reverse=True)
        items = items[:300]
        for i in [i for i in items if i['hot'] and not i.get('f') and i.get('try', 0) < 3][:4]:
            i['try'] = i.get('try', 0) + 1
            try:
                i['f'] = read_dates(i, self.conf)
            except Exception as e:
                print('正文没读到：%s' % e, flush=True)
        self.state = {'at': now, 'items': items, 'src': src}
        self.save(self.state)
        near = (today - timedelta(days=3 if first else 14)).isoformat()
        if any(i['id'] in fresh and i['hot'] and (i['d'] or ('' if first else near)) >= near for i in items):
            self.ring('有新公告了，点开看看。')
        return any(r['ok'] for r in src)
