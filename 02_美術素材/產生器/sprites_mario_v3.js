'use strict';
// 26x44 瑪利歐素材（v3.1）：原生解析度 1:1 繪製
// 左半 13 欄 + 鏡像，確保對稱與精確寬度。

function mirror(halfRows) {
  const out = [];
  for (let i = 0; i < halfRows.length; i++) {
    const r = halfRows[i];
    out.push(r + r.split('').reverse().join(''));
  }
  return out;
}

// 帽子與臉（21 列，所有動作共用）
const top = [
  '.............',
  '.............',
  '.........KKKK',
  '.......KKppRR',
  '......KppRRRR',
  '.....KppRRRRR',
  '.....KpRRRRRR',
  '....KRRRRRRRR',
  '....KRRRRRRRR',
  '....KRRRRRRRR',
  '....KHHSSSSSS',
  '...KHSSSSSSSS',
  '...KHSSWWKSSS',
  '...KHSSWWKSSS',
  '...KHSSSSSSSS',
  '...KHSSSssSSS',
  '...KHSSSSSSSS',
  '...KHHSSHHHHH',
  '....KHHHHHHHH',
  '.....KHHHHHHH',
  '......KKHHHHH',
];

// 身體（12 列，所有動作共用）
const body = [
  '........KKKKK',
  '.....KRRRRRRR',
  '....KRRRRRRRR',
  '...KRRRRRRRRR',
  '..KSSRRRRRRRR',
  '..KSSRRRRRRRR',
  '..KSSBBBBBBBB',
  '..KSSBBBBBBBB',
  '...KBBBBBBBBB',
  '...KBBBBBBBBB',
  '...KBBBBBBBBB',
  '....KBBBBBBBB',
];

// 雙腳站姿
const legsStand = [
  '....KBBBBBBBB',
  '....KBBBBBB..',
  '....KBBBBBB..',
  '....KBBBBBB..',
  '....KBBBBBB..',
  '...KHHHHHHH..',
  '...KHHHHHHH..',
  '..KHHHHHHHH..',
  '..KHHHHHHHH..',
  '..KHHHHHHHH..',
  '..KKKKKKKKK..',
];

// 跑步：張腿
const legsRun = [
  '....KBBBBBBBB',
  '...KBBBBBBB..',
  '...KBBBBBBB..',
  '..KBBBBBBBB..',
  '..KBBBBBBBB..',
  '.KHHHHHHHHH..',
  '.KHHHHHHHHH..',
  'KHHHHHHHHHH..',
  'KHHHHHHHHHH..',
  'KHHHHHHHHHH..',
  'KKKKKKKKKKK..',
];

// 跑步：收腿
const legsTuck = [
  '....KBBBBBBBB',
  '....KBBBBBBBB',
  '....KBBBBBBBB',
  '....KBBBBBBBB',
  '....KBBBBBBBB',
  '....KHHHHHHHH',
  '....KHHHHHHHH',
  '....KHHHHHHHH',
  '....KHHHHHHHH',
  '....KHHHHHHHH',
  '....KKKKKKKKK',
];

// 跳躍：張腿懸空
const legsJump = [
  '....KBBBBBBBB',
  '...KBBBBBB...',
  '..KBBBBBBB...',
  '..KBBBBBBB...',
  '.KBBBBBBBB...',
  '.KHHHHHHHH...',
  '.KHHHHHHHH...',
  'KHHHHHHHHH...',
  'KHHHHHHHHH...',
  'KHHHHHHHHH...',
  'KKKKKKKKKK...',
];

function compose(legs) {
  return mirror(top.concat(body, legs));
}

module.exports = {
  stand: compose(legsStand),
  run1: compose(legsRun),
  run2: compose(legsTuck),
  run3: compose(legsRun),
  jump: compose(legsJump),
};
