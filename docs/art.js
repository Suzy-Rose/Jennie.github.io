// 图：实拍的菜、写着毛笔字的老盘子、应季的画、图标。图片从哪里来的，见 pic/CREDITS.txt
// 有实拍图的菜：图片名 → 菜名。名字对得上就自动配图
const PHOTO = new Map(Object.entries({
  doujiao: '豆角焖面 焖面 四季豆焖面 扁豆焖面 豆角焖面条 豆角蒸面 蒸面条 河南蒸面条', huiguo: '回锅肉 青椒回锅肉 尖椒回锅肉 四川回锅肉', baozai: '腊味煲仔饭 煲仔饭 腊肠煲仔饭 腊肉煲仔饭 广式煲仔饭',
  jichi: '可乐鸡翅 烤鸡翅 烤翅 奥尔良鸡翅 奥尔良烤翅 蜜汁鸡翅 香煎鸡翅 红烧鸡翅', sijidou: '干煸四季豆 干煸豆角 肉末四季豆 肉末豆角 榄菜四季豆 榄菜肉末四季豆 橄榄菜四季豆 橄榄菜肉末四季豆',
  hongshao: '红烧肉 毛氏红烧肉 湖南红烧肉', niunan: '土豆炖牛腩 土豆牛腩 土豆烧牛腩 土豆炖牛肉 土豆烧牛肉 柱候牛腩 红烧牛腩', luobo: '萝卜牛腩 萝卜炖牛腩 白萝卜炖牛腩 萝卜炖牛肉 广式萝卜牛腩',
  yumi: '玉米排骨汤 排骨汤 玉米胡萝卜排骨汤 胡萝卜玉米排骨汤 玉米炖排骨', fanqiemian: '番茄鸡蛋面 番茄鸡蛋挂面 番茄面 番茄鸡蛋汤面', muer: '凉拌木耳 凉拌黑木耳',
  luyu: '清蒸鲈鱼 蒸鲈鱼', guiyu: '清蒸鳜鱼 清蒸桂鱼 清蒸鱼 蒸鱼', suanrongxia: '蒜蓉粉丝蒸虾 蒜蓉粉丝虾 蒜蓉虾 蒜蓉蒸虾 蒜蓉开背虾 蒜香虾', zhengdan: '肉末蒸蛋 蒸蛋 鸡蛋羹 水蒸蛋 蒸水蛋 蒸鸡蛋',
  caomei: '想吃草莓 草莓', mapo: '麻婆豆腐 肉末豆腐', yuxiang: '鱼香茄子 鱼香茄子煲 肉末茄子 茄子煲', gali: '咖喱鸡块 咖喱鸡 咖喱饭 咖喱鸡饭 咖喱鸡肉饭 咖喱土豆鸡块 日式咖喱饭', baizhuoxia: '白灼虾 白灼大虾 盐水虾 水煮虾',
  feiniu: '日式肥牛饭 肥牛饭 洋葱肥牛饭 肥牛丼 肥牛丼饭 日式肥牛丼饭', yiner: '银耳莲子羹 银耳羹 银耳汤 银耳莲子汤 银耳莲子粥 红枣银耳羹 冰糖银耳', jizhua: '无骨鸡爪 柠檬鸡爪 柠檬无骨鸡爪 酸辣柠檬鸡爪',
  tangcu: '糖醋排骨 糖醋小排 红烧排骨', jiangpaigu: '酱排骨 酱香排骨 无锡排骨 无锡酱排骨', gongbao: '宫保鸡丁 宫爆鸡丁', shuizhu: '水煮牛肉 水煮肉片', koushui: '口水鸡', pijiuya: '啤酒鸭 红烧鸭 红烧鸭肉', huangniu: '小炒黄牛肉 小炒牛肉 湖南小炒黄牛肉',
  dapanji: '大盘鸡 新疆大盘鸡', youmen: '油焖大虾 油焖虾 茄汁大虾 番茄大虾', longxia: '小龙虾 麻辣小龙虾 油焖小龙虾 蒜蓉小龙虾 十三香小龙虾', tangcuyu: '糖醋鱼 糖醋鲤鱼', pijiuyu: '啤酒鱼 阳朔啤酒鱼 红烧鱼 红烧鲤鱼', kongxin: '蒜蓉空心菜 炒空心菜 清炒空心菜 空心菜',
  hupi: '虎皮青椒 虎皮尖椒 虎皮辣椒', huacai: '干锅花菜 炒花菜 花菜炒肉 花菜炒五花肉', disanxian: '地三鲜 东北地三鲜', heijiao: '黑椒牛柳 洋葱炒牛肉 彩椒牛柳', huaji: '香菇滑鸡 香菇蒸鸡 香菇蒸滑鸡', helan: '荷兰豆炒腊肠 荷兰豆炒腊肉 荷兰豆腊肠',
  xihulu: '西葫芦炒鸡蛋 西葫芦炒蛋', wosun: '凉拌莴笋 清炒莴笋', banfan: '韩式拌饭 石锅拌饭 韩国拌饭', youpo: '油泼面 陕西油泼面', laoyou: '老友粉 老友猪肉粉', laziji: '贵州辣子鸡', ganbianji: '干煸仔鸡 干煸鸡', meicai: '梅菜扣肉 梅干菜扣肉 扣肉',
  zhuti: '红烧猪蹄 卤猪蹄 猪蹄 红烧猪脚', wuhua: '香煎五花肉 煎五花肉 烤五花肉', danta: '蛋挞 烤蛋挞 葡式蛋挞', shutiao: '薯条 炸薯条', bingfen: '冰粉 红糖冰粉', niupai: '牛排 煎牛排 黑椒牛排', bocai: '菠菜炒鸡蛋 菠菜炒蛋', huadan: '滑蛋 炒滑蛋 炒鸡蛋',
  jisi: '凉拌鸡丝 手撕鸡 凉拌手撕鸡', tangyuan: '汤圆', yimian: '意大利面 意面 肉酱面 肉酱意面 番茄肉酱面 番茄肉酱意面 意式肉酱面', shaobing: '烧饼 芝麻烧饼', tangfanqie: '糖拌番茄 凉拌番茄 白糖番茄', youmai: '豆豉鲮鱼油麦菜', qincai: '香干芹菜炒肉 芹菜香干炒肉 芹菜炒香干 香干炒肉',
}).flatMap(([p, names]) => names.split(' ').map(n => [n, p])));
const photoFor = name => { // 说法不一样也算：西红柿就是番茄，“家常红烧肉”就是红烧肉
  const n = String(name || '').replace(/西红柿/g, '番茄').replace(/肉沫/g, '肉末').replace(/菜花/g, '花菜').replace(/洋芋|马铃薯/g, '土豆');
  return PHOTO.get(n) || PHOTO.get(n.replace(/^(?:家常|自制|秘制|私房|正宗|经典|老式|传统|懒人|妈妈|(?:超级?)?下饭的?|好吃的)+/, '')) || '';
};
// 没有实拍图的，写一个字在盘子上。w 白瓷画蝴蝶，g 青瓷，r 朱漆，k 黑漆。从上往下，先对上的算数
const GLYPH = [[/粥/, '粥k'], [/羹$/, '羹k'], [/汤圆|圆子|双皮奶|冰淇淋|雪糕|布丁|[露冻酪]$/, '甜w'], [/汤$/, '汤k'], [/饭$|盖浇|寿司|粽/, '饭k'], [/粉$|粉丝$|米线/, '粉k'], [/面$|面条|凉皮|乌冬|疙瘩|焖子/, '面k'], [/饺|馄饨|云吞|抄手|烧麦/, '饺k'], [/饼(?!干)|馍|披萨|锅盔/, '饼k'], [/包$|包子|馒头|花卷|吐司/, '包k'], [/糕|饼干|蛋挞|麻花/, '糕w'],
  [/茶|咖啡|饮|汁$|可乐$|酸奶/, '茶g'], [/煲$|砂锅/, '煲k'], [/锅$|火锅|麻辣烫|冒菜/, '锅k'], [/鱼(?!香)|鲈|鳜|鲫|带鱼|三文/, '鱼w'], [/虾/, '虾w'], [/蟹/, '蟹w'], [/蛤|贝|蚝(?!油)|鱿|螺|鲍(?!菇)|海鲜|花甲/, '鲜w'], [/鸡(?!蛋|精)/, '鸡r'], [/鸭/, '鸭r'], [/鹅/, '鹅r'], [/牛(?!奶|油)/, '牛r'], [/羊/, '羊r'],
  [/肉|里脊|排骨|猪|肘|蹄|腊|肠|培根|火腿|肚|肝|腰花|丸|狮子头/, '肉r'], [/蛋/, '蛋w'], [/豆腐|腐竹|豆皮|千张|豆干|香干/, '豆w'], [/茄/, '茄g'], [/土豆|薯|山药|芋/, '薯g'], [/豆/, '豆g'], [/瓜/, '瓜g'], [/菇|菌|木耳|银耳/, '菌g'], [/笋/, '笋g'], [/藕/, '藕g'], [/椒/, '椒g'], [/菜|菠|芹|葱|西兰花|萝卜/, '菜g'], [/果|莓|芒|桃|梨|橙|柠檬|枣/, '果g'], [/甜|糖|奶|冰/, '甜w']];
const BY_CAT = { stir: '菜g', snack: '味r', staple: '饭k', stew: '锅k', noodle: '面k', cold: '菜g', congee: '粥k', steam: '鲜w', pot: '煲k', braise: '肉r', fruit: '果g', sweet: '甜w' };
const PLATE = { w: ['#24446b', 62, 106], g: ['#2b2622', 84, 101], r: ['#f7e3b0', 86, 101], k: ['#ecd39a', 84, 101] }; // 字的颜色、大小、中心高度
const seen = new Set(); document.addEventListener('load', e => { if (e.target.dataset?.pic) seen.add(e.target.dataset.pic); }, true); // 显示过的图直接画，列表重画时不会闪
const dishArt = (d, lazy) => {
  const p = photoFor(d.name); if (p) return `<img src="pic/${p}.webp" alt=""${lazy ? ` data-pic="${p}"${seen.has(p) ? '' : ' loading="lazy"'}` : ''}>`;
  const [c, k] = GLYPH.find(([re]) => re.test(d.name))?.[1] || BY_CAT[d.cat] || '味g', [color, size, y] = PLATE[k];
  return `<svg class="plate" viewBox="0 0 200 200" aria-hidden="true"><image href="pic/plate-${k}.webp" width="200" height="200"/><text x="100" y="${(y + size * .353).toFixed(1)}" font-size="${size}" fill="${color}" text-anchor="middle">${c}</text></svg>`;
};
const season = () => ['winter', 'spring', 'summer', 'autumn'][Math.floor((new Date().getMonth() + 1) % 12 / 3)]; // 冬天红梅，春天玉兰，夏天瓜果，秋天石榴
const SCENE = { orders: '<i class="scene lychee"></i>', fridge: '<i class="scene gourd"></i>', ideas: '<i class="scene carp"></i>' };
const AVATAR = '<img src="pic/avatar.webp" alt="">';

const I = (p, extra = '') => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;
const ICON = {
  bowl: I('<path d="M3.500 11.500h17c0 4.800-3.200 7.500-8.500 7.500s-8.500-2.700-8.500-7.500zM9 21h6M9.300 8.300c-1.300-1.400 1.300-2.300 0-4M14.300 8.300c-1.300-1.400 1.300-2.300 0-4"/>'),
  list: I('<rect x="5" y="4.500" width="14" height="16" rx="2.500"/><path d="M9 4.500V3h6v1.500M8.500 10h7M8.500 14h7"/>'),
  fridge: I('<rect x="6" y="3" width="12" height="17" rx="2.500"/><path d="M6 9.500h12M9 6v1.500M9 12v3M8 20v1.500M16 20v1.500"/>'),
  book: I('<path d="M12 6.800C10 5.200 7.300 4.600 4 4.800v13.400c3.300-.2 6 .4 8 2 2-1.600 4.700-2.200 8-2V4.800c-3.300-.2-6 .4-8 2zM12 6.800v13.400M7 8.800c1 0 1.800.2 2.500.5M7 12.300c1 0 1.800.2 2.500.5"/>'),
  me: I('<circle cx="12" cy="8.200" r="3.900"/><path d="M4.700 20c.5-4.200 3.400-6.300 7.300-6.300s6.800 2.100 7.300 6.300z"/>'),
  search: I('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>'),
  plus: I('<path d="M12 6v12M6 12h12"/>', 'style="stroke-width:2.600"'),
  minus: I('<path d="M6 12h12"/>', 'style="stroke-width:2.600"'),
  x: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  up: I('<path d="M6 14l6-6 6 6"/>'), down: I('<path d="M6 10l6 6 6-6"/>'),
  trash: I('<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5"/>'),
  edit: I('<path d="M5 19l1-4L16 5l3 3L9 18z"/>'),
  cart: I('<path d="M3 5h2.500l2 10.500h10L20 8H6.500"/><circle cx="9" cy="19.500" r="1.300"/><circle cx="16" cy="19.500" r="1.300"/>'),
  dice: I('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.500 8.500v.01M15.500 8.500v.01M12 12v.01M8.500 15.500v.01M15.500 15.500v.01" stroke-width="2.800"/>'),
  heart: '<svg class="i heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500C2 14 2.500 5 8 5c2.200 0 3.400 1.300 4 2.500C12.600 6.300 13.800 5 16 5c5.500 0 6 9-4 15.500z" fill="#b3402f"/></svg>',
  carrot: I('<path d="M14.500 9.500C17.500 12.500 10.500 20 4 20C4 13.500 11.500 6.500 14.500 9.500zM8 13.700l1.700 1.700M11 10.800l1.500 1.500M14.500 9.500C14 6.500 16 4 19.800 4.200C20 8 17.500 10 14.500 9.500z"/>'),
  bottle: I('<path d="M10 3.500h4M10.300 3.500V7.300C10.300 9.300 7 9.800 7 12.700V18.500a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V12.700C17 9.800 13.700 9.300 13.700 7.300V3.500M7 13.500h10M7 17.300h10"/>'),
  play: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 6.200v11.600a.8.8 0 0 0 1.200.7l9.300-5.800a.8.8 0 0 0 0-1.400L9.700 5.500a.8.8 0 0 0-1.200.7z" fill="currentColor"/></svg>',
  link: I('<path d="M10 14.200a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.300 1.300M14 9.800a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.300-1.300"/>'),
  scan: I('<path d="M4 8.500V5.500a1.500 1.500 0 0 1 1.500-1.500h3M15.500 4h3A1.500 1.500 0 0 1 20 5.500v3M20 15.500v3a1.500 1.500 0 0 1-1.500 1.500h-3M8.500 20h-3A1.500 1.500 0 0 1 4 18.500v-3M8 9.500h8M8 12.500h8M8 15.500h5"/>'),
  spoon: I('<path d="M13.300 10.700L4.500 19.500M13 11c-2-2-1-5.500 1.300-7.200s5-1.200 6.200 0 1.700 3.900 0 6.200S15 13 13 11z"/>'),
  go: I('<path d="M9 6l6 6-6 6"/>'), camera: I('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>'),
};
const starPath = 'M12 2.800l2.800 5.900 6.400.8-4.700 4.500 1.200 6.400-5.700-3.100-5.700 3.100 1.200-6.400L2.800 9.500l6.400-.8z';
const stars = v => `<span class="stars" role="img" aria-label="${(+v || 0).toFixed(1)}星">${[0, 1, 2, 3, 4].map(i => {
  const f = Math.max(0, Math.min(1, v - i)); const w = f > .75 ? 24 : f >= .25 ? 12 : 0;
  return `<svg viewBox="0 0 24 24"><path d="${starPath}" fill="#e0d3b6"/>${w ? `<svg width="${w}" height="24" viewBox="0 0 ${w} 24"><path d="${starPath}" fill="#c98a1b"/></svg>` : ''}</svg>`;
}).join('')}</span>`;
