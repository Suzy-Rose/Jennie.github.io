// 截图里的字 → 配料、步骤、菜名。认字在 ocr/ 里（手机上跑，图片不上传），这里负责排版和挑拣。
const Shot = (() => {
  const AMT = new RegExp(`^[（(约各]?\\s*${AMOUNT}`), HAS = new RegExp(AMOUNT), END = new RegExp(`${AMOUNT}[）)]?$`), ONLY = new RegExp(`^[约各]?\\s*${AMOUNT}(?:\\s*[（(][^）)]*[）)])?$`), ALL = new RegExp(AMOUNT, 'g'), HAN = /[\u4e00-\u9fff]/;
  // 手机状态栏、点赞评论这些，不是菜谱
  const JUNK = /^(?:\d{1,2}:\d{2}.*|[\d\s.%:GKBSs/+LTEVoWiF-]+|[♡♥★☆✩\s]*[\d.]+[万wW]?|关注|已关注|\+关注|说点什么.*|(?:写|发|留|善语).{0,4}评论.*|.*(?:条评论|条回复)|评论[\s\d.万]*|分享|收藏[\s\d.万]*|点赞[\s\d.万]*|赞|转发|推荐|首页|朋友|消息|我|搜索|展开|收起|全文|不喜欢|作者|置顶|回复|翻译|综合评分.*|.*人做过.*|加入菜篮子|.*IP属地.*|编辑于.*|发布于.*|昨天.*|\d+(?:分钟|小时|天|周)前.*|\d{4}[-.年/]\d{1,2}.*|相关搜索.*|大家都在搜.*|听抖音|看相关|合集.*|第\d+集|倍速|不感兴趣|返回|下载|拍同款|@.*|XIAOMI.*|SHOT ON.*|中国(?:移动|联通|电信|广电).*|微信|发送|长按.*|点击.*|识别图中.*)$/i;
  // 小标题：“【食材】”“食材准备：”，或者“用料”自己占一行
  const head = w => `(?:^|[\\n，。；;！!\\s])[^\\u4e00-\\u9fff\\n]{0,4}(?:[【\\[（(「]\\s*${w}\\s*[】\\]）)」]\\s*[:：]?|${w}\\s*(?:[:：]|(?=\\n)|$))`;
  const TITLE = new RegExp(head('(?:所需|准备|全部|需要的?|主要)?(?:食材|配料|用料|材料|原料|主料|辅料|调料|佐料|腌料|料汁|酱汁|酱料|蘸料|腌肉料|调味料|小料)(?:的?准备|清单|明细|表|如下|有|比例|用量)?'), 'g');
  const HOW = new RegExp(head('(?:详细|具体|制作|烹饪|操作)?(?:做法|步骤|方法|过程|流程)(?:如下)?') + '|(?:做法|步骤|方法)\\s*[:：](?=\\s*(?:1|①|一|第))', 'g'), TIP = new RegExp(head('(?:小?贴士|小提示|温馨提示|注意事项|烹饪技巧|[Tt][Ii][Pp][Ss]?)'), 'g');
  // 像配料的词。“可乐、话梅”在认菜名的词表里算做法，这里要当食材
  const EAT = new Set('可乐 雪碧 啤酒 红酒 白酒 米酒 黄酒 花雕 醪糟 酒酿 柠檬 话梅 梅子 乌梅 桂花 玫瑰 荷叶 粽叶 紫苏 苏叶 罗勒 九层塔 迷迭香 薄荷 抹茶 奶油 黄油 番茄汁 豆瓣 剁椒 泡椒 干椒 芥末 蜂蜜 陈皮 仔姜 子姜 嫩姜 生姜 老姜 大蒜 白芝麻 黑芝麻 虾皮 酵母 奶粉 冰块 饺子皮 馄饨皮 春卷皮 香菜叶 高汤 骨汤 上汤 清水 盐水'.split(' ')), NOT = /^(?:出水|流油|过油|滴水|泡水|不油|起油|宽油|放油|加水|水分|水面|油温|油烟|油腻|糖分|酱香|料理|水煮|糖醋|油炸|油泼|油焖|葱爆|酱爆|姜爆)$/;
  const edible = t => t.k === 'M' || EAT.has(t.w) || !NOT.test(t.w) && t.k !== 'F' && sideOf(t.w) === 1, SMALL = new Set('丝 片 丁 块 条 段 末 圆 粒 泥 茸 蓉 花 仔 件 干 松 粉 汁 肉 皮 叶 头 根 籽 粒 碎 瓣 卷'.split(' '));
  const food = n => { const c = DishName.cut(n); return !!n && (sideOf(n) === 1 && !NOT.test(n) || c.some(edible)); };
  const LEAD = /^(?:准备好?|加入|放入|倒入|撒入?|淋入?|调入|磕入|打入|舀入?|切(?![面片])|备好?|取|买|需要?|还有|另外|另加|再?来|再?加|放|倒|用|再|然后|最后|接着|先|约|大约|各|共|一共|和(?!牛)|与|及|以及|的)+/;
  const TAIL = /(?:上色|提鲜|增香|增鲜|调味|去腥.*|去味|去膻|腌制.*|备用.*|切(?:片|丝|段|块|丁|末|碎|条|滚刀块|小.*|大.*|好|成.*).*|洗净.*|清洗.*|打散.*|拍碎.*|拍扁.*|剁碎.*|剁成.*|焯水.*|泡发.*|解冻.*|即可.*|左右|等等?|少放|多放|按.*口味.*|看口味.*|随意|按需.*|根据.*|看个人.*|依.*而定|[约各共]|大约)$/;
  const BADQ = /^\s*(?:小时|钟头?|人(?!参)|月|星期|多?小时|步|视频|作品|赞|方法|技巧|窍门|秘诀|关键|问题|原因|动作|菜(?![心花籽头叶苔薹干脯椒油])|部分|阶段|次|遍|就|都|也|不|左右的时间)/, NO = /不用|不加|不放|不要|没有|无需|别放|不需/;

  // 认字时常见的混淆，只在数字旁边改：5OOg → 500g，l勺 → 1勺，2匀 → 2勺，5009 → 500g
  const mend = t => t.replace(/[！-～]/g, c => /[０-９Ａ-Ｚａ-ｚ／．～％]/.test(c) ? String.fromCharCode(c.charCodeAt(0) - 0xfee0) : c).replace(/(^|[^\da-zA-Z])[lI|](?=\d|[oO]\d?\s*[gG克mM]|\s*(?:g|G|克|ml|mL|ML|毫升|kg|KG)(?![a-zA-Z]))/g, '$11').replace(/(\d)[oO○〇](?=[\doO○〇gG克mM])/g, '$10').replace(/(\d)[oO○〇](?=[\doO○〇gG克mM])/g, '$10').replace(/(^|[^\da-zA-Z])[lI|](?=\s*(?:大|小)?(?:勺|个|根|颗|块|片|斤|包|盒|棵|只|条|瓣|头|碗|把|汤匙|茶匙))/g, '$11')
    .replace(/([\d一二两三四五六七八九十半大小])[匀匁](?!称|速)/g, '$1勺').replace(/([\u4e00-\u9fff]\s*\d{1,3}0)9(?=$|[\s，,、。；;])/g, '$1g').replace(/½/g, '半').replace(/(^|[^\d])1\/2(?=\s*[\u4e00-\u9fff])/g, '$1半');
  const unit = q => q.replace(/^[约各\s]+/, '').replace(/(\d)\s*(?:kg|KG|Kg)(?![a-zA-Z])/g, '$1千克').replace(/(\d)\s*(?:ml|mL|ML|Ml)(?![a-zA-Z])/g, '$1毫升').replace(/(\d)\s*(?:g|G)(?![a-zA-Z])/g, '$1克').replace(/汤匙/g, '大勺').replace(/茶匙/g, '小勺').replace(/\s+/g, '').replace(/^(?:.*[十百千].+|[一两二三四五六七八九](?:克|毫升).*)$/, t => t.length > 2 || /克/.test(t) ? arab(t) : t);

  // [{ chars, sure, x, y, w, h }] → 一行一行的文字。左右两列的“名字 用量”并到一起；一句话被屏幕折成几行的，接回去
  const words = o => { // 图标常被认成一个没把握的怪字，头尾的去掉；整行都没把握就不要
    if (o.text != null) return o.text; let a = 0, b = o.chars.length; while (b - a > 2 && o.sure[a] < .6) a++; while (b - a > 2 && o.sure[b - 1] < .5) b--;
    const s = o.sure.slice(a, b); return s.reduce((x, y) => x + y, 0) / s.length < .55 ? '' : o.chars.slice(a, b).join('');
  };
  const rowsOf = (lines, W) => {
    const l = lines.map(o => ({ x: o.x, y: o.y, w: o.w, h: o.h, text: mend(words(o).trim()) })).filter(o => o.text && !(JUNK.test(o.text) && !ONLY.test(o.text)) && /[\u4e00-\u9fff\d]/.test(o.text)).sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2), rows = [];
    for (const o of l) { const r = rows.at(-1); if (r && Math.abs(r.c - o.y - o.h / 2) < Math.min(r.h, o.h) * .5) r.l.push(o); else rows.push({ c: o.y + o.h / 2, h: o.h, l: [o] }); }
    for (let i = 1; i < rows.length; i++) { // 名字在上、用量在下的卡片：上下配对
      const r = rows[i], up = rows[i - 1]; if (!up.l || !r.l.every(o => ONLY.test(o.text)) || r.c - up.c > Math.max(up.h, r.h) * 2.6 || up.l.some(o => HAS.test(o.text)) || r.l.length !== up.l.length) continue;
      const by = (p, q) => p.x + p.w / 2 - q.x - q.w / 2; r.l.sort(by); up.l.sort(by); up.l.forEach((o, k) => { o.text += ' ' + r.l[k].text; o.w = Math.max(o.w, r.l[k].w); }); r.l = null;
    }
    const out = [], list = rows.filter(r => r.l), wide = r => r.l.some((o, i) => i && o.x - r.l[i - 1].x - r.l[i - 1].w > r.h * 1.5);
    for (const r of list) r.l.sort((a, b) => a.x - b.x);
    const right = r => r.l.at(-1).x + r.l.at(-1).w, ems = t => [...t].reduce((n, c) => n + (/[\x00-\x7f]/.test(c) ? .55 : 1), 0);
    const full = (r, next) => { // 这一行是不是写满了才换行的：下一行开头那个词，接在这行后面就放不下
      if (wide(r)) return false; const x = r.l[0].x, em = (right(r) - x) / ems(r.l.map(o => o.text).join('')), to = right(r) + em * ems(next.l[0].text.match(/^(?:[\w.~-]+[，。、；：！？,.;:!?）)]*|.[，。、；：！？）)]*)/)[0]); if (to > W * .93) return true;
      const same = list.filter(q => !wide(q) && Math.abs(q.l[0].x - x) < r.h * 1.5).map(right), edge = Math.max(...same); return edge - x > em * 13 && same.filter(v => edge - v < em * 3).length > 2 && to > edge - em * .3;
    };
    let up = null;
    for (const r of list) {
      let t = '', last = null; for (const o of r.l) { t += !last ? '' : AMT.test(o.text) && !HAS.test(last.text) || /^\d{1,3}$/.test(o.text) ? ' ' : o.x - last.x - last.w < r.h * .7 && !END.test(last.text) ? '' : '，'; t += o.text; last = o; }
      const dx = up ? r.l[0].x - up.r.l[0].x : 0, mid = up ? r.l[0].x + right(r) - up.r.l[0].x - right(up.r) : 0; // 居中的字幕，一行是一句，不接
      const goOn = up && full(up.r, r) && !wide(r) && Math.abs(dx) < r.h * 2.2 && !(Math.abs(dx) > r.h * .5 && Math.abs(right(r) - right(up.r)) > r.h * .5 && Math.abs(mid) < r.h) && r.c - up.r.c < r.h * 2.4 && Math.abs(up.r.h - r.h) < r.h * .3 && !/[。！!？?：:]$/.test(up.row.text) && !/^(?:\d{1,2}\s*[.、)）]|[①-⑳]|第.步|[【·•▪◆★])/.test(t);
      if (goOn) { up.row.text += t; up.r = r; } else { const row = { text: t, h: r.h }; out.push(row); up = { row, r }; }
    }
    return out;
  };

  // 收拾名字：去掉动词、处理方法和标点
  const trim = s => { let n = s, p; do { p = n; n = n.replace(/^[^\u4e00-\u9fffa-zA-Z]+|[：:.\s·、,，;；*×xX+＋=~\-—]+$/g, '').replace(LEAD, '').replace(TAIL, ''); } while (n !== p); return n; };
  const pure = n => { if (n.length > 1 && !NOT.test(n) && SIDE.exec(n)?.[0] === n) return true; const c = DishName.cut(n); return c.some(edible) && c.every((t, i) => edible(t) || SMALL.has(t.w) || /^[小大干鲜生熟老嫩白黑红青绿黄紫甜香冻净去温热冷凉水玉]$/.test(t.w)); };
  const SAY = /[的了是会把就都也很到给让它你我他这那吗呢吧啊]/;
  const near = (s, end) => { // 紧挨着用量的那个配料：“准备五花肉”400克 → 五花肉；2勺“生抽上色” → 生抽
    const c = DishName.cut(s), ok = t => edible(t) || SMALL.has(t.w); let a, b;
    if (end) { b = c.length; while (b > 0 && !ok(c[b - 1])) b--; a = b; while (a > 0 && ok(c[a - 1])) a--; if (c.slice(b).map(t => t.w).join('').length > 1) return ''; }
    else { a = 0; while (a < c.length && !edible(c[a])) a++; b = a; while (b < c.length && ok(c[b])) b++; if (c.slice(0, a).map(t => t.w).join('').length > 1 || c[b] && 'NPBF'.includes(c[b].k || '-')) return ''; }
    const l = c.slice(a, b); return l.some(edible) ? l.map(t => t.w).join('') : '';
  };
  const BRAND = /^(?:蒸鱼豉油|拌[饭面]酱|炸酱|炖肉料|腌肉料|烧烤[料酱]|烧汁|卤[料水汁]包?|炒鸡酱|辣鲜露|炖肉粉|食用[盐碱]|小苏打|泡打粉|浓汤宝|皮冻)$/;
  // 平时算一道菜或小吃，写了用量就是食材：汤圆 10个、萝卜干 1包。“一碗馄饨”说的还是吃的
  const HALF = /^(?:速冻|手工|即食)?(?:水饺|饺子|汤圆|馄饨|抄手|手抓饼|方便面|泡面|红豆沙|绿豆沙|螺蛳粉|卤蛋|茶叶蛋|咸鸭蛋|土豆粉|凉皮|油渣|猪油渣|豆浆|油泼辣子|梅干菜|萝卜干)$/;
  const named = (s, end, loose, list) => {
    if (NO.test(s)) return ''; const n = trim(s); if (!HAN.test(n) || n.length > 24) return ''; if (HALF.test(n)) return n;
    if (n.length < 11 && !SAY.test(n) && (pure(n) || BRAND.test(n))) return n;
    if (list && loose && n.length < 9 && !SAY.test(n) && food(n)) return n; // 配料表里怎么写就怎么记：蒸肉米粉、炸蒜
    const k = near(n, end), rest = k && (end ? n.slice(0, n.length - k.length) : n.slice(k.length)); // 剩下的字像在说话，就只留配料；像名字的一部分（郫县豆瓣），整个留下
    if (loose && n.length < 9 && !SAY.test(n) && food(n) && (!k || rest.length < (end ? 5 : 2) && !DishName.cut(rest).some(t => t.k === 'S') && !/[加放倒入切炒煮炖焖蒸煎炸拌腌里锅把备点个用好]/.test(rest))) return n;
    if (k) return k;
    return loose && end && n.length > 1 && n.length < (list || /[粉酱料汁油菜肉鱼虾]$/.test(n) ? 9 : 7) && !SAY.test(n) && !/[人次天年月日钟时集炒煮炖焖蒸煎炸拌倒加放火分步做吃喝买看想]/.test(n) && !DishName.cut(n).some(t => t.k === 'F' || t.k === 'S' && !/[粉酱料汁油]$/.test(n)) ? n : '';
  };
  const DOING = /^\s*(?:$|[（(，,]|左右|切|洗|去|拍|剁|泡|焯|备用|打散|提前|用|即可|就)/;
  // 一小段话 → [[名字, 用量]]。“面粉500克水250克”“1个鸡蛋2个番茄”都拆得开
  const pull = (seg, list) => {
    const m = [...seg.matchAll(ALL)].filter(x => { const t = seg.slice(x.index + x[0].length); return !BADQ.test(t) && !(/个$/.test(x[0]) && /^粉丝/.test(t)); }).map(x => ({ q: x[0], a: x.index, b: x.index + x[0].length })), out = [];
    for (let i = 1; i < m.length; i++) if (/^\s*[（(\/=]\s*$/.test(seg.slice(m[i - 1].b, m[i].a)) || !HAN.test(seg.slice(m[i - 1].b, m[i].a)) && (/斤$/.test(m[i - 1].q) && /两半?$/.test(m[i].q) && m[i - 1].b === m[i].a || /^[克毫gm千k]/i.test(m[i].q.replace(/[\d.\s]+/, '')) && !/^[克毫gm千k]/i.test(m[i - 1].q.replace(/[\d.\s]+/, '')))) { m[i - 1].b = m[i].b; m[i - 1].q = seg.slice(m[i - 1].a, m[i].b); m.splice(i--, 1); } // 1盒(400克)
    for (const x of m) { const z = seg.slice(x.b).match(/^\s*(?:[）)]|[（(][^（）()]{1,8}[）)])/); if (z && (z[0].trim().length > 1 || /[（(]/.test(x.q))) { x.b += z[0].length; x.q += z[0]; } }
    if (!m.length && /\S\s+\S/.test(seg) && seg.trim().split(/\s+/).every(t => pure(trim(t)))) return seg.trim().split(/\s+/).map(t => [trim(t), '']); // 五花肉 豆角 面条
    const bare = !m.length && seg.match(/^(.*?[\u4e00-\u9fff）)])\s*[x×X*]?\s*(\d{1,4})$/), who = bare && trim(bare[1]); if (who && who.length < 9 && pure(who)) return [[who, sideOf(who) || +bare[2] > 20 ? bare[2] : bare[2] + '个']]; // “番茄 4”没写单位
    if (!m.length) { const n = trim(seg.replace(/^(.*?)[:：]/, '')); return n.length < 9 && !SAY.test(n) && !NO.test(n) && (pure(n) || list && food(n) && n.length < 7 && !DishName.cut(n).some(t => t.k === 'F' || t.k === 'S' && !edible(t)) && !/[先再后待把将切加放倒洗炒煮炖焖蒸煎炸拌腌烧热碎爆开始好成为]/.test(n)) ? [[n, '']] : []; }
    let used = 0;
    for (let i = 0; i < m.length; i++) {
      const before = seg.slice(Math.max(used, i ? m[i - 1].b : 0), m[i].a), to = m[i + 1]?.a ?? seg.length, after = seg.slice(m[i].b, to);
      const colon = before.replace(/^.*[:：](?=.*[\u4e00-\u9fff])/, ''), eaten = t => /[碗份盘顿]$/.test(m[i].q) && HALF.test(trim(t)); if (eaten(colon)) { used = m[i].b; continue; }
      const n = named(colon, true, DOING.test(after) || i < m.length - 1, list);
      if (n) { out.push([n, m[i].q]); used = m[i].b; continue; }
      if (eaten(after)) { used = to; continue; } const k = named(after, false, true, list); if (k) { out.push([k, m[i].q]); used = to; }
    }
    return out;
  };
  const SEP = /[\n，,、。；;！!？?+＋|｜•·●▪◆]+/;
  // “盐、糖各1勺” → 盐 1勺，糖 1勺
  const each = t => t.replace(new RegExp(`((?:[\\u4e00-\\u9fff]{1,7}[、 ])+)([\\u4e00-\\u9fff]{1,7}?)\\s*各\\s*(${AMOUNT})`, 'g'), (m, l, z, q) => [...l.split(/[、 ]/), z].filter(Boolean).map(n => food(trim(n)) ? n + ' ' + q : n).join('，'));
  // 空格隔开的好几样，先断成一样一样的：“五花肉500克 冰糖20克”“2勺生抽 1勺醋”“嫩豆腐 1盒 肉末 100克”
  const lay = (s, list) => {
    const w = s.replace(new RegExp(`(\\d)\\s+(?=[大小整满]?(?:${UNIT})(?![a-zA-Z]))`, 'g'), '$1').trim().split(/\s+/), out = []; let cur = [], done = false; if (w.length < 3 && !w.every(t => HAS.test(t))) return [s];
    for (const t of w) {
      const only = ONLY.test(t), own = !only && HAS.test(t) && pull(t, list).length > 0;
      if (cur.length && (own || done && (!only || ONLY.test(cur[0])))) { out.push(cur.join(' ')); cur = []; done = false; }
      cur.push(t); done ||= own || cur.length > 1 && cur.some(x => ONLY.test(x)) && cur.some(x => !ONLY.test(x));
    }
    return [...out, cur.join(' ')];
  };
  const one = (s, list) => s.trim() && s.length < 90 ? pull(s.replace(/^\s*(?:\d{1,2}\s*[.、)）]|[①-⑳])\s*/, ''), list).map(i => [...i, HAS.test(s)]) : [];
  const cells = (text, list) => each(text).split(SEP).filter(s => /[\u4e00-\u9fffa-zA-Z\d]/.test(s)).flatMap(s => lay(s, list)).map(s => one(s, list));
  const items = (text, list) => cells(text, list).flat();
  // 闲话里夹着的配料：写了用量的都要；没写用量的，得和两样以上写了用量的连在一起才算
  const chained = text => {
    const out = [], end = () => { out.push(...run.filter(i => i[1] || (i[0].length > 1 || sideOf(i[0])) && run.filter(x => x[1]).length > 1).map(i => [...i.slice(0, 3), true])); run = []; }; let run = [];
    for (const c of cells(text, false)) if (c.length) run.push(...c); else end(); end(); return out;
  };

  // 全文按小标题分块，按先后排好：[[哪种, 文字]]。list 配料，how 做法，tip 贴士，剩下的是闲话
  const partsOf = all => {
    const marks = [{ at: 0, end: 0, k: '' }]; for (const [re, k] of [[TITLE, 'list'], [HOW, 'how'], [TIP, 'tip']]) for (const m of all.matchAll(re)) marks.push({ at: m.index, end: m.index + m[0].length, k });
    return marks.sort((a, b) => a.at - b.at).map((m, i) => [m.k, all.slice(m.end, marks[i + 1]?.at ?? all.length).replace(/#\s*[^\s#]+/g, '\n')]);
  };
  const only = (parts, k) => parts.filter(p => p[0] === k).map(p => p[1]).join('\n');
  // 几块文字 → { ing: [[名字, 用量]], steps }；names 是像菜名的，菜名自己不算配料；loose：没写用量的也看看是不是配料
  const gather = (all, parts, names, loose) => {
    const found = parts.map(([k, t]) => [k, k === 'tip' ? [] : items(t, k === 'list')]), of = k => found.filter(f => f[0] === k).flatMap(f => f[1]), order = found.filter(f => f[0] !== 'how').flatMap(f => f[1].map(i => i[0])), at = i => { const x = order.indexOf(i[0]); return x < 0 ? order.length : x; };
    const got = new Map(), dish = new Set(names.filter(n => n.s >= 4.5 && DishName.cut(n.name).length > 1 || DishName.cut(n.name)[0]?.k === 'F').map(n => n.name)), put = (l, add = true) => { for (const [n, q] of l) { if (!q && dish.has(n) || n.length > 12) continue; const o = got.get(n); if (o) { if (!o[1]) o[1] = unit(q); } else if (add) got.set(n, [n, unit(q)]); } };
    put(of('list')); const listed = got.size > 1, bare = of('').filter(i => !i[1]);
    put(parts.filter(p => !p[0]).flatMap(p => chained(p[1]))); if (loose && !listed && bare.length > 2) put(bare); put(of('how').filter(i => i[1]), !listed && got.size < 3);
    const how = only(parts, 'how'); let steps = pickSteps(how || all); // 编号没认出来的，就一行算一步
    if (!steps.length && how) { const l = how.split('\n').map(t => t.replace(/^\s*(?:\d{1,2}(?!\d)\s*[.、)）]?|[①-⑳]|第.步)\s*(?=[\u4e00-\u9fff])/, '').replace(/^[^\u4e00-\u9fff\d]+|[；;，,。\s]+$/g, '')).filter(t => t.length > 3 && HAN.test(t)); if (l.length > 1) steps = l; else { const p = how.split(/[。；;！!\n]+/).map(t => t.trim()).filter(t => t.length > 3 && HAN.test(t) && !CHAT.test(t)); if (p.length > 2) steps = p; } steps = steps.slice(0, 20).map(t => t.slice(0, 200)); } // 做法写成一整段的，一句算一步
    return { ing: [...got.values()].sort((a, b) => at(a) - at(b)).slice(0, 40), steps, listed };
  };
  // 一张或几张截图认出来的行 → { ing, steps, names: 像菜名的, rows: 认出的每一行 }
  const parse = (shots, known = []) => {
    const rows = shots.flatMap(s => rowsOf(s.lines, s.w)), all = rows.map(r => r.text).join('\n'), parts = partsOf(all), names = findNames(rows, all, only(parts, ''), known), { ing, steps } = gather(all, parts, names, true);
    return { ing, steps, names, rows: rows.map(r => r.text) };
  };
  // 视频的文案、粘贴进来的菜谱 → { ing, steps }。文案里闲话多：有“食材：”这样的小标题，或者有两样写了用量，才算写了配料
  const notes = (text, names = []) => {
    const all = mend(text), { ing, steps, listed } = gather(all, partsOf(all), names); return { ing: listed || ing.filter(i => i[1]).length > 1 ? ing : [], steps };
  };
  const findNames = (rows, all, free, known) => { // 先看大标题、话题和正文，配料表里的不算；都没有才整张找
    const mid = rows.map(r => r.h).sort((a, b) => a - b)[rows.length >> 1] || 0, big = rows.filter(r => r.h > mid * 1.2 && !HAS.test(r.text)).sort((a, b) => b.h - a.h).slice(0, 2).map(r => r.text), tags = [...all.matchAll(/#\s*([^\s#，,。]+)/g)].map(m => m[1]), bare = t => t.replace(/#\s*[^\s#]+/g, ' ');
    let l = DishName.find([...big, bare(free)].join('\n'), tags, known); if (!l.length || l[0].s < 4.5) { const m = DishName.find([...big, bare(all)].join('\n'), tags, known); if (m[0]?.s > (l[0]?.s || 0)) l = m; }
    const top = rows[0]?.text || '', t = (big[0] || (rows.slice(1).filter(r => HAS.test(r.text)).length > 2 && top.length > 2 && !HAS.test(top) ? top : '')).replace(/[^\u4e00-\u9fff]+$|^[^\u4e00-\u9fff]+/g, ''); // 大标题就是菜名，词表里没有也照抄
    const dishy = DishName.cut(t).some(x => 'MF'.includes(x.k || '-') || x.k === 'N' && !SMALL.has(x.w)); // 作者的名字也常常在最上面，得像个菜才算
    if (/^[\u4e00-\u9fff]{2,10}$/.test(t) && (dishy || big[0] && !(l[0]?.s >= 4.5)) && !SAY.test(t) && !HAS.test(t) && !/[先再后将切加放倒入做学吃]|食材|配料|用料|材料|调料|做法|步骤|清单|准备/.test(t) && !(l[0]?.s >= 4.5 && t.includes(l[0].name))) l = [{ name: t, s: 6 }, ...l.filter(o => o.name !== t)].slice(0, 6);
    return l;
  };

  /* 把图片交给后台去认。太长的截图一段一段来 */
  let worker = null, no = 0, idle; const TALL = 2600;
  const ok = () => typeof Worker === 'function' && typeof WebAssembly === 'object' && typeof DecompressionStream === 'function' && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); // 最后这段是在问：这台手机的浏览器够不够新
  const ask = (img, tick) => new Promise((yes, fail) => {
    clearTimeout(idle); worker ||= new Worker('ocr/worker.js'); const id = ++no;
    worker.onmessage = ({ data: m }) => { if (m.id !== id) return; if (m.step) tick(m.step, m.p); else { idle = setTimeout(stop, 60000); m.error ? fail(new Error(m.error)) : yes(m.lines); } };
    worker.onerror = e => { stop(); fail(new Error(e.message || 'worker')); }; worker.postMessage({ id, img }, [img.data.buffer]);
  });
  const stop = () => { worker?.terminate(); worker = null; }; // 用完放掉，省手机的内存
  const load = file => new Promise((yes, fail) => { const i = new Image(); i.onload = () => yes(i); i.onerror = () => fail(new Error('image')); i.src = URL.createObjectURL(file); });
  const scan = async (file, tick) => { // 返回 { lines, w }
    const i = await load(file);
    try {
      const k = Math.min(1, i.naturalHeight > i.naturalWidth * 1.5 ? 1300 / i.naturalWidth : 2400 / Math.max(i.naturalWidth, i.naturalHeight)), w = Math.round(i.naturalWidth * k), h = Math.round(i.naturalHeight * k), lap = 160, n = h <= TALL + lap ? 1 : Math.ceil((h - lap) / (TALL - lap)), lines = [];
      for (let p = 0; p < n; p++) {
        const y0 = p * (TALL - lap), H = n === 1 ? h : Math.min(TALL, h - y0), c = document.createElement('canvas'); c.width = w; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, w, H); g.drawImage(i, 0, -y0, w, h);
        const { data } = g.getImageData(0, 0, w, H); c.width = c.height = 0;
        for (const l of await ask({ data, w, h: H }, (s, v) => tick(s, s === 'read' ? (p + v) / n : v))) { // 两段重叠的地方，只留完整的那一份
          if (p && l.y < 4 || p < n - 1 && l.y + l.h > H - 4) continue; const y = l.y + y0; if (!lines.some(o => Math.abs(o.y - y) < l.h * .4 && Math.abs(o.x - l.x) < l.h)) lines.push({ ...l, y });
        }
      }
      return { lines, w };
    } finally { URL.revokeObjectURL(i.src); }
  };
  return { scan, parse, notes, rowsOf, items, mend, ok, stop };
})();
if (typeof module !== 'undefined') module.exports = Shot;
