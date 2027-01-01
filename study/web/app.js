{
const PLAN={name:'学习',stages:[],...(window.PLAN||{})},NEWS=PLAN.news||null,MAP=window.MAP;
const V=new URL(document.currentScript.src).search,$=i=>document.getElementById(i),pad=n=>String(n).padStart(2,'0');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const at=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const shift=(k,n)=>{const d=at(k);d.setDate(d.getDate()+n);return key(d)};
const today=()=>{const d=new Date();if(d.getHours()<4)d.setDate(d.getDate()-1);return key(d)};
const gap=(a,b)=>Math.round((at(b)-at(a))/864e5);
const WK='日一二三四五六',BEGIN=PLAN.begin||'2027-01-01',TOP=60,PEAK=1532.7;
const md=k=>{const d=at(k);return d.getMonth()+1+' 月 '+d.getDate()+' 日'},sd=k=>at(k).getMonth()+1+'/'+at(k).getDate(),wd=k=>'周'+WK[at(k).getDay()];
const near=k=>['今天','明天','后天'][gap(T,k)]||sd(k);
const ago=s=>{const m=Math.round((Date.now()-new Date(s))/6e4);return m<1?'刚刚':m<60?m+' 分钟前':m<1440?(m/60|0)+' 小时前':(m/1440|0)+' 天前'};
const POEMS=`9 上官仪《入朝洛堤步月》|16 柳永《甘草子》秋暮|18 钱惟演《玉楼春》|19 苏味道《正月十五日夜》|20 陈尧佐《踏莎行》|21 王勃《滕王阁诗》|22 潘阆《酒泉子》长忆西湖|23 王勃《送杜少府之任蜀川》|24 柳永《蝶恋花》伫倚危楼风细细|25 王勃《山中》|26 柳永《卜算子慢》|27 杨炯《从军行》|28 宋祁《木兰花》|29 张说《蜀道后期》|30 叶清臣《贺圣朝·留别》|31 宋之问《题大庾岭北驿》|32 柳永《少年游》长安古道马迟迟|33 宋之问《渡汉江》|34 柳永《少年游》参差烟树霸陵桥|35 沈佺期《独不见》|36 李冠《蝶恋花·春暮》|37 陈子昂《燕昭王》|38 梅尧臣《苏幕遮·草》|39 陈子昂《登幽州台歌》|40 晏殊《破阵子》|41 陈子昂《送魏大从军》|42 晏殊《踏莎行》|43 陈子昂《春夜别友人》|44 欧阳修《生查子》|45 贺知章《咏柳》|46 张先《相思令》|47 贺知章《回乡偶书二首》|48 柳永《忆帝京》|49 王湾《次北固山下》|50 欧阳修《采桑子》|51 张九龄《感遇十二首（其一）》|52 柳永《鹤冲天》|53 张九龄《湖口望庐山瀑布水》|54 张先《醉垂鞭》|55 张九龄《望月怀远》|56 张先《一丛花令》|57 王之涣《登鹳雀楼》|58 张先《蝶恋花》|59 王之涣《凉州词》|60 张先《天仙子》|61 孟浩然《秋登万山寄张五》|62 张先《千秋岁》|63 孟浩然《夏日南亭怀辛大》|64 张先《木兰花》|65 孟浩然《夜归鹿门歌》|66 张先《浣溪沙》|67 孟浩然《望洞庭湖赠张丞相》|68 张先《青门引》|69 孟浩然《留别王维》|70 晏殊《浣溪沙》一曲新词酒一杯|71 孟浩然《晚泊浔阳望庐山》|72 晏殊《浣溪沙》一向年光有限身|73 孟浩然《题义公禅房》|74 晏殊《蝶恋花》|75 孟浩然《过故人庄》|76 晏殊《清平乐》金风细细|77 孟浩然《岁暮归南山》|78 晏殊《清平乐》红笺小字`.split('|').map(s=>{const i=s.indexOf(' ');return{n:+s.slice(0,i),t:s.slice(i+1)}});
const STAGES=PLAN.stages.map(g=>({...g,steps:(g.steps||[]).map((t,i)=>({k:g.id+(i+1),t,s:g.t}))})),STEPS=STAGES.flatMap(g=>g.steps);
const LINES={9:'鹊飞山月曙，蝉噪野风秋',19:'火树银花合，星桥铁锁开',21:'闲云潭影日悠悠，物换星移几度秋',23:'海内存知己，天涯若比邻',24:'衣带渐宽终不悔，为伊消得人憔悴',25:'长江悲已滞，万里念将归',27:'宁为百夫长，胜作一书生',28:'绿杨烟外晓寒轻，红杏枝头春意闹',33:'近乡情更怯，不敢问来人',39:'念天地之悠悠，独怆然而涕下',45:'不知细叶谁裁出，二月春风似剪刀',49:'海日生残夜，江春入旧年',55:'海上生明月，天涯共此时',57:'欲穷千里目，更上一层楼',70:'无可奈何花落去，似曾相识燕归来',75:'待到重阳日，还来就菊花'};
const SETUP=PLAN.setup||{list:[]};
const ls={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};

let T=today(),sel=T,mon=T.slice(0,7),tab='',edit=null,rep='',timer=ls.get('jj-timer',null),len=10,toastT=0,kind='',seen='';
const LK={days:'jj-data',items:'jj-items',goals:'jj-goals',news:'jj-news'},S=Object.fromEntries(Object.entries(LK).map(([c,k])=>[c,ls.get(k,{})]));
let dbp=null,chain=Promise.resolve(),pending=0;const last={};
const sync=s=>$('sync').textContent=s;
const add=(a,x)=>[...new Set([...(a||[]),x])],cut=(a,x)=>(a||[]).filter(y=>y!==x);
function put(col,id,fn){
  const v=fn({...(S[col][id]||{})}),o={...S[col]};if(v)o[id]=v;else delete o[id];
  S[col]=o;ls.set(LK[col],o);draw();pending++;
  chain=chain.then(async()=>{
    const db=await dbp;if(!db){sync('已记在这台手机上，换设备看不到。');return}
    const go=async()=>{const r=db.doc(col+'/'+id),s=await r.get(),n=fn({...(s.exists?s.data():{})});n?await r.set(n):await r.delete()};
    try{await go()}catch(e){if(e?.code!=='unavailable')throw e;await new Promise(r=>setTimeout(r,900));await go()}
    sync('');
  }).catch(()=>sync('刚才那一下只记在了这台手机上，没有同步。')).finally(()=>{pending--;if(!pending)setTimeout(()=>{if(!pending)Object.keys(last).forEach(take)},500)});
}
const take=col=>{const s=last[col];if(!s)return;delete last[col];S[col]=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));ls.set(LK[col],S[col]);draw()};
const save=(k,fn)=>put('days',k,fn);

const all=f=>new Set(Object.values(S.days).flatMap(d=>d[f]||[]));
const nextPoem=()=>{const s=all('poems');return POEMS.find(p=>!s.has(p.n))},nextStep=()=>{const s=all('steps');return STEPS.find(p=>!s.has(p.k))};
const rest=k=>at(k).getDay()===0||k===BEGIN;
const poemOn=k=>{const d=S.days[k]||{};return !!(d.review||d.poems?.length)},studyOn=k=>!!S.days[k]?.study;
const doneOn=(i,k)=>i.rep?(S.days[k]?.done||[]).includes(i.id):!!i.done;
const list=()=>Object.entries(S.items).map(([id,i])=>({...i,id})).filter(i=>/^\d{4}-\d\d-\d\d$/.test(i.d));
const byTime=(a,b)=>(a.h||'99')<(b.h||'99')?-1:1;
const on=k=>list().filter(i=>i.rep==='day'?k>=i.d:i.rep==='week'?k>=i.d&&at(k).getDay()===at(i.d).getDay():i.d===k).sort(byTime);
const anyOn=k=>(S.days[k]?.done||[]).length>0||list().some(i=>!i.rep&&i.done===k);
const level=k=>poemOn(k)&&studyOn(k)?2:poemOn(k)||studyOn(k)||anyOn(k)?1:0;

function tickPoem(k){const was=poemOn(k),p=nextPoem(),r=rest(k)||!p;save(k,d=>was?{...d,review:false,poems:[]}:r?{...d,review:true}:{...d,poems:add(d.poems,p.n)})}
function tickStudy(k){const v=!studyOn(k);save(k,d=>({...d,study:v}))}
function tickItem(id,k){const i=S.items[id];if(!i)return;
  if(i.rep){const w=doneOn({...i,id},k);save(k,d=>({...d,done:w?cut(d.done,id):add(d.done,id)}))}
  else{const v=i.done?'':T;put('items',id,x=>({...x,done:v}))}}
function toggleStep(k){const ids=Object.keys(S.days).filter(i=>(S.days[i].steps||[]).includes(k));ids.length?ids.forEach(i=>save(i,d=>({...d,steps:cut(d.steps,k)}))):save('known',d=>({...d,steps:add(d.steps,k)}))}

/* 山顶的画面：四个时段，云海按学习天数分四层 */
const TINT={dawn:'#2a111b',day:'#22151b',dusk:'#1d070f',night:'#0b070c'};
function scene(tot){const h=new Date().getHours(),n=h<5||h>=19?'night':h<9?'dawn':h<16?'day':'dusk',u=`img/${n}${Math.min(4,1+(tot/15|0))}.webp${V}`;
  if($('scene').getAttribute('src')!==u){$('scene').src=$('fbg').src=u;document.querySelector('meta[name=theme-color]').content=TINT[n]}}
/* 等高线地图：走过的路是亮的 */
let ck=-1;
function climb(tot){const n=Math.min(tot,TOP);if(!MAP||ck===n)return;ck=n;const R=MAP.route,[x,y]=R[n],[a,b]=R[TOP],P=p=>'M'+p.map(q=>q.join(' ')).join('L');
  $('map').setAttribute('viewBox',`0 0 ${MAP.w} ${MAP.h}`);
  $('map').innerHTML=`<defs><radialGradient id="mf" cx=".5" cy=".46" r=".6"><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="mm"><rect width="100%" height="100%" fill="url(#mf)"/></mask><radialGradient id="mg"><stop stop-color="#ff8f78" stop-opacity=".6"/><stop offset="1" stop-color="#ff8f78" stop-opacity="0"/></radialGradient></defs>
<g mask="url(#mm)" fill="none" stroke="#f2a593">${MAP.lines.map(([t,d],i)=>`<path d="${d}" stroke-opacity="${(.14+.44*t).toFixed(2)}" stroke-width="${i%5?.5:1}"/>`).join('')}</g>
<path d="${P(R)}" fill="none" stroke="#f9ede7" stroke-opacity=".5" stroke-width="1.100" stroke-dasharray="1 4" stroke-linecap="round"/>
${n?`<path d="${P(R.slice(0,n+1))}" fill="none" stroke="#ffd9cb" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`:''}
<path d="M${a} ${b-10}l5.500 9.500h-11z" fill="${n>=TOP?'#ffd9cb':'none'}" stroke="#ffd9cb" stroke-width="1.200" stroke-linejoin="round"/><text x="${a-11}" y="${b}" text-anchor="end" fill="#f9ede7" font-size="14" font-family="NumS,sans-serif">1533</text>
<circle cx="${x}" cy="${y}" r="17" fill="url(#mg)"/><circle cx="${x}" cy="${y}" r="4.600" fill="#c32b49" stroke="#ffe7de" stroke-width="1.300"/>`}

const TICK='<svg viewBox="0 0 30 30" aria-hidden="true"><circle class="ring" cx="15" cy="15" r="14"/><circle cx="15" cy="15" r="14"/><path pathLength="1" d="M9.200 15.600l4.100 4.100L21.200 11"/></svg>';
const row=(id,o,t,s,x='',act='',c='')=>`<div class="item ${c} ${o?'on':''}"><button class="ck" id="c-${id}" data-ck="${id}" aria-pressed="${!!o}" aria-label="打卡：${esc(t)}">${TICK}</button><button class="tx" id="t-${id}" data-tx="${id}"><b>${esc(t)}</b><small>${esc(s)}</small></button>${x?`<button class="go" id="x-${id}" data-x="${act}">${x}</button>`:''}</div>`;
const poemAt=k=>{const g=S.days[k]?.poems||[];return g.length?POEMS.find(x=>x.n===g.at(-1)):rest(k)?null:nextPoem()};
function core(k){
  const p=poemAt(k),s=nextStep(),po=poemOn(k),ln=LINES[p?.n],old=k===BEGIN?'元旦，翻两首旧诗':rest(k)?'把这周的诗翻一遍':'翻一首喜欢的诗';
  return row('poem|'+k,po,p?ln||p.t:old,(p&&ln?p.t+(po?'，':'。'):'')+(po?'读过了':p?'读两遍，3 分钟':'翻几张就算，不翻也行'),'','',ln?'po':'')
    +row('study|'+k,studyOn(k),s?s.s+'：'+s.t:STEPS.length?'只看错题':PLAN.name,studyOn(k)?'学过了，有劲可以再来一轮':'学 10 分钟就算',k===T?(timer?'计时中':'开始'):'','focus');
}
const sub=i=>[i.h,i.rep==='day'?'每天':i.rep==='week'?'每'+wd(i.d):''].filter(Boolean).join('，')||'全天';
const mine=(a,k)=>a.map(i=>row(i.id+'|'+k,doneOn(i,k),i.t,!i.rep&&i.d<T&&k===T?md(i.d)+'留下的，点开可以改期':sub(i))).join('');
const late=()=>list().filter(i=>!i.rep&&i.d<T&&(!i.done||i.done===T)&&gap(i.d,T)<15).sort((a,b)=>a.d<b.d?-1:1);
function soon(n){const a=[];list().forEach(i=>{if(i.rep==='day'||i.done)return;let k=i.d;if(i.rep)while(k<=T)k=shift(k,7);if(k>T)a.push({...i,k})});
  a.sort((x,y)=>x.k===y.k?byTime(x,y):x.k<y.k?-1:1);
  return a.length?a.slice(0,n).map(i=>`<button class="up" id="n-${i.id}" data-go="${i.k}"><time>${near(i.k)}</time><span>${esc(i.t)}<small>${wd(i.k)}${i.h?' '+esc(i.h):''}</small></span></button>`).join(''):'<p class="note">还没有。点底下中间的加号就能加。</p>'}

/* 资讯 */
const latest=()=>S.news.latest||null,nitems=()=>(latest()?.items||[]).filter(i=>/^https?:/.test(i.u));
const isNew=(i,s)=>i.at>s&&(!i.d||gap(i.d,T)<=14);
/* 公告里的时间：还没过的可以加进日程，过了的并成一行，写清是哪一年 */
const facts=i=>{const a=(i.f||[]).map((f,n)=>({...f,n2:n})),live=a.filter(f=>(f.e||f.d)>=T);
  if(live.length)return live.map(f=>`<button class="fact" id="h-${esc(i.id)}-${f.n2}" data-f="${esc(i.id)}|${f.n2}"><span>${esc(f.n)} ${esc(f.w)}<small>${esc(f.x)}</small></span><i>加进日程</i></button>`).join('');
  return a.length?`<p class="past">${esc(a[0].d.slice(0,4))} 年的时间，已经过了：${a.map(f=>esc(f.n+' '+f.w)).join('，')}。</p>`:''};
function news(){
  $('nT').textContent=NEWS.title||'资讯';
  const L=latest(),I=nitems(),src=L?.src||[],nm=(f,t)=>{const a=src.filter(f).map(s=>s.n);return a.length?[a.join('、')+t]:[]},bad=[...nm(s=>!s.ok,'没打开'),...nm(s=>s.ok&&s.miss,'有几页没打开')],s0=S.days.known?.seen||'';
  $('nState').textContent=!L||!L.at?(PLAN.server?'正在查第一遍，查到一条显示一条。':'正在读取，稍等一下。'):L.busy?`正在查。上一次是${ago(L.at)}。`:L.snap?`这是 ${md(L.snap)}查到的${bad.length?'，'+bad.join('，'):''}。装到自己的服务器后，会自动一直查。`:`${ago(L.at)}查过，`+(bad.length?`${bad.join('，')}，可以点下面的链接自己看。`:`${src.length} 个来源都正常。`);
  $('nGo').hidden=$('nBell').hidden=!PLAN.server;
  $('nPast').hidden=!NEWS.past;if(NEWS.past)$('nPast').innerHTML=`<p class="note">${esc(NEWS.past.t)}</p>`+NEWS.past.list.map(([a,b])=>`<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('');
  const ks=(NEWS.kinds||[]).filter(k=>I.some(i=>i.k===k));if(!ks.includes(kind))kind='';
  $('nTab').innerHTML=[['','全部'],...ks.map(k=>[k,k])].map(([v,x])=>`<button id="k-${esc(v)}" data-k="${esc(v)}" aria-pressed="${kind===v}">${esc(x)}</button>`).join('');
  const J=I.filter(i=>!kind||i.k===kind);
  const old=i=>i.d&&gap(i.d,T)>150,first=J.find(old);
  $('nList').innerHTML=J.length?J.slice(0,60).map(i=>`${i===first?'<h2 class="old">半年前的，留着参考</h2>':''}<article class="nw ${i.hot?'hot':''} ${isNew(i,seen)?'new':''}"><time>${i.d?sd(i.d)+(old(i)?`<small>${esc(i.d.slice(0,4))}</small>`:''):'未标'}</time><div><a href="${esc(i.u)}" target="_blank" rel="noopener noreferrer">${esc(i.t)}</a><p>${i.off?'<b>官方</b>':''}${esc(i.s)}</p>${facts(i)}</div></article>`).join(''):`<p class="note">${L?'这一类最近没有新消息。':''}</p>`;
  $('nLk').innerHTML=(NEWS.links||[]).map(([a,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(a)}<span>打开</span></a>`).join('');
  const H=I.filter(i=>i.hot&&isNew(i,s0)),h=H.find(i=>i.off)||H[0],any=I.some(i=>isNew(i,s0));
  $('dot').hidden=!any||tab==='news';$('hot').hidden=!h;
  if(h)$('hot').innerHTML=`<span><small>新公告，${h.d?near(h.d)==='今天'?'今天发的':sd(h.d)+' 发的':'刚出现'}</small>${esc(h.t)}</span><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>`;
}

function draw(){
  const f=document.activeElement?.id,h=new Date().getHours();
  const went=new Set([...Object.keys(S.days),...list().map(i=>i.done)].filter(k=>/^\d/.test(k||'')&&k<=T&&level(k))),tot=went.size,alt=Math.round(PEAK*Math.min(tot,TOP)/TOP),d=at(T);
  $('wk').textContent=wd(T);$('date').innerHTML=`<b>${d.getMonth()+1}</b>月<b>${d.getDate()}</b>日`;
  $('how').textContent=tot>=TOP?'已经在山顶':tot?`海拔 ${alt} 米，第 ${tot} 天`:'从山脚出发';
  const a=[...late(),...on(T)],total=a.length+2,dn=a.filter(i=>doneOn(i,T)).length+poemOn(T)+studyOn(T),yes=level(shift(T,-1)),y2=shift(T,-1)>=BEGIN;
  const done2=poemOn(T)&&studyOn(T);
  $('hey').textContent=dn>=total?'都做完了，今晚归你':done2?'今天这一步，走稳了':dn?'已经在路上，再走一步':h>=22||h<4?'夜深了，十分钟就好':y2&&!yes?'回来就好，接着走':'今天，从两句诗开始';
  $('prog').textContent=dn+' / '+total;
  const wg=goal('w');$('week').innerHTML=`这周<b>${wg?esc(wg):'写一句，只盯一件事'}</b>`;
  $('list').innerHTML=core(T)+mine(a,T);
  $('soon').innerHTML='<h2>接下来</h2>'+soon(3);
  scene(tot);
  /* 日程 */
  const[Y,M]=mon.split('-').map(Number),d0=new Date(Y,M-1,1),cnt=new Date(Y,M,0).getDate();
  $('month').textContent=`${Y} 年 ${M} 月`;
  $('cal').innerHTML=[...WK].map(x=>`<span>${x}</span>`).join('')+'<span></span>'.repeat(d0.getDay())+Array.from({length:cnt},(_,i)=>{const k=mon+'-'+pad(i+1),l=level(k),ev=on(k).some(x=>x.rep!=='day');
    return`<button id="d-${k}" data-d="${k}" class="${l===2?'f':l?'h':''} ${k===T?'t':''} ${k===sel?'s':''}" aria-label="${md(k)}${l?'，打过卡':''}${ev?'，有安排':''}">${i+1}${ev?'<i></i>':''}</button>`}).join('');
  $('selT').textContent=(['今天','明天','后天'][gap(T,sel)]?['今天','明天','后天'][gap(T,sel)]+'，':'')+md(sel)+' '+wd(sel);
  const past=sel<=T&&sel>=BEGIN,it=on(sel);
  $('selN').textContent=sel<T&&past?'那天做了忘记点，可以在这里补上。':sel>T?'诗和'+PLAN.name+'照常，下面是另外的安排。':'';
  $('selL').innerHTML=(past?core(sel):'')+(sel>T?it.map(i=>`<button class="up" id="e-${i.id}" data-e="${i.id}"><time>${esc(i.h||'全天')}</time><span>${esc(i.t)}${i.rep?`<small>${i.rep==='day'?'每天':'每周'}</small>`:''}</span></button>`).join(''):mine(it,sel));
  $('next').innerHTML='<h2>最近的安排</h2>'+soon(8);
  if(NEWS)news();
  /* 登顶 */
  let w=0;for(let k=monday(T);k<=T;k=shift(k,1))if(level(k))w++;
  $('cH').textContent=alt;$('cT').textContent=tot>=TOP?'会当凌绝顶，一览众山小。':tot?`再走 ${TOP-tot} 天到山顶。`:'在山脚下。今天学一点，就往上走第一段。';
  $('nums').innerHTML=[[tot,'走过的天数'],[w,'这周打卡'],[(PLAN.poemsBefore||0)+all('poems').size,'学过的诗词']].map(([b,s])=>`<div><b>${b}</b><span>${s}</span></div>`).join('');
  climb(tot);
  $('goals').innerHTML=[['y','今年'],['m','这个月'],['w','这周']].map(([t,n])=>`<button class="goal" id="o-${t}" data-o="${t}"><b>${n}</b>${goal(t)?`<span>${esc(goal(t))}</span>`:'<i>写一句</i>'}</button>`).join('');
  $('stBox').hidden=!STEPS.length;$('stT').textContent=PLAN.name+'走到哪了';
  const ds=all('steps'),op=new Set([...document.querySelectorAll('details[open]')].map(e=>e.id));
  $('stages').innerHTML=STAGES.map(g=>{const c=g.steps.filter(x=>ds.has(x.k)).length,m=g.steps.length;return`<details id="g-${esc(g.id)}" class="${T>=g.a&&T<=g.b?'now':''}" ${op.has('g-'+g.id)?'open':''}><summary><h3>${esc(g.t)}</h3><span>${m?c+' / '+m:''}</span><small>${sd(g.a)} 到 ${sd(g.b)}。${esc(g.d)}</small>${m?`<div class="bar"><i style="width:${c/m*100}%"></i></div>`:''}</summary>${g.steps.map(x=>`<button class="tk" id="s-${esc(x.k)}" data-s="${esc(x.k)}" aria-pressed="${ds.has(x.k)}">${esc(x.t)}</button>`).join('')}</details>`}).join('');
  const su=S.days.known?.setup||[];$('suBox').hidden=!SETUP.list.length;$('suT').textContent=SETUP.t||'';$('suN').textContent=SETUP.d||'';
  $('setup').innerHTML=SETUP.list.map(([k,p,q])=>`<button class="tk" id="u-${esc(k)}" data-u="${esc(k)}" aria-pressed="${su.includes(k)}"><span>${esc(p)}<small>${esc(q)}</small></span></button>`).join('');
  drawFocus();
  if(f&&document.activeElement?.id!==f)$(f)?.focus({preventScroll:true});
}
const monday=k=>shift(k,-((at(k).getDay()+6)%7)),GK=t=>t==='y'?'y-'+T.slice(0,4):t==='m'?'m-'+T.slice(0,7):'w-'+monday(T),goal=t=>S.goals[GK(t)]?.t||'';
let gt='w';
function openGoal(t){gt=t;$('gT').textContent={y:'今年要到哪座山顶',m:'这个月走到哪',w:'这周只盯一件事'}[t];
  const pv=Object.keys(S.goals).filter(k=>k[0]===t&&k<GK(t)).sort().at(-1);$('g-t').value=goal(t);$('g-t').placeholder=pv?'上次写的：'+S.goals[pv].t:{y:'比如：把一件大事做完',m:'比如：学完一个模块',w:'比如：每天十分钟，不断'}[t];$('goalS').showModal();$('g-t').focus()}
$('gf').addEventListener('submit',e=>{e.preventDefault();const t=$('g-t').value.trim();put('goals',GK(gt),()=>t?{t}:null);$('goalS').close();toast(t?'记下了':'清空了')});
function drawFocus(){const s=nextStep();$('fK').textContent=s?s.s:'';$('fS').textContent=s?s.t:STEPS.length?'只看错题':PLAN.name;
  $('fm').innerHTML=timer?'':[10,25,45].map(m=>`<button id="l-${m}" data-l="${m}" aria-pressed="${m===len}">${m} 分钟</button>`).join('');
  $('fg').textContent=timer?'停下，不算这次':'开始';$('fn').hidden=!s;
  $('fH').textContent=timer?'去学吧，切走也会接着计时。':'累的日子选 10 分钟，也算合格的一天。';if(!timer)$('clock').textContent=pad(len)+':00'}
function beat(){
  if(today()!==T){const o=T;T=today();if(sel===o)sel=T;mon=sel.slice(0,7);draw()}
  if(!timer)return;const left=Math.ceil((timer.end-Date.now())/1000);
  if(left<=0){const d=timer.day;timer=null;ls.set('jj-timer',null);if(!studyOn(d))save(d,x=>({...x,study:true}));else draw();$('focus').close();toast('到点了，已经记上');return}
  $('clock').textContent=pad(left/60|0)+':'+pad(left%60);
}
function toast(m,undo){const t=$('toast');t.textContent=m;if(undo){const b=document.createElement('button');b.textContent='撤回';b.onclick=()=>{undo();t.hidden=true};t.append(b)}t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,undo?6000:3000)}
const TABS=['today','plan','news','climb'];
function show(){const h=location.hash.slice(1),o=tab;tab=TABS.includes(h)&&(h!=='news'||NEWS)?h:'today';
  for(const t of TABS){$('v-'+t).hidden=t!==tab;const a=document.querySelector(`nav a[href="#${t}"]`);t===tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')}
  if(tab!==o){scrollTo(0,0);if(tab==='news')seen=S.days.known?.seen||'';const m=latest()?.at;if([o,tab].includes('news')&&m>(S.days.known?.seen||''))save('known',d=>({...d,seen:m}));else draw()}}
const quick=()=>{$('f-q').innerHTML=['今天','明天','后天'].map((x,i)=>`<button type="button" data-q="${i}" aria-pressed="${$('f-d').value===shift(T,i)}">${x}</button>`).join('');
  $('f-r').innerHTML=[['','只这一次'],['day','每天'],['week','每周']].map(([v,x])=>`<button type="button" data-r="${v}" aria-pressed="${rep===v}">${x}</button>`).join('')};
function openForm(id,k,t){edit=id;const i=id?S.items[id]:{d:k||T,t};if(!i)return;$('fT').textContent=id?'改一改':'加一条安排';$('f-t').value=i.t||'';$('f-d').value=i.d;$('f-h').value=i.h||'';rep=i.rep||'';$('f-x').hidden=!id;quick();$('form').showModal();if(!id&&!t)$('f-t').focus()}
$('f-d').addEventListener('input',quick);
$('ff').addEventListener('submit',e=>{e.preventDefault();const t=$('f-t').value.trim(),d=$('f-d').value||T,h=$('f-h').value,r=rep;if(!t){$('f-t').focus();toast('先写一下要做什么');return}
  const id=edit||'i'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);put('items',id,x=>({...x,t,d,h,rep:r}));$('form').close();$('f-t').value='';toast(edit?'改好了':'加上了，'+near(d)+'见')});

document.addEventListener('click',e=>{
  if(e.target.tagName==='DIALOG'&&e.target.id!=='focus'){e.target.close();return}
  const b=e.target.closest('button');if(!b)return;const D=b.dataset,id=b.id;
  if(D.ck){const[i,k]=D.ck.split('|'),was=b.getAttribute('aria-pressed')==='true';i==='poem'?tickPoem(k):i==='study'?tickStudy(k):tickItem(i,k);if(!was){const c=$(id);c?.classList.add('hit');setTimeout(()=>c?.classList.remove('hit'),900)}}
  else if(D.tx){const[i,k]=D.tx.split('|');if(i==='poem'){const p=poemAt(k),o=poemOn(k)||!p,ln=LINES[p?.n];$('pT').textContent=p?p.t:'今天不学新的';$('pL').textContent=ln?ln+'。':p?'':'把旧诗翻一翻就好。';$('pL').hidden=!$('pL').textContent;$('pN').textContent=p?PLAN.poemNote||'读两遍，再合上默念一遍。三分钟就够。':'翻几张就算，不翻也行。';$('pSkip').hidden=o;$('poemS').showModal()}else if(i==='study'){if(k===T)$('focus').showModal()}else openForm(i)}
  else if(D.x==='focus'){$('focus').showModal();beat()}
  else if(D.l){len=+D.l;drawFocus()}
  else if(id==='fg'){timer=timer?null:{end:Date.now()+len*6e4,day:T};ls.set('jj-timer',timer);draw();beat()}
  else if(id==='fn'){const s=nextStep(),k=T,was=studyOn(k);save(k,d=>({...d,study:true,steps:add(d.steps,s.k)}));timer=null;ls.set('jj-timer',null);draw();$('focus').close();toast('这一讲学完了',()=>save(k,d=>({...d,study:was,steps:cut(d.steps,s.k)})))}
  else if(id==='pSkip'){const p=nextPoem();save('known',d=>({...d,poems:add(d.poems,p.n)}));$('poemS').close();toast('换成下一首了',()=>save('known',d=>({...d,poems:cut(d.poems,p.n)})))}
  else if(id==='week')openGoal('w');else if(D.o)openGoal(D.o);
  else if(id==='plus')openForm(null,tab==='plan'&&sel>=T?sel:T);
  else if(id==='add1')openForm(null,T);else if(id==='add2')openForm(null,sel);
  else if(id==='hot')location.hash='news';
  else if(id==='nGo')check(b);
  else if('k' in D){kind=D.k;draw()}
  else if(D.f){const[i,n]=D.f.split('|'),x=nitems().find(j=>j.id===i),f=x?.f?.[n];if(f)openForm(null,f.d>=T?f.d:T,(f.n+'：'+x.t).slice(0,60))}
  else if(D.e)openForm(D.e);
  else if(D.go){sel=D.go;mon=sel.slice(0,7);draw();location.hash='plan'}
  else if(D.d){sel=D.d;draw()}
  else if(id==='mp'||id==='mn'){const[y,m]=mon.split('-').map(Number);mon=key(new Date(y,m-1+(id==='mn'?1:-1),1)).slice(0,7);draw()}
  else if(id==='mt'){sel=T;mon=T.slice(0,7);draw()}
  else if(D.q){$('f-d').value=shift(T,+D.q);quick()}
  else if('r' in D){rep=D.r;quick()}
  else if(id==='f-x'){const i=edit,o=S.items[i];put('items',i,()=>null);$('form').close();toast('删掉了',()=>put('items',i,()=>({...o})))}
  else if(D.s)toggleStep(D.s);
  else if(D.u){const u=D.u,h=(S.days.known?.setup||[]).includes(u);save('known',d=>({...d,setup:h?cut(d.setup,u):add(d.setup,u)}))}
  else if('close' in D)b.closest('dialog').close();
});
addEventListener('hashchange',show);
/* 自己的服务器：没网时先存在手机的待发清单里，连上了自动补发 */
let pull=()=>{};
const call=async(m,p,b)=>{const r=await fetch('api/'+p,{method:m,headers:b?{'Content-Type':'application/json'}:{},body:b&&JSON.stringify(b),cache:'no-store'});if(r.status===401){location.reload();throw Error('login')}if(!r.ok)throw Error(r.status);return r.json()};
function serverDb(){
  const OFF='现在连不上服务器，先记在手机上，连上了自动补。';
  let out=ls.get('jj-out',{}),busy=null,all=null,nv='',nd=null;const subs={};
  const flush=()=>busy??=(async()=>{for(const p of Object.keys(out)){const v=out[p],s=JSON.stringify(v);try{await(v?call('PUT',p,v):call('DELETE',p))}catch(e){if(e.message!=='400')throw e}if(JSON.stringify(out[p])===s){delete out[p];ls.set('jj-out',out)}}})().finally(()=>busy=null);
  pull=async()=>{try{await flush();all=await call('GET','all');if(all.news&&all.news!==nv){nd=await call('GET','news');nv=all.news}sync('')}catch{if(Object.keys(out).length)sync(OFF);return}
    all.news=nd?{latest:nd}:{};
    for(const[p,v]of Object.entries(out)){const[c,i]=p.split('/');v?all[c][i]=v:delete all[c][i]}
    for(const c in subs)subs[c]({metadata:{fromCache:false},docs:Object.entries(all[c]||{}).map(([id,d])=>({id,data:()=>d}))})};
  const write=async(p,v)=>{out[p]=v;ls.set('jj-out',out);try{await flush()}catch{setTimeout(()=>sync(OFF),50)}};
  setInterval(()=>{if(!document.hidden)pull()},3e4);addEventListener('online',()=>pull());document.addEventListener('visibilitychange',()=>{if(!document.hidden)pull()});setTimeout(pull);
  return{doc:p=>{const[c,i]=p.split('/');return{get:async()=>{const v=S[c][i];return{exists:!!v,data:()=>v}},set:v=>write(p,v),delete:()=>write(p,null)}},collection:c=>({onSnapshot:f=>{subs[c]=f}})};
}
async function check(b){b.disabled=true;$('nState').textContent='正在查，一般十几秒。';const t0=latest()?.at||'';
  try{const r=await call('POST','check',{});if(!r.go)toast('刚刚才查过，没有新的');else{for(let i=0;i<24&&(latest()?.at||'')<=t0;i++){await new Promise(r=>setTimeout(r,2500));await pull()}toast((latest()?.at||'')>t0?'查完了':'还没查完，过一会儿再看')}}catch{toast('没连上服务器，等会儿再试')}b.disabled=false;draw()}
$('bf').addEventListener('submit',async e=>{e.preventDefault();const k=$('b-k').value.trim();$('bN').textContent='正在发一条试试。';
  try{const r=await call('PUT','bell',{key:k});$('bN').textContent=r.off?'关掉了，以后不响。':r.sent?'发出去了，看看手机响没响。':'没发出去，检查一下链接是不是复制全了。'}catch{$('bN').textContent='这条链接不对，要整条复制过来。'}});
dbp=PLAN.server?Promise.resolve(serverDb()):(async()=>{try{return await window.claude?.use?.('db')||null}catch{return null}})();

document.querySelector('nav a[href="#news"]').hidden=!NEWS;
draw();show();beat();setInterval(beat,1000);setInterval(draw,6e5);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){beat();draw()}});
const hot=window.claude?.hot;
hot?.snapshot?.(()=>({f:$('form').open?{edit,rep,t:$('f-t').value,d:$('f-d').value,h:$('f-h').value}:null}));
hot?.ready?.(s=>{if(!s?.f)return;openForm(null,s.f.d);edit=s.f.edit;rep=s.f.rep;$('f-x').hidden=!edit;$('f-t').value=s.f.t;$('f-h').value=s.f.h;quick()});
dbp.then(db=>{if(!db)return;let got=0;const n=Object.keys(LK).length;
  const slow=setTimeout(()=>sync('还没连上，先显示这台手机上的记录。'),1e4);
  for(const col of Object.keys(LK))db.collection(col).onSnapshot(s=>{
    if(s.metadata.fromCache)return;if(++got===n){clearTimeout(slow);sync('')}
    last[col]=s;if(!pending)take(col);
  },()=>{clearTimeout(slow);sync('同步断开了，刷新一下再试。')});
});
}
