// 在手机上认图片里的字：图片不上传，也不用联网的识别服务。
// 模型是 PaddleOCR 的 PP-OCRv4 手机版（权重压成了 8 位），用 onnxruntime-web 来跑。第一次用要下载 6 兆多，之后存在手机里。
importScripts('ort.js', 'read.js');
const KEEP = 'ocr-1', FILES = { wasm: 'ort.wasm.gz', det: 'det.onnx.gz', rec: 'rec.onnx.gz' }, SIZE = { wasm: 2880377, det: 1126558, rec: 2475848 }, ALL = Object.values(SIZE).reduce((a, b) => a + b);

const idb = (mode, fn) => new Promise(ok => { // 存不了也没关系，下次再下载
  try {
    const q = indexedDB.open('kitchen'); q.onerror = q.onblocked = () => ok(); q.onupgradeneeded = () => q.transaction.abort();
    q.onsuccess = () => { try { const t = q.result.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => { q.result.close(); ok(r?.result); }; t.onerror = t.onabort = () => { q.result.close(); ok(); }; } catch { q.result.close(); ok(); } };
  } catch { ok(); }
});
const download = async tick => {
  const got = {}; let sum = 0;
  await Promise.all(Object.entries(FILES).map(async ([k, f]) => {
    const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error('download'); const parts = [], rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); sum += value.length; tick(Math.min(.99, sum / ALL)); }
    got[k] = new Uint8Array(await new Blob(parts).arrayBuffer());
  }));
  return got;
};
const unzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

let ready;
const start = async tick => {
  let got = await idb('readonly', s => s.get(KEEP)); if (!got) { got = await download(p => tick('down', p)); await idb('readwrite', s => s.put(got, KEEP)); }
  tick('load', 0); const [wasm, det, rec] = await Promise.all([unzip(got.wasm), unzip(got.det), unzip(got.rec)]);
  Object.assign(ort.env.wasm, { numThreads: 1, simd: true, proxy: false, wasmPaths: { 'ort-wasm-simd.wasm': URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })) } });
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }, m = { det: await ort.InferenceSession.create(det, opt), rec: await ort.InferenceSession.create(rec, opt) };
  const keys = [...(await (await fetch('keys.txt')).text()).split('\n').filter(Boolean), ' '];
  const run = async (name, data, dims) => { const s = m[name], r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', data, dims) }), t = r[s.outputNames[0]]; return { data: t.data, dims: t.dims }; };
  return { run, keys };
};
onmessage = async ({ data: { id, img } }) => {
  const tick = (step, p) => postMessage({ id, step, p });
  try { ready ||= start(tick).catch(e => { ready = null; throw e; }); const { run, keys } = await ready; postMessage({ id, lines: await Read.read(img, run, keys, p => tick('read', p)) }); }
  catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
