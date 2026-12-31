'use strict';
{
/* ---------- 小工具 ---------- */
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clamp = (n, a, b) => Math.min(b, Math.max(a, Number(n) || 0));
const day = (off = 0) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayDiff = s => Math.round((new Date(s + 'T12:00') - new Date(day() + 'T12:00')) / 864e5);
const dayName = s => ({ '-1': '昨天', 0: '今天', 1: '明天', 2: '后天' }[dayDiff(s)] || `${+s.slice(5, 7)}月${+s.slice(8, 10)}日`);
const MEALS = ['早餐', '午餐', '晚餐', '夜宵'];
const STATES = ['待接单', '制作中', '开饭啦', '已评价'];
const inFrame = window.top !== window.self; // 预览页里没有自己的网址，不能发链接
const APP = $('meta[name=kitchen-server]')?.content, ONLINE = !!APP; // 由 server.py 打开时，菜单存服务器、两台手机同步；APP 是网页版本
const canLink = !inFrame && /^https?:$/.test(location.protocol);

/* ---------- 存在这台手机上的东西 ---------- */
let db = null, DEV = '';
const openDb = () => new Promise(ok => {
  try {
    const r = indexedDB.open('kitchen', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('photo'); };
    r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null);
  } catch { ok(null); }
});
const tx = (store, mode, fn) => new Promise((ok, no) => {
  if (!db) return no(new Error('no db'));
  const t = db.transaction(store, mode), r = fn(t.objectStore(store));
  t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error);
});
const blank = () => ({ sold: 0, rs: 0, rn: 0, log: [], cover: '' }); // cover：用自己做的哪张照片当封面
const LIB = new Map([...MENU, ...IDEAS].map(d => [d.id, d])), libNo = new Map([...LIB.keys()].map((id, i) => [id, i])); // 自带的菜，不在菜单里的都能在“学菜”里找到
const fresh = () => ({
  v: 1, name: '老婆大人的小厨房', slogan: '想吃什么随便点，今天也是你的专属大厨', avoid: '', chef: '村驴',
  cats: structuredClone(CATS), dishes: START.map(id => ({ ...structuredClone(LIB.get(id)), ...blank(), lv: LIB.get(id).lv || 1 })),
  gone: MENU.map(d => d.id).filter(id => !START.includes(id)), cart: {}, orders: [], fridge: [], shots: [], rates: [], ava: '', bought: {},
});
let S = fresh(), warned = false;
const save = () => { if (ONLINE) flushSoon(); return keepLocal(); };
const keepLocal = () => tx('kv', 'readwrite', s => s.put(structuredClone(ONLINE ? { S, base } : S), ONLINE ? 'server' : 'state')).catch(() => {
  if (ONLINE) return; // 反正服务器上有
  if (!warned) { warned = true; toast('这个浏览器不让保存数据，关掉页面就会丢'); }
});
const kv = (k, v) => tx('kv', v === undefined ? 'readonly' : 'readwrite', s => v === undefined ? s.get(k) : s.put(v, k)).catch(() => undefined);

/* 照片都存在手机里，服务器只帮忙转手。一张照片存进去就不再变，换照片就是换一个 id，所以两台手机比一比 id 就知道缺哪张。
   看到哪张才读哪张，攒几年也不会越来越慢 */
const store = new Map(); // 这台手机有的照片：id → { up, blob }。up：已经交给服务器转过；blob：没能写进手机，只留在内存里的才有
const photos = Object.create(null); // 已经读出来的：id → 能直接显示的地址
const keepPhoto = async (id, blob, up) => { // 存好了返回 true
  if (db) try { const b = await blob.arrayBuffer(); await tx('photo', 'readwrite', s => s.put({ t: blob.type, b }, id)); } catch { return false; }
  store.set(id, db ? { up } : { up, blob }); if (up) keepUp(); return true;
};
const keepUp = () => kv('up', [...store].filter(([, p]) => p.up).map(([id]) => id));
const newPhoto = async data => { const id = uid(), b = toBlob(data); if (!await keepPhoto(id, b, false)) return ''; photos[id] = URL.createObjectURL(b); return id; }; // 返回照片 id，没存上返回空
const readPhoto = async id => { // 没有的话返回 undefined
  const p = store.get(id); if (!p || p.blob) return p?.blob;
  const v = await tx('photo', 'readonly', s => s.get(id)); return typeof v === 'string' ? toBlob(v) : v && new Blob([v.b], { type: v.t }); // 旧版存的是文字
};
const showPhoto = async id => { if (photos[id]) return photos[id]; const b = await readPhoto(id).catch(() => null); return photos[id] ||= b ? URL.createObjectURL(b) : ''; };
const imgOf = (id, alt = '', cls = '') => `<img ${photos[id] ? `src="${h(photos[id])}"` : `data-p="${h(id)}"`} alt="${alt}"${cls && ` class="${cls}"`}>`;
new MutationObserver(() => { for (const i of document.querySelectorAll('img[data-p]')) { const id = i.dataset.p; i.removeAttribute('data-p'); showPhoto(id).then(u => { if (u) i.src = u; }); } }).observe(document.body, { childList: true, subtree: true });
const dropPhoto = id => { if (!store.delete(id)) return; if (photos[id]) URL.revokeObjectURL(photos[id]); delete photos[id]; tx('photo', 'readwrite', s => s.delete(id)).catch(() => {}); };
const used = () => new Set([S.ava, ...S.dishes.map(d => d.cover), ...S.shots.map(s => s.id)].filter(Boolean));
const dropUnused = ids => { const u = used(); for (const id of ids) if (id && !u.has(id)) dropPhoto(id); };
const loadPhotos = async () => { // 只看有哪些，先不读内容
  const keys = await tx('photo', 'readonly', s => s.getAllKeys()), up = new Set(await kv('up') || []);
  for (const k of keys) store.set(k, { up: up.has(k) });
  if (ONLINE || await kv('adopted')) return;
  for (const d of S.dishes) if (!d.cover && store.has(d.id)) d.cover = d.id; // 旧版的封面按菜的 id 存，头像叫 _ava
  if (!S.ava && store.has('_ava')) S.ava = '_ava'; kv('adopted', 1); save();
};
const sweep = async () => { // 对方删掉的照片，这边过 30 天再真的删，免得出了差错找不回来
  if (ONLINE && !base) return;
  const u = used(), old = await kv('idle') || {}, idle = {}, now = Date.now();
  for (const id of [...store.keys()]) if (!u.has(id)) { if (now - (old[id] || now) > 30 * 864e5) dropPhoto(id); else idle[id] = old[id] || now; }
  kv('idle', idle);
};
const toBlob = d => { const [h1, b] = d.split(','); return new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: h1.slice(5).split(';')[0] }); };
const readLines = async function* (f) { // 照片多的备份很大，一次读进来手机受不了
  const dec = new TextDecoder(); let rest = '';
  for (let i = 0; i < f.size; i += 4e6) { const ls = (rest + dec.decode(await f.slice(i, i + 4e6).arrayBuffer(), { stream: true })).split('\n'); rest = ls.pop(); yield* ls; }
  yield rest;
};
const dataUrl = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
const okPhoto = p => typeof p === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p);

/* ---------- 外来数据（分享链接、备份文件）一律先清洗 ---------- */
const str = (v, n = 60) => String(v ?? '').slice(0, n);
const okId = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v);
const okDate = v => /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(new Date(v + 'T12:00'));
const arr = v => Array.isArray(v) ? v : [];
const cleanDish = d => d && okId(d.id) && d.name ? {
  id: d.id, cat: str(d.cat, 40), name: str(d.name), love: clamp(d.love, 0, 99999), star: clamp(d.star, 0, 5),
  desc: str(d.desc, 200), vids: (Array.isArray(d.vids) ? d.vids : d.link ? [{ u: d.link }] : []).filter(v => /^https?:\/\//i.test(v?.u)).slice(0, 10).map(v => ({ u: str(v.u, 600), t: str(v.t, 80), by: str(v.by, 20) })), tag: str(d.tag, 10),
  ing: arr(d.ing).slice(0, 60).map(i => [str(i?.[0]), str(i?.[1]), i?.[2] === 0 || i?.[2] === 1 ? i[2] : sideOf(str(i?.[0]))]).filter(i => i[0]), steps: arr(d.steps).slice(0, 60).map(s => str(s, 600)).filter(Boolean),
  sold: clamp(d.sold, 0, 1e6), rs: clamp(d.rs, 0, 1e7), rn: clamp(d.rn, 0, 1e6),
  lv: d.lv === undefined ? (SKILLED.includes(d.id) ? 2 : d.sold > 0 ? 1 : 0) : clamp(d.lv, 0, 2) | 0, // 0 没做过，1 做过，2 拿手
  cover: okId(d.cover) ? d.cover : '',
  log: arr(d.log).slice(-20).filter(l => l && okDate(l.d)).map(l => ({ d: l.d, s: clamp(l.s, -1, 1) | 0, t: str(l.t, 200) })),
} : null;
const cleanCat = c => c && okId(c.id) && c.name ? { id: c.id, name: str(c.name, 12), must: !!c.must } : null;
const cleanOrder = o => o && okId(o.id) && okDate(o.date) ? {
  id: o.id, date: o.date, meal: clamp(o.meal, 0, 3) | 0, note: str(o.note, 300), status: clamp(o.status, -1, 3) | 0, ts: Number(o.ts) || Date.now(), w: str(o.w, 10), // w：谁评价的
  items: arr(o.items).slice(0, 80).filter(i => i && okId(i.id)).map(i => ({ id: i.id, name: str(i.name), n: clamp(i.n, 1, 99) | 0, love: clamp(i.love, 0, 99999), rate: clamp(i.rate, 0, 5) })),
} : null;
const cleanState = r => {
  const b = fresh(), cats = arr(r?.cats).map(cleanCat).filter(Boolean);
  if (!r || !cats.length || !Array.isArray(r.dishes)) return null;
  const cart = {}; for (const [k, n] of Object.entries(r.cart || {})) if (okId(k) && n > 0) cart[k] = clamp(n, 1, 99) | 0;
  return {
    ...b, name: str(r.name, 20) || b.name, slogan: str(r.slogan, 60), avoid: str(r.avoid, 200), chef: r.chef === undefined ? b.chef : str(r.chef, 20), ava: okId(r.ava) ? r.ava : '', cats, cart,
    dishes: r.dishes.map(cleanDish).filter(Boolean).map(d => cats.some(c => c.id === d.cat) ? d : { ...d, cat: cats[0].id }),
    gone: arr(r.gone).filter(okId), orders: arr(r.orders).map(cleanOrder).filter(Boolean),
    fridge: arr(r.fridge).filter(f => f && okId(f.id) && f.name).map(f => ({ id: f.id, name: str(f.name), qty: str(f.qty), exp: okDate(f.exp) ? f.exp : '' })),
    rates: arr(r.rates).filter(x => x && okId(x.id) && okId(x.dish) && okDate(x.d) && x.r >= 1).map(x => ({ id: x.id, dish: x.dish, d: x.d, r: clamp(x.r, 1, 5) | 0, w: str(x.w, 10), t: str(x.t, 100) })),
    shots: arr(r.shots).filter(s => s && okId(s.id) && okId(s.dish) && okDate(s.d)).map(s => ({ id: s.id, dish: s.dish, d: s.d })),
    bought: Object.fromEntries(Object.entries(r.bought || {}).filter(([, v]) => okDate(v)).map(([k, v]) => [str(k), v])),
  };
};

// 自带菜单后来新增的菜，补进以前存下的菜单里；自己删掉的不会再冒出来
const upgrade = s => { for (const d of MENU) if (!s.dishes.some(x => x.id === d.id) && !s.gone.includes(d.id)) s.dishes.push({ ...structuredClone(d), ...blank(), cat: s.cats.some(c => c.id === d.cat) ? d.cat : s.cats[0].id }); return s; };

/* ---------- 和服务器同步（只有服务器版用到） ---------- */
// base 是服务器上确认过的样子；S 和 base 的差别就是还没传上去的改动。断网时照常用，连上后再补传。
let base = null, rev = null, flushT, flushing = null, sent = 0, down = false; // flushing：正在提交的请求；sent：最近一次提交后的版本号
const LISTS = ['dishes', 'orders', 'fridge', 'shots', 'rates'], VALUES = ['name', 'slogan', 'avoid', 'chef', 'ava', 'cats', 'gone'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const diff = (a, b) => { // 从 a 变成 b 要改什么
  const p = {};
  for (const k of VALUES) if (!same(a[k], b[k])) p[k] = b[k];
  for (const k of LISTS) {
    const old = new Map((a[k] || []).map(x => [x.id, x])), c = {};
    for (const x of b[k]) {
      const o = old.get(x.id); old.delete(x.id);
      if (!o) c[x.id] = x; else { const f = Object.keys(x).filter(n => !same(x[n], o[n])); if (f.length) c[x.id] = Object.fromEntries(f.map(n => [n, x[n]])); }
    }
    for (const id of old.keys()) c[id] = null;
    if (Object.keys(c).length) p[k] = c;
  }
  const m = {}; for (const n of new Set([...Object.keys(a.bought || {}), ...Object.keys(b.bought)])) if (a.bought?.[n] !== b.bought[n]) m[n] = b.bought[n] ?? null;
  if (Object.keys(m).length) p.bought = m;
  return p;
};
const applyPatch = (state, p) => { // 规则和 server.py 里的 apply_patch 一致
  const n = { ...state };
  for (const k of VALUES) if (k in p) n[k] = p[k];
  for (const k of LISTS) if (p[k]) {
    const m = new Map((n[k] || []).map(x => [x.id, x]));
    for (const [id, c] of Object.entries(p[k])) if (!c) m.delete(id); else if (m.has(id)) m.set(id, { ...m.get(id), ...c }); else if (c.id) m.set(id, c);
    n[k] = [...m.values()];
  }
  if (p.bought) { n.bought = { ...n.bought }; for (const [k, v] of Object.entries(p.bought)) if (v) n.bought[k] = v; else delete n.bought[k]; }
  return n;
};
const api = async (path, opt = {}) => {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 40000);
  try {
    const r = await fetch('api/' + path, { cache: 'no-store', credentials: 'same-origin', ...opt, headers: { 'X-Kitchen': '1', 'X-Device': DEV }, signal: ctl.signal });
    if (r.status === 401) { needLogin(); throw Object.assign(new Error('login'), { status: 401 }); }
    if (!r.ok) throw Object.assign(new Error('http'), { status: r.status });
    return r.status === 204 ? null : path.startsWith('photo/') && !opt.method ? await r.blob() : await r.json();
  } finally { clearTimeout(t); }
};
const post = (path, o) => api(path, { method: 'POST', body: JSON.stringify(o) });
const setDown = v => { if (down !== v) { down = v; $('#net').hidden = !v; } };
const flushSoon = () => { clearTimeout(flushT); flushT = setTimeout(flush, 120); };
const flush = async () => {
  if (flushing || !base || rev === null) return;
  const p = structuredClone(diff(base, S)); if (!Object.keys(p).length) return;
  flushing = post('patch', p); let again = true;
  try { sent = (await flushing).rev; base = applyPatch(base, p); setDown(false); keepLocal(); }
  catch (e) {
    if (e.status === 400) { S = { ...structuredClone(base), cart: S.cart }; render(); toast('刚才的修改服务器没收下，已经还原'); }
    else { again = false; if (e.status !== 401) { setDown(true); clearTimeout(flushT); flushT = setTimeout(flush, 4000); } }
  }
  flushing = null; if (again) flush();
};
const receive = async doc => {
  while (flushing) await flushing.catch(() => {}); // 等自己的改动交上去再看，不然分不清先后
  if (doc.rev < sent) { sent = 0; return; } // 这份是提交之前的，会把刚改的东西盖掉：不要，马上再问一次
  relay = { files: doc.files || {}, want: doc.want || {} };
  if (!doc.state) { // 服务器还是空的：放入默认菜单，或者这台手机上存着的那份
    await post('init', diff({}, S)); return;
  }
  const clean = cleanState(doc.state); if (!clean) throw new Error('state');
  const before = S.orders, first = !base, mine = base ? diff(base, S) : {}, cart = S.cart;
  const { cart: _, ...b } = clean; base = structuredClone(b); rev = doc.rev;
  const dishesBefore = new Set(S.dishes.map(d => d.id)), shotsBefore = new Set(S.shots.map(s => s.id)), ratesBefore = new Set(S.rates.map(x => x.id));
  S = upgrade({ ...applyPatch(structuredClone(b), structuredClone(mine)), cart });
  keepLocal(); refresh();
  const shared = first ? null : S.dishes.find(d => d.vids.length && !dishesBefore.has(d.id)); if (shared) toast(`TA 分享了一道菜：${shared.name}`);
  if (!first) for (const s of S.shots) if (!shotsBefore.has(s.id)) news.add(s.id);
  const rated = first ? null : S.rates.find(x => !ratesBefore.has(x.id) && dish(x.dish) && !S.orders.some(o => x.id.startsWith(o.id + '-'))); // 跟着订单来的评价，下面另有提示
  if (rated) toast(`${rated.w || 'TA'}给${dish(rated.dish).name}打了 ${rated.r} 颗星`);
  if (!first) for (const o of S.orders) {
    const p = before.find(x => x.id === o.id);
    if (!p && o.status === 0) toast(`收到新订单：${dayName(o.date)}${MEALS[o.meal]}`);
    else if (p && p.status !== o.status) toast({ '-1': '有一单取消了', 1: '大厨开始做了', 2: '开饭啦，快来吃', 3: '收到评价啦' }[o.status] || '订单更新了');
  }
  flush(); newer = doc.app; renew();
};
/* 照片在两台手机之间转手。服务器告诉我们 files（谁已经有哪张）和 want（谁还缺哪张）；每一步都能重复做，断在哪里都不要紧，下次接着来 */
let relay = { files: {}, want: {} }, passing = false, more = false;
const news = new Set(); // 对方刚传的照片，收到以后提示一声
const passPhotos = async () => {
  if (!ONLINE || !base) return; if (passing) { more = true; return; } passing = true;
  try {
    do {
      more = false; const { files, want } = relay, u = [...used()], todo = u.filter(id => !store.has(id) && files[id]);
      for (const id of u) { // 新拍的，和对方缺的，送过去
        const p = store.get(id); if (!p || p.bad || files[id] || p.up && !want[id]) continue;
        const b = await readPhoto(id); if (!b) { p.bad = true; continue; }
        try { await api('photo/' + id, { method: 'PUT', body: b }); } catch (e) { if (e.status !== 400 && e.status !== 413) throw e; p.bad = true; continue; } // 服务器不认这张，别挡着后面的
        files[id] = [DEV]; delete want[id]; if (!p.up) { p.up = true; keepUp(); }
      }
      await Promise.all([1, 2, 3].map(async () => { // 我缺的，拿回来，一次拿 3 张
        for (let id; (id = todo.shift());) {
          let b; try { b = await api('photo/' + id); } catch (e) { if (e.status === 404) { delete files[id]; continue; } throw e; }
          if (!await keepPhoto(id, b, true)) store.set(id, { up: true, blob: b }); // 手机满了，先凑合看
          refresh(); const s = news.delete(id) && S.shots.find(x => x.id === id); if (s && dish(s.dish)) toast(`TA 传了新照片：${dish(s.dish).name}`);
        }
      }));
      const held = u.filter(id => files[id] && !files[id].includes(DEV) && store.has(id) && !store.get(id).blob), need = u.filter(id => !store.has(id) && !files[id] && !want[id]?.includes(DEV));
      if (held.length || need.length) { await post('photos', { held, need }); for (const id of held) files[id].push(DEV); for (const id of need) (want[id] ||= []).push(DEV); }
    } while (more);
  } catch { /* 网络断了，下一轮再来 */ }
  passing = false;
};
let newer = APP;
const renew = () => { // 服务器升级了：手上没在忙的时候，自动换成新版网页
  if (!newer || newer === APP || $('#sheet').open || $('#ask').open || timers.length || document.activeElement?.matches?.('input,textarea')) return;
  try { if (sessionStorage.getItem('app') === newer) return; sessionStorage.setItem('app', newer); } catch { return; }
  location.reload();
};
let late = false;
const refresh = () => { // 对方改了东西：更新页面，但不打断正在输入的内容
  redraw(); if (document.activeElement?.matches?.('#share-in,#hunt-in')) { late = true; return; } // 打字打到一半换掉输入框，拼音会断
  if (query !== null && $('#q')) { const l = $('#list'), y = l.scrollTop; l.innerHTML = listHtml(); l.scrollTop = y; paintCart(); }
  else { const v = ['share-in', 'hunt-in'].map(i => [i, $('#' + i)?.value]); render(); for (const [i, x] of v) if ($('#' + i) && x) $('#' + i).value = x; }
};
document.addEventListener('focusout', () => setTimeout(() => { if (late) { late = false; refresh(); } }));
let looping = false;
const listen = async () => { // 一直问服务器“有新的吗”，有就马上回来，没有最多等 25 秒
  if (looping) return; looping = true;
  for (;;) {
    try { const doc = await api('state' + (rev === null || down ? '' : '?rev=' + rev)); if (doc) await receive(doc); setDown(false); passPhotos(); }
    catch (e) { if (e.status === 401) break; setDown(true); await new Promise(ok => { const t = setTimeout(ok, 4000); wake = () => { clearTimeout(t); ok(); }; }); }
  }
  looping = false;
};
let wake = () => {};
const needLogin = () => {
  if ($('#login').open) return;
  closeSheet(); $('#login').innerHTML = `<form><div class="ava">${AVATAR}</div><h2>小厨房</h2><p class="sub">输入口令就能点菜，这台手机只用输一次。</p><label class="f">口令<input id="word" type="password" autocomplete="current-password" required></label><button class="pill full">进入厨房</button><p class="bad" role="alert"></p></form>`;
  $('#login').showModal();
};

/* ---------- 界面状态 ---------- */
let tab = 'kitchen', sub = 'menu', query = null, curCat = '', lockSpy = 0, ideaTag = '全部', ideaMore = 0, orderTag = 0, listTop = 0, only = 0;
let picked = null, tidied = false; // picked：正在删菜，选中了哪些；null 是平时的样子。tidied：说过“都留着”，不再提醒清理
try { tidied = !!localStorage.getItem('tidied'); } catch { /* 记不住就再提醒一次 */ }
const LV = ['还没做过', '做过', '拿手'];
const byLv = ds => [...ds].sort((a, b) => b.lv - a.lv || (libNo.get(a.id) ?? 999) - (libNo.get(b.id) ?? 999) || (a.id < b.id ? -1 : 1)); // 拿手的在前；后面的顺序固定，删了再撤销也还在原来的位置
const inView = d => only === 0 || (only === 1 ? d.lv > 0 : d.lv === 0);
const badge = d => d.lv ? `<em class="lv l${d.lv}">${LV[d.lv]}</em>` : d.vids?.length ? '<em class="lv l0">想学</em>' : '';
const dish = id => S.dishes.find(d => d.id === id);
const idle = d => LIB.has(d.id) && !START.includes(d.id) && !d.lv && !d.sold && !d.vids.length && !d.cover && !d.log.length && ![...S.shots, ...S.rates].some(x => x.dish === d.id) && !S.orders.some(o => o.items.some(i => i.id === d.id)); // 自带的，而且从来没碰过
const scoreOf = d => { // 打过分的平均分；rs、rn 是旧版本攒下的总分和次数。没人打过返回空
  const rs = S.rates.filter(x => x.dish === d.id), n = rs.length + (d.rn || 0); return n ? { n, v: (rs.reduce((a, x) => a + x.r, 0) + (d.rs || 0)) / n } : null;
};
const starOf = d => scoreOf(d)?.v ?? d.star; // 没人打过分，先显示推荐星级
const scoreTag = d => { const s = scoreOf(d); return s ? `<b class="num">${s.v.toFixed(1)}</b>` : ''; };
const coverOf = d => store.has(d.cover) ? d.cover : '';
const picOf = (d, lazy) => coverOf(d) ? imgOf(d.cover) : dishArt(d, lazy);
const shotsOf = id => S.shots.filter(s => s.dish === id && store.has(s.id)).sort((a, b) => a.d + a.id < b.d + b.id ? 1 : -1); // 新的在前
const avaHtml = () => store.has(S.ava) ? imgOf(S.ava) : AVATAR;
const anyDish = i => dish(i.id) || { id: i.id, name: i.name };
const cartItems = () => Object.entries(S.cart).map(([id, n]) => ({ d: dish(id), n })).filter(x => x.d && x.n > 0);
const words = s => s.split(/[\s,，、;；]+/).filter(Boolean);
const avoidHit = d => words(S.avoid).filter(w => d.name.includes(w) || (d.ing || []).some(i => i[0].includes(w)));
const loveSum = its => its.reduce((a, i) => a + i.love * i.n, 0);
const pageTop = (t, p, art) => `<header class="ph"><div><h1>${t}</h1><p class="sub">${p}</p></div>${art}</header>`, card = html => html && `<div class="card">${html}</div>`;
const lovePill = n => `<span class="love">${ICON.heart}${h(n)}</span>`;
const emptyBox = (t, p, btn = '') => `<div class="empty"><i></i><b>${t}</b><p>${p}</p>${btn}</div>`;

let toastT;
const toast = (msg, stay) => { // stay：等下一条提示来了再换掉，传照片这种慢事情用
  const t = $('#toast'), host = $('#ask').open ? $('#ask') : $('#sheet').open ? $('#sheet') : document.body;
  host.append(t); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(hush, stay ? 45000 : 2200);
};
const hush = () => $('#toast').classList.remove('on');
let live = null, shown = '', redrawing = false; // live：开着的弹层是哪道菜的（dish）、怎么重画（draw）。正在填的表单没有，免得冲掉刚写的字
const sheet = (title, body, foot = '', tools = '') => { // tools：标题旁边的小按钮
  const s = $('#sheet'), html = `<div class="head"><h2>${title}</h2>${tools}<button class="round" data-a="close" aria-label="关闭">${ICON.x}</button></div><div class="body">${body}</div>${foot ? `<div class="foot">${foot}</div>` : ''}`;
  if (redrawing && html === shown) return;
  live = null; shown = html; document.body.append($('#toast')); s.innerHTML = html;
  if (!s.open) { s.showModal(); s.focus(); }
  s.querySelector('.body').scrollTop = 0;
};
const redraw = () => { // 内容真的变了才重画，照片不会闪，也停在原来的位置
  if (!live || !$('#sheet').open) return;
  const y = $('#sheet .body').scrollTop, x = $('.shots')?.scrollLeft;
  redrawing = true; live.draw(); redrawing = false; if (!$('#sheet').open) return;
  $('#sheet .body').scrollTop = y; if (x && $('.shots')) $('.shots').scrollLeft = x;
  if ($('#toast').classList.contains('on') && !$('#ask').open) $('#sheet').append($('#toast'));
};
const closeSheet = () => { document.body.append($('#toast')); if ($('#sheet').open) $('#sheet').close(); };
let askYes = null;
const ask = (title, text, yes, fn) => {
  askYes = fn; hush(); document.body.append($('#toast'));
  $('#ask').innerHTML = `<h2>${title}</h2><p>${text}</p><div class="two"><button class="pill" data-a="no">取消</button><button class="pill full" data-a="yes">${yes}</button></div>`;
  if (!$('#ask').open) $('#ask').showModal();
};

/* ---------- 各个页面 ---------- */
const stepper = id => { const n = S.cart[id] || 0, nm = h(dish(id)?.name); return `${n ? `<button data-a="dec" data-id="${h(id)}" aria-label="减少${nm}"><span>${ICON.minus}</span></button><b>${n}</b>` : ''}<button class="add" data-a="inc" data-id="${h(id)}" aria-label="加一份${nm}"><span>${ICON.plus}</span></button>`; };
const dishRow = d => `<article class="dish" data-a="dish" data-id="${h(d.id)}"><div class="pic">${picOf(d, 1)}${badge(d)}${d.vids.length ? `<i class="vmark">${ICON.play}</i>` : ''}</div><div class="txt"><h3><button data-a="dish" data-id="${h(d.id)}">${h(d.name)}</button></h3><p>${h(d.desc)}</p><div class="meta">${stars(starOf(d))}${scoreTag(d)}<span>销量 ${d.sold}</span></div><div class="low">${lovePill(d.love)}<div class="step" data-step="${h(d.id)}">${stepper(d.id)}</div></div></div></article>`;
const pickRow = d => `<label class="dish pick"><input type="checkbox" data-pick="${h(d.id)}" ${picked.has(d.id) ? 'checked' : ''}><span class="pic s">${picOf(d, 1)}</span><span class="txt"><b>${h(d.name)}</b><small>${[LV[d.lv], d.sold ? `做过 ${d.sold} 份` : '', d.vids.length ? '存了视频' : ''].filter(Boolean).join('　')}</small></span></label>`;
const shownCats = () => S.cats.filter(c => S.dishes.some(d => d.cat === c.id && (picked || inView(d)))); // 空的分类不占地方，加了菜就会出现
const listHtml = () => {
  if (query) {
    const q = query.trim().toLowerCase(), hit = S.dishes.filter(d => (d.name + d.desc + d.ing.map(i => i[0]).join()).toLowerCase().includes(q));
    return hit.length ? `<h2>找到 ${hit.length} 道</h2>${hit.map(dishRow).join('')}` : emptyBox('没有找到', '换个词试试，也可以按食材搜，比如“土豆”', `<button class="pill full" data-a="new">添加这道菜</button>`);
  }
  if (!S.dishes.length) return emptyBox('菜单还是空的', '先把会做的放进来，想学的去“学菜”里挑。', '<button class="pill full" data-a="new">加一道菜</button><button class="pill" data-a="tab" data-id="ideas">去学菜看看</button>');
  const seg = picked ? `<div class="chips seg">${S.dishes.some(d => !d.lv) ? '<button data-a="pickset" data-id="0">选没做过的</button>' : ''}<button data-a="pickset" data-id="1">全选</button><button data-a="pickset" data-id="2">都不选</button></div>`
    : `<div class="chips seg">${['全部', '会做的', '没做过'].map((t, i) => `<button data-a="only" data-id="${i}" class="${only === i ? 'on' : ''}" aria-pressed="${only === i}">${t}</button>`).join('')}</div>`;
  const cats = shownCats(), n = picked || only || tidied ? 0 : S.dishes.filter(idle).length;
  const tidy = n > 4 ? `<div class="tidy"><b>有 ${n} 道菜还没做过</b><p>都是自带的。用不上的可以删掉，以后想学，还能在“学菜”里找回来。</p><div><button class="pill" data-a="tidied">都留着</button><button class="pill full" data-a="tidy" data-id="idle">挑着删</button></div></div>` : '';
  return seg + tidy + (cats.map(c => { const ds = byLv(S.dishes.filter(d => d.cat === c.id && (picked || inView(d)))); return `<section data-cat="${h(c.id)}"><h2>${h(c.name)}</h2>${ds.map(picked ? pickRow : dishRow).join('')}</section>`; }).join('') || emptyBox(only === 1 ? '还没有会做的菜' : '都做过啦', only === 1 ? '做完一道，记一下，就会出现在这里。' : '去“学菜”里看看，挑一道新的。', '<button class="pill full" data-a="tab" data-id="ideas">去学菜看看</button>'));
};
const barHtml = () => {
  if (picked) { const n = S.dishes.filter(d => picked.has(d.id)).length; return `<div class="sum">${n ? `选了 <b>${n}</b> 道` : '点一下，选中要删的菜'}</div><button class="pill full" data-a="rmpicked" ${n ? '' : 'disabled'}>${ICON.trash}删除</button>`; }
  const it = cartItems(), n = it.reduce((a, x) => a + x.n, 0);
  return `<button class="basket" data-a="cart" aria-label="看看已选的菜">${ICON.cart}${n ? `<b>${n}</b>` : ''}</button><div class="sum">${n ? lovePill(it.reduce((a, x) => a + x.d.love * x.n, 0)) : '还没点菜'}</div><button class="pill" data-a="invite">邀请下单</button><button class="pill full" data-a="cart" ${n ? '' : 'disabled'}>选好了</button>`;
};
const kitchen = () => {
  const top = `<div class="hero ${season()}"></div><div class="shop"><div class="ava">${avaHtml()}</div><div><h1 style="--n:${[...S.name].length}">${h(S.name)}</h1><p>${h(S.slogan)}</p></div></div>`;
  const tabs = picked ? '<div class="tabs"><b class="t on">删菜</b><i></i><button class="pill" data-a="untidy">不删了</button></div>' : query !== null
    ? `<div class="tabs"><label class="find">${ICON.search}<input id="q" type="search" placeholder="搜菜名或食材" value="${h(query)}" aria-label="搜菜名或食材"></label><button class="pill" data-a="unsearch">取消</button></div>`
    : `<div class="tabs"><button class="t ${sub === 'menu' ? 'on' : ''}" data-a="sub" data-id="menu">私房菜</button><button class="t ${sub === 'today' ? 'on' : ''}" data-a="sub" data-id="today">今日安排</button><i></i><button class="pill" data-a="tidy">删菜</button><button class="pill full" data-a="new">加菜</button><button class="round" data-a="search" aria-label="搜索">${ICON.search}</button></div>`;
  if (sub === 'today' && query === null) return top + tabs + `<div class="page">${todayHtml()}</div>`;
  const going = cook && dish(cook.id) ? `<button class="resume" data-a="resume">继续做${h(dish(cook.id).name)}${ICON.go}</button>` : '';
  return top + tabs + going + `<div class="menu"><div class="cats">${shownCats().map(c => `<button data-a="cat" data-id="${h(c.id)}">${c.must ? '<em>必选</em>' : ''}${h(c.name)}</button>`).join('')}${picked ? '' : `<button class="catset" data-a="manage">${ICON.edit}改分类</button>`}</div><div class="dishes" id="list">${listHtml()}</div></div>${picked || !S.dishes.length ? '' : `<button class="lucky" data-a="lucky">${ICON.dice}随机选</button>`}<div class="bar">${barHtml()}</div>`;
};

const todays = () => S.orders.filter(o => o.date === day() && o.status >= 0);
const norm = s => s.replace(/^(嫩|鲜|干|猪|牛|小|大)(?=.{2})/, '');
const inFridge = name => S.fridge.some(f => f.name === name || norm(f.name) === norm(name) || (f.name.length > 1 && name.includes(f.name)) || (name.length > 1 && f.name.includes(name)));
// 食材和辅料分开列，side 说每一样属于哪边
const SIDE_NAME = ['食材', '辅料'], sideHead = k => `<h4 class="side s${k}">${ICON[k ? 'bottle' : 'carrot']}${SIDE_NAME[k]}</h4>`;
const bySide = (list, side, html) => [0, 1].map(k => { const l = list.filter(x => (side(x) || 0) === k); return l.length ? sideHead(k) + html(l) : ''; }).join('');
const shopping = () => {
  const m = new Map();
  for (const o of todays().filter(o => o.status < 2)) for (const i of o.items) for (const [n, q, side] of dish(i.id)?.ing || []) {
    if (/^[清热温开凉冰]?水$/.test(n)) continue;
    const r = m.get(n) || { n, q: [], side }; if (q) r.q.push(q + (i.n > 1 ? `×${i.n}` : '')); m.set(n, r);
  }
  return [...m.values()].sort((a, b) => a.side - b.side);
};
const todayHtml = () => {
  const os = todays();
  if (!os.length) return emptyBox('今天还没有安排', '点几道想吃的菜，这里会排好每一餐，还会列出要买的食材。', `<button class="pill full" data-a="sub" data-id="menu">去点菜</button>`);
  const need = shopping(), buy = need.filter(x => !inFridge(x.n)), have = need.filter(x => inFridge(x.n));
  return MEALS.map((m, k) => { const mo = os.filter(o => o.meal === k); return mo.length ? `<div class="meal"><h3>${m}</h3>${mo.flatMap(o => o.items.map(i => `<button class="row" data-a="${dish(i.id) ? 'dish' : 'order'}" data-id="${h(dish(i.id) ? i.id : o.id)}"><span class="pic s">${picOf(anyDish(i))}</span><span class="grow">${h(i.name)}${i.n > 1 ? ` ×${i.n}` : ''}<small>${STATES[o.status]}</small></span>${ICON.go}</button>`).concat(o.note ? [`<p class="sub">备注：${h(o.note)}</p>`] : [])).join('')}</div>` : ''; }).join('')
    + (need.length ? `<h2>买菜清单 <button class="pill" data-a="copybuy">复制清单</button></h2>${card(bySide(buy, x => x.side, l => l.map(x => `<label class="check"><input type="checkbox" data-buy="${h(x.n)}" ${S.bought[x.n] === day() ? 'checked' : ''}><span>${h(x.n)}</span><small>${h(x.q.join(' + '))}</small></label>`).join('')))}${have.length ? `<p class="sub" style="margin-top:10px">冰箱里已经有：${have.map(x => h(x.n)).join('、')}</p>` : ''}${buy.some(x => S.bought[x.n] === day()) ? `<button class="pill full" style="width:100%;min-height:46px;margin-top:14px" data-a="stock">买好的放进冰箱</button>` : ''}` : '');
};

const orderCard = o => `<button class="order" data-a="order" data-id="${h(o.id)}"><header><span>${dayName(o.date)}${MEALS[o.meal]}</span><span class="state s${o.status}">${o.status < 0 ? '已取消' : STATES[o.status]}</span></header><span class="pics">${o.items.slice(0, 5).map(i => `<span class="pic s">${picOf(anyDish(i))}</span>`).join('')}</span><span class="sub">${h(o.items.map(i => i.name + (i.n > 1 ? `×${i.n}` : '')).join('、'))}</span></button>`;
const ordersPage = () => {
  const f = [o => true, o => o.status === 0 || o.status === 1, o => o.status === 2][orderTag], os = S.orders.filter(f).sort((a, b) => b.ts - a.ts);
  return `<div class="page">${pageTop('订单', '吃过的每一餐都在这里', SCENE.orders)}<div class="chips">${['全部', '进行中', '待评价'].map((t, i) => `<button data-a="otag" data-id="${i}" class="${i === orderTag ? 'on' : ''}">${t}</button>`).join('')}</div>${os.map(orderCard).join('') || emptyBox('这里还没有订单', '点好菜按“选好了”，订单就会出现在这里。', `<button class="pill full" data-a="tab" data-id="kitchen">去点菜</button>`)}</div>`;
};

const expText = f => { if (!f.exp) return ''; const n = dayDiff(f.exp); return n < 0 ? `<span class="bad">过期 ${-n} 天了</span>` : n === 0 ? '<span class="bad">今天到期</span>' : n <= 3 ? `<span class="warn">还剩 ${n} 天</span>` : `还剩 ${n} 天`; };
const canCook = () => S.dishes.map(d => { const main = d.ing.filter(i => !i[2]), miss = main.filter(i => !inFridge(i[0])); return { d, hit: main.length - miss.length, miss }; }).filter(x => x.hit).sort((a, b) => a.miss.length - b.miss.length || b.hit - a.hit).slice(0, 6);
const fridgePage = () => {
  const fs = [...S.fridge].sort((a, b) => (a.exp || '9') < (b.exp || '9') ? -1 : 1), cook = canCook();
  return `<div class="page">${pageTop('冰箱', '家里有的，买菜会跳过', SCENE.fridge)}<h2>${fs.length ? `${fs.length} 样食材` : '食材'}<button class="pill full" data-a="food">放入食材</button></h2>${card(fs.map(f => `<div class="row"><button class="grow" style="text-align:left;min-height:44px;flex:1" data-a="food" data-id="${h(f.id)}">${h(f.name)}<small>${[h(f.qty), expText(f)].filter(Boolean).join('　') || '没写数量'}</small></button><button class="pill" data-a="used" data-id="${h(f.id)}">用完了</button></div>`).join('')) || emptyBox('冰箱是空的', '放点食材进来，就能看到现成能做什么菜。')}${cook.length ? `<h2>冰箱里的能做</h2>${card(cook.map(x => `<button class="row" data-a="dish" data-id="${h(x.d.id)}"><span class="pic s">${picOf(x.d)}</span><span class="grow">${h(x.d.name)}<small>${x.miss.length ? '还差 ' + h(x.miss.map(i => i[0]).join('、')) : '食材齐了，可以直接做'}</small></span>${ICON.go}</button>`).join(''))}` : ''}</div>`;
};

const learnRow = (d, sub) => `<button class="row" data-a="dish" data-id="${h(d.id)}"><span class="pic s">${picOf(d)}</span><span class="grow">${h(d.name)}<small>${sub}</small></span>${ICON.go}</button>`;
const ideasPage = () => {
  const easy = new Set(EASY.map(e => e[0])), left = [...LIB.values()].filter(d => !dish(d.id)).sort((a, b) => easy.has(b.id) - easy.has(a.id)), tagOf = d => [d.tag, easy.has(d.id) ? '简单' : ''];
  const tags = ['全部', '简单', '快手', '下饭', '暖胃', '解馋', '甜口'].filter(t => t === '全部' || left.some(d => tagOf(d).includes(t))); if (!tags.includes(ideaTag)) ideaTag = '全部';
  const all = left.filter(d => ideaTag === '全部' || tagOf(d).includes(ideaTag)), ds = all.slice(0, 6 + ideaMore);
  const want = S.dishes.filter(d => !d.lv && d.vids.length).reverse(), next = EASY.map(([id, why]) => ({ d: dish(id) || LIB.get(id), why })).filter(x => !x.d.lv).slice(0, 3);
  return `<div class="page">${pageTop('学菜', '刷到想吃的，先存下来', SCENE.ideas)}<div class="paste"><label for="share-in"><i class="play">${ICON.play}</i>抖音链接放这里</label><textarea id="share-in" rows="2" placeholder="在抖音点分享、复制链接，粘贴到这里"></textarea><button class="pill full" data-a="grab">存成想学的菜</button></div>
<button class="dosecard" data-a="scannew"><i class="play food">${ICON.scan}</i><span><b>传截图，认出配料</b>配料表截个图，传上来自动填好</span>${ICON.go}</button>
<h2>想学的${want.length ? ` ${want.length} 道` : ''}</h2>${card(want.map(d => learnRow(d, `${d.vids[0].by ? h(d.vids[0].by) + '　' : ''}${d.ing.length ? '配料记好了，可以开做' : '<span class="warn">还没记配料</span>'}`)).join('') || '<p class="sub">两个人都可以往这里存。</p>')}
<button class="dosecard" data-a="dose"><i class="play food">${ICON.spoon}</i><span><b>该放多少料？</b>选做法，填重量，直接告诉你放几勺</span>${ICON.go}</button>
<h2>搜一道菜</h2><div class="hunt"><input id="hunt-in" placeholder="想做什么菜" aria-label="想做什么菜" maxlength="20"><button class="pill" data-a="hunt">去抖音搜</button></div>
${next.length ? `<h2>下一道学这个</h2>${card(next.map(x => learnRow(x.d, h(x.why))).join(''))}` : ''}
${all.length ? `<h2>更多灵感</h2><div class="chips">${tags.map(t => `<button data-a="itag" data-id="${t}" class="${t === ideaTag ? 'on' : ''}">${t}</button>`).join('')}</div><div class="cards">${ds.map(d => `<article><button class="pic" data-a="dish" data-id="${d.id}" aria-label="看${d.name}的做法">${dishArt(d, 1)}</button><h3>${d.name}</h3><p>${d.desc}</p><button class="pill full" data-a="take" data-id="${d.id}">加入菜单</button></article>`).join('')}</div>${all.length > ds.length ? `<button class="more" data-a="ideamore">还有 ${all.length - ds.length} 道，接着看</button>` : ''}` : ''}</div>`;
};
// 认菜名：从文案和话题里找像菜名的，把握大的排前面
const namesIn = s => DishName.find(s.text, s.tags, [...S.dishes, ...LIB.values()].map(d => d.name));
const namePicks = (l, now) => { const c = l.filter((o, i) => !i || o.s > 4.4).slice(0, 4); return c.length > 1 || c.length && c[0].name !== now ? `<p class="sub">不对的话，看看是不是这几个</p><div class="picks">${c.map(o => `<button data-a="name" data-id="${h(o.name)}" class="${o.name === now ? 'on' : ''}">${h(o.name)}</button>`).join('')}</div>` : ''; };
// 分享文字常常只有前半句。服务器版可以帮忙打开链接，拿到完整的文案；拿不到就算了
const lookUp = async s => {
  if (!ONLINE || !/^https?:\/\/(?:v|m|www)\.(?:ies)?douyin\.com\//i.test(s.url)) return null;
  const r = await api('link?u=' + encodeURIComponent(s.url)).catch(() => null); return r?.title ? { ...s, ...readTitle(r.title), by: r.by || s.by } : null;
};
const vidLine = (v, wait) => `<div class="vid"><i class="play">${ICON.play}</i><span class="grow"><b>${h(v.t || '教程视频')}</b><small>${wait ? '正在看完整的文案…' : h(v.by || '抖音视频')}</small></span>`;
const notesText = n => [n.ing.length && `${n.ing.length} 样配料`, n.steps.length && `${n.steps.length} 步做法`].filter(Boolean).join('、');
let grabbed = null; // { s 分享内容, list 像菜名的, auto 自动填的菜名, notes 文案里写的配料和步骤, wait 还在问服务器 }
const grabSheet = text => {
  const s = parseShare(text), take = s => { const list = namesIn(s); return { s, list, auto: (list[0]?.name || '').slice(0, 30), notes: Shot.notes(s.text, list) }; }, mine = grabbed = take(s);
  if (!s.url && !mine.auto) return toast('先把抖音的分享内容粘贴进来');
  sheet('存成想学的菜', `<div id="grab-vid"></div><label class="f">菜名<input id="grab-name" maxlength="30" value="${h(mine.auto)}" placeholder="写一下菜名"></label><div id="grab-picks"></div><label class="check" id="grab-notes" hidden><input type="checkbox" checked><span></span></label><p class="sub" id="grab-tip" style="margin-top:8px"></p>`, '<button class="pill full" data-a="grab!">存下来</button>');
  const more = lookUp(s); mine.wait = ONLINE && !!s.url; paintGrab();
  more.then(full => {
    if (grabbed !== mine || !$('#grab-name')) return; const n = $('#grab-name'), old = mine.auto; mine.wait = false;
    if (full) { Object.assign(mine, take(full)); if (!mine.auto) mine.auto = old; if (n.value === old) n.value = mine.auto; } paintGrab();
  });
};
const paintGrab = () => {
  const { s, list, notes, wait } = grabbed, now = $('#grab-name').value.trim(), box = $('#grab-notes'), t = notesText(notes), way = notesWay(now, notes);
  $('#grab-vid').innerHTML = s.url ? vidLine(toVid(s), wait) + '</div>' : '<p class="sub">没有找到视频链接，只存菜名。</p>';
  $('#grab-picks').innerHTML = namePicks(list, now); $('#grab-tip').textContent = grabTip(now, t && way);
  box.hidden = !t; if (grabbed.key !== way + t) { grabbed.key = way + t; box.firstElementChild.checked = way === 'add' || way === 'pick' && notes.ing.filter(i => i[1]).length > 2 && notes.ing.some(i => !sideOf(i[0])); }
  box.lastElementChild.innerHTML = `${{ add: `文案里写了 ${t}，一起记上`, pick: `照视频的来，文案里写了 ${t}`, swap: `换成文案里写的 ${t}` }[way]}<small>${h(notes.ing.slice(0, 6).map(i => i[0]).join('、'))}${notes.ing.length > 6 ? '等' : ''}</small>`;
};
const libByName = n => [...LIB.values()].find(d => d.name === n);
// 文案里的配料怎么用。add：直接记上；pick：这里也有现成的做法，两份选一份；swap：菜单里这道菜已经写过了，勾了才换
const notesWay = (n, notes) => { const d = S.dishes.find(d => d.name === n); return d ? d.ing.length && notes.ing.length || d.steps.length && notes.steps.length ? 'swap' : 'add' : libByName(n) ? 'pick' : 'add'; };
const grabTip = (n, way) => !n ? '没认出菜名，照着视频写一下就行。' : S.dishes.some(d => d.name === n) ? `菜单里已经有这道菜，视频会挂到它下面。${way === 'swap' ? '配料和做法先不动，想换才勾。' : ''}`
  : libByName(n) ? way ? '这道菜正好也有现成的用量，不勾就用现成的。' : '正好有这道菜的用量，会一起加进菜单。' : way ? '先存下来，之后还可以改。' : '先存下来，之后边看视频边记配料。';

const mePage = () => {
  const done = S.orders.filter(o => o.status >= 2), top = S.dishes.filter(d => d.sold).sort((a, b) => b.sold - a.sold).slice(0, 3), best = S.dishes.filter(scoreOf).sort((a, b) => scoreOf(b).v - scoreOf(a).v || scoreOf(b).n - scoreOf(a).n).slice(0, 3);
  const fav = (d, t) => `<button class="row" data-a="dish" data-id="${h(d.id)}"><span class="pic s">${picOf(d)}</span><span class="grow">${h(d.name)}<small>${t}</small></span>${stars(starOf(d))}${scoreTag(d)}</button>`;
  const row = (a, t, s) => `<button class="row" data-a="${a}"><span>${t}<small>${s}</small></span>${ICON.go}</button>`;
  return `<div class="page"><div class="vip"><button class="who" data-a="profile"><span class="ava">${avaHtml()}</span><span style="flex:1"><h1 style="--n:${[...S.name].length}">${h(S.name)}</h1><span class="sub">${h(S.slogan)}</span></span>${ICON.edit}</button>
<div class="stat"><span><b>${done.length}</b>一起吃的饭</span><span><b>${S.dishes.filter(d => d.lv).length}</b>会做的菜</span><span><b>${done.reduce((a, o) => a + loveSum(o.items), 0)}</b>攒下的爱心</span></div></div>
${best.length ? `<h2>评分最高的</h2>${card(best.map(d => fav(d, `${scoreOf(d).n} 次打分`)).join(''))}` : ''}${top.length ? `<h2>最常点的</h2>${card(top.map(d => fav(d, `做过 ${d.sold} 份`)).join(''))}` : ''}
<h2>设置</h2><div class="card">${row('profile', '忌口和不爱吃的', S.avoid ? h(S.avoid) : '填了之后，点到会提醒')}${row('manage', '管理分类', '改名、排序、设为必选')}${row('invite', '把菜单发给 TA', '对方打开链接就能点菜')}</div><div class="card">${inFrame ? '' : row('backup', '备份到文件', '包含菜谱、照片和订单，换手机时用')}${row('restore', '从备份恢复', ONLINE ? '会替换掉两个人现有的内容' : '会替换掉这台手机上现有的内容')}${row('tips', '放到手机桌面', '点开就用，照片也更不容易丢')}${ONLINE ? row('logout', '退出登录', '下次打开要重新输口令') : ''}${row('reset', '恢复成最初的菜单', '清空自己加的菜和订单')}</div>
<p class="sub" style="margin-top:16px">${ONLINE ? `菜单和订单存在你自己的服务器上，两台手机自动同步。照片只存在你们两个人的手机里，不占服务器的空间，记得偶尔备份。` : '所有内容只存在这台手机的浏览器里，记得偶尔备份。'}</p><p class="sub" style="margin-top:10px">画和盘子是大都会艺术博物馆的公开藏品，菜图来自开源菜谱 HowToCook。</p></div>`;
};

const NAV = [['kitchen', '厨房', 'bowl', kitchen], ['orders', '订单', 'list', ordersPage], ['fridge', '冰箱', 'fridge', fridgePage], ['ideas', '学菜', 'book', ideasPage], ['me', '我的', 'me', mePage]];
let lastKey = '';
const render = () => {
  const key = tab + sub, keep = key === lastKey ? $('#view .page')?.scrollTop : 0;
  if ($('#list') && query === null) listTop = $('#list').scrollTop;
  $('#view').innerHTML = NAV.find(n => n[0] === tab)[3]();
  const wait = S.orders.filter(o => o.status === 0 || o.status === 1).length;
  $('#nav').innerHTML = NAV.map(([id, t, ic]) => `<button data-a="tab" data-id="${id}" class="${id === tab ? 'on' : ''}" ${id === tab ? 'aria-current="page"' : ''}>${ICON[ic]}${t}${id === 'orders' && wait ? `<b>${wait}</b>` : ''}</button>`).join('');
  if (keep && $('#view .page')) $('#view .page').scrollTop = keep;
  lastKey = key;
  const l = $('#list');
  if (l) { if (query === null) l.scrollTop = listTop; l.addEventListener('scroll', spy, { passive: true }); spy(); }
};
const markCat = id => {
  curCat = id; const box = $('.cats'); if (!box) return;
  for (const b of box.children) {
    const on = b.dataset.id === id; b.classList.toggle('on', on);
    if (on && (b.offsetTop - box.offsetTop < box.scrollTop || b.offsetTop - box.offsetTop + 54 > box.scrollTop + box.clientHeight - 160)) box.scrollTop = b.offsetTop - box.offsetTop - box.clientHeight / 2 + 60;
  }
};
const spy = () => {
  if (query) return markCat('');
  if (Date.now() < lockSpy) return;
  const l = $('#list'), secs = [...l.querySelectorAll('section')]; if (!secs.length) return;
  const end = l.scrollTop + l.clientHeight >= l.scrollHeight - 4 && l.scrollTop > 0;
  const cur = end ? secs.at(-1) : secs.filter(s => s.offsetTop <= l.scrollTop + 24).at(-1) || secs[0];
  if (cur.dataset.cat !== curCat || !$('.cats .on')) markCat(cur.dataset.cat);
};
const paintCart = () => {
  document.querySelectorAll('[data-step]').forEach(e => e.innerHTML = stepper(e.dataset.step));
  if ($('.bar')) $('.bar').innerHTML = barHtml();
};

/* ---------- 弹层内容 ---------- */
let scale = 1;
const SCALES = [[.5, '半份'], [1, '一份'], [1.5, '一份半'], [2, '两份']];
const ingRow = ([n, q0]) => { const q = scaleQty(q0, scale), t = hint(n, q); return `<li><span>${h(n)}</span><span><b>${h(q)}</b>${t ? `<small>${h(t)}</small>` : ''}</span></li>`; };
const searchWords = d => [S.chef, d.name].filter(Boolean).join(' ');
const shotRow = id => { const ps = shotsOf(id), miss = S.shots.filter(s => s.dish === id).length - ps.length; return `<div class="shots"><button data-a="addpic" data-id="${h(id)}"><span class="plus">${ICON.camera}</span>传照片</button>${ps.map(s => `<button data-a="pic" data-id="${h(s.id)}" aria-label="看${dayName(s.d)}做的">${imgOf(s.id)}${dayName(s.d)}</button>`).join('') || '<p class="sub">做好了拍一张，存在这里。<br>喜欢哪张，就拿哪张当封面。</p>'}</div>${miss ? `<p class="sub" style="margin-top:8px">还有 ${miss} 张照片在对方手机里，TA 打开小厨房就会传过来。<button class="link" data-a="forget" data-id="${h(id)}">不等了</button></p>` : ''}`; };
const logText = l => `${['淡了', '咸淡刚好', '咸了'][l.s + 1]}${l.t ? '，' + l.t : ''}`;
const dishSheet = id => {
  const d = dish(id) || LIB.get(id); if (!d) return closeSheet();
  const mine = !!dish(id), bad = avoidHit(d), log = d.log || [], last = log.at(-1);
  sheet(h(d.name), `${mine ? `<div class="photo"><span class="big">${picOf(d)}</span><button class="cam" data-a="cover" data-id="${h(id)}">${ICON.camera}换封面</button></div>${shotRow(id)}` : `<div class="big">${picOf(d)}</div>`}<div class="meta" style="margin-top:12px;gap:14px;flex-wrap:wrap">${mine ? '' : stars(starOf(d))}${lovePill(d.love)}${mine ? `<span>${LV[d.lv]}</span><span>销量 ${d.sold}</span>` : ''}</div>${d.desc ? `<p style="margin-top:8px">${h(d.desc)}</p>` : ''}${bad.length ? `<p class="warn" style="margin-top:8px">注意：有忌口的 ${h(bad.join('、'))}</p>` : ''}${last ? `<div class="tip"><b>上次（${dayName(last.d)}）：</b>${h(logText(last))}</div>` : ''}
${mine ? scoreCard(d) : ''}${d.vids.map((v, i) => `<div class="vid"><i class="play">${ICON.play}</i><span class="grow"><b>${h(v.t || '教程视频')}</b><small>${h(v.by || '抖音视频')}</small></span><button class="pill" data-a="vidcopy" data-id="${h(id)}" data-n="${i}">复制</button><a class="pill full" href="${h(v.u)}" target="_blank" rel="noopener noreferrer">去看</a></div>`).join('')}${mine && !d.vids.length ? `<button class="vid none" data-a="addvid" data-id="${h(id)}"><i class="play">${ICON.link}</i><span class="grow"><b>放抖音链接</b><small>下次做的时候，点开就能看</small></span>${ICON.plus}</button>` : ''}
<div class="chips" style="margin-top:12px">${mine && d.vids.length ? `<button data-a="addvid" data-id="${h(id)}">再放一个视频</button>` : ''}<button data-a="hunt" data-id="${h(d.name)}">去抖音搜这道菜</button></div>
${d.ing.length ? `<h3 class="split">用料${mine ? `<button class="pill" data-a="write" data-id="${h(id)}">${ICON.plus}加食材、辅料</button>` : ''}</h3><div class="chips">${SCALES.map(([k, t]) => `<button data-a="scale" data-id="${h(id)}" data-n="${k}" class="${scale === k ? 'on' : ''}" aria-pressed="${scale === k}">${t}</button>`).join('')}</div>${scale > 1 ? '<p class="sub" style="margin-top:8px">加量做的时候，盐和酱油先放八成，尝了再补。</p>' : ''}${bySide(d.ing, i => i[2], l => `<ul class="ings">${l.map(ingRow).join('')}</ul>`)}<p class="sub" style="margin-top:8px">大勺15毫升、小勺5毫升，都是平勺，按量勺算。</p>` : ''}${d.steps.length ? `<h3>做法</h3><ol class="howto">${d.steps.map(s => `<li>${h(s)}</li>`).join('')}</ol>` : ''}${mine && !d.ing.length ? `<button class="vid none" data-a="write" data-id="${h(id)}"><i class="play food">${ICON.carrot}</i><span class="grow"><b>加食材和辅料</b><small>常用的点一下就加上，用量随手调</small></span>${ICON.plus}</button><button class="vid none" data-a="scanfor" data-id="${h(id)}"><i class="play food">${ICON.scan}</i><span class="grow"><b>传截图，认出配料</b><small>视频或菜谱的截图都行，自动填好</small></span>${ICON.plus}</button>` : ''}${!d.steps.length ? `<div class="tip">还没写做法。点“写菜谱”，边看视频边记，下次就不用再翻视频了。</div>` : ''}
${mine ? rateList(id) : ''}${log.length > 1 ? `<h3>做菜记录</h3>${[...log].reverse().slice(1, 6).map(l => `<p class="sub">${dayName(l.d)}：${h(logText(l))}</p>`).join('')}` : ''}`,
    mine ? `<button class="pill" data-a="want" data-id="${h(id)}">想吃</button><button class="pill full" style="flex:1.6" data-a="${d.steps.length ? 'cook' : 'write'}" data-id="${h(id)}">${d.steps.length ? '开始做' : '写菜谱'}</button>` : `<button class="pill full" data-a="take" data-id="${h(id)}">加入菜单</button>`,
    mine ? `<button class="tool" data-a="edit" data-id="${h(id)}">${ICON.edit}编辑</button><button class="tool red" data-a="del" data-id="${h(id)}">${ICON.trash}删除</button>` : '');
  live = { dish: id, draw: () => { if (dish(id) || !mine) return dishSheet(id); closeSheet(); toast(`TA 删掉了${d.name}`); } }; // 正看着，对方把它删了
};

/* ---------- 照片：换封面，存自己做的 ---------- */
const coverSheet = id => {
  const d = dish(id), ps = shotsOf(id); if (!d) return closeSheet();
  sheet('换封面', `<div class="big">${picOf(d)}</div>${ps.length ? `<h3>用自己做的</h3><div class="grid">${ps.map(s => `<button data-a="ascover" data-id="${h(s.id)}" class="${d.cover === s.id ? 'on' : ''}" aria-pressed="${d.cover === s.id}" aria-label="用${dayName(s.d)}做的当封面">${imgOf(s.id)}</button>`).join('')}</div>` : ''}`,
    `${coverOf(d) ? `<button class="pill" data-a="nocover" data-id="${h(id)}">用回原来的图</button>` : ''}<button class="pill full" style="flex:1.6" data-a="newcover" data-id="${h(id)}">从手机选一张</button>`);
  live = { dish: id, draw: () => coverSheet(id) };
};
const picSheet = id => {
  const s = store.has(id) && S.shots.find(x => x.id === id), d = s && dish(s.dish); if (!d) return dish(live?.dish) ? dishSheet(live.dish) : closeSheet(); // 对方刚删掉
  const ps = shotsOf(d.id), i = ps.indexOf(s), on = d.cover === id, turn = (k, t) => `<button class="round ${t === '上一张' ? 'back' : ''}" data-a="pic" data-id="${h(ps[k]?.id)}" aria-label="${t}" ${ps[k] ? '' : 'disabled'}>${ICON.go}</button>`;
  sheet(h(d.name), `${imgOf(id, `${dayName(s.d)}做的${h(d.name)}`, 'shotbig')}<div class="turn">${turn(i - 1, '上一张')}<span>${dayName(s.d)}做的${ps.length > 1 ? `　${i + 1} / ${ps.length}` : ''}</span>${turn(i + 1, '下一张')}</div>`,
    `<button class="pill" data-a="back" data-id="${h(d.id)}">返回</button><button class="pill" data-a="rmpic" data-id="${h(id)}">删除</button><button class="pill full" style="flex:1.6" data-a="ascover" data-id="${h(id)}" ${on ? 'disabled' : ''}>${on ? '已经是封面' : '设为封面'}</button>`);
  live = { dish: d.id, draw: () => picSheet(id) };
};
const FULL = '手机空间可能不够，腾点地方再试。照片还留着，不用重新拍。';
const coverTo = (id, p, msg) => { // 换成照片 p；空的就是用回原来的图
  const d = dish(id), old = d?.cover; if (d) { d.cover = p; save(); passPhotos(); } dropUnused([old, p]);
  render(); if ($('#sheet').open && live?.dish === id) dishSheet(id); toast(msg);
};
const setCover = async (id, data, msg = '封面换好了') => { const p = await newPhoto(data); p ? coverTo(id, p, msg) : ask('照片没存上', FULL, '再试一次', () => setCover(id, data, msg)); };
const setAva = async data => { const p = await newPhoto(data), old = S.ava; if (!p) return ask('照片没存上', FULL, '再试一次', () => setAva(data)); S.ava = p; save(); passPhotos(); dropUnused([old]); render(); };
const addShots = async (id, list, note = '') => { // 还没有封面照片的话，顺便当封面
  const rest = [...list]; let n = 0, cover = false;
  while (rest.length) {
    const p = await newPhoto(rest[0]), d = dish(id); if (!p) break; if (!d) return dropPhoto(p); // 菜刚被对方删了
    if (!d.cover) { d.cover = p; cover = true; }
    S.shots.push({ id: p, dish: id, d: day() }); rest.shift(); n++;
  }
  if (n) { save(); render(); redraw(); passPhotos(); }
  if (rest.length) ask(rest.length > 1 ? `还有 ${rest.length} 张没存上` : '照片没存上', FULL, '再试一次', () => addShots(id, rest, note));
  else toast((cover ? '存好了，也换成封面了' : `存好了 ${n} 张照片`) + (note && `。${note}`));
};
const shrink = f => new Promise((ok, no) => { // 压到 1080 像素以内：手机上放大看还清楚，几百张也放得下
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = () => {
    const k = Math.min(1, 1080 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url); const x = c.toDataURL('image/jpeg', .8); okPhoto(x) ? ok(x) : no(new Error('image'));
  };
  img.onerror = () => { URL.revokeObjectURL(url); no(new Error('image')); }; img.src = url;
});
let onPhotos = null;
const pickPhoto = (fn, many) => { onPhotos = fn; const i = $('#photo'); i.multiple = !!many; i.click(); };

/* ---------- 跟着做：一步一屏，用量和计时都在眼前 ---------- */
let cook = null, timers = [], tick = 0, audio = null, awake = null;
try { cook = JSON.parse(localStorage.getItem('cook')); if (cook && (!okId(cook.id) || Date.now() - cook.at > 864e5)) cook = null; } catch { /* 没有记录 */ }
const keepCook = () => { try { cook ? localStorage.setItem('cook', JSON.stringify(cook)) : localStorage.removeItem('cook'); } catch { /* 不影响做菜 */ } };
const clock = s => `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const cookSheet = () => {
  const d = cook && dish(cook.id); if (!d || !d.steps.length) { cook = null; keepCook(); return closeSheet(); }
  scale = cook.k; const n = d.steps.length, i = cook.i = Math.min(cook.i, n), step = d.steps[i - 1]; cook.at = Date.now(); keepCook();
  const last = d.log.at(-1), use = i ? usedIn(step, d.ing) : [];
  const warn = last ? `<div class="tip"><b>上次：</b>${h(logText(last))}</div>` : '';
  sheet(`${h(d.name)}`, `<div class="prog"><i style="width:${i / n * 100}%"></i></div>${i === 0
    ? `<h3>先把料备齐</h3><p class="sub">称好放在手边，开火以后就不会手忙脚乱。</p>${warn}${bySide(d.ing, i => i[2], l => l.map(([a, q0]) => { const q = scaleQty(q0, scale), t = hint(a, q); return `<label class="check"><input type="checkbox"><span>${h(a)}</span><small><b>${h(q)}</b>${t ? ` ${h(t)}` : ''}</small></label>`; }).join('')) || '<p>这道菜还没记配料。</p>'}`
    : `<p class="sub" style="margin-top:14px">第 ${i} 步，共 ${n} 步</p><p class="now">${h(step)}</p>${use.length ? `<h3>这一步用到</h3><ul class="ings wide">${use.map(ingRow).join('')}</ul><p class="sub" style="margin-top:6px">这里写的是整道菜的总量，分几次放的话自己留一点。</p>` : ''}${timesIn(step).map(t => `<button class="pill timer" data-a="timer" data-n="${t.s}" data-id="${h(d.name)}">计时 ${h(t.t)}</button>`).join('')}`}<div id="timers"></div>`,
    `<button class="pill" data-a="${i ? 'prev' : 'quit'}">${i ? '上一步' : '先不做'}</button><button class="pill full" style="flex:2" data-a="${i === n ? 'done' : 'nextstep'}">${i === 0 ? '料备好了' : i === n ? '出锅了' : '下一步'}</button>`);
  paintTimers();
};
const paintTimers = () => {
  const now = Date.now(); let ring = false;
  for (const t of timers) if (!t.rang && t.end <= now) { t.rang = ring = true; }
  if (ring) { beep(); navigator.vibrate?.([400, 200, 400, 200, 400]); toast('时间到了，去看看锅'); }
  const box = $('#timers'); if (box) box.innerHTML = timers.map((t, i) => `<div class="count ${t.rang ? 'over' : ''}"><b>${t.rang ? '时间到' : clock(Math.ceil((t.end - now) / 1000))}</b><span>${h(t.label)}</span><button class="round" data-a="untime" data-id="${i}" aria-label="关掉这个计时">${ICON.x}</button></div>`).join('');
  if (!timers.some(t => !t.rang)) { clearInterval(tick); tick = 0; }
};
const beep = () => { try { for (let i = 0; i < 6; i++) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .45; o.frequency.value = i % 2 ? 660 : 880; g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + .4); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .4); } } catch { /* 没有声音时，还有震动和提示 */ } };
const stayOn = async () => { try { awake = await navigator.wakeLock.request('screen'); } catch { /* 不支持就算了 */ } };
const doneSheet = () => {
  const d = dish(cook?.id); if (!d) return closeSheet(); draft = { photo: undefined };
  sheet('这次做得怎么样', `<button class="row snap" data-a="shoot"><span class="pic s" id="shot">${ICON.camera}</span><span class="grow">给成品拍张照<small>可以不拍。拍了就存进这道菜里</small></span>${ICON.go}</button><h3>咸淡</h3><div class="chips" id="d-salt">${[[-1, '淡了'], [0, '刚好'], [1, '咸了']].map(([v, t]) => `<button data-a="salt" data-id="${v}" class="${v ? '' : 'on'}">${t}</button>`).join('')}</div><label class="check" id="d-fix" hidden><input type="checkbox" id="d-auto" checked><span></span></label>
<label class="f">记一句给下次的自己<textarea id="d-note" rows="3" maxlength="200" placeholder="比如：火小一点，豆角再多焖两分钟"></textarea></label><h3>熟练度</h3><div class="chips" id="d-lv">${[[1, '还要练'], [2, '拿手了']].map(([v, t]) => `<button data-a="lv" data-id="${v}" class="${v === Math.max(1, d.lv) ? 'on' : ''}">${t}</button>`).join('')}</div>`, '<button class="pill full" data-a="done!">记下来</button>');
};

/* ---------- 下料参考 ---------- */
let doseAt = { i: 1, g: 500, t: 1 };
const doseHtml = () => dose(doseAt.i, doseAt.g, doseAt.t).map(([n, q]) => { const t = hint(n, q); return `<li><span>${n}</span><span><b>${q}</b>${t ? `<small>${t}</small>` : ''}</span></li>`; }).join('');
const doseSheet = () => sheet('该放多少料', `<h3>做什么</h3><div class="chips">${DOSE.map((x, i) => `<button data-a="dosekind" data-id="${i}" class="${doseAt.i === i ? 'on' : ''}">${x[0]}</button>`).join('')}</div>
<label class="f">${DOSE[doseAt.i][1]}有多重（克）<input id="dose-g" type="number" inputmode="numeric" min="50" max="5000" value="${doseAt.g}"></label>
${DOSE[doseAt.i][2].some(x => x[3]) ? `<h3>口味</h3><div class="chips">${[[.8, '清淡'], [1, '中等'], [1.2, '偏咸']].map(([v, t]) => `<button data-a="dosetaste" data-id="${v}" class="${doseAt.t === v ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}
<h3>放这些</h3><ul class="ings wide" id="dose-out">${doseHtml()}</ul><div class="tip">${DOSE[doseAt.i][3]}</div><p class="sub" style="margin-top:10px">这是家常做法的参考量，不同牌子的酱油和豆瓣酱咸度不一样。第一次先放八成，尝了再补。大勺15毫升、小勺5毫升，都是平勺。</p>`);

let pick = { day: 0, meal: 2 }, note = '';
const cartSheet = () => {
  const it = cartItems();
  if (!it.length) return sheet('已选的菜', emptyBox('还没点菜', '看到想吃的，点旁边的加号。'));
  const lack = S.cats.filter(c => c.must && S.dishes.some(d => d.cat === c.id) && !it.some(x => x.d.cat === c.id)), bad = it.flatMap(x => avoidHit(x.d).map(w => `${x.d.name}里有${w}`));
  const chip = (k, list) => `<div class="chips">${list.map((t, i) => `<button data-a="pick" data-k="${k}" data-id="${i}" class="${pick[k] === i ? 'on' : ''}" aria-pressed="${pick[k] === i}">${t}</button>`).join('')}</div>`;
  sheet('已选的菜', `${it.map(x => `<div class="row"><span class="pic s">${picOf(x.d)}</span><span class="grow">${h(x.d.name)}<small>${lovePill(x.d.love)}</small></span><div class="step" data-cartstep>${stepper(x.d.id)}</div></div>`).join('')}
${lack.length ? `<p class="warn" style="margin-top:10px">还没点${h(lack.map(c => c.name).join('、'))}，确定不要吗？</p>` : ''}${bad.length ? `<p class="warn" style="margin-top:10px">忌口提醒：${h(bad.join('；'))}</p>` : ''}
<h3>哪天吃</h3>${chip('day', ['今天', '明天', '后天'])}<h3>哪一餐</h3>${chip('meal', MEALS)}<label class="f">备注<input id="note" maxlength="100" placeholder="少辣、多放葱、要抱抱" value="${h(note)}"></label>`,
    `<button class="pill" data-a="clear">清空</button><button class="pill full" style="flex:2" data-a="order!">下单　${it.reduce((a, x) => a + x.d.love * x.n, 0)} 爱心</button>`);
};

const orderSheet = id => {
  const o = S.orders.find(x => x.id === id); if (!o) return closeSheet();
  const act = [['next', '接单，开始做'], ['next', '做好了，开饭'], ['rate', '去评价'], ['again', '再来一单']][o.status];
  sheet(`${dayName(o.date)}${MEALS[o.meal]}`, `${o.status < 0 ? '<p class="sub">这单已取消</p>' : `<ol class="track">${STATES.map((s, i) => `<li class="${i <= o.status ? 'on' : ''}">${s}</li>`).join('')}</ol>`}
${o.items.map(i => `<${dish(i.id) ? `button data-a="dish" data-id="${h(i.id)}"` : 'div'} class="row"><span class="pic s">${picOf(anyDish(i))}</span><span class="grow">${h(i.name)} ×${i.n}<small>${i.rate ? stars(i.rate) : lovePill(i.love * i.n)}</small></span></${dish(i.id) ? 'button' : 'div'}>`).join('')}
${o.note ? `<h3>备注</h3><p>${h(o.note)}</p>` : ''}${S.avoid ? `<h3>忌口</h3><p>${h(S.avoid)}</p>` : ''}<div class="chips" style="margin-top:20px">${o.status >= 0 ? `<button data-a="tell" data-id="${h(id)}">${['发给大厨', '告诉 TA 在做了', '喊 TA 吃饭', '把评价发给大厨'][o.status]}</button>` : ''}${o.status === 0 || o.status === 1 ? `<button data-a="cancel" data-id="${h(id)}">取消这单</button>` : ''}${o.status < 0 || o.status === 3 ? `<button data-a="drop" data-id="${h(id)}">删除记录</button>` : ''}</div>`,
    `<button class="pill full" data-a="${act ? act[0] : 'again'}" data-id="${h(id)}">${act ? act[1] : '再来一单'}</button>`);
  live = { draw: () => orderSheet(id) };
};
const starBtns = (v, k) => `<div class="rate" data-rate="${h(k)}" data-v="${v}" role="group" aria-label="星级">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-a="star" data-n="${i}" class="${i <= Math.round(v) ? 'on' : ''}" aria-label="${i}星"><svg viewBox="0 0 24 24"><path d="${starPath}"/></svg></button>`).join('')}</div>`;
const rateSheet = id => {
  const o = S.orders.find(x => x.id === id);
  sheet('好吃吗', o.items.map(i => `<div class="row"><span class="pic s">${picOf(anyDish(i))}</span><span class="grow">${h(i.name)}${starBtns(5, i.id)}</span></div>`).join('') + whoChips(), `<button class="pill full" data-a="rate!" data-id="${h(id)}">提交评价</button>`);
};
/* 随时都能给一道菜打分 */
const WHO = ['老婆大人', '大厨'], WORDS = ['点几颗星？', '不太行', '一般般', '还可以', '好吃', '太好吃了'], TAGS = ['下饭', '咸淡刚好', '火候正好', '有点咸', '有点淡', '有点油', '有点辣', '有点老', '下次还要'];
let who = WHO[0]; try { who = localStorage.getItem('who') || who; } catch { /* 记不住就每次选 */ }
const whoChips = () => `<h3>谁打的分</h3><div class="chips">${WHO.map(w => `<button data-a="who" data-id="${w}" class="${w === who ? 'on' : ''}">${w}</button>`).join('')}</div>`;
const splitTags = t => t.split(/[，,、。\s]+/).filter(Boolean);
const scoreSheet = (id, r, old) => {
  const d = dish(id); if (!d) return closeSheet(); if (old?.w) who = old.w; const t = old?.t || '';
  sheet(`给${h(d.name)}打分`, `<div class="bigrate">${starBtns(r, 'score')}<p id="s-word">${WORDS[r]}</p></div>${whoChips()}<h3>味道怎么样</h3><div class="chips">${TAGS.map(x => `<button data-a="stag" data-id="${x}" class="${splitTags(t).includes(x) ? 'on' : ''}">${x}</button>`).join('')}</div><label class="f">想说的话<textarea id="s-text" rows="2" maxlength="100" placeholder="可以不写">${h(t)}</textarea></label>`,
    `${old ? `<button class="pill" data-a="unscore" data-id="${h(old.id)}">删除</button>` : ''}<button class="pill full" style="flex:2" data-a="score!" data-id="${h(id)}" data-n="${h(old?.id || '')}">打好了</button>`);
};
const scoreCard = d => { const s = scoreOf(d); return `<div class="score"><div class="avg">${s ? `<b>${s.v.toFixed(1)}</b><span>${s.n} 次打分</span>` : `<b class="none">－</b><span>还没人打分</span>`}</div><div class="give"><span>${s ? '再打一次分' : '吃过了？点星星打分'}</span><div class="rate" role="group" aria-label="打分">${[1, 2, 3, 4, 5].map(i => `<button data-a="score" data-id="${h(d.id)}" data-n="${i}" class="${s && i <= Math.round(s.v) ? 'on' : ''}" aria-label="打${i}星"><svg viewBox="0 0 24 24"><path d="${starPath}"/></svg></button>`).join('')}</div></div></div>`; };
const rateList = id => {
  const rs = S.rates.filter(x => x.dish === id).sort((a, b) => a.d + a.id < b.d + b.id ? 1 : -1), row = x => `<button class="row said" data-a="rescore" data-id="${h(x.id)}"><span class="grow"><b>${h(x.w || '家里人')}</b>${stars(x.r)}<small>${dayName(x.d)}${x.t ? '　' + h(x.t) : ''}</small></span>${ICON.edit}</button>`;
  return rs.length ? `<h3>评价</h3>${rs.slice(0, 5).map(row).join('')}${rs.length > 5 ? `<details><summary>更早的 ${rs.length - 5} 条</summary>${rs.slice(5).map(row).join('')}</details>` : ''}` : '';
};

const vidText = v => (v.by ? `【${v.by}的作品】` : '') + `${v.t || ''} ${v.u}`.trim();
const toVid = s => ({ u: s.url.slice(0, 600), t: s.title, by: s.by });
const readVids = t => { const one = parseShare(t); return ((t.match(/https?:\/\//gi) || []).length > 1 ? t.split('\n').map(parseShare) : [one]).filter(s => s.url); }; // 一次贴好几条的话，一行一条

/* 配料：食材和辅料各一块，一行一样 */
const MIX = [['肉、菜、米、面', '五花肉', '300克', FOODS], ['油盐酱醋、葱姜蒜', '生抽', '1大勺', SIDES]];
const mixRow = (k, n = '', q = '') => `<div class="mixrow"><input class="n" value="${h(n)}" maxlength="60" placeholder="${MIX[k][1]}" aria-label="${SIDE_NAME[k]}名字" enterkeyhint="next" autocomplete="off"><span class="amt"><button data-a="amt" data-n="-1" aria-label="少一点">${ICON.minus}</button><input class="q" value="${h(q)}" maxlength="20" placeholder="${MIX[k][2]}" aria-label="用量" enterkeyhint="next" autocomplete="off"><button data-a="amt" data-n="1" aria-label="多一点">${ICON.plus}</button></span><button class="del" data-a="mixdel" aria-label="去掉这一样">${ICON.x}</button><small>${h(hint(n, q))}</small></div>`;
const mixBox = (ing, k) => `<section class="mix s${k}" data-mix="${k}"><header>${sideHead(k)}<span>${MIX[k][0]}</span></header><div class="rows">${ing.filter(i => (i[2] || 0) === k).map(i => mixRow(k, i[0], i[1])).join('') || mixRow(k)}</div><button class="more" data-a="mixadd">${ICON.plus}加一样${SIDE_NAME[k]}</button><p class="sub">常用的，点一下就加上</p><div class="picks">${MIX[k][3].map(x => `<button data-a="quick" data-id="${x}">${x.split(' ')[0]}</button>`).join('')}</div></section>`;
const rowName = r => r.querySelector('.n').value.trim(), rowQty = r => r.querySelector('.q').value.trim(), sideAt = e => +e.closest('[data-mix]').dataset.mix;
const mixRows = () => [...document.querySelectorAll('.mixrow')];
const readMix = () => mixRows().map(r => [rowName(r), rowQty(r), sideAt(r)]).filter(i => i[0]);
const paintMix = () => { // 用量旁边写清楚是几勺；已经加过的，常用里打上勾
  const has = new Set(mixRows().map(rowName));
  for (const r of mixRows()) r.querySelector('small').textContent = hint(rowName(r), rowQty(r));
  for (const b of document.querySelectorAll('.picks button')) b.classList.toggle('on', has.has(b.textContent));
};
const putMix = (n, q, k) => { // 先填空着的那行，没有空行再加一行；已经有的不重复加
  if (mixRows().some(r => rowName(r) === n)) return null;
  const box = $(`[data-mix="${k}"] .rows`); let r = [...box.children].find(x => !rowName(x) && !rowQty(x));
  if (!r) { box.insertAdjacentHTML('beforeend', mixRow(k)); r = box.lastElementChild; }
  r.querySelector('.n').value = n; r.querySelector('.q').value = q; return r;
};
const putNotes = ({ ing, steps }) => { // 认出来的配料和步骤填进表里；步骤只在还没写的时候填
  let n = 0, first; for (const [a, q] of ing) { const r = putMix(a, q, sideOf(a)); if (r) { n++; first ||= r; } } paintMix(); if (first) flash(first);
  const f = $('#f-steps'), write = steps.length && !f.value.trim(); if (write) f.value = steps.join('\n'); return { n, steps: write ? steps.length : 0 };
};
const tidyRow = r => { // 名字那格里连用量一起写了，或者一次写了好几样，都分开放好
  const v = rowName(r), k = sideAt(r); if (!v) return; const l = /[,，、；;]/.test(v) ? pickIngs(v) : [parseIng(v)]; if (!l.length) return;
  r.querySelector('.n').value = l[0][0]; if (l[0][1] && !rowQty(r)) r.querySelector('.q').value = l[0][1];
  for (const [n, q] of l.slice(1)) putMix(n, q, k);
};
const flash = r => { r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); r.classList.remove('new'); void r.offsetWidth; r.classList.add('new'); };

/* 抖音链接：粘进来就变成一张卡片 */
const vidCards = () => draft.vids.map((v, i) => `${vidLine(v)}<a class="pill" href="${h(v.u)}" target="_blank" rel="noopener noreferrer">去看</a><button class="round" data-a="viddel" data-id="${i}" aria-label="去掉这个视频">${ICON.x}</button></div>`).join('');
const paintVids = () => { $('#f-vidlist').innerHTML = vidCards(); $('#f-vid').rows = draft.vids.length ? 1 : 2; $('#f-vid').placeholder = draft.vids.length ? '还有别的视频，也可以粘进来' : '在抖音点分享、复制链接，粘贴到这里'; };
const autoName = v => { // 认出来的菜名：填上，分类也跟着选好（自己选过分类就不动）
  const c = guessCat(v); $('#f-name').value = draft.auto = v; if (!draft.d.id && !draft.catSet && S.cats.some(x => x.id === c)) $('#f-cat').value = c; paintShot();
};
const takeVid = () => { // 有链接就收下，顺便猜菜名
  const t = $('#f-vid'), text = t.value.trim(), l = text ? readVids(text) : [], tip = $('#vid-tip');
  tip.textContent = text && !l.length ? '没有找到链接。在抖音点“分享”，再点“复制链接”，然后粘贴过来。' : ''; if (!l.length) return;
  const more = draft.vids.length > 0; // 同一道菜再放一个视频：菜名已经有了，不跟着换
  for (const s of l) if (!draft.vids.some(x => x.u === toVid(s).u) && draft.vids.length < 10) draft.vids.push(toVid(s));
  t.value = ''; paintVids(); const mine = draft, v = draft.vids.find(x => x.u === toVid(l[0]).u);
  const show = s => {
    const n = $('#f-name'), c = namesIn(s); draft.found = Shot.notes(s.text, c); if (c.length && (!n.value.trim() || n.value === draft.auto)) { if (!more || !n.value.trim()) autoName(c[0].name.slice(0, 30)); $('#f-names').innerHTML = namePicks(c, n.value); }
    paintFound();
  };
  show(l[0]); lookUp(l[0]).then(s => { if (!s || draft !== mine || !$('#f-name')) return; if (v) Object.assign(v, toVid(s)); paintVids(); show(s); });
};
const paintFound = () => { // 文案里写了配料和步骤，点一下就填进表里
  const f = draft.found, has = new Set(mixRows().map(rowName)), ing = f ? f.ing.filter(i => !has.has(i[0])) : [], steps = f && !$('#f-steps').value.trim() ? f.steps : [], t = notesText({ ing, steps });
  $('#f-found').innerHTML = t ? `<span class="grow">文案里写了 ${t}</span><button class="pill" data-a="found">一起加上</button>` : ''; $('#f-found').hidden = !t;
};
/* 传截图，自动认配料。字在手机上认，截图不上传 */
let scanTo = null; // 选好截图以后填到哪：null 是现在开着的表单，空字符串是新的一道菜，其他是菜的编号
const pickShots = to => { scanTo = to; $('#pics').click(); };
const SCANNING = { down: p => `第一次用，先下载认字的工具（6 兆），以后就不用了　${Math.round(p * 100)}%`, load: () => '工具准备好了，马上开始', read: (p, s) => s.all > 1 ? `正在认第 ${s.at} 张，一共 ${s.all} 张` : '正在认截图里的字' };
const paintScan = () => {
  const s = draft.scan, box = $('#f-scan'), btn = (t, sub) => `<button class="scanbtn" data-a="scan"><i class="play food">${ICON.scan}</i><span class="grow"><b>${t}</b><small>${sub}</small></span>${ICON.go}</button>`; if (!box) return;
  if (!s) { box.innerHTML = btn('传截图，自动认配料', '抖音、小红书、菜谱的截图都行，可以一次选几张'); return; }
  const pics = s.urls.length ? `<div class="scanpics">${s.urls.map((u, i) => `<button data-a="scanpic" aria-label="放大第${i + 1}张截图"><img src="${u}" alt="第${i + 1}张截图"></button>`).join('')}</div>` : '';
  if (s.busy) { box.innerHTML = `${pics}<p class="scansay" role="status">${SCANNING[s.step](s.p, s)}</p><div class="prog"><i style="width:${Math.round((s.at - 1 + (s.step === 'read' ? s.p : 0)) / s.all * 92 + (s.step === 'down' ? s.p * 6 : 4))}%"></i></div>`; return; }
  const got = notesText({ ing: s.added, steps: s.steps }), all = s.rows.length ? `<details ${got ? '' : 'open'}><summary>认出来的全部文字（点一行，就加进配料）</summary><div class="picks">${s.rows.map((t, i) => `<button data-a="scanrow" data-id="${i}">${h(t)}</button>`).join('')}</div></details>` : '';
  box.innerHTML = `${pics}<p class="scansay" role="status">${s.old ? '这台手机的系统旧了点，网页里认不了字。可以在相册里长按截图上的字，点“拷贝”，再粘贴到下面的“现成的文案”里。' : s.fail || (got ? `<b>认出 ${got}，已经填好。</b>对着截图看一遍，错的直接改。` : s.dup ? '这些配料都已经有了。' : s.rows.length ? '没找到配料。下面是认出来的字，点一下可以加进去。' : '没认出字来，换一张清楚点的试试。')}</p>${all}<div class="scanend">${got ? '<button class="pill" data-a="unscan">撤掉这次的</button>' : ''}${s.old ? '' : `<button class="pill" data-a="scan">${got ? '再传一张' : '重新选截图'}</button>`}</div>`;
};
const scanPics = async files => {
  const l = files.filter(f => /^image\//.test(f.type) || !f.type).slice(0, 9); if (!l.length) return toast('请选图片');
  if (scanTo !== null || !$('#f-scan')) editSheet(scanTo || ''); scanTo = null; const mine = draft; if (mine.scan?.busy) return toast('上一批还没认完');
  for (const u of mine.scan?.urls || []) URL.revokeObjectURL(u);
  const s = mine.scan = { urls: l.map(f => URL.createObjectURL(f)), all: l.length, at: 1, step: 'load', p: 0, busy: true, rows: [], added: [], steps: [], old: !Shot.ok() }, box = $('#f-scan'), gone = () => draft !== mine || $('#f-scan') !== box;
  if (s.old) { s.busy = false; paintScan(); $('#f-text').open = true; return; }
  paintScan(); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const read = []; let t = 0;
  for (const [i, f] of l.entries()) {
    s.at = i + 1; s.p = 0; if (s.step === 'read') paintScan();
    try { read.push(await Shot.scan(f, (step, p) => { if (gone()) return; const now = Date.now(), change = step !== s.step; s.step = step; s.p = p; if (change || now - t > 120) { t = now; const bar = !change && box.querySelector('.prog i'); if (bar && step === 'read') bar.style.width = `${Math.round((s.at - 1 + p) / s.all * 92 + 4)}%`; else paintScan(); } })); }
    catch (e) { if (gone()) break; if (!read.length || !/image/.test(e.message)) s.fail = e.message === 'image' ? '这张图片打不开，换一张试试。' : /download|fetch|Load failed|network/i.test(e.message) ? '认字的工具没下载下来，检查一下网络，再试一次。' : '这次没认出来，再试一次，或者换一张小一点的截图。'; if (!/image/.test(e.message)) break; }
    if (gone()) break;
  }
  if (gone()) { Shot.stop(); for (const u of s.urls) URL.revokeObjectURL(u); return; }
  s.busy = false; if (read.length) { s.fail = ''; takeRead(s, Shot.parse(read, [...S.dishes, ...LIB.values()].map(d => d.name))); } paintScan(); paintFound();
};
const takeRead = (s, r) => { // 认出来的填进表单：配料加在后面，菜名和做法只在还空着的时候填
  const n = $('#f-name'), f = $('#f-steps'), auto = !n.value.trim() || n.value === draft.auto; s.rows = r.rows.flatMap(t => t.length > 22 ? t.split(/[，。；;！!？?]/) : [t]).map(t => t.trim()).filter(t => t.length > 1 && /[\u4e00-\u9fff]/.test(t)).slice(0, 80);
  if (auto && r.names[0]) { autoName(s.name = r.names[0].name.slice(0, 30)); $('#f-names').innerHTML = namePicks(r.names, n.value); }
  for (const [a, q] of r.ing) { const row = putMix(a, q, sideOf(a)); if (row) { row.classList.add('fresh'); s.added.push([a, q]); } else s.dup = true; } paintMix();
  if (r.steps.length && !f.value.trim()) { f.value = r.steps.join('\n'); s.steps = r.steps; }
  paintShot();
};
const linkSheet = id => {
  const d = dish(id); if (!d) return closeSheet();
  sheet(`${h(d.name)}的抖音视频`, `<div class="dy"><label for="l-text"><i class="play">${ICON.play}</i>把链接粘贴到这里</label><textarea id="l-text" rows="4" placeholder="长按这里，点“粘贴”"></textarea><p class="bad" id="l-tip" role="alert"></p></div><h3>链接从哪里来</h3><ol class="howto"><li>在抖音打开视频，点“分享”</li><li>点“复制链接”</li><li>回到这里，长按上面的框，点“粘贴”</li></ol>`, `<button class="pill" data-a="back" data-id="${h(id)}">返回</button><button class="pill full" style="flex:2" data-a="addvid!" data-id="${h(id)}">放进这道菜</button>`);
};
let draft = null; // 正在填的表单里的照片：undefined 是没动过，字符串是新照片
const paintShot = () => { // 没有自己的照片时，图片跟着菜名和分类变
  const e = $('#shot'); if (!e || draft.photo !== undefined || coverOf(draft.d)) return;
  const x = dishArt({ name: $('#f-name').value.trim(), cat: $('#f-cat').value }); if (e.dataset.x !== x) { e.dataset.x = x; e.innerHTML = x; }
};
const editSheet = id => {
  const d = dish(id) || { id: '', name: '', cat: curCat && S.cats.some(c => c.id === curCat) ? curCat : S.cats[0].id, love: 52, star: 5, desc: '', ing: [], steps: [], vids: [], lv: 0 };
  draft = { d, photo: undefined, vids: structuredClone(d.vids) };
  sheet(id ? '编辑菜谱' : '添加菜品', `<div class="dy"><label for="f-vid"><i class="play">${ICON.play}</i>抖音链接</label><div id="f-vidlist"></div><textarea id="f-vid" rows="2"></textarea><p class="bad" id="vid-tip" role="alert"></p><div class="found" id="f-found" hidden></div></div>
<div class="topline"><button class="photo sq" data-a="shoot" aria-label="换封面"><span class="pic" id="shot">${id ? picOf(d) : dishArt(d)}</span><span class="cam">${ICON.camera}换封面</span></button><div><label class="f">菜名<input id="f-name" maxlength="30" value="${h(d.name)}" placeholder="比如：红烧排骨"></label><div id="f-names"></div><label class="f">分类<select id="f-cat">${S.cats.map(c => `<option value="${h(c.id)}" ${c.id === d.cat ? 'selected' : ''}>${h(c.name)}</option>`).join('')}</select></label></div></div>
<section class="scan" id="f-scan"></section>
${mixBox(d.ing, 0)}${mixBox(d.ing, 1)}
<details class="bulk" id="f-text"><summary>有现成的文案？整段粘进来，自动分好</summary><textarea id="f-bulk" rows="4" placeholder="五花肉500克，生抽两勺，盐少许"></textarea><button class="pill" data-a="bulk">分成食材和辅料</button></details>
<label class="f">做法（一行一步）<textarea id="f-steps" rows="6" placeholder="排骨焯水&#10;炒糖色">${h(d.steps.join('\n'))}</textarea></label>
<div class="pair"><label class="f">爱心价<input id="f-love" type="number" inputmode="numeric" min="0" max="99999" value="${h(d.love)}"></label><label class="f">一句话介绍<input id="f-desc" maxlength="80" value="${h(d.desc)}" placeholder="可以不写"></label></div>
<div class="f t">熟练度<div class="chips" id="f-lv" style="margin-top:6px">${LV.map((t, i) => `<button type="button" data-a="lv" data-id="${i}" class="${d.lv === i ? 'on' : ''}">${t}</button>`).join('')}</div></div>
<div class="f t">推荐几颗星${starBtns(d.star, 'edit')}<p class="sub">有人打分以后，就按打的分来算。</p></div>`,
    `<button class="pill full" data-a="save!" data-id="${h(id || '')}">保存</button>`, id ? `<button class="tool red" data-a="del" data-id="${h(id)}">${ICON.trash}删除</button>` : '');
  paintVids(); paintScan(); paintMix(); draft.start = formNow();
};
const leave = () => { if ($('#sheet').open && $('#f-steps') && formNow() !== draft.start) ask('还没保存', '现在关掉，刚才填的就没了。', '不要了', closeSheet); else closeSheet(); };
// 去抖音看视频时，手机可能把这个网页清掉：离开时把没写完的菜谱存一份，回来接着写
const FORM = ['f-name', 'f-cat', 'f-love', 'f-desc', 'f-steps', 'f-vid', 'f-bulk'];
const formNow = () => JSON.stringify([FORM.map(i => $('#' + i).value), readMix(), draft.vids, $('[data-rate=edit]').dataset.v, $('#f-lv .on').dataset.id, draft.photo]);
const keepForm = () => {
  try {
    if (!$('#sheet').open || !$('#f-steps')) return localStorage.removeItem('form');
    localStorage.setItem('form', JSON.stringify({ n: 2, id: draft.d.id, at: Date.now(), v: FORM.map(i => $('#' + i).value), mix: readMix(), vids: draft.vids, star: $('[data-rate=edit]').dataset.v, lv: $('#f-lv .on').dataset.id, photo: draft.photo, y: $('#sheet .body').scrollTop }));
  } catch { /* 存不下就算了 */ }
};
const reopenForm = () => {
  try {
    const f = JSON.parse(localStorage.getItem('form')); localStorage.removeItem('form');
    if (f?.n !== 2 || Date.now() - f.at > 864e5 || (f.id && !dish(f.id))) return;
    editSheet(f.id); FORM.forEach((k, i) => { $('#' + k).value = f.v[i]; }); if (!$('#f-cat').value) $('#f-cat').selectedIndex = 0;
    draft.vids = f.vids; draft.catSet = true; paintVids(); for (const k of [0, 1]) $(`[data-mix="${k}"] .rows`).innerHTML = f.mix.filter(i => i[2] === k).map(i => mixRow(k, i[0], i[1])).join('') || mixRow(k); paintMix();
    const r = $('[data-rate=edit]'); r.dataset.v = clamp(f.star, 1, 5); [...r.children].forEach((c, i) => c.classList.toggle('on', i < Math.round(r.dataset.v))); A.lv($(`#f-lv [data-id="${f.lv | 0}"]`));
    if (okPhoto(f.photo)) { draft.photo = f.photo; $('#shot').innerHTML = `<img src="${h(f.photo)}" alt="">`; } else paintShot();
    $('#sheet .body').scrollTop = f.y; toast('接着写上次没存的');
  } catch { /* 没有就算了 */ }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) keepForm(); }); window.addEventListener('pagehide', keepForm);
const manageSheet = () => sheet('管理分类', `<p class="sub">点名字就能改。标成“必选”的分类，下单时没点会提醒。</p>${S.cats.map((c, i) => `<div class="catrow"><input data-catname="${h(c.id)}" value="${h(c.name)}" maxlength="8" aria-label="分类名"><button class="must" data-a="must" data-id="${h(c.id)}" aria-pressed="${c.must}">必选</button><button data-a="mv" data-id="${h(c.id)}" data-n="-1" ${i ? '' : 'disabled'} aria-label="上移${h(c.name)}">${ICON.up}</button><button data-a="mv" data-id="${h(c.id)}" data-n="1" ${i < S.cats.length - 1 ? '' : 'disabled'} aria-label="下移${h(c.name)}">${ICON.down}</button><button data-a="rmcat" data-id="${h(c.id)}" aria-label="删除${h(c.name)}">${ICON.trash}</button></div>`).join('')}`, '<button class="pill" data-a="addcat">新增分类</button><button class="pill full" data-a="close">好了</button>');
const foodSheet = id => {
  const f = S.fridge.find(x => x.id === id) || { name: '', qty: '', exp: '' };
  sheet(id ? '修改食材' : '放入食材', `<label class="f">食材<input id="g-name" maxlength="20" value="${h(f.name)}" placeholder="比如：鸡蛋"></label><div class="pair"><label class="f">数量<input id="g-qty" maxlength="20" value="${h(f.qty)}" placeholder="10个"></label><label class="f">到期日<input id="g-exp" type="date" value="${h(f.exp)}"></label></div>`, `<button class="pill full" data-a="food!" data-id="${h(id || '')}">保存</button>`);
};
const profileSheet = () => { draft = { d: { id: '_ava' }, photo: undefined }; sheet('厨房资料', `<button class="photo" data-a="shoot"><span class="big" id="shot" style="width:130px;aspect-ratio:1;margin:auto">${avaHtml()}</span><span class="cam" style="right:calc(50% - 60px)">${ICON.camera}换头像</span></button><label class="f">厨房名字<input id="p-name" maxlength="16" value="${h(S.name)}"></label><label class="f">介绍<input id="p-slogan" maxlength="50" value="${h(S.slogan)}"></label><label class="f">忌口和不爱吃的<input id="p-avoid" maxlength="100" value="${h(S.avoid)}" placeholder="香菜、花生"></label><label class="f">常看的抖音博主<input id="p-chef" maxlength="20" value="${h(S.chef)}" placeholder="搜菜时会带上名字"></label><p class="sub" style="margin-top:6px">忌口有好几样的话，用顿号隔开。</p>`, '<button class="pill full" data-a="profile!">保存</button>'); };

let shareText = '';
const shareSheet = (title, text, tip) => {
  shareText = text;
  sheet(title, `<div class="msg">${h(text)}</div><p class="sub" style="margin-top:10px">${tip}</p>`, `${navigator.share && !inFrame ? '<button class="pill" data-a="share">分享</button>' : ''}<button class="pill full" data-a="copy">复制，去微信粘贴</button>`);
};
const copy = async t => {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* 微信里常常没有剪贴板权限，用老办法 */ }
  const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;top:0;opacity:0'; ($('#sheet').open ? $('#sheet') : document.body).append(a); a.select(); a.setSelectionRange(0, t.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* 下面会提示 */ } a.remove(); return ok;
};

/* ---------- 链接里带数据：没有服务器，也能把菜单和订单发给对方 ---------- */
const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
const pack = async o => {
  let b = new TextEncoder().encode(JSON.stringify(o)), k = 'j';
  try { b = await pipe(b, new CompressionStream('deflate-raw')); k = 'z'; } catch { /* 老手机不支持压缩，链接会长一些 */ }
  let s = ''; for (const c of b) s += String.fromCharCode(c);
  return k + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unpack = async t => {
  let b = Uint8Array.from(atob(t.slice(1).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  if (t[0] === 'z') b = await pipe(b, new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(b));
};
const linkFor = async o => `${location.origin}${location.pathname}#x=${await pack(o)}`;
const bare = d => { const { id, cat, name, love, star, desc, vids, lv, ing, steps } = d; return { id, cat, name, love, star, desc, vids, lv, ing, steps }; };
const menuPack = () => {
  const base = new Map(MENU.map(d => [d.id, JSON.stringify(bare(d))]));
  return { k: 'm', name: S.name, slogan: S.slogan, cats: S.cats, set: S.dishes.map(bare).filter(d => base.get(d.id) !== JSON.stringify(d)), gone: S.gone };
};
const invite = async () => {
  const msg = `${S.name}开张啦，想吃什么随便点～`;
  if (ONLINE) return shareSheet('邀请下单', `${msg}\n${location.origin}${location.pathname}`, '第一次打开要输口令，口令最好当面告诉 TA。之后两台手机会自动同步。');
  if (!canLink) return shareSheet('邀请下单', msg, '这是预览版，链接要等网页正式上线后才有。');
  const u = await linkFor(menuPack());
  shareSheet('邀请下单', `${msg}\n${u}`, u.length > 6000 ? '自己加的菜比较多，链接很长。如果微信里点不开，改用“我的”里的备份文件发过去。' : '对方点开就是你现在的菜单，点好后把订单链接发回给你。自己拍的照片不会跟着链接走。');
};
const tell = async o => {
  const list = o.items.map(i => `${i.name} ×${i.n}`).join('\n'), when = dayName(o.date) + MEALS[o.meal];
  const text = [`【点菜】${when}想吃：\n${list}${o.note ? `\n备注：${o.note}` : ''}`, `收到！${when}正在做：\n${list}`, `开饭啦！\n${list}`, `【评价】${when}\n${o.items.map(i => `${i.name} ${'★'.repeat(i.rate || 0)}`).join('\n')}`][o.status];
  shareSheet(['发给大厨', '告诉 TA', '喊 TA 吃饭', '发给大厨'][o.status], ONLINE ? `${text}\n${location.origin}${location.pathname}` : canLink ? `${text}\n${await linkFor({ k: 'o', o })}` : text, ONLINE ? '已经同步到对方那里了。TA 没开着网页的话，去微信喊一声。' : canLink ? '对方点开链接，这单就会出现或更新在 TA 的订单里。' : '这是预览版，链接要等网页正式上线后才有。');
};
const finish = o => { for (const i of o.items) { const d = dish(i.id); if (d) { d.sold += i.n; d.lv ||= 1; } } }; // 开饭了，就算做过
const applyRates = o => { // 编号由订单和菜决定，同一单不会算两遍
  for (const i of o.items) { const id = `${o.id}-${i.id}`.slice(0, 40); if (dish(i.id) && i.rate && !S.rates.some(x => x.id === id)) S.rates.push({ id, dish: i.id, d: day(), r: Math.round(i.rate), w: o.w, t: '' }); }
};
let incoming = null;
const readHash = async () => {
  const m = location.hash.match(/^#x=([jz][\w-]+)/); if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  let x; try { x = await unpack(m[1]); } catch { return toast('链接不完整，请对方重新发一次'); }
  if (x?.k === 'o') {
    const o = cleanOrder(x.o); if (!o || !o.items.length) return toast('这个订单读不出来');
    const old = S.orders.find(y => y.id === o.id); tab = 'orders'; orderTag = 0;
    if (!old) { S.orders.push(o); if (o.status >= 2) finish(o); if (o.status === 3) applyRates(o); }
    else if (o.status > old.status && old.status >= 0) { if (old.status < 2 && o.status >= 2) finish(o); if (o.status === 3) applyRates(o); Object.assign(old, { status: o.status, items: o.items, w: o.w }); }
    save(); render(); orderSheet(o.id); toast(!old ? '收到新订单' : '订单是最新的了');
  } else if (x?.k === 'm') {
    const cats = arr(x.cats).map(cleanCat).filter(Boolean), set = arr(x.set).map(cleanDish).filter(Boolean); if (!cats.length) return toast('这个菜单读不出来');
    incoming = { name: str(x.name, 20), slogan: str(x.slogan, 60), cats, set, gone: arr(x.gone).filter(okId) };
    if (!S.orders.length && same(S.dishes, fresh().dishes)) { takeMenu(); toast('菜单准备好了，点菜吧'); }
    else ask('收到新菜单', `更新成“${h(incoming.name)}”的最新菜单吗？你的订单和照片会保留。`, '更新', () => { takeMenu(); toast('菜单更新好了'); });
  }
};
const takeMenu = () => {
  const m = incoming, put = new Map(S.dishes.map(d => [d.id, d])), changed = new Set(m.set.map(d => d.id));
  for (const d of MENU) if (!changed.has(d.id)) put.set(d.id, { ...structuredClone(d), ...blank(), ...pickStats(put.get(d.id)) });
  for (const d of m.set) put.set(d.id, { ...d, ...blank(), ...pickStats(put.get(d.id)) });
  for (const g of m.gone) put.delete(g);
  const oldCats = S.cats; S.name = m.name || S.name; S.slogan = m.slogan; S.gone = m.gone; S.dishes = [...put.values()];
  S.cats = [...m.cats, ...oldCats.filter(c => !m.cats.some(n => n.id === c.id) && S.dishes.some(d => d.cat === c.id))];
  for (const d of S.dishes) if (!S.cats.some(c => c.id === d.cat)) d.cat = S.cats[0].id;
  tab = 'kitchen'; sub = 'menu'; save(); render();
};
const pickStats = d => d ? { sold: d.sold, rs: d.rs, rn: d.rn, log: d.log, cover: d.cover } : {};

/* ---------- 删菜：删掉的先留在手边，点“撤销”就拿回来 ---------- */
let undoFn = null, undoT;
const offerUndo = (msg, fn) => { undoFn = fn; $('#undo').innerHTML = `<span>${msg}</span><button data-a="undo">撤销</button>`; $('#undo').hidden = false; clearTimeout(undoT); undoT = setTimeout(noUndo, 12000); };
const noUndo = () => { undoFn = null; $('#undo').hidden = true; };
const removeDishes = ids => { // 照片先不删，过一个月由 sweep 清理
  const out = new Set(ids), old = { gone: S.gone, cart: S.cart }, cut = {}, n = S.dishes.length;
  for (const k of ['dishes', 'shots', 'rates']) { const dead = x => out.has(k === 'dishes' ? x.id : x.dish); cut[k] = S[k].filter(dead); S[k] = S[k].filter(x => !dead(x)); }
  if (n === S.dishes.length) return;
  S.gone = [...new Set([...S.gone, ...ids])]; S.cart = Object.fromEntries(Object.entries(S.cart).filter(([id]) => !out.has(id)));
  picked = null; save(); closeSheet(); render();
  offerUndo(cut.dishes.length > 1 ? `删掉了 ${cut.dishes.length} 道菜` : `删掉了${h(cut.dishes[0].name)}`, () => {
    for (const k of ['dishes', 'shots', 'rates']) S[k].push(...cut[k].filter(x => !S[k].some(y => y.id === x.id)));
    for (const d of cut.dishes) { if (!S.cats.some(c => c.id === d.cat)) d.cat = S.cats[0].id; if (old.cart[d.id]) S.cart[d.id] = old.cart[d.id]; }
    S.gone = S.gone.filter(g => !out.has(g) || old.gone.includes(g)); save(); render(); passPhotos(); toast('都拿回来了');
  });
};
const takeIdea = d => { // 把自带的菜放进菜单
  const n = { ...structuredClone(d), ...blank() }; if (!S.cats.some(c => c.id === n.cat)) n.cat = S.cats[0].id;
  S.dishes.push(n); S.gone = S.gone.filter(g => g !== d.id);
};

/* ---------- 随机选 ---------- */
let luck = [], luckMode = 1, luckT;
const rnd = a => a[Math.random() * a.length | 0];
const roll = () => {
  const ok = S.dishes.filter(d => !avoidHit(d).length), pool = ok.length ? ok : S.dishes, musts = S.cats.filter(c => c.must).map(c => c.id), light = ['fruit', 'sweet', 'noodle', 'congee', ...musts];
  const known = pool.filter(d => d.lv), unknown = pool.filter(d => !d.lv);
  if (luckMode === 1) return [rnd(known.length ? known : pool)];
  if (luckMode === 2) { const more = [...LIB.values()].filter(d => !dish(d.id) && !avoidHit(d).length); return [rnd(unknown.length ? unknown : more.length ? more : pool)]; } // 菜单里没有没做过的，就从“学菜”里挑
  const out = [], staple = pool.filter(d => musts.includes(d.cat)); if (staple.length) out.push(rnd(staple));
  const mains = pool.filter(d => !light.includes(d.cat)); while (out.length < 3 && mains.length) { const d = mains.splice(Math.random() * mains.length | 0, 1)[0]; if (!out.some(o => o.cat === d.cat) || mains.length < 3) out.push(d); }
  return out.length ? out : [rnd(pool)];
};
const luckSheet = done => {
  sheet('今天吃什么', `<div class="chips" style="justify-content:center">${[[1, '会做的'], [2, '学道新的'], [3, '配一桌']].map(([n, t]) => `<button data-a="luckmode" data-id="${n}" class="${luckMode === n ? 'on' : ''}">${t}</button>`).join('')}</div><div class="spin" style="margin-top:18px"><div class="pics ${luck.length > 1 ? 'many' : ''}">${luck.map(d => `<div class="pic">${picOf(d)}</div>`).join('')}</div><h3>${h(luck.map(d => d.name).join('、'))}</h3><p class="sub">${done ? '就决定是你了' : '正在挑…'}</p></div>`, `<button class="pill" data-a="lucky" ${done ? '' : 'disabled'}>换一个</button><button class="pill full" data-a="lucky!" ${done ? '' : 'disabled'}>就吃这个</button>`);
};
const spin = () => {
  if (!S.dishes.length) return toast('菜单还是空的');
  clearInterval(luckT); let k = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 8;
  luck = roll(); luckSheet(k <= 1); if (k <= 1) return;
  luckT = setInterval(() => { if (!$('#sheet').open || !$('.spin')) return clearInterval(luckT); luck = roll(); if (--k <= 0) clearInterval(luckT); luckSheet(k <= 0); }, 110);
};

/* ---------- 点击都从这里走 ---------- */
const A = {
  tab: b => { tab = b.dataset.id; query = null; picked = null; ideaMore = 0; render(); }, sub: b => { sub = b.dataset.id; tab = 'kitchen'; query = null; render(); },
  close: leave, no: () => $('#ask').close(), yes: () => { $('#ask').close(); const f = askYes; askYes = null; f?.(); },
  cat: b => { if (query !== null) { query = null; render(); } const s = $(`section[data-cat="${b.dataset.id}"]`); if (!s) return; lockSpy = Date.now() + 700; $('#list').scrollTo({ top: s.offsetTop, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); markCat(b.dataset.id); },
  search: () => { sub = 'menu'; listTop = $('#list')?.scrollTop || listTop; query = ''; render(); $('#q').focus(); }, unsearch: () => { query = null; render(); },
  inc: b => { S.cart[b.dataset.id] = Math.min(99, (S.cart[b.dataset.id] || 0) + 1); save(); paintCart(); if (b.closest('[data-cartstep]')) keepNote(cartSheet); },
  dec: b => { const id = b.dataset.id; if (!(--S.cart[id] > 0)) delete S.cart[id]; save(); paintCart(); if (b.closest('[data-cartstep]')) keepNote(cartSheet); },
  dish: b => { scale = 1; dishSheet(b.dataset.id); }, want: b => { S.cart[b.dataset.id] = (S.cart[b.dataset.id] || 0) + 1; save(); closeSheet(); paintCart(); toast('已经放进购物车'); },
  only: b => { only = +b.dataset.id; listTop = 0; $('#list').scrollTop = 0; render(); },
  scale: b => { scale = +b.dataset.n; const y = $('#sheet .body').scrollTop; dishSheet(b.dataset.id); $('#sheet .body').scrollTop = y; },
  vidcopy: async b => { const v = dish(b.dataset.id)?.vids[b.dataset.n]; if (v) toast(await copy(`复制打开抖音，看看${vidText(v)}`) ? '复制好了，打开抖音就能看' : '复制不了，点“去看”试试'); },
  hunt: async b => { const w = b.dataset.id || $('#hunt-in').value.trim(); if (!w) { $('#hunt-in').focus(); return toast('写一下想做什么菜'); } const kw = searchWords({ name: w }); const ok = await copy(kw);
    sheet('去抖音搜', `<div class="msg">${h(kw)}</div><p style="margin-top:12px">${ok ? '已经复制好了。打开抖音，点右上角的搜索，粘贴就行。' : '复制不了，请照着上面的字去抖音搜。'}</p><p class="sub" style="margin-top:8px">找到合适的视频后，点分享、复制链接，回来贴到“学菜”里。</p>`, `<a class="pill" href="https://www.douyin.com/search/${encodeURIComponent(kw)}" target="_blank" rel="noopener noreferrer">用网页打开</a><button class="pill full" data-a="close">知道了</button>`); },
  grab: () => grabSheet($('#share-in').value),
  'grab!': () => {
    const name = $('#grab-name').value.trim(); if (!name) { $('#grab-name').focus(); return toast('写个菜名'); }
    const v = grabbed.s.url ? toVid(grabbed.s) : null, idea = libByName(name), notes = $('#grab-notes input').checked && !$('#grab-notes').hidden ? grabbed.notes : null;
    let d = S.dishes.find(x => x.name === name);
    if (!d) {
      const cat = idea ? idea.cat : guessCat(name), id = idea ? idea.id : uid();
      d = { ...(idea ? structuredClone(idea) : { love: 52, star: 5, desc: '', tag: '', ing: [], steps: [] }), id, name, cat: S.cats.some(c => c.id === cat) ? cat : S.cats[0].id, vids: [], lv: 0, ...blank() };
      S.dishes.push(d); S.gone = S.gone.filter(g => g !== id);
    }
    if (v && !d.vids.some(x => x.u === v.u)) d.vids = [...d.vids, v].slice(-10);
    if (notes?.ing.length) d.ing = notes.ing.map(([n, q]) => [n, q, sideOf(n)]); if (notes?.steps.length) d.steps = notes.steps;
    save(); closeSheet(); render(); if ($('#share-in')) $('#share-in').value = ''; toast(`${name}存好了`);
  },
  name: b => { const n = $('#grab-name') || $('#f-name'); n.value = b.dataset.id; for (const x of b.parentElement.children) x.classList.toggle('on', x === b); if ($('#grab-tip')) paintGrab(); else autoName(b.dataset.id); },
  found: () => { const { n } = putNotes(draft.found); paintFound(); toast(`加好了${n ? ` ${n} 样` : ''}，看看有没有多余的`); },
  scan: () => pickShots(null), scannew: () => pickShots(''), scanfor: b => pickShots(b.dataset.id), scanpic: b => b.classList.toggle('big'),
  scanrow: b => { // 点一行认出来的字，加进配料；已经加过的再点一下就去掉
    const s = draft.scan, t = s.rows[b.dataset.id], l = Shot.items(t, true), y = b.getBoundingClientRect().top, add = (l.length ? l : [parseIng(t.slice(0, 40))]).map(([n, q]) => putMix(n, q, sideOf(n))).filter(Boolean); if (!add.length) return toast('这一行的已经有了');
    for (const r of add) r.classList.add('fresh'); b.classList.add('on'); paintMix(); $('#sheet .body').scrollTop += b.getBoundingClientRect().top - y; toast(`加了${add.map(rowName).join('、')}`);
  },
  unscan: () => { const s = draft.scan, names = new Set(s.added.map(i => i[0])); for (const r of mixRows()) if (r.classList.contains('fresh') && names.has(rowName(r))) A.mixdel(r); const f = $('#f-steps'), n = $('#f-name'); if (s.steps.length && f.value === s.steps.join('\n')) f.value = ''; if (s.name && n.value === s.name && !draft.d.name) { n.value = ''; $('#f-names').innerHTML = ''; if (!draft.catSet) $('#f-cat').value = draft.d.cat; } for (const u of s.urls) URL.revokeObjectURL(u); draft.scan = null; paintScan(); paintShot(); },
  bulk: () => {
    const t = $('#f-bulk').value, f = Shot.notes(t), list = f.ing.length ? f.ing : Shot.items(Shot.mend(t), true), ing = list.length ? list : pickFrom(t); if (!ing.length && !f.steps.length) return toast('没找到配料，检查一下文案');
    const { n, steps } = putNotes({ ing, steps: f.steps }); $('#f-bulk').value = ''; toast(n || steps ? `分好了${n ? ` ${n} 样` : ''}${steps ? `，还有 ${steps} 步做法` : ''}，看看有没有多余的` : '这些都已经有了');
  },
  quick: b => { // 点一下加上，没改过用量的话再点一下就去掉
    const y = b.getBoundingClientRect().top, [n, q] = b.dataset.id.split(' '), had = mixRows().find(r => rowName(r) === n);
    if (had && rowQty(had) !== q) { flash(had); return toast(`${n}已经有了，直接改数量`); }
    const r = had ? A.mixdel(had) : putMix(n, q, sideAt(b)); paintMix();
    $('#sheet .body').scrollTop += b.getBoundingClientRect().top - y; if (r) flash(r); // 这排按钮留在手指底下，方便接着点
  },
  mixadd: b => { const box = b.previousElementSibling; let r = [...box.children].find(x => !rowName(x)); if (!r) { box.insertAdjacentHTML('beforeend', mixRow(sideAt(b))); r = box.lastElementChild; } r.querySelector('.n').focus(); flash(r); },
  mixdel: b => { const r = b.closest('.mixrow'), box = r.parentElement, k = sideAt(r); r.remove(); if (!box.children.length) box.innerHTML = mixRow(k); paintMix(); },
  amt: b => { const r = b.closest('.mixrow'); tidyRow(r); r.querySelector('.q').value = stepQty(rowQty(r), +b.dataset.n) || startQty(rowName(r), sideAt(r)); paintMix(); },
  viddel: b => { draft.vids.splice(b.dataset.id, 1); paintVids(); },
  addvid: b => linkSheet(b.dataset.id),
  'addvid!': b => {
    const d = dish(b.dataset.id), l = readVids($('#l-text').value); if (!d) return closeSheet(); if (!l.length) { $('#l-tip').textContent = '没有找到链接，按下面的步骤再复制一次。'; return $('#l-text').focus(); }
    const add = l.map(toVid).filter(v => !d.vids.some(x => x.u === v.u)); d.vids = [...d.vids, ...add].slice(-10); save(); render(); dishSheet(d.id); toast(add.length ? '视频放好了' : '这个视频已经有了');
  },
  who: b => { who = b.dataset.id; A.lv(b); try { localStorage.setItem('who', who); } catch { /* 下次再选 */ } },
  score: b => scoreSheet(b.dataset.id, +b.dataset.n), rescore: b => { const x = S.rates.find(x => x.id === b.dataset.id); if (x) scoreSheet(x.dish, x.r, x); },
  stag: b => { const t = $('#s-text'), l = splitTags(t.value), on = l.includes(b.dataset.id); t.value = on ? l.filter(x => x !== b.dataset.id).join('、') : (t.value.trim() ? t.value.trim().replace(/[，,、。]$/, '') + '、' : '') + b.dataset.id; b.classList.toggle('on', !on); },
  'score!': b => {
    const id = b.dataset.id, x = { r: +$('[data-rate=score]').dataset.v, w: who, t: $('#s-text').value.trim() }, old = S.rates.find(y => y.id === b.dataset.n); if (!dish(id)) return closeSheet();
    if (old) Object.assign(old, x); else S.rates.push({ id: uid(), dish: id, d: day(), ...x }); save(); render(); dishSheet(id); toast('打好了');
  },
  unscore: b => ask('删除这条评价？', '分数也会跟着重新算。', '删除', () => { const x = S.rates.find(y => y.id === b.dataset.id); S.rates = S.rates.filter(y => y !== x); save(); render(); x ? dishSheet(x.dish) : closeSheet(); }),
  lv: b => [...b.parentElement.children].forEach(c => c.classList.toggle('on', c === b)),
  cook: b => { const go = () => { cook = { id: b.dataset.id, i: 0, k: scale, at: Date.now() }; cookSheet(); render(); stayOn(); }; if (cook && cook.id !== b.dataset.id && dish(cook.id)) ask('换一道做？', `${h(dish(cook.id).name)}还没做完，进度会清掉。`, '换', go); else if (cook?.id === b.dataset.id) A.resume(); else go(); },
  resume: () => { cookSheet(); stayOn(); }, nextstep: () => { cook.i++; cookSheet(); }, prev: () => { cook.i--; cookSheet(); },
  quit: () => { cook = null; keepCook(); closeSheet(); render(); }, done: () => doneSheet(),
  timer: b => { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* 没有声音也能计时 */ } timers.push({ end: Date.now() + b.dataset.n * 1000, label: `${b.dataset.id} ${b.textContent.replace('计时 ', '')}`, rang: false }); tick ||= setInterval(paintTimers, 500); paintTimers(); toast('开始计时，别锁屏'); },
  untime: b => { timers.splice(b.dataset.id, 1); paintTimers(); },
  salt: b => { A.lv(b); const v = +b.dataset.id, d = dish(cook?.id), hit = d ? d.ing.filter(i => SALTY.test(i[0]) && scaleQty(i[1], 2) !== i[1]) : []; $('#d-fix').hidden = !v || !hit.length; $('#d-fix span').textContent = `下次把${hit.map(i => i[0]).join('、')}${v > 0 ? '少放' : '多放'}两成`; },
  'done!': () => {
    const d = dish(cook?.id); if (!d) return closeSheet(); const s = +$('#d-salt .on').dataset.id, k = s > 0 ? .8 : 1.2;
    if (s && !$('#d-fix').hidden && $('#d-auto').checked) d.ing = d.ing.map(([n, q, side]) => { if (!SALTY.test(n)) return [n, q, side]; const m = q.match(/^(\d+(?:\.\d+)?)(\s*(?:克|毫升|g|ml).*)$/i); return [n, m ? Math.max(.5, Math.round(m[1] * k * 2) / 2) + m[2] : scaleQty(q, k), side]; });
    d.log = [...d.log, { d: day(), s, t: $('#d-note').value.trim() }].slice(-20); d.lv = +$('#d-lv .on').dataset.id;
    cook = null; keepCook(); timers = []; awake?.release?.().catch(() => {}); awake = null; save(); closeSheet(); render(); toast('记好了，下次会更好吃'); if (draft.photo) addShots(d.id, [draft.photo]);
  },
  dose: () => doseSheet(), dosekind: b => { doseAt.i = +b.dataset.id; doseSheet(); }, dosetaste: b => { doseAt.t = +b.dataset.id; doseSheet(); },
  cart: () => cartSheet(), pick: b => { pick[b.dataset.k] = +b.dataset.id; keepNote(cartSheet); },
  clear: () => ask('清空已选的菜？', '选好的菜会全部去掉。', '清空', () => { S.cart = {}; save(); closeSheet(); paintCart(); }),
  'order!': () => {
    const o = { id: uid(), ts: Date.now(), date: day(pick.day), meal: pick.meal, note: $('#note').value.trim(), status: 0, items: cartItems().map(x => ({ id: x.d.id, name: x.d.name, n: x.n, love: x.d.love, rate: 0 })) };
    S.orders.push(o); S.cart = {}; note = ''; save(); render(); tell(o);
  },
  order: b => orderSheet(b.dataset.id), otag: b => { orderTag = +b.dataset.id; render(); }, tell: b => tell(S.orders.find(o => o.id === b.dataset.id)),
  next: b => { const o = S.orders.find(x => x.id === b.dataset.id); o.status++; if (o.status === 2) finish(o); save(); render(); orderSheet(o.id); toast(o.status === 1 ? '接单啦，加油大厨' : '开饭啦'); },
  cancel: b => ask('取消这单？', '取消后还能在订单里看到。', '取消订单', () => { S.orders.find(o => o.id === b.dataset.id).status = -1; save(); render(); closeSheet(); }),
  drop: b => ask('删除这条记录？', '删掉就找不回来了。', '删除', () => { S.orders = S.orders.filter(o => o.id !== b.dataset.id); save(); render(); closeSheet(); }),
  again: b => { for (const i of S.orders.find(o => o.id === b.dataset.id).items) if (dish(i.id)) S.cart[i.id] = i.n; save(); render(); cartSheet(); },
  rate: b => rateSheet(b.dataset.id),
  star: b => { const r = b.parentElement; r.dataset.v = b.dataset.n; [...r.children].forEach((c, i) => c.classList.toggle('on', i < b.dataset.n)); if (r.dataset.rate === 'score') $('#s-word').textContent = WORDS[b.dataset.n]; },
  'rate!': b => { const o = S.orders.find(x => x.id === b.dataset.id); document.querySelectorAll('[data-rate]').forEach(r => { const i = o.items.find(x => x.id === r.dataset.rate); if (i) i.rate = +r.dataset.v; }); o.status = 3; o.w = who; applyRates(o); save(); render(); tell(o); },
  new: () => editSheet(''), edit: b => editSheet(b.dataset.id), shoot: () => { const form = draft; pickPhoto(([x]) => { if (draft !== form) return; form.photo = x; if ($('#shot')) $('#shot').innerHTML = `<img src="${h(x)}" alt="">`; }); },
  cover: b => { const d = dish(b.dataset.id); if (coverOf(d) || shotsOf(d.id).length) coverSheet(d.id); else A.newcover(b); },
  newcover: b => { const id = b.dataset.id; pickPhoto(([x]) => setCover(id, x)); }, write: b => { editSheet(b.dataset.id); const y = $('#sheet .body'); y.scrollTop = $('#sheet .mix').getBoundingClientRect().top - y.getBoundingClientRect().top - 6; },
  nocover: b => coverTo(b.dataset.id, '', '换回原来的图了'),
  ascover: b => { const s = S.shots.find(x => x.id === b.dataset.id); if (s) coverTo(s.dish, s.id, '封面换好了'); },
  addpic: b => { const id = b.dataset.id; pickPhoto((l, note) => addShots(id, l, note), true); }, pic: b => picSheet(b.dataset.id), back: b => dishSheet(b.dataset.id),
  forget: b => ask('不等这些照片了？', '会从相册里去掉。对方手机里要是有，也会一起去掉。', '去掉', () => { S.shots = S.shots.filter(s => s.dish !== b.dataset.id || store.has(s.id)); save(); dishSheet(b.dataset.id); }),
  rmpic: b => ask('删除这张照片？', '删掉就找不回来了。', '删除', () => { const id = b.dataset.id, s = S.shots.find(x => x.id === id), d = s && dish(s.dish); S.shots = S.shots.filter(x => x.id !== id); if (d?.cover === id) d.cover = ''; dropUnused([id]); save(); render(); d ? dishSheet(d.id) : closeSheet(); toast('删掉了'); }),
  'save!': b => {
    takeVid(); const name = $('#f-name').value.trim(); if (!name) { $('#f-name').focus(); return toast('先写个菜名'); }
    mixRows().forEach(tidyRow); const id = b.dataset.id || uid(), lost = $('#f-vid').value.trim();
    const n = { ...draft.d, id, name, cat: $('#f-cat').value, love: clamp($('#f-love').value, 0, 99999) | 0, star: +$('[data-rate=edit]').dataset.v, desc: $('#f-desc').value.trim(), vids: draft.vids, lv: +$('#f-lv .on').dataset.id, ing: readMix(), steps: $('#f-steps').value.split('\n').map(s => s.trim()).filter(Boolean) };
    for (const k of Object.keys(blank())) delete n[k]; // 编辑的这会儿，对方可能刚改过这些
    const old = dish(id); if (old) Object.assign(old, n); else S.dishes.push({ ...blank(), ...n });
    const ok = lost ? '保存好了，但抖音那里没找到链接' : '保存好了'; save(); render(); old ? dishSheet(id) : closeSheet(); toast(ok); if (draft.photo) setCover(id, draft.photo, ok); if (!old && $('#list')) { const s = $(`section[data-cat="${n.cat}"]`); if (s) $('#list').scrollTop = s.offsetTop; }
  },
  del: b => { const d = dish(b.dataset.id); if (d) ask(`删除${h(d.name)}？`, delNote([d]), '删除', () => removeDishes([d.id])); },
  tidy: b => { picked = new Set(b.dataset.id ? S.dishes.filter(idle).map(d => d.id) : []); query = null; sub = 'menu'; only = 0; listTop = 0; $('#list').scrollTop = 0; noUndo(); render(); },
  untidy: () => { picked = null; render(); }, tidied: () => { tidied = true; try { localStorage.setItem('tidied', 1); } catch { /* 下次再问一遍 */ } render(); },
  pickset: b => { picked = new Set(S.dishes.filter(d => [!d.lv, true, false][b.dataset.id]).map(d => d.id)); paintPick(); },
  rmpicked: () => { const ds = S.dishes.filter(d => picked.has(d.id)); if (ds.length) ask(ds.length > 1 ? `删除这 ${ds.length} 道菜？` : `删除${h(ds[0].name)}？`, delNote(ds), '删除', () => { A.tidied(); removeDishes(ds.map(d => d.id)); }); },
  undo: () => { const f = undoFn; noUndo(); f?.(); },
  take: b => { const d = LIB.get(b.dataset.id); if (dish(d.id)) return toast('已经在菜单里了'); takeIdea(d); save(); render(); closeSheet(); toast(`${d.name}加进菜单了`); },
  manage: manageSheet, must: b => { const c = S.cats.find(c => c.id === b.dataset.id); c.must = !c.must; save(); render(); manageSheet(); },
  mv: b => { const i = S.cats.findIndex(c => c.id === b.dataset.id), j = i + +b.dataset.n; [S.cats[i], S.cats[j]] = [S.cats[j], S.cats[i]]; const y = $('#sheet .body').scrollTop; save(); render(); manageSheet(); $('#sheet .body').scrollTop = y; },
  rmcat: b => { const id = b.dataset.id, n = S.dishes.filter(d => d.cat === id).length; if (S.cats.length < 2) return toast('至少要留一个分类'); const to = S.cats.find(c => c.id !== id); ask('删除这个分类？', n ? `里面的 ${n} 道菜会移到“${h(to.name)}”。` : '这个分类是空的。', '删除', () => { S.dishes.forEach(d => { if (d.cat === id) d.cat = to.id; }); S.cats = S.cats.filter(c => c.id !== id); save(); render(); manageSheet(); }); },
  addcat: () => { const c = { id: uid(), name: '新分类', must: false }; S.cats.push(c); save(); render(); manageSheet(); const i = $(`[data-catname="${c.id}"]`); i.focus(); i.select(); },
  food: b => foodSheet(b.dataset.id), used: b => { const f = S.fridge.find(x => x.id === b.dataset.id); S.fridge = S.fridge.filter(x => x !== f); save(); render(); toast(`${f.name}用完了`); },
  'food!': b => { const name = $('#g-name').value.trim(); if (!name) return toast('写一下是什么食材'); const f = { id: b.dataset.id || uid(), name, qty: $('#g-qty').value.trim(), exp: $('#g-exp').value }; const i = S.fridge.findIndex(x => x.id === f.id); if (i < 0) S.fridge.push(f); else S.fridge[i] = f; save(); render(); closeSheet(); },
  stock: () => { for (const x of shopping()) if (S.bought[x.n] === day() && !inFridge(x.n)) { S.fridge.push({ id: uid(), name: x.n, qty: x.q.join(' + '), exp: '' }); delete S.bought[x.n]; } save(); render(); toast('都放进冰箱了'); },
  copybuy: async () => toast(await copy(`买菜清单\n${shopping().filter(x => !inFridge(x.n)).map(x => `${x.n} ${x.q.join(' + ')}`).join('\n')}`) ? '清单复制好了' : '复制不了，请截图保存'),
  itag: b => { ideaTag = b.dataset.id; ideaMore = 0; render(); }, ideamore: () => { ideaMore += 8; render(); }, lucky: spin, luckmode: b => { luckMode = +b.dataset.id; spin(); },
  'lucky!': () => { for (const d of luck) if (!dish(d.id)) takeIdea(d); render(); for (const d of luck) S.cart[d.id] = (S.cart[d.id] || 0) + 1; save(); closeSheet(); paintCart(); toast('已经放进购物车'); },
  profile: profileSheet, 'profile!': async () => { S.name = $('#p-name').value.trim() || S.name; S.slogan = $('#p-slogan').value.trim(); S.avoid = $('#p-avoid').value.trim(); S.chef = $('#p-chef').value.trim(); save(); render(); closeSheet(); toast('保存好了'); if (draft.photo) setAva(draft.photo); },
  invite, share: () => navigator.share({ text: shareText }).catch(() => { /* 自己关掉分享面板不算出错 */ }),
  copy: async () => toast(await copy(shareText) ? '复制好了，去微信粘贴' : '复制不了，请长按上面的文字复制'),
  logout: () => ask('退出登录？', '服务器上的内容不会丢。', '退出', async () => {
    try { await post('logout', {}); } catch (e) { if (e.status !== 401) return toast('连不上服务器，稍后再试'); }
    await tx('kv', 'readwrite', s => s.delete('server')).catch(() => {}); location.reload();
  }),
  backup: async () => {
    const u = [...used()], parts = [`{"kitchen":1,"state":${JSON.stringify(S)},"photos":{`]; let n = 0; toast('正在打包…', true);
    for (const id of u) { const b = await readPhoto(id).catch(() => null); if (b) parts.push(new Blob([`${n++ ? ',' : ''}\n"${id}":"${await dataUrl(b)}"`])); } // 一张照片一行，恢复时可以一行一行读
    const miss = u.length - n, name = `小厨房备份-${day()}.json`, file = new File([...parts, '\n}}'], name, { type: 'application/json' }); hush();
    if (navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
    toast(/MicroMessenger/i.test(navigator.userAgent) ? '微信里存不了文件，请用手机浏览器打开再备份' : miss ? `备份好了。有 ${miss} 张照片还在对方手机里，没备份进去` : '备份文件已下载');
  },
  restore: () => $('#restore').click(),
  tips: () => sheet('放到手机桌面', `<h3>苹果手机</h3><p>用 Safari 打开这个网页，点底部的分享按钮，选“添加到主屏幕”。</p><h3>安卓手机</h3><p>用 Chrome 或手机自带浏览器打开，点菜单，选“添加到桌面”或“安装应用”。</p><h3>在微信里打开的话</h3><p>点右上角三个点，选“在浏览器打开”，再按上面的步骤来。</p><div class="tip">照片存在手机里。苹果手机的浏览器，一个网页一周没打开，就可能把它存的东西清掉；放到桌面再用就不会。</div>${ONLINE ? '' : '<p class="sub" style="margin-top:14px">微信和浏览器各存各的数据，固定用其中一个，菜单和订单才不会对不上。</p>'}`),
  reset: () => ask('全部恢复成最初？', '自己加的菜、照片、订单和冰箱都会清空，找不回来。', '清空', () => { S = fresh(); dropUnused([...store.keys()]); save(); tab = 'kitchen'; sub = 'menu'; listTop = 0; render(); }),
};
const delNote = ds => `${ds.length > 1 ? `${h(ds.slice(0, 5).map(d => d.name).join('、'))}${ds.length > 5 ? '等' : ''}。` : ''}${ds.some(d => shotsOf(d.id).length || coverOf(d)) ? '菜谱和照片都会删掉。' : '菜谱会一起删掉。'}${ONLINE ? 'TA 那边也会跟着删。' : ''}`;
const paintPick = () => { for (const i of document.querySelectorAll('[data-pick]')) i.checked = picked.has(i.dataset.pick); $('.bar').innerHTML = barHtml(); };
const keepNote = fn => { note = $('#note')?.value ?? note; const y = $('#sheet .body')?.scrollTop || 0; fn(); $('#sheet .body').scrollTop = y; };
document.addEventListener('click', e => {
  if (e.target === $('#sheet')) return leave(); if (e.target === $('#ask')) return e.target.close(); // 点空白处关闭
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  if (b.tagName === 'ARTICLE' && e.target.closest('.step')) return;
  A[b.dataset.a]?.(b);
});
$('#sheet').addEventListener('cancel', e => { e.preventDefault(); leave(); }); // 安卓的返回键
document.addEventListener('input', e => { if (e.target.id === 'q') { query = e.target.value; $('#list').innerHTML = listHtml(); $('#list').scrollTop = 0; spy(); } if (e.target.id === 'note') note = e.target.value;
  if (e.target.id === 'dose-g') { const g = +e.target.value; if (g >= 10 && g <= 10000) { doseAt.g = g; $('#dose-out').innerHTML = doseHtml(); } }
  if (e.target.closest('.mixrow')) paintMix(); if (e.target.id === 'f-name') paintShot();
  if (e.target.id === 's-text') { const l = splitTags(e.target.value); for (const b of document.querySelectorAll('[data-a=stag]')) b.classList.toggle('on', l.includes(b.dataset.id)); }
  if (e.target.id === 'grab-name') paintGrab(); });
document.addEventListener('paste', e => { const f = { 'f-vid': takeVid, 'share-in': () => { if (parseShare($('#share-in').value).url) { $('#share-in').blur(); grabSheet($('#share-in').value); } } }[e.target.id]; if (f) setTimeout(f); });
document.addEventListener('keydown', e => { // 回车跳到下一格，最后一行就再加一行
  const r = e.target.closest?.('.mixrow'); if (!r || e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; // 229：苹果手机上，回车只是在确认拼音
  e.preventDefault();
  if (e.target.matches('.n')) { tidyRow(r); paintMix(); return r.querySelector('.q').focus(); }
  const next = r.nextElementSibling; next ? next.querySelector('.n').focus() : A.mixadd(r.parentElement.nextElementSibling);
});
document.addEventListener('change', e => {
  const t = e.target; if (t.dataset.pick && picked) { t.checked ? picked.add(t.dataset.pick) : picked.delete(t.dataset.pick); $('.bar').innerHTML = barHtml(); } if (t.id === 'f-vid') takeVid(); if (t.id === 'f-cat') { draft.catSet = true; paintShot(); } if (t.matches('.mixrow .n')) { tidyRow(t.closest('.mixrow')); paintMix(); }
  if (t.dataset.buy) { if (t.checked) S.bought[t.dataset.buy] = day(); else delete S.bought[t.dataset.buy]; save(); render(); }
  if (t.dataset.catname) { const c = S.cats.find(c => c.id === t.dataset.catname); c.name = t.value.trim() || c.name; t.value = c.name; save(); render(); }
});
$('#photo').addEventListener('change', async e => {
  const all = [...e.target.files], fs = all.slice(0, 9), fn = onPhotos, out = []; e.target.value = ''; if (!fs.length || !fn) return;
  toast('正在处理照片…', true);
  for (const f of fs) try { out.push(await shrink(f)); } catch { /* 下面一起提示 */ }
  const bad = fs.length - out.length; if (!out.length) return toast(bad > 1 ? '这些照片打不开，换几张试试' : '这张照片打不开，换一张试试');
  hush(); fn(out, bad ? `有 ${bad} 张打不开，跳过了` : all.length > 9 ? '一次最多 9 张，剩下的再传一次' : '');
});
$('#pics').addEventListener('change', e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) scanPics(l); });
document.addEventListener('paste', e => { const l = $('#f-scan') && $('#sheet').open ? [...e.clipboardData?.files || []].filter(f => /^image\//.test(f.type)) : []; if (l.length) { e.preventDefault(); scanTo = null; scanPics(l); } }); // 截图可以直接粘贴
$('#restore').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const lines = readLines(f); let x, s;
  try { try { x = JSON.parse((await lines.next()).value + '}}'); } catch { x = JSON.parse(await f.text()); } s = x.kitchen ? cleanState(x.state) : null; } catch { s = null; } // 旧备份是一整行
  if (!s) return toast('这不是小厨房的备份文件');
  ask('用备份替换现在的内容？', `备份里有 ${s.dishes.length} 道菜、${s.orders.length} 个订单。`, '替换', async () => {
    let lost = 0; toast('正在恢复，照片多的话要等一会儿…', true);
    const put = async (k, p) => {
      if (!okId(k) || !okPhoto(p)) return;
      const ds = s.dishes.filter(d => d.id === k), id = k === '_ava' || ds.length ? uid() : k; // 旧备份里，封面按菜的 id 存，头像叫 _ava
      if (!store.has(id) && !await keepPhoto(id, toBlob(p), false)) { lost++; return; }
      if (k === '_ava' && (!s.ava || s.ava === k)) s.ava = id; for (const d of ds) if (!d.cover || d.cover === k) d.cover = id;
    };
    for (const [k, p] of Object.entries(x.photos || {})) await put(k, p);
    for await (const l of lines) { const m = l.match(/^"([\w-]+)":"([^"]+)",?$/); if (m) await put(m[1], m[2]); }
    S = upgrade(s); save(); passPhotos(); listTop = 0; render(); toast(lost ? `恢复好了，但有 ${lost} 张照片没存上` : '恢复好了');
  });
});
window.addEventListener('hashchange', readHash);
if (ONLINE) {
  $('#login').addEventListener('cancel', e => e.preventDefault());
  $('#login').addEventListener('submit', async e => {
    e.preventDefault(); const b = $('#login button'), msg = $('#login .bad'); b.disabled = true; msg.textContent = '';
    try { await post('login', { password: $('#word').value }); $('#login').close(); listen(); }
    catch (x) { msg.textContent = x.status === 403 ? '口令不对，再试一次' : x.status === 429 ? '输错太多次，过 10 分钟再试' : '连不上服务器，稍后再试'; }
    b.disabled = false;
  });
  const nudge = () => { if (!document.hidden) { wake(); flush(); renew(); } };
  $('#sheet').addEventListener('close', renew);
  document.addEventListener('visibilitychange', nudge); window.addEventListener('online', nudge);
}

/* ---------- 启动 ---------- */
(async () => {
  render();
  db = await openDb();
  if (ONLINE) {
    DEV = await kv('device') || uid() + Math.random().toString(36).slice(2, 10); kv('device', DEV); // 这台手机的编号，用来知道照片谁有谁没有
    try { // 两份都清洗一遍再比，升级后新加的字段和新菜才不会被当成这台手机的改动，盖掉对方刚改的
      const c = await tx('kv', 'readonly', s => s.get('server')), s = cleanState(c?.S), b = cleanState(c?.base); if (s && b) { delete b.cart; S = s; base = b; }
    } catch { /* 第一次打开 */ }
  } else try {
    const old = cleanState(await tx('kv', 'readonly', s => s.get('state'))); if (old) S = upgrade(old);
  } catch { /* 第一次打开，或浏览器不让存 */ }
  await loadPhotos().catch(() => { /* 这个浏览器不让存照片 */ }); setTimeout(sweep, 6e4);
  const hr = new Date().getHours(); pick.meal = hr < 9 ? 0 : hr < 13 ? 1 : hr < 20 ? 2 : 3;
  render(); if (ONLINE) listen(); if (!/^#x=/.test(location.hash)) reopenForm(); readHash();
  navigator.storage?.persist?.().catch(() => {});
  if (canLink && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
}
