// 有网时总是拿最新版，没网时用上次缓存的，做菜时断网也能看菜谱
const CACHE = 'kitchen-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = e.request.url, scope = self.registration.scope;
  if (e.request.method !== 'GET' || !url.startsWith(scope) || url.startsWith(scope + 'api/') || url.endsWith('.gz')) return; // 认字的模型另外存在手机里，不用存两份
  const load = () => fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }), saved = () => caches.match(e.request, { ignoreSearch: true });
  if (/^(?:pic|font)\//.test(url.slice(scope.length))) return e.respondWith(saved().then(r => r || load())); // 图片和字体改了会换名字，存过的直接用
  e.respondWith(load().catch(async () => (await saved()) || Response.error()));
});
