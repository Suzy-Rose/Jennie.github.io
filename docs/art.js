// 所有插画都是代码画的：菜品图、兔子厨师、厨房背景、图标
const TOP = { // 每种配料：[数量, 图形]，图形以 0,0 为中心
  scal: [14, '<circle r="3.4" fill="none" stroke="#4e9a3b" stroke-width="2.4"/>', 1],
  garlic: [18, '<rect x="-3" y="-2" width="6" height="4.5" rx="1.6" fill="#fff3c9"/>', 1],
  sesame: [16, '<ellipse rx="2.6" ry="1.5" fill="#fff2cf"/>', 1],
  chili: [7, '<path d="M-8-2q8-6 16 2q-8 0-15 4z" fill="#d92e20"/><path d="M-6-1q6-4 11 0" stroke="#ff8a72" stroke-width="1.4" fill="none"/>', 1],
  tomato: [6, '<path d="M-16 6Q0-22 16 6Q0 14-16 6z" fill="#d93a25"/><path d="M-10 4Q0-12 10 4Q0 9-10 4z" fill="#f4735a"/><circle cx="-3" cy="2" r="1.6" fill="#ffd98a"/><circle cx="4" cy="2" r="1.6" fill="#ffd98a"/>'],
  eggy: [8, '<path d="M-16 2q-2-14 10-12q14-6 20 6q4 12-10 13q-16 4-20-7z" fill="#f2b51f"/><path d="M-11 0q0-9 9-8q9-4 14 3q-8-2-12 1q-6 0-11 4z" fill="#ffd95e"/>'],
  egg: [1, '<path d="M-30 4q-4-24 18-27q22-8 34 10q14 18-4 32q-20 14-36 4q-11-6-12-19z" fill="#fffdf6"/><circle cx="0" cy="0" r="13" fill="#f7a81b"/><ellipse cx="-4" cy="-5" rx="4.5" ry="3" fill="#ffd879"/>'],
  pepper: [12, '<path d="M-17 2Q0-10 17-2" stroke="#3f8f35" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M-13-1Q0-9 12-4" stroke="#8ccc62" stroke-width="2" stroke-linecap="round" fill="none"/>'],
  bean: [15, '<path d="M-19 3Q0-7 19-1" stroke="#4d7f2d" stroke-width="6.5" stroke-linecap="round" fill="none"/><path d="M-13 0Q0-6 11-3" stroke="#93b95a" stroke-width="1.8" stroke-linecap="round" fill="none"/>'],
  meatstrip: [10, '<path d="M-14 2Q-2-8 14 1" stroke="#8c4a2a" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M-10-1Q0-7 9-2" stroke="#c98157" stroke-width="2" stroke-linecap="round" fill="none"/>'],
  fry: [24, '<rect x="-19" y="-2.4" width="38" height="4.8" rx="2.4" fill="#f7dc83"/><rect x="-16" y="-2" width="30" height="1.5" rx=".7" fill="#fff3bf"/>'],
  wing: [6, '<path d="M-21 6q-4-15 12-17q12-1 18 7q12 3 13 9q-3 6-14 5q-22 6-29-4z" fill="#6d2f12"/><path d="M-16 1q2-9 12-9q8 0 12 5q-10-2-24 4z" fill="#c4713a"/>'],
  meat: [6, '<rect x="-14" y="-12" width="28" height="24" rx="6" fill="#6b3119"/><path d="M-11-6q10-6 21 0" stroke="#b56c43" stroke-width="3" stroke-linecap="round" fill="none"/>'],
  pork: [8, '<rect x="-15" y="-13" width="30" height="26" rx="6" fill="#5e1f0d"/><rect x="-15" y="-13" width="30" height="8" rx="4" fill="#a8451f"/><rect x="-13" y="-3" width="26" height="5" fill="#e0a075"/><rect x="-9" y="-11" width="12" height="2.4" rx="1.2" fill="#eb9a6b"/>'],
  potato: [5, '<path d="M-13-8L6-12L14 4L0 12L-14 6z" fill="#e9b94a" stroke="#e9b94a" stroke-width="4" stroke-linejoin="round"/><path d="M-11-7L5-10L9-3L-8 1z" fill="#ffe08a"/>'],
  carrot: [5, '<circle r="10" fill="#e87722"/><circle r="6.5" fill="#fb9d45"/><circle r="2" fill="#ffc37d"/>'],
  corn: [3, '<circle r="21" fill="#f2b92c"/><g fill="#ffdc62"><circle cy="-15" r="4.6"/><circle cx="10.6" cy="-10.6" r="4.6"/><circle cx="15" r="4.6"/><circle cx="10.6" cy="10.6" r="4.6"/><circle cy="15" r="4.6"/><circle cx="-10.6" cy="10.6" r="4.6"/><circle cx="-15" r="4.6"/><circle cx="-10.6" cy="-10.6" r="4.6"/></g><circle r="8" fill="#fff1c0"/>'],
  rib: [4, '<rect x="-24" y="-5" width="48" height="10" rx="5" fill="#fff6e4"/><rect x="-16" y="-12" width="32" height="24" rx="9" fill="#a8623d"/><path d="M-10-6q10-5 20 0" stroke="#d99a72" stroke-width="3" stroke-linecap="round" fill="none"/>'],
  nugget: [9, '<path d="M-15 2q-2-14 12-14q16-2 17 11q0 14-14 13q-14 0-15-10z" fill="#c67a24"/><path d="M-10-1q2-8 10-8q8 0 10 6q-9-3-20 2z" fill="#efb55a"/>'],
  pancake: [1, '<circle r="60" fill="#d3963d"/><path d="M0 0a8 8 0 0 1 14 6a20 20 0 0 1-36 2a32 32 0 0 1 56-22a44 44 0 0 1-28 62" stroke="#f7d28a" stroke-width="7" fill="none" stroke-linecap="round"/>'],
  cuke: [9, '<circle r="14" fill="#3d8b3a"/><circle r="11.5" fill="#cfe99a"/><g fill="#f4fbd8"><ellipse cy="-5" rx="1.6" ry="3"/><ellipse cx="5" cy="3" rx="1.6" ry="3" transform="rotate(120 5 3)"/><ellipse cx="-5" cy="3" rx="1.6" ry="3" transform="rotate(-120 -5 3)"/></g>'],
  ear: [9, '<path d="M-17 4q-3-16 9-13q6-9 14 0q14 2 10 13q-6 8-14 3q-10 8-19-3z" fill="#3a2620"/><path d="M-10 0q6-8 18-2" stroke="#7b5a4b" stroke-width="2.6" stroke-linecap="round" fill="none"/>'],
  centegg: [4, '<path d="M-17 8Q-12-14 6-14Q18-6 15 9Q0 14-17 8z" fill="#4a3324"/><path d="M-8 6Q-4-7 5-7Q12-2 9 7Q0 9-8 6z" fill="#3f5a4a"/>'],
  date: [5, '<ellipse rx="12" ry="9" fill="#a02318"/><path d="M-7-3q6-5 13-1" stroke="#dd6d55" stroke-width="2.6" stroke-linecap="round" fill="none"/>'],
  millet: [44, '<circle r="2.2" fill="#ffdd80"/>', 1],
  rice: [70, '<ellipse rx="4.4" ry="2" fill="#fffef8" stroke="#e6dfcc" stroke-width=".7"/>', 1],
  fish: [1, '<g transform="rotate(-18)"><path d="M58 0L84-20Q78 0 84 20z" fill="#6f7f83"/><path d="M-70 0Q-40-34 10-26Q44-18 62 0Q44 18 10 26Q-40 34-70 0z" fill="#8fa1a3"/><path d="M-70 0Q-40 34 10 26Q44 18 62 0Q10 14-70 0z" fill="#e9eeea"/><circle cx="-50" cy="-5" r="4.5" fill="#fff"/><circle cx="-50" cy="-5" r="2.4" fill="#222"/><path d="M-34-18Q-26 0-34 18M-10-20L0 8M10-19L20 7M30-14L38 5" stroke="#5e6f72" stroke-width="2.6" fill="none"/></g>'],
  shrimp: [6, '<path d="M-14 8A15 15 0 1 1 10 12" stroke="#ee6b3a" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M-12 2A12 12 0 0 1 11-3" stroke="#ffc7a6" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M8 11l3 11l7-7z" fill="#d4481f"/>'],
  shrimpball: [6, '<circle r="15" fill="#f08a62"/><path d="M-10-4Q0-14 10-5" stroke="#ffd0b8" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M-7 6q7 5 14 0" stroke="#d8633a" stroke-width="2.4" fill="none"/>'],
  cabbage: [5, '<path d="M-20 6Q-14-18 4-14Q22-12 20 4Q6 18-20 6z" fill="#c9dd7e"/><path d="M-15 4Q0-4 16 0M-4 0L2-10M2-1L10-9" stroke="#fdfde6" stroke-width="3" stroke-linecap="round" fill="none"/>'],
  mince: [26, '<circle r="4.6" fill="#7b3b1f"/><circle cx="-1" cy="-1.4" r="1.8" fill="#bd7a52"/>', 1],
  sausage: [8, '<ellipse rx="15" ry="9.5" fill="#8f1d18"/><ellipse rx="12" ry="7" fill="#c9382c"/><g fill="#ffd9cb"><circle cx="-5" cy="-2" r="1.8"/><circle cx="4" cy="2" r="2"/><circle cx="3" cy="-4" r="1.3"/><circle cx="-2" cy="3" r="1.4"/></g>'],
  leaf: [4, '<path d="M-22 4Q-6-20 22-4Q4 18-22 4z" fill="#3f9142"/><path d="M-20 4Q0-2 18-4" stroke="#bfe08c" stroke-width="2.6" fill="none"/>'],
  beefslice: [7, '<path d="M-24 4Q-20-15 0-15Q24-14 24 2Q18 15-2 13Q-20 14-24 4z" fill="#8b4136"/><path d="M-15 2Q-4-8 14-4M-10 7Q2 0 16 4" stroke="#d99c8b" stroke-width="2.4" stroke-linecap="round" fill="none"/>'],
  foot: [5, '<path d="M-22 8L0 0M0 0L18-13M0 0L21 1M0 0L15 14" stroke="#7a3512" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M-19 5L0-3L16-14" stroke="#d58548" stroke-width="2.6" stroke-linecap="round" fill="none"/>'],
  straw: [8, '<path d="M0 20Q-20 4-14-9Q0-18 14-9Q20 4 0 20z" fill="#e5323b"/><path d="M-9-6Q-13 2-6 9" stroke="#ff8f8f" stroke-width="3" stroke-linecap="round" fill="none"/><g fill="#ffe08a"><circle cx="-3" cy="-2" r="1.3"/><circle cx="5" cy="-1" r="1.3"/><circle cx="1" cy="6" r="1.3"/><circle cx="7" cy="5" r="1.2"/></g><path d="M0-8L-11-15L-3-15L0-22L4-15L12-14z" fill="#4c9f3f"/>'],
  mango: [2, '<path d="M-36 0Q-30-34 4-34Q36-28 36 2Q26 34-4 34Q-34 28-36 0z" fill="#e89b17"/><g fill="#ffc93d"><rect x="-24" y="-23" width="14" height="14" rx="4"/><rect x="-7" y="-26" width="14" height="14" rx="4"/><rect x="10" y="-22" width="14" height="14" rx="4"/><rect x="-28" y="-6" width="14" height="14" rx="4"/><rect x="-8" y="-7" width="14" height="14" rx="4"/><rect x="11" y="-5" width="14" height="14" rx="4"/><rect x="-20" y="11" width="14" height="14" rx="4"/><rect x="0" y="12" width="14" height="14" rx="4"/></g>'],
  tofu: [9, '<rect x="-13" y="-12" width="26" height="24" rx="4" fill="#f0dfb8"/><rect x="-13" y="-12" width="26" height="17" rx="4" fill="#fffaea"/>'],
  eggplant: [8, '<path d="M-20 5Q-2-13 21-3L17 8Q0-1-15 13z" fill="#4b2453"/><path d="M-16 9Q0-3 17 4" stroke="#d9b98f" stroke-width="4" stroke-linecap="round" fill="none"/>'],
  broccoli: [7, '<path d="M-4 4h8l3 14h-14z" fill="#a9cf72"/><g fill="#2f7d36"><circle cx="-9" r="9"/><circle cx="9" r="9"/><circle cy="-8" r="11"/></g><g fill="#6db35a"><circle cx="-10" cy="-3" r="3"/><circle cx="-2" cy="-12" r="3.4"/><circle cx="7" cy="-4" r="2.6"/></g>'],
  ball: [8, '<circle r="14" fill="#a5694a"/><path d="M-9-4Q-2-12 7-8" stroke="#dcae8f" stroke-width="4" stroke-linecap="round" fill="none"/>'],
  melon: [6, '<rect x="-17" y="-9" width="34" height="18" rx="5" fill="#d5e8b8"/><rect x="-17" y="5" width="34" height="4" rx="2" fill="#6fa85a"/><rect x="-13" y="-6" width="22" height="4" rx="2" fill="#f6fbe9"/>'],
  fungus: [7, '<path d="M-20 6q-6-16 8-15q4-12 14-4q16-4 16 9q6 12-9 12q-8 8-16 0q-10 4-13-2z" fill="#fff9e4"/><path d="M-10 0q4-6 9 0q5-7 11 0" stroke="#e4cf95" stroke-width="2.2" stroke-linecap="round" fill="none"/>'],
};
const hash = s => { let n = 7; for (const c of String(s)) n = (n * 31 + c.codePointAt(0)) >>> 0; return n; };
const rng = n => () => ((n = (n * 1103515245 + 12345) >>> 0) >>> 8) / 16777216;
const BGS = ['#ffe9c7', '#d9f3e3', '#ffdcd3', '#e4efc8', '#fde5a9', '#d7ecef'];

function dishArt(d) {
  const [ves, colorIn, ...tops] = String(d.art || 'bowl #f3d08a scal').split(' ');
  const color = /^#[0-9a-f]{6}$/i.test(colorIn) ? colorIn : '#f3d08a';
  const seed = hash(d.id || d.name), rnd = rng(seed), bg = BGS[seed % BGS.length];
  const cloth = `<rect x="-100" width="400" height="200" fill="${bg}"/><path d="M-100 167L300 67V200H-100z" fill="#fff" opacity=".38"/>`;
  if (ves === 'cup') {
    const pearls = tops.includes('pearl') ? [[78, 152], [92, 156], [106, 154], [120, 151], [85, 143], [99, 145], [113, 142]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#3b2018"/><circle cx="${x - 2}" cy="${y - 2}" r="1.8" fill="#a37a66"/>`).join('') : '';
    const sago = tops.includes('sago') ? Array.from({ length: 22 }, () => `<circle cx="${76 + rnd() * 48}" cy="${130 + rnd() * 28}" r="3" fill="#fff8df" opacity=".9"/>`).join('') : '';
    const cubes = tops.includes('mangotop') ? [[74, 58], [90, 53], [106, 57], [119, 61], [82, 47], [101, 44]].map(([x, y], i) => `<rect x="${x - 8}" y="${y - 8}" width="16" height="16" rx="4" fill="${i % 3 == 1 ? '#f0705c' : '#ffb81f'}" transform="rotate(${i * 17} ${x} ${y})"/>`).join('') : '';
    const dates = tops.includes('date') ? [[84, 63], [104, 60], [117, 66]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="10" ry="6" fill="#8d1f14"/>`).join('') : '';
    return `<svg viewBox="0 0 200 200" aria-hidden="true">${cloth}<path d="M80 170L170 150L186 172L120 184z" fill="#000" opacity=".09"/><path d="M58 40H142L130 168Q100 178 70 168z" fill="#fff" opacity=".75"/><path d="M62 62H138L128.500 163Q100 172 71.500 163z" fill="${color}"/><path d="M62 62H78L83 166Q76 165 71.500 163z" fill="#fff" opacity=".3"/>${pearls}${sago}<ellipse cx="100" cy="62" rx="38" ry="7" fill="#fff" opacity=".45"/>${cubes}${dates}<path d="M112 70L126 14" stroke="#17a57c" stroke-width="7" stroke-linecap="round"/></svg>`;
  }
  const R = ves === 'plate' ? 62 : 58;
  let food = `<circle cx="100" cy="100" r="${R + 8}" fill="${color}"/>`;
  if (tops.includes('noodle')) for (let i = 0; i < 15; i++) {
    const y = 48 + i * 7.4, w = Math.sqrt(Math.max(0, R * R - (y - 100) ** 2)), k = 8 + rnd() * 9;
    food += `<path d="M${100 - w} ${y}q${w / 2} ${-k} ${w} 0t${w} 0" stroke="${i % 2 ? '#f9e3a6' : '#edc873'}" stroke-width="5" stroke-linecap="round" fill="none"/>`;
  }
  // 大块食材排成向日葵状，小料随机撒
  for (const t of tops) {
    const s = TOP[t]; if (!s) continue;
    const [n, shape, small] = s, off = rnd() * 6;
    for (let i = 0; i < n; i++) {
      const r = n === 1 ? (t === 'egg' ? 18 : 0) : small ? Math.sqrt(rnd()) * (R - 4) : Math.sqrt((i + .5) / n) * (R - 14);
      const a = small ? rnd() * 6.283 : i * 2.39996 + off;
      const rot = t === 'fish' || t === 'egg' || t === 'pork' || t === 'tofu' ? (rnd() - .5) * 24 : rnd() * 360;
      food += `<g transform="translate(${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r).toFixed(1)}) rotate(${rot | 0})">${shape}</g>`;
    }
  }
  const rims = {
    plate: '<circle cx="106" cy="110" r="88" fill="#000" opacity=".1"/><circle cx="100" cy="100" r="88" fill="#fffdf8"/><circle cx="100" cy="100" r="82" fill="none" stroke="#7fcfb1" stroke-width="2.500"/><circle cx="100" cy="100" r="72" fill="#efe9dc"/>',
    bowl: '<circle cx="107" cy="112" r="82" fill="#000" opacity=".12"/><circle cx="100" cy="100" r="82" fill="#2c9f7d"/><circle cx="100" cy="100" r="76" fill="#f7fbf4"/><circle cx="100" cy="100" r="69" fill="#d5ddd0"/>',
    pot: '<rect x="4" y="82" width="192" height="36" rx="16" fill="#4d3a33"/><circle cx="107" cy="112" r="82" fill="#000" opacity=".14"/><circle cx="100" cy="100" r="83" fill="#5b453c"/><circle cx="100" cy="100" r="76" fill="#7d6153"/><circle cx="100" cy="100" r="69" fill="#38271f"/>',
  };
  return `<svg viewBox="0 0 200 200" aria-hidden="true">${cloth}${rims[ves] || rims.bowl}${food}<path d="M42 74A64 64 0 0 1 82 40" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".55"/></svg>`;
}

// 兔子厨师，约 200×260，脚底在 y=250
const RABBIT = `
<g stroke-linejoin="round" stroke-linecap="round">
<path d="M66 92Q34 20 54 6Q78 2 92 82z" fill="#fff" stroke="#6b4636" stroke-width="4"/><path d="M68 74Q50 28 59 18Q72 24 80 72z" fill="#ffc0b8"/>
<path d="M42 246Q34 160 100 160Q166 160 158 246z" fill="#fff" stroke="#6b4636" stroke-width="4"/>
<path d="M62 176Q100 196 138 176L148 246H52z" fill="#2fb98e"/><path d="M120 184L138 176L148 246H126z" fill="#1f9d78"/><path d="M84 208h32v14q-16 12-32 0z" fill="#dff6ea"/>
<path d="M30 124Q30 76 100 76Q170 76 170 124Q170 172 100 172Q30 172 30 124z" fill="#fff" stroke="#6b4636" stroke-width="4"/>
<path d="M150 90Q168 104 168 124Q168 168 104 170Q158 158 150 90z" fill="#f3e4d8"/>
<ellipse cx="54" cy="138" rx="13" ry="8" fill="#ffb3a7"/><ellipse cx="144" cy="138" rx="13" ry="8" fill="#ffb3a7"/>
<ellipse cx="72" cy="120" rx="5.500" ry="7.500" fill="#4a2c22"/><ellipse cx="126" cy="120" rx="5.500" ry="7.500" fill="#4a2c22"/><circle cx="74" cy="117" r="2" fill="#fff"/><circle cx="128" cy="117" r="2" fill="#fff"/>
<path d="M90 132Q95 139 99 132Q103 139 108 132" stroke="#6b4636" stroke-width="3.500" fill="none"/><path d="M94 137Q99 150 104 137z" fill="#f26d5f"/>
<path d="M92 78Q82 56 74 40Q66 14 94 20Q108-6 130 12Q160 6 152 34Q148 56 146 84Q118 70 92 78z" fill="#fffdf8" stroke="#6b4636" stroke-width="4"/>
<path d="M89 66Q118 56 148 70L146 86Q118 72 93 80z" fill="#ffd45e" stroke="#6b4636" stroke-width="4"/>
</g>`;

const HERO = `<svg viewBox="0 0 860 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs><linearGradient id="wall" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffeabf"/><stop offset="1" stop-color="#ffd59a"/></linearGradient><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a5e0e6"/><stop offset="1" stop-color="#fff4cf"/></linearGradient></defs>
<rect width="860" height="420" fill="url(#wall)"/>
<g stroke="#fff6de" stroke-width="3" opacity=".65"><path d="M0 200H860M0 250H860M0 300H860M60 200V250M140 200V250M220 200V250M300 200V250M380 200V250M460 200V250M540 200V250M100 250V300M180 250V300M260 250V300M340 250V300M420 250V300M500 250V300M580 250V300"/></g>
<rect x="150" y="56" width="196" height="158" rx="10" fill="#fff9ec"/><rect x="162" y="68" width="172" height="134" fill="url(#sky)"/><path d="M162 168Q200 136 240 162Q286 130 334 160V202H162z" fill="#8fcf8f"/><path d="M162 184Q214 160 334 186V202H162z" fill="#5fb377"/><path d="M248 68V202M162 134H334" stroke="#fff9ec" stroke-width="8"/><rect x="140" y="206" width="216" height="14" rx="5" fill="#e9b66c"/>
<path d="M162 230L334 230L470 420H200z" fill="#fff" opacity=".2"/>
<g><path d="M182 206l-7-26h30l-7 26z" fill="#e8704f"/><path d="M190 182Q166 168 168 148Q188 152 190 180Q190 150 208 140Q214 164 192 182z" fill="#3c9a5f"/></g>
<rect x="386" y="0" width="230" height="74" fill="#f0b765"/><rect x="396" y="0" width="100" height="62" rx="4" fill="#f9cd83"/><rect x="506" y="0" width="100" height="62" rx="4" fill="#f9cd83"/><circle cx="486" cy="40" r="5" fill="#a8652c"/><circle cx="516" cy="40" r="5" fill="#a8652c"/><rect x="386" y="70" width="230" height="8" fill="#cc8d3e"/>
<path d="M14 108H128" stroke="#b9793a" stroke-width="8" stroke-linecap="round"/><g stroke="#7a5a48" stroke-width="5" stroke-linecap="round" fill="#7a5a48"><path d="M34 110V146"/><ellipse cx="34" cy="160" rx="10" ry="14"/><path d="M70 110V146"/><rect x="60" y="146" width="20" height="30" rx="4"/><path d="M106 110V140"/><circle cx="106" cy="156" r="15" fill="#e8704f" stroke="#e8704f"/></g>
<rect x="650" y="40" width="190" height="390" rx="20" fill="#8edcc0"/><path d="M806 40h14a20 20 0 0 1 20 20V420h-34z" fill="#66c3a3"/><path d="M650 176H840" stroke="#54ad8f" stroke-width="6"/><rect x="668" y="104" width="9" height="50" rx="4.500" fill="#fffdf4"/><rect x="668" y="198" width="9" height="70" rx="4.500" fill="#fffdf4"/>
<rect x="702" y="66" width="38" height="38" fill="#fff3a8" transform="rotate(-5 720 85)"/><rect x="754" y="82" width="36" height="42" fill="#ffc4b8" transform="rotate(6 772 103)"/><path d="M772 110q-14-9-9-16q5-4 9 2q4-6 9-2q5 7-9 16z" fill="#e8483f"/><rect x="706" y="210" width="80" height="58" fill="#fffdf4" transform="rotate(-3 746 239)"/><path d="M716 226h50M716 238h58M716 250h36" stroke="#c7b99c" stroke-width="4" stroke-linecap="round"/>
<g transform="translate(408 96) scale(1.080)">${RABBIT}</g>
<rect x="0" y="338" width="660" height="90" fill="#f4bf74"/><rect x="0" y="330" width="660" height="18" rx="5" fill="#ffe3ae"/><path d="M0 348H660" stroke="#d9983f" stroke-width="4"/>
<g><rect x="58" y="312" width="150" height="16" rx="8" fill="#c98540"/><path d="M76 312Q70 262 110 266H168Q200 266 192 312z" fill="#d98f3d"/><path d="M84 306Q80 272 112 274H128Q102 280 106 306z" fill="#f4c277"/><path d="M132 270V310M156 270V310" stroke="#b46f26" stroke-width="4"/></g>
<g><path d="M254 330Q228 330 228 300H318Q318 330 292 330z" fill="#fffaf0"/><path d="M296 300H318Q318 330 288 330Q300 318 296 300z" fill="#e8dcc4"/><circle cx="254" cy="292" r="17" fill="#e5402f"/><circle cx="288" cy="290" r="18" fill="#f0593f"/><path d="M288 274l-9-5M288 274l8-6M254 277l-8-5M254 277l8-5" stroke="#3c9a5f" stroke-width="4" stroke-linecap="round"/><path d="M226 300H320" stroke="#fffaf0" stroke-width="8" stroke-linecap="round"/></g>
<g><rect x="356" y="318" width="226" height="14" rx="6" fill="#5b453c"/><path d="M372 268H560Q558 318 520 318H412Q374 318 372 268z" fill="#e8704f"/><path d="M520 268H560Q558 318 520 318H500Q524 300 520 268z" fill="#c9502f"/><ellipse cx="466" cy="268" rx="96" ry="15" fill="#b8432a"/><ellipse cx="466" cy="268" rx="84" ry="10" fill="#ffcf6b"/><circle cx="430" cy="267" r="7" fill="#fff3c9"/><circle cx="470" cy="271" r="8" fill="#f0793f"/><circle cx="506" cy="266" r="6" fill="#4e9a3b"/><path d="M350 284h24M558 284h24" stroke="#5b453c" stroke-width="12" stroke-linecap="round"/><path d="M392 284Q396 304 414 308" stroke="#ffb199" stroke-width="6" stroke-linecap="round" fill="none"/></g>
<path d="M440 262L386 176" stroke="#b9793a" stroke-width="10" stroke-linecap="round"/><g fill="#fff" stroke="#6b4636" stroke-width="4"><ellipse cx="408" cy="216" rx="21" ry="18"/><ellipse cx="600" cy="288" rx="22" ry="18"/></g><path d="M448 248q10-10 0-22t0-22M488 246q10-10 0-22" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".75"/>
</svg>`;
const AVATAR = `<svg viewBox="0 0 200 200" aria-hidden="true"><rect width="200" height="200" fill="#ffdf9e"/><path d="M0 0h50v200H0zM100 0h50v200h-50z" fill="#ffeabf"/><g transform="translate(6 24) scale(.94)">${RABBIT}</g></svg>`;
const rabbitSvg = `<svg viewBox="0 -6 200 256" aria-hidden="true">${RABBIT}</svg>`;

const I = (p, extra = '') => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;
const ICON = {
  hat: I('<path d="M7 14.500C2.500 14 2.500 7.500 7.500 7.800C8.500 3 15.500 3 16.500 7.800C21.500 7.500 21.500 14 17 14.500V20H7z"/><path d="M7 17h10"/>'),
  list: I('<rect x="5" y="4.500" width="14" height="16" rx="2.500"/><path d="M9 4.500V3h6v1.500M8.500 10h7M8.500 14h7"/>'),
  fridge: I('<rect x="6" y="3" width="12" height="17" rx="2.500"/><path d="M6 9.500h12M9 6v1.500M9 12v3M8 20v1.500M16 20v1.500"/>'),
  find: I('<circle cx="11" cy="11" r="7"/><path d="M16 16l4.500 4.500M8 13.500C8 9.500 10.500 8 14 8c0 4-2 6-6 5.500zM8 13.500l3-3"/>'),
  me: I('<path d="M8.500 11C6 5 6.500 2.500 8 2.500S11 6 11 10M15.500 11C18 5 17.500 2.500 16 2.500S13 6 13 10"/><path d="M4.500 15.500C4.500 11.500 8 10 12 10s7.500 1.500 7.500 5.500S16 21 12 21s-7.500-1.500-7.500-5.500z"/><path d="M9 15v.5M15 15v.5M11 17.500q1 1 2 0"/>'),
  search: I('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>'),
  plus: I('<path d="M12 6v12M6 12h12"/>', 'style="stroke-width:2.600"'),
  minus: I('<path d="M6 12h12"/>', 'style="stroke-width:2.600"'),
  x: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  up: I('<path d="M6 14l6-6 6 6"/>'), down: I('<path d="M6 10l6 6 6-6"/>'),
  trash: I('<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5"/>'),
  edit: I('<path d="M5 19l1-4L16 5l3 3L9 18z"/>'),
  cart: I('<path d="M3 5h2.500l2 10.500h10L20 8H6.500"/><circle cx="9" cy="19.500" r="1.300"/><circle cx="16" cy="19.500" r="1.300"/>'),
  dice: I('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.500 8.500v.01M15.500 8.500v.01M12 12v.01M8.500 15.500v.01M15.500 15.500v.01" stroke-width="2.800"/>'),
  heart: '<svg class="i heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500C2 14 2.500 5 8 5c2.200 0 3.400 1.300 4 2.500C12.600 6.300 13.800 5 16 5c5.500 0 6 9-4 15.500z" fill="#f2554a"/><path d="M6 10.500Q6 8 8 7.500" stroke="#ffc0b8" stroke-width="1.800" stroke-linecap="round" fill="none"/></svg>',
  go: I('<path d="M9 6l6 6-6 6"/>'), camera: I('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>'),
};
const starPath = 'M12 2.800l2.800 5.900 6.400.8-4.700 4.500 1.200 6.400-5.700-3.100-5.700 3.100 1.200-6.400L2.800 9.500l6.400-.8z';
const stars = v => `<span class="stars" role="img" aria-label="${(+v || 0).toFixed(1)}星">${[0, 1, 2, 3, 4].map(i => {
  const f = Math.max(0, Math.min(1, v - i)); const w = f > .75 ? 24 : f >= .25 ? 12 : 0;
  return `<svg viewBox="0 0 24 24"><path d="${starPath}" fill="#dfe5e1"/>${w ? `<svg width="${w}" height="24" viewBox="0 0 ${w} 24"><path d="${starPath}" fill="#ffbe1a"/></svg>` : ''}</svg>`;
}).join('')}</span>`;
