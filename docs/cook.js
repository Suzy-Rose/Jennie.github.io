// 用量换算、识别抖音分享、下料参考。都是纯计算，不碰页面。
const CN = { 半: .5, 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const UNIT = '克|千克|公斤|斤|毫升|升|g|kg|ml|mL|ML|大勺|小勺|汤勺|茶勺|勺|个|根|瓣|片|颗|粒|把|碗|只|条|块|盒|袋|包|头|朵|张|棵|节|段|滴|撮|杯|罐|听|两';
const NUM = '\\d+(?:\\.\\d+)?|半|[一两二三四五六七八九十]';
const AMOUNT = `(?:(?:${NUM})(?:[-~到]\\d+)?\\s*(?:大|小)?(?:${UNIT})半?|适量|少许|一点点?|一小把|一大碗)`;

// 每小勺（5毫升平勺）大约多少克，只收常用调料；都是家常估算
const PER_TSP = { 盐: 6, 白糖: 4, 冰糖: 4, 红糖: 4, 糖: 4, 淀粉: 3, 黑胡椒: 2, 白胡椒: 2, 胡椒: 2, 花椒粉: 2, 花椒: 2, 辣椒面: 2, 鸡精: 4, 味精: 4, 豆瓣酱: 6, 甜面酱: 6, 豆豉: 4, 蚝油: 6, 白芝麻: 3, 孜然: 2 };
const spoons = tsp => {
  const f = (n, u) => { const r = Math.round(n * 2) / 2, i = Math.floor(r); return r === .5 ? `半${u}` : `${i}${u}${r > i ? '半' : ''}`; };
  return tsp < .35 ? '小勺的四分之一' : tsp < 2.75 ? f(tsp, '小勺') : f(tsp / 3, '大勺');
};
// “生抽 15毫升” → “约1大勺”；换算不了就返回空
const hint = (name, qty) => {
  const m = String(qty).trim().match(new RegExp(`^(${NUM})\\s*(克|g|毫升|ml|大勺|小勺|汤勺|勺)(半?)$`, 'i')); if (!m) return '';
  const n = (CN[m[1]] || +m[1]) + (m[3] ? .5 : 0), u = m[2].toLowerCase(), k = Object.keys(PER_TSP).find(k => name === k || name.endsWith(k));
  if (u.endsWith('勺')) { const tsp = n * (u === '小勺' ? 1 : 3); return `${u === '勺' ? '按大勺算' : ''}约${k ? tidy(tsp * PER_TSP[k]) + '克' : tidy(tsp * 5) + '毫升'}`; }
  if (u === '毫升' || u === 'ml') return n <= 60 ? '约' + spoons(n / 5) : '';
  return k && n / PER_TSP[k] <= 12 ? '约' + spoons(n / PER_TSP[k]) : '';
};
const tidy = n => n >= 20 ? Math.round(n) : Math.max(.5, Math.round(n * 2) / 2);
const scaleQty = (qty, k) => {
  if (k === 1) return qty;
  const m = String(qty).match(new RegExp(`^(${NUM})(.*)$`)); if (!m || !m[2] || /^[点些小大]/.test(m[2]) && !/^[大小]勺/.test(m[2])) return qty;
  return tidy((CN[m[1]] || +m[1]) * k) + m[2];
};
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
  const tags = [...title.matchAll(/#\s*([^\s#]+)/g)].map(m => m[1]);
  title = title.replace(/#\s*[^\s#]+/g, ' ').replace(/长按复制.*$|复制此链接.*$|\.{2,}|…+/g, ' ').replace(/\s+/g, ' ').trim();
  return { url, by: by.trim().slice(0, 20), title: (title || tags[0] || '').slice(0, 80), tags };
};
// 从视频标题里猜菜名：先对已知的菜，再找“菜名 + 的做法”这类说法，最后取第一句
const guessName = (s, known) => {
  const all = s.title + ' ' + s.tags.join(' '), hit = known.filter(n => all.includes(n)).sort((a, b) => b.length - a.length)[0]; if (hit) return hit;
  const tag = s.tags.find(t => t.length >= 2 && t.length <= 8 && /[肉鱼虾鸡鸭牛羊排蛋面饭粥汤饼豆菜茄瓜菇煲锅翅爪腐粉丝]$/.test(t) && !/美食|做菜|下饭|家常|教程|日常/.test(t)); if (tag) return tag;
  const m = s.title.match(/([\u4e00-\u9fff]{2,8}?)(?:的?(?:家常)?(?:做法|教程)|这样做|这么做|怎么做)/); if (m) return m[1].replace(/^(?:教你做?|今天做|一道|一锅|一碗)/, '');
  return (s.title.split(/[，,。！!？?～~ ]/)[0] || '').slice(0, 12);
};
const guessCat = n => [[/拌|凉/, 'cold'], [/煲|砂锅/, 'pot'], [/粥/, 'congee'], [/奶茶|甜|羹|糖水|蛋糕|布丁/, 'sweet'], [/卤/, 'braise'], [/蒸/, 'steam'], [/面$|焖面|粉$|饺|馄饨|饼/, 'noodle'], [/饭$/, 'staple'], [/炖|汤|红烧|焖/, 'stew'], [/炸|串/, 'snack']].find(([r]) => r.test(n))?.[1] || 'stir';

// 做菜时，这一步用到哪些料
const ALIAS = { 生姜: /姜/, 大蒜: /蒜(?!苗|薹)/, 小葱: /葱(?!油|头)/, 大葱: /葱(?!油|头)/, 白糖: /糖/, 冰糖: /糖/, 盐: /盐(?!水)/, 清水: /加水|清水|倒水/, 热水: /热水|加水/ };
const usedIn = (step, ing) => ing.filter(([n]) => ALIAS[n] ? ALIAS[n].test(step) : step.includes(n) || (n.length > 2 && (step.includes(n.slice(-2)) || step.includes(n.slice(0, 2)))));
const timesIn = step => [...step.matchAll(/(\d+(?:\.\d+)?|半)(?:\s*[到-]\s*\d+)?\s*(秒|分钟|个?小时)/g)].map(m => ({ t: m[0], s: Math.round((CN[m[1]] || +m[1]) * (m[2] === '秒' ? 1 : m[2] === '分钟' ? 60 : 3600)) })).filter(x => x.s >= 10 && x.s <= 6 * 3600);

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
if (typeof module !== 'undefined') module.exports = { hint, scaleQty, parseIng, pickIngs, parseShare, guessName, guessCat, usedIn, timesIn, dose, DOSE };
