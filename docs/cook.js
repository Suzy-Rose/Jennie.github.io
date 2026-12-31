// 用量换算、识别抖音分享、下料参考。都是纯计算，不碰页面。
const CN = { 半: .5, 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const UNIT = '克|千克|公斤|斤|毫升|升|g|G|kg|KG|Kg|ml|mL|ML|L|大勺|小勺|汤勺|茶勺|勺|汤匙|茶匙|匙|个|根|瓣|片|颗|粒|把|碗|只|条|块|盒|袋|包|头|朵|张|棵|节|段|滴|撮|杯|罐|听|两|瓶|枚|尾|扇|捆|份|圈|板|串|截|株|扎';
const NUM = '\\d+(?:[./]\\d+)?|半|[一两二三四五六七八九][一两二三四五六七八九十百千]*|十[一二三四五六七八九]?';
const numOf = s => { // “1/2”是一半，“一百五十”是 150
  if (CN[s]) return CN[s]; if (/^\d/.test(s)) return s.includes('/') ? s.split('/')[0] / s.split('/')[1] : +s;
  let n = 0, d = 0; for (const c of s) { const k = { 十: 10, 百: 100, 千: 1000 }[c]; if (k) { n += (d || 1) * k; d = 0; } else d = CN[c]; } return n + d;
};
const AMOUNT = `(?:(?:${NUM})(?:[-~～—–到至](?:${NUM}))?[来多]?\\s*(?:大|小|整|满)?(?:${UNIT})半?|十?几十?(?:大|小)?(?:${UNIT})|适量|少许|少量|若干|一点点?|一小把|一大碗)`;

// 用量里的中文数字换成好算的：“二十克”→“20克”，“三到五勺”→“3到5勺”，“两三个”→“2-3个”；“二两”的两是单位，不动
const arab = q => {
  const next = `(?=[来多]?[大小整满]?(?:${UNIT}))`, han = '[一两二三四五六七八九十百千]+';
  return String(q).trim().replace(new RegExp(`^([一两二三四五六七八九])([两二三四五六七八九])${next}`), (m, a, b) => `${CN[a]}-${CN[b]}`).replace(new RegExp(`^(${han})(?=[-~～—–到至])`), numOf).replace(new RegExp(`(^|[-~～—–到至])(${han})${next}`), (m, a, n) => a + numOf(n));
};

// 每小勺（5毫升平勺）大约多少克，只收常用调料；都是家常估算
const PER_TSP = { 盐: 6, 白糖: 4, 冰糖: 4, 红糖: 4, 糖: 4, 淀粉: 3, 黑胡椒: 2, 白胡椒: 2, 胡椒: 2, 花椒粉: 2, 花椒: 2, 辣椒面: 2, 鸡精: 4, 味精: 4, 豆瓣酱: 6, 甜面酱: 6, 豆豉: 4, 蚝油: 6, 白芝麻: 3, 孜然: 2 };
const spoons = tsp => {
  const f = (n, u) => { const r = Math.round(n * 2) / 2, i = Math.floor(r); return r === .5 ? `半${u}` : `${i}${u}${r > i ? '半' : ''}`; };
  return tsp < .35 ? '小勺的四分之一' : tsp < 2.75 ? f(tsp, '小勺') : f(tsp / 3, '大勺');
};
// “生抽 15毫升” → “约1大勺”；换算不了就返回空
const hint = (name, qty) => {
  const m = String(qty).trim().match(new RegExp(`^(${NUM})\\s*(克|g|毫升|ml|大勺|小勺|汤勺|勺)(半?)$`, 'i')); if (!m) return '';
  const n = numOf(m[1]) + (m[3] ? .5 : 0), u = m[2].toLowerCase(), k = Object.keys(PER_TSP).find(k => name === k || name.endsWith(k));
  if (u.endsWith('勺')) { const tsp = n * (u === '小勺' ? 1 : 3); return `${u === '勺' ? '按大勺算' : ''}约${k ? tidy(tsp * PER_TSP[k]) + '克' : tidy(tsp * 5) + '毫升'}`; }
  if (u === '毫升' || u === 'ml') return n <= 60 ? '约' + spoons(n / 5) : '';
  return k && n / PER_TSP[k] <= 12 ? '约' + spoons(n / PER_TSP[k]) : '';
};
const tidy = n => n >= 20 ? Math.round(n) : Math.max(.5, Math.round(n * 2) / 2);
const scaleQty = (qty, k) => {
  if (k === 1) return qty; const q = arab(qty);
  const r = q.match(/^(\d+(?:\.\d+)?)\s*[-~～—–到至]\s*(\d+(?:\.\d+)?)(\D.*)$/); if (r) return `${tidy(r[1] * k)}-${tidy(r[2] * k)}${r[3]}`; // “2-3个”
  const m = q.match(new RegExp(`^(${NUM})(.+?)(半?)$`)); if (!m || /^[点些小大几]/.test(m[2]) && !/^[大小]勺/.test(m[2])) return qty;
  return tidy((numOf(m[1]) + (m[3] ? .5 : 0)) * k) + m[2]; // “1大勺半”是 1.5 大勺
};
// 加号减号按一下，用量变一档：克和毫升看多少，变 1、5、10 或 50；勺和碗变一半；其他一个一个变。没有数的（少许、适量）返回空
const stepQty = (qty, dir) => {
  const m = arab(qty).match(new RegExp(`^(${NUM})\\s*(\\D*?)(半?)$`)); if (!m || !m[2]) return '';
  const n = numOf(m[1]) + (m[3] ? .5 : 0), u = m[2], fine = /^(?:克|毫升|g|ml)/i.test(u), x = n + dir * .001;
  const step = fine ? x < 10 ? 1 : x < 50 ? 5 : x < 200 ? 10 : 50 : /勺|碗|杯|斤/.test(u) ? .5 : 1, least = fine || /瓣|片|滴|粒|朵|段|把|撮/.test(u) ? 1 : .5;
  const v = Math.max(least, dir > 0 ? (Math.floor(n / step + 1e-9) + 1) * step : (Math.ceil(n / step - 1e-9) - 1) * step);
  return (v === .5 ? '半' : v) + u;
};

// 食材还是辅料：油盐酱醋、葱姜蒜、水这些是辅料（1），其他是食材（0）
const SIDE = /(?:盐巴?|糖|油|生抽|老抽|味极鲜|一品鲜|酱|豆瓣|醋|料酒|啤酒|黄酒|白酒|淀粉|生粉|[椒香然喱鸡蒜姜]粉|辣椒面|胡椒|花椒|麻椒|剁椒|泡椒|干辣椒|小米辣|八角|桂皮|香叶|草果|茴香|陈皮|十三香|味精|鸡精|豆豉|孜然|味淋|芝麻|咖喱块?|腐乳|老干妈|底料|料包|料汁|柠檬汁|蜂蜜|酵母|小苏打|泡打粉|面包糠|高汤|水|香菜|葱[花段白末丝叶]?|姜[片丝末蓉]?|蒜[末蓉泥瓣片头]?)$/;
const sideOf = n => !/洋葱/.test(n) && SIDE.test(n.replace(/[（(].*$/, '').trim()) ? 1 : 0;
// 常用的，点一下就加上；后面是先给的用量
const FOODS = ['五花肉 300克', '猪里脊 200克', '排骨 500克', '牛肉 300克', '鸡腿 2个', '鸡翅 10个', '虾 300克', '鸡蛋 2个', '豆腐 1块', '土豆 2个', '番茄 2个', '豆角 300克', '青椒 2个', '茄子 2根', '黄瓜 1根', '白菜 半棵', '胡萝卜 1根', '洋葱 1个', '香菇 5朵', '蒜苗 4根', '面条 200克', '大米 200克'];
const SIDES = ['食用油 1大勺', '盐 3克', '生抽 15毫升', '老抽 5毫升', '料酒 15毫升', '蚝油 10克', '白糖 5克', '香醋 10毫升', '淀粉 5克', '豆瓣酱 15克', '大蒜 3瓣', '生姜 3片', '小葱 2根', '大葱 1段', '干辣椒 3个', '花椒 1小勺', '八角 1个', '香油 1小勺', '热水 1碗', '冰糖 15克'];
const startQty = (name, side) => { const x = [...FOODS, ...SIDES].map(i => i.split(' ')).filter(i => name && name.endsWith(i[0])).sort((a, b) => b[0].length - a[0].length)[0]; return x ? x[1] : side ? '1小勺' : '200克'; };
// 把一行文字拆成 [名字, 用量]，“生抽 两勺”“生抽两勺”“两勺生抽”都认
const parseIng = s => {
  s = s.trim().replace(/^[-·•*\d]+[.、)）]\s*/, '');
  let m = s.match(/^(\S+)\s+(.+)$/); if (m && !new RegExp(`^${AMOUNT}$`).test(m[1])) return [m[1].replace(/[:：]$/, ''), m[2]];
  m = s.match(new RegExp(`^([^\\d\\s:：]+?)[\\s:：]*(${AMOUNT}.*)$`)); if (m) return [m[1], m[2]];
  m = s.match(new RegExp(`^(${AMOUNT})\\s*的?([^\\d\\s]+)$`)); if (m) return [m[2], m[1]];
  return [s, ''];
};
// 从一整段文案里挑出配料，一行一个
const pickIngs = text => {
  const out = [], seen = new Set();
  const VERB = /^\s*(?:再|然后|接着|最后|先)?(?:加入|放入|倒入|准备|加|放|倒|来|用)/;
  for (const raw of text.split(/[\n,，、。；;！!+＋|｜]+/)) {
    const part = raw.replace(VERB, '');
    let [n, q] = parseIng(part.replace(/^.*[:：](?=.*\S)/, x => new RegExp(AMOUNT).test(part.slice(x.length)) && part.slice(x.length).replace(new RegExp(AMOUNT), '').trim() ? '' : x));
    n = n.replace(VERB, '').trim();
    if (n && n.length <= 10 && !seen.has(n)) { seen.add(n); out.push([n, q]); }
  }
  return out;
};
// 整段视频文案里除了配料，还有步骤和闲话：没写用量、又像在说话的，不要
const TALK = /[先再后切炒煮炖焖蒸煎炸腌焯拌倒加放下入锅火了的是会把等到就你我他她它这那赞关注收藏]|分钟|小时|即可|教程|做法|步骤|视频|今天|好吃|家人/;
const pickFrom = text => pickIngs(text.replace(/https?:\/\/\S+/g, ' ').replace(/#\s*[^\s#]+/g, ' ')).filter(([n, q]) => /[\u4e00-\u9fff]/.test(n) && (q || !TALK.test(n)));

// 抖音、小红书的分享内容 → { url, title, by }
const parseShare = text => {
  const url = (text.match(/https?:\/\/[^\s\u3000-\u9fff\uff00-\uffef<>"']+/i) || [''])[0];
  const box = text.match(/【([^】]+)】/), before = url ? text.slice(0, text.indexOf(url)) : text;
  let by = '', title = '';
  if (box) {
    const after = (before.split('】')[1] || '').trim();
    if (/的(?:图文)?作品$/.test(box[1]) || /看看/.test(before.split('【')[0])) { by = box[1].replace(/的(?:图文)?作品$/, ''); title = after; }
    else { const p = box[1].split(/\s+[-|]\s+/); title = p[0]; by = p.length > 1 && !/小红书/.test(p[1]) ? p[1] : ''; }
  } else title = before.replace(/^[\s\d.:/a-zA-Z@]*(?=[\u4e00-\u9fff#])/, '').replace(/.*复制打开抖音[，,]?\s*(?:看看)?/, '');
  return { url, by: by.trim().slice(0, 20), ...readTitle(title) };
};
// 视频的文案 → { text 全文（去掉话题）, title 放在卡片上的一行, tags 话题 }
const readTitle = all => {
  const tags = [...all.matchAll(/#\s*([^\s#]+)/g)].map(m => m[1]), text = all.replace(/#\s*[^\s#]+/g, ' ').replace(/长按复制.*$|复制此链接.*$|\.{2,}|…+/g, ' ').trim();
  return { text: text.slice(0, 3000), title: (text.replace(/\s+/g, ' ') || tags[0] || '').slice(0, 80), tags };
};
// 跟在步骤后面的闲话：“关注我，每天教你一道菜”
const CHAT = /关注|点赞|收藏|转发|评论|私信|主页|艾特|双击|粉丝团|@|学会了/;
const quiet = t => t.split('\n').filter((l, i) => !i || !CHAT.test(l)).join('\n').replace(/[，。！!,;；\s]+(?:喜欢|觉得|记得|关注|点赞|收藏|学会了|赶紧)[^\n]*(?:关注|点赞|收藏|转发|评论)[^\n]*$/, '');
// 文案里的步骤：“1. … 2. …”“①…②…”“第一步…”，要从一开始、一个接一个才算
const pickSteps = text => {
  const out = [], n = m => m[1] ? CN[m[1]] || +m[1] : m[2].charCodeAt(0) - 0x245f; let from = -1;
  const l = [...text.matchAll(/(?:^|[\n\s。；;，,：:！!])第?(\d{1,2}|[一二三四五六七八九十])(?:步[\s:：、.，,]*|[.、．)）:：]\s*(?!\d))|([①-⑳])\s*/g)];
  for (const m of l) { // 配料也可能编了号，所以看到新的“1”就重新开始，留最后那一串
    if (n(m) === 1) { out.length = 0; from = 0; } if (n(m) !== out.length + 1 || from < 0) continue;
    if (out.length) out.at(-1).end = m.index; out.push({ at: m.index + m[0].length, end: text.length });
  }
  if (out.length < 2) { // 步骤连着写、中间没有标点：“…备用2.热锅…3.下肉…”，要接连数到三才算
    const more = []; for (const m of text.matchAll(/(\d{1,2})\s*[.、．)）]\s*(?=[\u4e00-\u9fff])/g)) { if (/\d/.test(text[m.index - 1] || '')) continue; if (+m[1] === 1 && more.length < 3) more.length = 0; if (+m[1] !== more.length + 1) continue; if (more.length) more.at(-1).end = m.index; more.push({ at: m.index + m[0].length, end: text.length }); }
    if (more.length > 2) out.splice(0, out.length, ...more);
  }
  const steps = out.map(o => quiet(text.slice(o.at, o.end)).replace(/\s+/g, ' ').replace(/[；;，,。\s]+$/, '').trim()).filter(t => t.length > 1).map(t => t.slice(0, 200));
  return steps.filter(t => t.length <= 14 && new RegExp(`${AMOUNT}$`).test(t)).length * 2 > steps.length ? [] : steps; // 编了号的配料不是步骤
};
const guessCat = n => [[/拌|凉/, 'cold'], [/煲|砂锅/, 'pot'], [/粥/, 'congee'], [/奶茶|甜|羹|糖水|蛋糕|布丁/, 'sweet'], [/卤/, 'braise'], [/蒸/, 'steam'], [/面$|焖面|粉$|饺|馄饨|饼/, 'noodle'], [/饭$/, 'staple'], [/炖|汤|红烧|焖/, 'stew'], [/炸|串/, 'snack']].find(([r]) => r.test(n))?.[1] || 'stir';

// 做菜时，这一步用到哪些料
const ALIAS = { 生姜: /姜/, 大蒜: /蒜(?!苗|薹)/, 小葱: /葱(?!油|头)/, 大葱: /葱(?!油|头)/, 白糖: /糖/, 冰糖: /糖/, 盐: /盐(?!水)/, 清水: /加水|清水|倒水/, 热水: /热水|加水/ };
const usedIn = (step, ing) => ing.filter(([n]) => ALIAS[n] ? ALIAS[n].test(step) : step.includes(n) || (n.length > 2 && (step.includes(n.slice(-2)) || step.includes(n.slice(0, 2)))));
const timesIn = step => [...step.matchAll(new RegExp(`(${NUM})(?:\\s*[-~～—–到至]\\s*(?:${NUM}))?\\s*(秒|分钟|个?半?小时)`, 'g'))].map(m => ({ t: m[0], s: Math.round((numOf(m[1]) + (m[2].includes('半') ? .5 : 0)) * (m[2] === '秒' ? 1 : m[2] === '分钟' ? 60 : 3600)) })).filter(x => x.s >= 10 && x.s <= 6 * 3600);

// 下料参考：每 500 克主料放多少。家常中等口味；带 1 的是咸味来源，会跟着口味增减
const DOSE = [
  ['炒青菜', '青菜', [['食用油', 15, '毫升'], ['盐', 3, '克', 1], ['大蒜', 3, '瓣']], '盐在出锅前放，菜不容易出水。'],
  ['炒肉', '肉', [['生抽', 15, '毫升', 1], ['料酒', 15, '毫升'], ['淀粉', 10, '克'], ['盐', 2, '克', 1]], '前三样用来腌肉，盐最后尝了再放。如果放豆瓣酱，就不用再加盐。'],
  ['红烧炖肉', '肉', [['生抽', 30, '毫升', 1], ['老抽', 8, '毫升', 1], ['料酒', 30, '毫升'], ['冰糖', 20, '克'], ['盐', 2, '克', 1], ['生姜', 4, '片']], '水没过肉就行。盐等收汁后尝了再放，汁越收越咸。'],
  ['炖汤', '骨头或肉', [['清水', 1500, '毫升'], ['盐', 6, '克', 1], ['生姜', 3, '片']], '盐在关火前放，先放一半，喝一口再加。'],
  ['凉拌菜', '菜', [['生抽', 15, '毫升', 1], ['香醋', 15, '毫升'], ['白糖', 3, '克'], ['盐', 2, '克', 1], ['香油', 5, '毫升'], ['大蒜', 3, '瓣']], '料汁先调好，吃之前再拌。'],
  ['饺子肉馅', '肉末', [['盐', 4, '克', 1], ['生抽', 15, '毫升', 1], ['蚝油', 10, '克', 1], ['香油', 10, '毫升'], ['葱姜水', 100, '毫升']], '按另加 300 克左右的菜来算。葱姜水分几次搅进去。生馅不要尝，煎熟一小块再试咸淡。'],
  ['煮米饭', '大米', [['清水', 600, '毫升']], '新米少放一点水，陈米多放一点。'],
];
const dose = (i, grams, taste) => DOSE[i][2].map(([n, q, u, salty]) => { const x = q * grams / 500 * (salty ? taste : 1); return [n, (/片|瓣/.test(u) ? Math.ceil(x) : tidy(x)) + u]; });
const SALTY = /^(盐|生抽|酱油|味极鲜|蚝油|.*豆瓣酱|甜面酱|黄豆酱|豆豉|蒸鱼豉油)$/;
if (typeof module !== 'undefined') module.exports = { hint, scaleQty, stepQty, sideOf, startQty, pickFrom, pickSteps, FOODS, SIDES, parseIng, pickIngs, parseShare, readTitle, guessCat, usedIn, timesIn, dose, DOSE };
