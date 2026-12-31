// 认图片里的字：先找出哪里有字（det），再一行一行认（rec）。只有计算，不碰页面，也不联网。
// 图片用 { data: RGBA 数组, w, h } 表示；run(名字, 数据, 形状) 负责跑模型，返回 { data, dims }
const Read = (() => {
  const WIDE = 736, TALL = 1344, LAP = 96; // 找字时把图缩到这么宽；太长的图切成一段一段，每段之间重叠一点

  // 按 (x0,y0) 起、每格 (ux,uy)/(vx,vy) 的方向取样，缩小时多取几个点再平均，免得笔画断掉
  const sample = (img, x0, y0, ux, uy, vx, vy, nw, nh, out, off, plane) => {
    const { data, w, h } = img, n = Math.min(4, Math.max(1, Math.round(Math.hypot(ux, uy)))), m = Math.min(4, Math.max(1, Math.round(Math.hypot(vx, vy)))), k = 1 / (n * m * 127.5);
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
      let r = 0, g = 0, b = 0;
      for (let q = 0; q < m; q++) for (let p = 0; p < n; p++) {
        const a = i + (p + .5) / n, c = j + (q + .5) / m, x = Math.min(w - 1.001, Math.max(0, x0 + a * ux + c * vx - .5)), y = Math.min(h - 1.001, Math.max(0, y0 + a * uy + c * vy - .5));
        const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, o = (yi * w + xi) * 4, d = o + w * 4, A = (1 - fx) * (1 - fy), B = fx * (1 - fy), C = (1 - fx) * fy, D = fx * fy;
        r += data[o] * A + data[o + 4] * B + data[d] * C + data[d + 4] * D; g += data[o + 1] * A + data[o + 5] * B + data[d + 1] * C + data[d + 5] * D; b += data[o + 2] * A + data[o + 6] * B + data[d + 2] * C + data[d + 6] * D;
      }
      const o = off + j * nw + i; out[o] = b * k - 1; out[o + plane] = g * k - 1; out[o + 2 * plane] = r * k - 1; // 模型是按蓝绿红的顺序训练的
    }
  };

  // 一团点的最小外接矩形：{ cx, cy, w, h, a 倾斜角 }。差不多是横着的就用正的框
  const rectOf = pts => {
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = l => { const s = []; for (const p of l) { while (s.length > 1 && cross(s.at(-2), s.at(-1), p) <= 0) s.pop(); s.push(p); } s.pop(); return s; };
    const hull = [...half(pts), ...half([...pts].reverse())]; let best = null;
    const fit = t => { const c = Math.cos(t), s = Math.sin(t); let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const [x, y] of hull) { const u = x * c + y * s, v = y * c - x * s; a = Math.min(a, u); b = Math.max(b, u); d = Math.min(d, v); e = Math.max(e, v); } const mu = (a + b) / 2, mv = (d + e) / 2; return { cx: mu * c - mv * s, cy: mu * s + mv * c, w: b - a, h: e - d, a: t }; };
    const flat = fit(0); best = flat;
    for (let i = 0; i < hull.length; i++) { const p = hull[i], q = hull[(i + 1) % hull.length]; let t = Math.atan2(q[1] - p[1], q[0] - p[0]); t -= Math.round(t / (Math.PI / 2)) * (Math.PI / 2); const r = fit(t); if (r.w * r.h < best.w * best.h) best = r; }
    return Math.abs(best.a) < .035 || best.w * best.h > flat.w * flat.h * .9 ? flat : best;
  };

  // 概率图 → 一个个字框（坐标还是缩小图上的）
  const boxesOf = (p, w, h) => {
    const seen = new Uint8Array(w * h), stack = new Int32Array(w * h), out = [];
    for (let s = 0; s < w * h; s++) {
      if (seen[s] || p[s] <= .3) continue; let n = 1, top = 0, sum = 0; stack[0] = s; seen[s] = 1; const row = new Map();
      while (top < n) {
        const i = stack[top++], x = i % w, y = (i - x) / w, r = row.get(y); sum += p[i]; if (r) { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x; } else row.set(y, [x, x]);
        for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy, j = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && !seen[j] && p[j] > .3) { seen[j] = 1; stack[n++] = j; } }
      }
      if (n < 12 || sum / n < .5) continue;
      const pts = []; for (const [y, [a, b]] of row) pts.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]);
      const r = rectOf(pts); if (Math.min(r.w, r.h) < 3) continue;
      const d = r.w * r.h * 1.6 / (2 * (r.w + r.h)); out.push({ ...r, w: r.w + 2 * d, h: r.h + 2 * d, s: sum / n }); // 模型画的框比字小一圈，放大回来
    }
    return out;
  };

  const find = async (img, run, tick) => {
    const scale = Math.min(2, img.h > img.w * 1.5 ? WIDE / img.w : Math.sqrt(1.4e6 / (img.w * img.h))), W = Math.max(32, Math.round(img.w * scale / 32) * 32), all = Math.max(32, Math.round(img.h * scale / 32) * 32), sx = img.w / W, sy = img.h / all, out = [];
    const step = TALL - LAP, parts = all <= TALL ? 1 : Math.ceil((all - LAP) / step);
    for (let i = 0; i < parts; i++) {
      const y0 = Math.min(i * step, Math.max(0, all - TALL)), H = Math.min(TALL, all), x = new Float32Array(3 * W * H); sample(img, 0, y0 * sy, sx, 0, 0, sy, W, H, x, 0, W * H);
      const { data } = await run('det', x, [1, 3, H, W]);
      for (const b of boxesOf(data, W, H)) {
        const t = b.cy - b.h / 2, e = b.cy + b.h / 2; if (i && t < 4 || i < parts - 1 && e > H - 4) continue; // 被切断的字，旁边那段里是完整的
        out.push({ cx: b.cx * sx, cy: (b.cy + y0) * sy, w: b.w * sx, h: b.h * sy, a: b.a });
      }
      tick?.((i + 1) / parts);
    }
    const keep = []; for (const b of out.sort((p, q) => q.w * q.h - p.w * p.h)) if (!keep.some(o => over(o, b) > b.w * b.h * .55)) keep.push(b); // 同一行被框了两次的，留大的
    return keep;
  };
  const over = (p, q) => Math.max(0, Math.min(p.cx + p.w / 2, q.cx + q.w / 2) - Math.max(p.cx - p.w / 2, q.cx - q.w / 2)) * Math.max(0, Math.min(p.cy + p.h / 2, q.cy + q.h / 2) - Math.max(p.cy - p.h / 2, q.cy - q.h / 2));

  // 把一行切成几格
  // 又高又窄的框：可能是竖排的字，也可能是上下几行各有一个字（盐、糖、油排成一列）。按有没有墨迹切成一个一个字
  const cells = (img, b) => {
    const x0 = Math.max(0, Math.round(b.cx - b.w / 2)), x1 = Math.min(img.w, Math.round(b.cx + b.w / 2)), y0 = Math.max(0, Math.round(b.cy - b.h / 2)), y1 = Math.min(img.h, Math.round(b.cy + b.h / 2)), lum = (x, y) => { const o = (y * img.w + x) * 4; return img.data[o] * .3 + img.data[o + 1] * .59 + img.data[o + 2] * .11; };
    const edge = []; for (let y = y0; y < y1; y++) edge.push(lum(x0, y), lum(x1 - 1, y)); const bg = edge.sort((p, q) => p - q)[edge.length >> 1], runs = [];
    for (let y = y0; y < y1; y++) { let n = 0; for (let x = x0; x < x1; x++) if (Math.abs(lum(x, y) - bg) > 45) n++; if (n < (x1 - x0) * .03) continue; const r = runs.at(-1); if (r && y - r[1] < b.w * .12) r[1] = y + 1; else runs.push([y, y + 1]); }
    for (let i = 1; i < runs.length; i++) if (runs[i][1] - runs[i - 1][0] < b.w * .95) { runs[i - 1][1] = runs[i][1]; runs.splice(i--, 1); } // 二、三、吕这样的字，中间本来就有空
    const out = runs.filter(r => r[1] - r[0] > b.w * .15).flatMap(([p, q]) => { const n = Math.max(1, Math.round((q - p) / (b.w * .85))); return Array.from({ length: n }, (_, i) => [p + (q - p) * i / n, p + (q - p) * (i + 1) / n]); });
    const gaps = out.slice(1).map((r, i) => r[0] - out[i][1]).sort((p, q) => p - q), gap = gaps[gaps.length >> 1] || 0, side = b.w * 1.02;
    return { apart: gap > b.w * .28, boxes: out.map(([p, q]) => ({ cx: b.cx, cy: (p + q) / 2, w: side, h: Math.max(side, (q - p) * 1.25), a: 0 })) };
  };
  const PAD = 320; // 短的行右边留空白补到这么宽，不然单个字（比如“盐”）会漏掉
  const line = async (img, b, run, keys) => {
    let { cx, cy, w, h, a } = b; if (h > w * 1.8) { [w, h] = [h, w]; a -= Math.PI / 2; } // 竖着排的字
    const w0 = Math.min(1600, Math.max(16, Math.round(48 * w / h))), W = Math.max(PAD, Math.ceil(w0 / 8) * 8), c = Math.cos(a), s = Math.sin(a), x = new Float32Array(3 * 48 * W), ux = w / w0, vy = h / 48, y = w0 === W ? x : new Float32Array(3 * 48 * w0);
    sample(img, cx - w / 2 * c + h / 2 * s, cy - w / 2 * s - h / 2 * c, ux * c, ux * s, -vy * s, vy * c, w0, 48, y, 0, 48 * w0);
    if (y !== x) for (let r = 0; r < 3 * 48; r++) x.set(y.subarray(r * w0, (r + 1) * w0), r * W);
    const { data, dims: [, T, C] } = await run('rec', x, [1, 3, 48, W]), chars = [], sure = []; let last = 0;
    for (let t = 0; t < T; t++) { let k = 0, m = -1; for (let j = 0, o = t * C; j < C; j++) if (data[o + j] > m) { m = data[o + j]; k = j; } if (k && k !== last) { chars.push(keys[k - 1]); sure.push(m); } else if (k) sure.push(Math.max(sure.pop(), m)); last = k; }
    return { chars, sure }; // 每个字，和每个字有几成把握
  };

  const read = async (img, run, keys, tick) => { // 返回 [{ chars, sure, x, y, w, h }]，从上到下
    const boxes = (await find(img, run, p => tick?.(p * .3))).filter(b => b.w > 6 && b.h > 6).slice(0, 400), out = [];
    const put = (b, r) => { if (r.chars.length && !out.some(o => over(o, b) > Math.min(b.w * b.h, o.w * o.h) * .6)) out.push({ cx: b.cx, cy: b.cy, ...r, x: b.cx - b.w / 2, y: b.cy - b.h / 2, w: b.w, h: b.h }); };
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i], c = b.h > b.w * 1.8 && Math.abs(b.a) < .12 ? cells(img, b) : null;
      if (c && c.boxes.length > 1 && c.boxes.length < 24) { const l = []; for (const o of c.boxes) l.push([o, await line(img, o, run, keys)]); if (c.apart) for (const [o, r] of l) put(o, r); else put(b, { chars: l.flatMap(o => o[1].chars), sure: l.flatMap(o => o[1].sure) }); }
      else put(b, await line(img, b, run, keys));
      if (i % 4 === 3) tick?.(.3 + .7 * (i + 1) / boxes.length);
    }
    return out.sort((p, q) => p.y - q.y);
  };
  return { read, find, boxesOf, rectOf };
})();
if (typeof module !== 'undefined') module.exports = Read;
