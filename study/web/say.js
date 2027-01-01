/* 把一段大白话拆成一件件事，再排进今天的空档。全在手机上算，不联网。
   SAY.parse(话, 现在, 学习的说法, 没说哪天算哪天) -> [{t 事, d 日期, h 几点, m 大概多少分钟, fix 说了准点, rep, core, p 说的时段, win 时段的范围, seq 接着上一件}]
   SAY.plan(事, 现在几分, 已占的时间) -> 同一批事，能排的都有了 h */
window.SAY=(()=>{
const pad=n=>String(n).padStart(2,'0'),hm=m=>pad(m/60|0)+':'+pad(m%60),mins=h=>{const[a,b]=h.split(':').map(Number);return a*60+b};
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),shift=(k,n)=>{const[a,b,c]=k.split('-').map(Number);return key(new Date(a,b-1,c+n))};
const C={零:0,〇:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
const num=s=>{if(s==='半')return .5;if(/^[\d.]+$/.test(s))return+s;let n=0,c=0;for(const x of s){if(x==='百'){n+=(c||1)*100;c=0}else if(x==='十'){n+=(c||1)*10;c=0}else c=C[x]??c}return n+c};
const N='(?:\\d{1,2}|[零〇一二两三四五六七八九十]{1,3})';
/* 一天里的时段：[开始, 结束]，单位是分钟 */
const PART=[['凌晨|半夜',0,300],['起床后?|清早|清晨|大清早|一大早|一早|早晨|早上|今早|明早|早起|上班前|吃完早饭后?|早饭后',390,560],['上午',520,715],['中午|正午|午休|午饭后|吃完午饭后?',720,840],['下午|午后',830,1080],['傍晚|下班以?后|下了班|下班(?=去|买|接|跑|吃|回|做|健)|放学后',1050,1230],['晚上|今晚|明晚|夜里|夜晚|晚饭后|吃完晚饭后?|回家后?|到家后?',1130,1390],['睡前|睡觉前|临睡前?',1310,1420]];
const PARTS=PART.map(p=>p[0]).join('|'),part=w=>PART.find(p=>RegExp('^(?:'+p[0]+')$').test(w));
const DAY='今天|今日|今儿|明天|明儿|大后天|后天|(?:下下|下|这|本)?(?:周|星期|礼拜)[一二三四五六日天]|\\d{1,2}月\\d{1,2}[日号]?|[一二三四五六七八九十]{1,2}月[一二三四五六七八九十]{1,3}[日号]|\\d{1,2}[日号](?!楼|线|院|厅)';
const CLK=`(?:${N}:\\d{2}|${N}点(?:半|一刻|三刻|钟|整|[零〇]?\\d{1,2}分?|[零〇]?[一二三四五六七八九十]{1,3}分?)?)`;
const VERB='去|买|看|做|学|背|写|洗|吃|跑|开|打|交|整理|收拾|复习|预习|练|刷|听|读|睡|接|送|见|约|回|寄|取|拿|办|充|缴|拖|扫|锻炼|健身|运动|散步|游泳|上课|上班|加班|聚餐|理发|剪|体检|考|报名|预约|打印|签|问|发|联系|处理|完成|准备|搬|修|换|带|陪|逛|喂|遛|煮|炒|泡|擦|晒|晾|叠|挂号|面试|培训|值班|冥想|拉伸|午睡|逛街|出门|玩|追|拍|录|画|弹|唱|订|改|查|退|还|找|聊|开会';
const LINK='然后|接着|再然后|随后|之后再?|完了再?|再就是|还有就?是?|另外|顺便|顺路|最后|以及|并且|同时',SEQ='^(?:先|再|然后|接着|随后|之后|最后|完了)';
/* 一件事大概多久、放在哪个时段合适、后面留多少空，几点以后就晚了（关门了，或者会打扰人）。先对上的算数 */
const KIND=[
 [/^(早点|早些|早一点).{0,2}睡|^睡觉$|^上床/,10,[[1350,1420]],0],[/午睡|午休|小睡|睡.{0,2}觉|眯一会/,30,[[750,840]],0],
 [/电影|看剧|追剧/,110,[[1200,1380]],0],[/模考|套卷|套题|整套/,120,[[540,710],[840,1080],[1140,1320]],10],
 [/医院|看病|体检|看牙|复查|挂号|拔牙|打疫苗/,120,[[540,710],[840,1020]],30,1050],[/银行|政务|办证|营业厅|派出所|社保|车管所|邮局|4s店|保养|年检/i,60,[[570,710],[840,1020]],25,1050],
 [/面试|笔试|考试/,120,[[540,710],[840,1080]],30],[/上班|值班/,540,[[540,1080]],30],[/加班/,120,[[1110,1320]],20],
 [/开.{0,3}会|会议|例会|周会|组会|^有?[个场]?.{0,3}会$|培训|汇报/,60,[[570,710],[840,1080]],10],[/早饭|早餐/,20,[[420,540]],5],[/午饭|午餐/,40,[[700,780]],5],[/做饭|煮|炒菜|烧菜/,45,[[1050,1130],[660,730]],5],
 [/聚餐|聚会|约会|请.{0,4}吃|约.{0,6}饭|[跟和与陪].{1,6}吃|火锅|烧烤|见.{0,5}(朋友|同学|客户|面)/,100,[[1080,1200],[700,780]],20],[/晚饭|晚餐|吃饭/,40,[[1060,1160],[700,780]],5],
 [/跑步|跑.{0,4}(公里|圈)|健身|锻炼|运动|游泳|打球|篮球|羽毛球|瑜伽|骑车|撸铁|跳绳/,45,[[1050,1230],[390,510],[1230,1310]],15],[/散步|遛狗|走走|遛弯/,30,[[1150,1290],[1050,1150]],5],[/拉伸|冥想|泡脚/,15,[[1290,1400]],0],
 [/买菜|超市|市场|逛街|购物|商场/,60,[[1020,1110],[570,690]],15,1290],[/理.{0,2}发|剪.{0,2}[头发]/,45,[[840,1080],[1110,1230]],15,1260],[/接.{0,4}(孩子|娃|人|放学)|送.{0,4}(孩子|娃|人)|机场|车站/,45,[[960,1080],[450,540]],15],
 [/快递|打印|取.{0,4}(件|药|报告)|退货/,15,[[1050,1170],[720,780],[570,690]],10,1290],[/取钱|存钱|充话费|缴费|交.{0,2}费|签字|倒垃圾/,15,[[1050,1170],[720,780],[570,690]],10],[/打.{0,3}电话|回.{0,4}(消息|信息|微信|邮件|电话)|发.{0,4}(邮件|消息|微信)|联系|预约|报名|订.{0,5}(票|酒店|餐)|问一?下/,10,[[600,710],[870,1020],[1140,1260]],5,1320],
 [/洗.{0,3}衣|晾|晒被|叠衣/,20,[[1140,1260],[570,690],[960,1080]],5],[/洗澡|洗头/,25,[[1260,1380]],5],[/打扫|收拾|拖地|扫地|家务|整理.{0,4}(房间|屋|衣柜|桌)|擦|洗碗|换床单/,40,[[960,1070],[600,710],[1140,1260]],5],
 [/写.{0,10}(报告|周报|日报|月报|总结|方案|材料|论文|稿|ppt|文档|计划)|ppt|改.{0,8}(稿|方案|报告|材料)|报表|报告|方案|总结/i,60,[[540,710],[840,1080],[1140,1290]],10],
 [/题|真题|试卷|卷子|作业/,45,[[1160,1310],[540,710],[840,1060]],10],[/课|学|复习|预习|背|单词|英语|练字|书法|乐器|吉他|钢琴/,40,[[1160,1310],[540,710],[840,1060]],10],[/书|阅读|读/,30,[[1230,1380],[750,840]],5]];
const CORE={poem:[12,[[400,570],[720,840],[1170,1390]]],anki:[15,[[735,850],[500,690],[1060,1380]]],study:[30,[[1170,1320],[540,700],[840,1060]]]};
/* 说了数量的，按数量估 */
const amount=t=>{let m;const q=`(\\d+|[一二两三四五六七八九十百]+)`;
  if(m=t.match(RegExp(q+'\\s*(?:道|个)?题')))return Math.min(150,Math.max(10,Math.round(num(m[1])*1.5/5)*5));
  if(m=t.match(RegExp(q+'\\s*(?:套|张)(?:.{0,3}卷|真题|题)')))return 110*num(m[1]);
  if(m=t.match(RegExp(q+'\\s*(?:节|讲|集)')))return Math.min(180,40*num(m[1]));
  if(m=t.match(RegExp(q+'\\s*公里')))return/走|骑/.test(t)?10*num(m[1]):Math.max(15,Math.round(num(m[1])*7/5)*5);
  if(m=t.match(RegExp(q+'\\s*页')))return Math.max(10,Math.round(num(m[1])*1.5/5)*5);return 0};
const DUR=`(半|${N}|\\d+\\.\\d+)\\s*(个)?\\s*(半)?\\s*(小时|钟头|分钟|刻钟)(半)?`;
const span=s=>{const m=s.match(RegExp(DUR));if(!m)return 0;const u=/小时|钟头/.test(m[4])?60:m[4]==='刻钟'?15:1;return Math.round((num(m[1])+(m[3]||m[5]?.5:0))*u)};
const kind=t=>KIND.find(k=>k[0].test(t));

function clock(s,p,now){                       // 「三点半」加上前面说的时段，换成几分
  const m=s.match(RegExp(`^(${N})(?::(\\d{2})|点(半|一刻|三刻)?[零〇]?(\\d{1,2}|[一二三四五六七八九十]{1,3})?)`));if(!m)return null;
  let h=num(m[1]),k=m[2]?+m[2]:m[3]==='半'?30:m[3]==='一刻'?15:m[3]==='三刻'?45:m[4]?num(m[4]):0;if(h>24||k>59)return null;
  if(h<=12){const a=p?.[1];
    if(p){if(a>=720&&h<12)h+=a>=1310&&h<5?24:12;else if(a>=1050&&h===12)h=24;else if(a<720&&h===12&&a<300)h=0}
    else if(h<7)h+=12;else if(h<12&&now>h*60+k+5&&h+12<24)h+=12}
  return Math.min(h*60+k,1439)}

const clean=t=>{
  t=t.replace(/^(?:的话|的时候|时候|[\s的,、])+/,'').replace(/[\s,、]+$/,'');let o;
  do{o=t;t=t.replace(/^(?:嗯+|呃+|额+|[呢啊哦呀嘛]|那个|就是说?|然后|接着|再然后|随后|之后|完了|再就是|还有就是|还有|另外|顺便|顺路|最后|以及|并且|同时|首先|其次|但是|不过|可是|但|第[一二三四五]件?事?[是,]?|我们?|咱们?|自己|也|还|就|再|又|先|(?:等|待|过)?一?会儿?(?=去|把|再|要|就|[看做学背写洗买打])|马上|现在|立刻|赶紧|有空的?话?|有时间的?话?|有时间|回来(?:以后|之后|后)?(?=.)|想要|想|得|要|打算|计划|需要|必须|应该|可能|大概|差不多|争取|尽量|记得|别忘了?|准备(?=去|把|在|看|做|学|写|背|跑|买|洗|吃|跟|和)|去(?=做[^饭]|学习|背|写|看[书课]|复习|练|刷)|[,、\s])+(?=.)/,'')}while(t!==o);
  t=t.replace(/(?:改到|推到|挪到|定在|约在|是在|安排在)$/,'');const m=t.match(/^把(.{1,16}?)(?:给)?(写|做|看|学|背|洗|交|发|弄|搞|整理|收拾|打扫|改|修|取|寄|还|买|拿|办|处理|准备|复习|听|读|刷|搞定|填|签|订)(?:了|完|好|掉|一下|一遍|出来|出去|上去|完了|好了)*$/);
  if(m)t=(m[2]==='搞定'||m[2]==='弄'||m[2]==='搞'?'弄好':m[2])+m[1];else if(/^把/.test(t)&&!RegExp(VERB).test(t))t=t.slice(1);
  return t.replace(/(.{2})(?:了|吧|啊|呢|哦|呀|哈|嘛|啦)+$/,'$1').replace(/^(?:用|花)?(?:大概|差不多)?$/,'')};

function parse(text,now,words,base){
  const T=key(now.getHours()<4?new Date(now-864e5):now),at=now.getHours()*60+now.getMinutes()+(now.getHours()<4?1440:0);
  let s=String(text||'').replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/(\d)\s*[：:]\s*(\d\d)/g,'$1:$2').replace(/(\d{1,2})\s*时(?!间|候|常)/g,'$1点').replace(/(^|[\n；;。])\s*(?:\d{1,2}|[一二三四五六七八九十]|[①-⑩]|[-*•·])\s*(?:[.．)）、]\s*(?=\D)|(?<=[①-⑩•·*-])\s*)/g,'$1').replace(/点钟/g,'点').replace(/钟头/g,'小时');
  s=s.replace(/(早|晚|快|慢|多|少|有|差|学|吃|看|做|喝|写|买|背|练|读|好|轻松|认真|简单)(一)点(?![半钟整一三\d])/g,'$1$2㸃');   // 「早一点」「学一点」不是一点钟
  s=s.replace(RegExp(`([^\\n,，。；;！!？?])(${LINK})(?=([^\\n,，。；;！!？?]{0,10}))`,'g'),(x,a,b,c)=>/^(还有|以及|并且|同时)/.test(b)&&!RegExp(`${VERB}|${CLK}|${PARTS}|${DAY}`).test(c)?x:a+'\n'+b).replace(/[，,。；;！!？?\n\r]+|\.(?!\d)/g,'\n');
  s=s.replace(/吃完饭(?:以后|之后|后)?|饭后/g,at<780?'午饭后':'晚饭后');
  const verb=RegExp(VERB),head=RegExp(`^(?:${VERB})`),when=RegExp(`(?:(?:${DAY}|每天|每晚|每周[一二三四五六日天])的?)?(?:${PARTS})的?(?:${CLK})?|(?:${DAY}|每天|每晚|每周[一二三四五六日天])(?:的?${CLK})?|${CLK}`,'g');
  const more=RegExp(`(?:再(?=(?:${VERB}))|(?:做|写|刷|看|学|背|跑|练|读|听|洗|买)(?=\\d|[一二两三四五六七八九十几个]+(?:道|个|节|讲|页|套|篇|首|公里|集|遍|圈|张|会|下)))`,'g');
  const split=c=>{const o=[];let cut=0,m;more.lastIndex=0;while(m=more.exec(c)){const b=c.slice(cut,m.index).replace(when,'');if(verb.test(b)&&b.length>1&&!/[一再去来想要会能给]$/.test(b)){o.push(c.slice(cut,m.index));cut=m.index}}o.push(c.slice(cut));return o};
  const bits=[];
  for(let c of s.split('\n').flatMap(split)){   // 没标点的长句：碰到新的时间，前面又已经是一件完整的事，就断开
    c=c.trim();if(!c)continue;let cut=0,m;when.lastIndex=0;const out=[];
    while(m=when.exec(c)){const b=c.slice(cut,m.index),b2=b.replace(when,'');when.lastIndex=m.index+m[0].length;
      if(verb.test(b2)&&b2.length>1&&!/(到|至|-|~|在|于|是|约|约了|定|定在|改到|等到|从|的|和|跟|给)$/.test(b2)){out.push(b);cut=m.index}}
    out.push(c.slice(cut));
    for(const x of out){                       // 顿号、「和」两边都是动作才拆
      let cur='';for(const y of x.split(/(、|和(?!平|尚))/)){if(y==='、'||y==='和'){cur+=y;continue}
        if(cur&&/[、和]$/.test(cur)&&head.test(y)&&verb.test(cur.slice(0,-1))&&cur.length>2){bits.push(cur.slice(0,-1));cur=y}else cur+=y}
      if(cur)bits.push(cur)}
  }
  const out=[];let day=base||T,win=null,last=null,rep='';
  for(let c of bits){const c0=c;
    const o={d:day,rep:''},seq=RegExp(SEQ).test(c.trim())&&!/^先/.test(c.trim())||/^回来/.test(c.trim()),soon=/^(?:我|先|要|得|今天|,|\s)*(?:先(?!生)|马上|现在|立刻|赶紧|(?:等|待|过)?一?会儿)/.test(c);let m,p=null,late=false;
    if(/^(?:我?(?:好累|太累|累死|累了|烦|不想|没什么|没事|就这些|就这样|没了|差不多就|嗯+|好的?)).{0,8}$/.test(c))continue;
    c=c.replace(/每天|每日|每晚/,x=>{o.rep='day';o.d=base||T;return x==='每晚'?'晚上':''}).replace(/每(?:个)?(?:周|星期|礼拜)([一二三四五六日天])/,(x,w)=>{o.rep='week';o.d=next(T,w,0);return''});
    if(m=c.match(RegExp(DAY))){const w=m[0];let k=null;
      if(/^今/.test(w))k=T;else if(/^明/.test(w))k=shift(T,1);else if(w==='后天')k=shift(T,2);else if(w==='大后天')k=shift(T,3);
      else if(/周|星期|礼拜/.test(w))k=next(T,w.at(-1),/^下下/.test(w)?2:/^下/.test(w)?1:0);
      else{const a=w.match(/^(.+?)月(.+?)[日号]?$/),y=+T.slice(0,4),d=a?num(a[2]):num(w.replace(/[日号]/,'')),mo=a?num(a[1]):+T.slice(5,7);k=mo<=12&&d<=31&&d>0?y+'-'+pad(mo)+'-'+pad(d):null;if(k&&k<T)k=a?key(new Date(y+1,mo-1,d)):key(new Date(y,mo,d))}
      if(k){if(!o.rep){if(k!==day)win=null;day=o.d=k}c=c.replace(w,'')}}
    if(/明早|明晚/.test(c)){if(day!==shift(T,1))win=null;day=o.d=shift(T,1)}else if(/今早|今晚/.test(c)||soon||day!==T&&/^睡前/.test(c))day=o.d=T;
    if(m=c.match(RegExp(PARTS))){p=part(m[0]);c=c.slice(0,m.index)+c.slice(m.index+m[0].length)}
    const R=c.match(RegExp(`(从)?\\s*(${CLK})\\s*(?:(?:到|至|-|—|~|～)\\s*(?:${PARTS})?\\s*(${CLK}))?\\s*(之前|以前|前)?`));
    if(R){const a=clock(R[2],p||win,o.d===T?at:0);if(a!=null){let b=R[3]&&clock(R[3],null,0);if(b!=null&&b<=a&&b+720<1440)b+=720;
      late=!!R[4];if(b!=null&&b>a)o.m=b-a;o.h=hm(a);o.fix=1;if(late)o.by=a;if(!p)p=PART.find(x=>a>=x[1]&&a<x[2])||null;c=c.slice(0,R.index)+c.slice(R.index+R[0].length)}}
    const du=span(c),only=clean(c.replace(RegExp(`(?:用|花|要|需要|得|大概|差不多|大约)*\\s*${DUR}(?:左右|吧|就行|就够)?`),''));
    let t=clean(c.replace(RegExp(`^(.*?)(?:用|花|抽)(?:个|大概|差不多)?\\s*${DUR}(?:的时间|时间)?`),'$1')).replace(/㸃/g,'点');
    if(!only||!t){                             // 只说了时间或只说了多久：时间留给下一件，多久算上一件的
      if(du&&!o.h&&last&&!last.mSaid){last.m=du;last.mSaid=1}else if(p||o.h)win=p;if(o.h)last=null,pend=o;continue}
    if(pend&&!o.h){o.h=pend.h;o.m=o.m||pend.m;o.fix=1;o.by=pend.by}pend=null;
    if(p)win=p;if(/^(?:早点|早些).{0,2}睡/.test(t))p=null;
    o.t=t.slice(0,60);o.p=p&&!o.h?{300:'凌晨',560:'早上',715:'上午',840:'中午',1080:'下午',1230:'傍晚',1390:'晚上',1420:'睡前'}[p[2]]:'';const k=kind(t);if(du){o.m=du;o.mSaid=1}
    o.core=/anki|卡片|刷卡/i.test(t)?'anki':/背.{0,5}[诗词]|读.{0,4}诗|诗词|古诗/.test(t)&&!/歌词|单词|词汇/.test(t)?'poem':words&&RegExp(words).test(t)&&!/题|卷/.test(t)?'study':'';
    if(o.rep)o.core='';
    o.m=o.m||amount(t)||(o.core?CORE[o.core][0]:k?k[1]:30);o.gap=k?k[3]:5;o.shut=k?.[4]||0;
    o.win=p&&!o.h?[p[1],p[2]]:!o.h&&win&&!k?.[0].test('睡觉')?[win[1],win[2]]:null;if(k&&/睡/.test(t)&&!p)o.win=null;
    if(late){o.h='';o.fix=0;o.win=null;o.last=o.by;o.t+=`（${hm(o.by)} 前）`}
    o.soon=soon?1:0;o.soft=/有空|有时间|不急/.test(c0)?1:0;o.none=/^(?:别|不要|不能|不许|少)/.test(t)?1:0;
    o.pref=o.core?CORE[o.core][1]:k?k[2]:[[560,715],[840,1080],[1140,1320]];o.seq=seq&&out.length?1:0;
    if(R&&!late)win=null;out.push(o);last=o}
  return out.map(o=>{delete o.mSaid;delete o.by;return o})}
let pend=null;
function next(T,w,n){const[a,b,c]=T.split('-').map(Number),d=new Date(a,b-1,c),i='日一二三四五六'.indexOf(w==='天'?'日':w),now=(d.getDay()+6)%7,to=(i+6)%7;return shift(T,to-now+(n?7*n:to<now?7:0))}

/* 排：准点的先占住；说了时段、说了先后的照着排；其余按事情的性子找空档。吃饭时间尽量空出来 */
function plan(tasks,now,busy=[],end=1410){
  const from=Math.ceil((now+5)/5)*5,B=busy.map(b=>[...b]),soft=[[720,760],[1080,1115]],all=[0,end+20];
  const out=tasks.map(o=>({...o})),low=o=>o.gap>=20?Math.min(...(o.pref||[all]).map(w=>w[0])):0;   // 要出门办的事，别排到人家没开门
  const by=o=>o.shut&&!o.win&&!o.soon?o.shut:1e4;   // 自己说了时段或者说马上去的，照说的来
  const free=(a,o,s)=>a+o.m<=Math.min(end+30,o.last||1e4,by(o))&&![...B,...(s?soft:[])].some(([x,y])=>a<y&&a+o.m+(o.gap||0)>x);
  const find=(w,o,s,min=0)=>{const a0=Math.ceil(Math.max(w[0],from,min)/5)*5;for(let a=a0;a<w[1]&&(a+o.m<=w[1]||o.m>w[1]-w[0]);a+=5)if(free(a,o,s))return a;return-1};
  const take=(o,a)=>{if(a<0){o.full=1;return}o.h=hm(a);B.push([a-(o.gap>=20?o.gap-10:0),a+o.m+Math.max(5,o.gap||0)])};
  const pick=(o,ws,min)=>{for(const s of[1,0])for(const w of ws){const a=find(w,o,s,min);if(a>=0)return a}return-1};
  out.forEach((o,i)=>{if(o.h)take(o,mins(o.h));o.lead=!o.h&&out[i+1]?.seq});
  out.forEach((o,i)=>{if(!o.h&&o.win&&o.win[1]+60<=from){if(o.p)o.full=1;o.win=null}   // 说的时段早过去了；顺着前一件猜的时段，过了就不管它
    if(o.h||o.none||o.full||!(o.win||o.seq||o.lead||o.soon))return;
    const p=o.seq&&out.slice(0,i).reverse().find(x=>x.h),min=Math.max(p?mins(p.h)+p.m+Math.max(5,p.gap||0):0,o.win?0:low(o));
    take(o,pick(o,o.win?[o.win,[o.win[0],all[1]]]:[all],min))});
  const fun=o=>o.soft||/电影|看剧|追剧|逛街|游戏|唱歌/.test(o.t)?1:0;   // 时间不够时，玩的往后放
  out.filter(o=>!o.h&&!o.none&&!o.full).sort((a,b)=>fun(a)-fun(b)||(a.pref?.[0]?.[0]||0)-(b.pref?.[0]?.[0]||0)).forEach(o=>take(o,pick(o,[...(o.pref||[]),all],low(o))));
  return out.sort((a,b)=>(a.h||'99')<(b.h||'99')?-1:1)}
return{parse,plan,mins,hm,kind}})();
