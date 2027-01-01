"""资讯：隔一会儿去看几个公告栏，把新的、相关的挑出来。只用 Python 自带的库。

来源和关键词写在 my/plan.json 的 news 里，关键词都是正则：
  every    几分钟查一次，默认 20，夜里两小时一次
  sources  [{"n": "名字", "u": "列表页网址", "off": 1 表示官方}]，也可以带自己的 want 和 skip
           有的栏目每年换一个网址，年份那里写 {year}，今年的和去年的都会看
  want     标题里要有的词            skip   标题里有就不要的词
  cut      标题里要去掉的尾巴        hot    重点公告，会上首页
  kinds    {"分类": "关键词"}，按顺序取第一个对上的
  dates    {"报名": "关键词"}，从重点公告的正文里摘这些时间
"""
import hashlib
import json
import re
import ssl
import threading
import time
import zlib
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.error import HTTPError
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
EDGE = re.compile(r'^[\[(（]?20\d\d[-./]\d{1,2}[-./]\d{1,2}[\])）]?\s*|\s*[\[(（]?20\d\d[-./]\d{1,2}[-./]\d{1,2}[\])）]?$')
SPAN = re.compile(r'(?:(20\d\d)\s*年)?\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日'
                  r'(?:[^。；月日]{0,16}?(?:至|到|—|－|-|~|～)+\s*(?:20\d\d\s*年)?\s*(?:(\d{1,2})\s*月)?\s*(\d{1,2})\s*日)?')


class Page(HTMLParser):
    """把网页拆成一行一行的文字，记下每个链接在哪一行。"""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self.rows, self.a, self.mute = [], [''], None, 0

    def newline(self):
        if self.rows[-1].strip():
            self.rows.append('')

    def handle_starttag(self, tag, attrs):
        if tag in BLOCK:
            self.newline()
        if tag in ('script', 'style'):
            self.mute += 1
        elif tag == 'a':
            d = dict(attrs)
            self.a = {'href': d.get('href') or '', 'title': d.get('title') or '', 'text': '', 'row': len(self.rows) - 1}
            self.links.append(self.a)

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.mute = max(0, self.mute - 1)
        elif tag == 'a':
            self.a = None
        if tag in BLOCK:
            self.newline()

    def handle_data(self, data):
        if self.mute:
            return
        self.rows[-1] += data
        if self.a is not None:
            self.a['text'] += data


def squeeze(s):
    return re.sub(r'\s+', ' ', s or '').strip()


def day(y, m, d):
    try:
        return date(int(y), int(m), int(d))
    except ValueError:
        return None


def fetch(url, limit=3 << 20):
    req = Request(url, headers={'User-Agent': UA, 'Accept': 'text/html,*/*;q=0.5', 'Accept-Language': 'zh-CN,zh;q=0.9', 'Accept-Encoding': 'gzip'})
    for rest in (2, 1, 0):
        try:
            with urlopen(req, timeout=15, context=CTX) as r:
                raw = r.read(limit)
                if r.headers.get('Content-Encoding') == 'gzip':
                    raw = zlib.decompressobj(47).decompress(raw, limit * 3)
                return r.geturl(), r.headers.get_content_charset(), raw
        except HTTPError:  # 网站明确说了不行，不纠缠
            raise
        except OSError as e:
            why = getattr(e, 'reason', e)
            if isinstance(why, ssl.SSLCertVerificationError):
                if not rest or why.verify_code not in (20, 21) or not fill_chain(url):
                    raise
            elif not rest:
                raise
            else:  # 线路抖一下，等两秒再来
                time.sleep(2)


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


def get(url):
    url, enc, raw = fetch(url)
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


def find_day(s, today):
    """一小段文字里的日期。只写月日的，取最近的过去那一年。"""
    m = YMD.search(s)
    if m and day(*m.groups()):
        return day(*m.groups())
    m = MD.search(s)
    d = m and day(today.year, *m.groups())
    return d and (d if d <= today + timedelta(days=1) else day(d.year - 1, d.month, d.day))


def when(link, url, page, today):
    """公告日期：先看网址，再看同一行，最后看到下一条、上一条标题为止的那几行。"""
    for p in IN_URL:
        m = p.search(url)
        if m and day(*m.groups()):
            return day(*m.groups())
    m = EDGE.search(squeeze(link['text']))
    if m:
        return find_day(m[0], today)
    row, titles = link['row'], {a['row'] for a in page.links if len(squeeze(a['text'])) >= 9}
    found = find_day(page.rows[row].replace(link['text'], ' '), today)
    for step in (1, -1):
        k = row + step
        while not found and 0 <= k < len(page.rows) and abs(k - row) < 5 and k not in titles:
            found = find_day(page.rows[k], today)
            k += step
    return found


def same(a, b):
    """列表里的标题有时被截成「…」，前半截一样就算同一条。"""
    if a['id'] == b['id']:
        return True
    x, y = a['t'], b['t']
    return x.endswith('…') and y.startswith(x[:-1]) or y.endswith('…') and x.startswith(y[:-1])


def read_list(src, conf, today):
    """一个来源的列表页 -> 相关的条目。整页都不像列表，就当作没读到。"""
    url, page = get(src['u'])
    want, skip = re.compile(src.get('want') or conf.get('want') or '.'), re.compile(src.get('skip') or conf.get('skip') or '(?!)')
    out, seen, rows = [], set(), 0
    for a in page.links:
        text, full = re.sub(r'\s*(\.{2,}|…+)$', '…', squeeze(a['text'])), squeeze(a['title'])
        title = full if len(full) >= len(text.rstrip('…')) else text
        title = EDGE.sub('', re.sub(r'^[·•\-\s]+', '', title))
        if conf.get('cut'):
            title = re.sub(conf['cut'], '', title)
        href = urldefrag(urljoin(url, a['href'].strip()))[0]
        if not 9 <= len(title) <= 120 or urlsplit(href).scheme not in ('http', 'https') or href in seen:
            continue
        rows += 1
        if not want.search(title) or skip.search(title):
            continue
        seen.add(href)
        d = when(a, href, page, today)
        kind = next((k for k, p in (conf.get('kinds') or {}).items() if re.search(p, title)), '')
        out.append({'id': hashlib.sha1(re.sub(r'\W', '', title).encode()).hexdigest()[:12], 't': title, 'u': href, 's': src['n'],
                    'off': 1 if src.get('off') else 0, 'd': d.isoformat() if d else '', 'k': kind,
                    'hot': 1 if any(re.search(p, title) for p in conf.get('hot') or []) else 0})
    if rows < 3:  # 正常的列表页不会这么空，多半是验证页面或者改版了
        raise ValueError('页面打开了，但没认出公告列表')
    return out


def read_dates(item, conf):
    """从公告正文里摘出报名、笔试这些时间，原句一起留着，方便核对。"""
    page = get(item['u'])[1]
    base = date.fromisoformat(item['d']) if item['d'] else datetime.now(CN).date()
    lines = [squeeze(x) for row in page.rows for x in re.split(r'[。；;]', row)]
    out = []
    for name, pat in (conf.get('dates') or {}).items():
        for s in lines:
            k = re.search(pat, s)
            if not k:
                continue
            a = max(s.rfind(c, 0, k.start()) for c in '，,') + 1  # 先在关键词所在的半句里找，再看整句
            b = min([x for x in (s.find(c, k.end()) for c in '，,') if x > 0] or [len(s)])
            m = SPAN.search(s, a, b) or SPAN.search(s, k.start()) or SPAN.search(s)
            d = m and day(m[1] or base.year, m[2], m[3])
            if not d:
                continue
            if not m[1] and d < base - timedelta(days=60):
                d = day(d.year + 1, d.month, d.day)
            e = m[5] and (day(d.year, m[4] or d.month, m[5]) or d)
            if e and e < d:
                e = day(e.year + 1, e.month, e.day)
            late = re.match(r'\s*(\d{1,2}[:：]\d\d)?\s*(前|之前|截止)', s[m.end():])
            w = '%d 月 %d 日' % (d.month, d.day)
            if e:
                w += '到 %s%d 日' % ('%d 月 ' % e.month if e.month != d.month else '', e.day)
            elif late:
                w += '前'
            c = max(0, min(k.start(), m.start()) - 10)
            out.append({'n': name, 'w': w, 'd': d.isoformat(), 'e': (e or d).isoformat(),
                        'x': s if len(s) <= 90 else ('…' if c else '') + s[c:c + 88] + '…'})
            break
    return out


def read_site(group, conf, today):
    """同一个网站的几个列表页，一页一页慢慢看。连不上，或者连着两页都被拒，就等下一轮。"""
    found, state, down = [], [], 0
    for n, s in enumerate(group):
        row = {'n': s['n'], 'ok': 0}
        state.append(row)
        if down > 1:
            continue
        if n:
            time.sleep(1)
        for year in [today.year, today.year - 1] if '{year}' in s['u'] else [0]:
            try:
                found += read_list(dict(s, u=s['u'].replace('{year}', str(year))), conf, today)
                row['ok'], down = 1, 0
            except Exception as e:
                if year == today.year and (isinstance(e, ValueError) or getattr(e, 'code', 0) == 404):
                    continue  # 今年的栏目还没建，或者还是空的，不算打不开
                if not row['ok']:
                    down += 1 if isinstance(e, HTTPError) or not isinstance(e, OSError) else 2
                print('%s 没读到：%s' % (s['n'], e), flush=True)
                break
    return found, state


class News(threading.Thread):
    def __init__(self, conf, load, save, ring):
        super().__init__(daemon=True)
        self.conf, self.store, self.ring = conf, save, ring
        self.state = load() or {'at': '', 'v': '', 'items': [], 'src': []}
        self.go, self.busy, self.last, self.rung = threading.Event(), False, 0, {}

    def view(self):
        """给手机看的，最多 80 条。几家都发了同一件大事，只留最靠前的来源。"""
        names = [s['n'] for s in self.conf.get('sources') or []]
        rank = lambda i: (1 - i['off'], names.index(i['s']) if i['s'] in names else 99)
        near = lambda a, b: a['d'] and b['d'] and abs((date.fromisoformat(a['d']) - date.fromisoformat(b['d'])).days) <= 3
        big = [i for i in self.state['items'] if i['hot']]
        items = [i for i in self.state['items'] if not (i['hot'] and any(j['k'] == i['k'] and rank(j) < rank(i) and near(i, j) for j in big))]
        return {'at': self.state['at'], 'busy': self.state.get('busy', 0), 'src': self.state['src'], 'items': [{k: v for k, v in i.items() if k != 'try'} for i in items[:80]]}

    def ask(self):
        """手动查一次。刚查过的话就不再去打扰人家网站。"""
        if not self.busy and time.time() - self.last < 30:
            return False
        self.go.set()
        return True

    def run(self):
        while True:
            self.busy = True
            try:
                fine = self.check()
            except Exception as e:  # 一次出错不该让以后都不查
                print('资讯这次没查成：%r' % e, flush=True)
                fine = False
            self.busy, self.last = False, time.time()
            every = max(5, int(self.conf.get('every') or 20))
            hour = datetime.now(CN).hour
            self.go.wait(60 * (min(every, 5) if not fine else every if 7 <= hour < 23 else max(every, 120)))
            self.go.clear()

    def save(self, **new):
        self.state = dict(self.state, v=str(time.time()), **new)
        self.store(self.state)

    def check(self):
        now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        today = datetime.now(CN).date()
        first, fresh, sites, src = not self.state['items'], set(), {}, {}
        for s in self.conf.get('sources') or []:
            sites.setdefault(urlsplit(s['u']).hostname, []).append(s)
            src[s['n']] = {'n': s['n'], 'ok': 0, 'miss': 0}  # 同名的几个栏目算一个来源：ok 是有没有读到，miss 是有几页没读到
        self.save(busy=1)
        with ThreadPoolExecutor(4) as pool:
            for job in as_completed([pool.submit(read_site, g, self.conf, today) for g in sites.values()]):
                found, rows = job.result()
                for row in rows:
                    src[row['n']]['ok'] |= row['ok']
                    src[row['n']]['miss'] += 1 - row['ok']
                fresh |= self.merge(found, now, today)  # 哪家先查完，先给手机看
        self.save(at=now, src=list(src.values()), busy=0)
        self.tell(fresh, (today - timedelta(days=3 if first else 14)).isoformat(), first)
        items = self.state['items']
        todo = [i['id'] for i in items if i['hot'] and not i.get('f') and i.get('try', 0) < 8][:6]
        if todo:
            self.save(items=[self.detail(i) if i['id'] in todo else i for i in items])
        return any(s['ok'] for s in src.values())

    def merge(self, found, now, today):
        """把一个网站查到的并进来，返回新条目的编号。"""
        have, fresh = {i['id']: dict(i) for i in self.state['items']}, set()
        for i in found:
            old = have.get(i['id']) or next((h for h in have.values() if same(h, i)), None)
            if not old:
                have[i['id']] = dict(i, at=now)
                fresh.add(i['id'])
                continue
            if i['off'] >= old['off']:  # 同一条公告几个地方都有，留官方的
                old.update({k: i[k] for k in ('u', 's', 'off')})
            if not i['t'].endswith('…'):
                old.update(t=i['t'], k=i['k'], hot=i['hot'])
            old['d'] = old['d'] or i['d']
        items = [i for i in have.values() if not i['d'] or i['d'] >= (today - timedelta(days=400)).isoformat()]
        items.sort(key=lambda i: (i['d'] or i['at'][:10], i['off'], i['hot'], i['id']), reverse=True)
        self.save(items=items[:300])
        return fresh

    def detail(self, item):
        item = dict(item, **{'try': item.get('try', 0) + 1})
        try:
            item['f'] = read_dates(item, self.conf)
        except Exception as e:
            print('正文没读到：%s' % e, flush=True)
        return item

    def tell(self, fresh, near, first):
        """有新的重点公告就推送。同一类一天只响一次。"""
        for i in self.state['items']:
            if i['id'] in fresh and i['hot'] and (i['d'] or ('' if first else near)) >= near and time.time() - self.rung.get(i['k'], 0) > 86400:
                self.rung[i['k']] = time.time()
                self.ring('有新公告了，点开看看。')
