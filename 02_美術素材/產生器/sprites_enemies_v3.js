'use strict';
// v3.1 敵人素材：蘑菇怪 28x28、烏龜 30x40（側面，原生尺寸 1:1）

function mirror(halfRows) {
  const out = [];
  for (let i = 0; i < halfRows.length; i++) {
    const r = halfRows[i];
    out.push(r + r.split('').reverse().join(''));
  }
  return out;
}

// 依座標疊放多段圖形，保證每列固定寬度
function line(width, segs) {
  const arr = [];
  for (let i = 0; i < width; i++) arr.push('.');
  for (let i = 0; i < segs.length; i++) {
    const x = segs[i][0];
    const art = segs[i][1];
    for (let j = 0; j < art.length; j++) arr[x + j] = art[j];
  }
  return arr.join('');
}

// ---------- 蘑菇怪 28x28（正面）----------
const goomba1 = mirror([
  '..............',
  '..............',
  '........KKKKKK',
  '......KKqqqqqq',
  '.....Kqqqqqqqq',
  '....KqHHHHHHHH',
  '...KqHHHHHHHHH',
  '...KHHHHHHHHHH',
  '..KHHHHHHHHHHH',
  '.KHHhhhHHHHHHH',
  '.KHHHhhhHHHHHH',
  '.KHHWWWWHHHHHH',
  '.KHHWKKWHHHHHH',
  '.KHHWKKWHHHHHH',
  '.KHHWWWWHHHHHH',
  '.KHHHHHHHHHHHH',
  '.KHHHHHHHHHHHH',
  '.KHHHHHHHHHHHH',
  '.KHHHHHHHHHHHH',
  '.KHHHHHHHHHHHH',
  '..KHHHHHHHHHHH',
  '..KHHHHHHHHHHH',
  '...KHHHHHHHHHH',
  '...KHHHHHHHHHH',
  '....KHHHHHHHHH',
  '.KhhhhK.......',
  '.KhhhhK.......',
  '.KKKKKK.......',
]);

const goomba2 = mirror([
  '..............',
  '..............',
  '........KKKKKK',
  '......KKqqqqqq',
  '.....Kqqqqqqqq',
  '....KqHHHHHHHH',
  '...KqHHHHHHHHH',
  '...KHHHHHHHHHH',
  '..KHHHHHHHHHHH',
  '.KHHhhhHHHHHHH',
  '.KHHHhhhHHHHHH',
  '.KHHWWWWHHHHHH',
  '.KHHWKKWHHHHHH',
  '.KHHWKKWHHHHHH',
  '.KHHWWWWHHHHHH',
  '.KHHHHHHHHHHHH',
  '.KHHHHHHHHHHHH',
  '.KHHHHHHHHHHHH',
  '.KHHHHHHHHHHHH',
  '.KHHHHHHHHHHHH',
  '..KHHHHHHHHHHH',
  '..KHHHHHHHHHHH',
  '...KHHHHHHHHHH',
  '...KHHHHHHHHHH',
  '....KHHHHHHHHH',
  '...KhhhhK.....',
  '...KhhhhK.....',
  '...KKKKKK.....',
]);

// ---------- 烏龜 30x40（側面，頭朝右）----------
function koopa(feetShift) {
  const rows = [];
  rows.push(line(30, []));
  rows.push(line(30, []));
  rows.push(line(30, []));
  // 頭
  rows.push(line(30, [[19, 'KKKKKK']]));
  rows.push(line(30, [[18, 'KYYYYYYK']]));
  rows.push(line(30, [[17, 'KYYYYYYYYK']]));
  rows.push(line(30, [[17, 'KYYYYYYYYK']]));
  rows.push(line(30, [[16, 'KYYWWWYYYYK']]));
  rows.push(line(30, [[16, 'KYYWKKYYYYK']]));
  rows.push(line(30, [[16, 'KYYWWWYYYYK']]));
  rows.push(line(30, [[16, 'KYYYYYYYYYK']]));
  rows.push(line(30, [[17, 'KYYYYYYYYK']]));
  rows.push(line(30, [[18, 'KYYYYYYYK']]));
  rows.push(line(30, [[20, 'KYYYYK']]));
  rows.push(line(30, [[21, 'KYYK']]));
  rows.push(line(30, [[21, 'KYYK']]));
  // 龜殼
  rows.push(line(30, [[11, 'KKKKKKKKKKK']]));
  rows.push(line(30, [[9, 'KKGGGGGGGGGGGKK']]));
  rows.push(line(30, [[7, 'KGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[6, 'KGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[5, 'KGGGLLLGGGGGLLLGGGGK']]));
  rows.push(line(30, [[5, 'KGGLLLLLGGGLLLLLGGGK']]));
  rows.push(line(30, [[5, 'KGGGLLLGGGGGLLLGGGGK']]));
  rows.push(line(30, [[4, 'KGGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[4, 'KGGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[4, 'KGGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[4, 'KGGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[4, 'KGGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[4, 'KGGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[4, 'KGGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[4, 'KGGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[4, 'KGGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[5, 'KGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[5, 'KGGGGGGGGGGGGGGGGGGGK']]));
  rows.push(line(30, [[6, 'KYYYYYYYYYYYYYYYYYYK']]));
  rows.push(line(30, [[7, 'KYYYYYYYYYYYYYYYYK']]));
  // 腳（兩隻，可用 feetShift 做動畫）
  rows.push(line(30, [[4 + feetShift, 'KYYYYK'], [19 - feetShift, 'KYYYYK']]));
  rows.push(line(30, [[4 + feetShift, 'KYYYYK'], [19 - feetShift, 'KYYYYK']]));
  rows.push(line(30, [[4 + feetShift, 'KYYYYK'], [19 - feetShift, 'KYYYYK']]));
  rows.push(line(30, [[4 + feetShift, 'KKKKKK'], [19 - feetShift, 'KKKKKK']]));
  return rows;
}

const koopa1 = koopa(0);
const koopa2 = koopa(1);

module.exports = { goomba1, goomba2, koopa1, koopa2 };
