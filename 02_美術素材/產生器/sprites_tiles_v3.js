'use strict';
// 32x32 地塊素材（v3）：以程式化方式產生細節更豐富的磚面

function grid(w, h, ch) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let s = '';
    for (let x = 0; x < w; x++) s += ch;
    rows.push(s);
  }
  return rows;
}

function put(rows, x, y, s) {
  const r = rows[y];
  rows[y] = r.slice(0, x) + s + r.slice(x + s.length);
}

function rect(rows, x, y, w, h, ch) {
  let s = '';
  for (let i = 0; i < w; i++) s += ch;
  for (let yy = y; yy < y + h; yy++) put(rows, x, yy, s);
}

// 地面：橘子色磚面，左上高光、右下陰影、表面斑點
const ground = (function () {
  const rows = grid(32, 32, 'O');
  rect(rows, 0, 0, 32, 1, 'q');
  rect(rows, 0, 0, 1, 32, 'q');
  rect(rows, 31, 0, 1, 32, 'o');
  rect(rows, 0, 31, 32, 1, 'o');
  const dots = [
    [4, 5], [10, 3], [18, 6], [25, 4], [29, 9],
    [7, 10], [13, 12], [21, 10], [27, 14], [3, 15],
    [10, 18], [17, 16], [24, 19], [30, 21], [5, 22],
    [12, 24], [19, 23], [26, 26], [8, 28], [16, 29],
  ];
  for (let i = 0; i < dots.length; i++) put(rows, dots[i][0], dots[i][1], 'o');
  const lights = [[15, 8], [22, 17], [9, 20], [28, 25]];
  for (let i = 0; i < lights.length; i++) put(rows, lights[i][0], lights[i][1], 'q');
  return rows;
})();

// 磚塊：交錯排列，1px 深色磚縫，上緣亮線、下緣暗線
const brick = (function () {
  const rows = grid(32, 32, 'O');
  function bandA(y) {
    rect(rows, 0, y, 32, 1, 'h');
    rect(rows, 0, y + 7, 32, 1, 'h');
    rect(rows, 0, y, 1, 8, 'h');
    rect(rows, 16, y, 1, 8, 'h');
    rect(rows, 1, y + 1, 15, 1, 'q');
    rect(rows, 17, y + 1, 15, 1, 'q');
    rect(rows, 1, y + 6, 15, 1, 'o');
    rect(rows, 17, y + 6, 15, 1, 'o');
  }
  function bandB(y) {
    rect(rows, 0, y, 32, 1, 'h');
    rect(rows, 0, y + 7, 32, 1, 'h');
    rect(rows, 0, y, 1, 8, 'h');
    rect(rows, 8, y, 1, 8, 'h');
    rect(rows, 24, y, 1, 8, 'h');
    rect(rows, 1, y + 1, 7, 1, 'q');
    rect(rows, 9, y + 1, 15, 1, 'q');
    rect(rows, 25, y + 1, 7, 1, 'q');
    rect(rows, 1, y + 6, 7, 1, 'o');
    rect(rows, 9, y + 6, 15, 1, 'o');
    rect(rows, 25, y + 6, 7, 1, 'o');
  }
  bandA(0);
  bandB(8);
  bandA(16);
  bandB(24);
  return rows;
})();

// 問號方塊：金色立體方塊 + 四角鉚釘 + 中央問號
const question = (function () {
  const rows = grid(32, 32, 'Y');
  rect(rows, 0, 0, 32, 1, 'K');
  rect(rows, 0, 31, 32, 1, 'K');
  rect(rows, 0, 0, 1, 32, 'K');
  rect(rows, 31, 0, 1, 32, 'K');
  rect(rows, 1, 1, 30, 1, 'y');
  rect(rows, 1, 30, 30, 1, 'y');
  rect(rows, 1, 1, 1, 30, 'y');
  rect(rows, 30, 1, 1, 30, 'y');
  rect(rows, 2, 2, 27, 1, 'w');
  rect(rows, 2, 2, 1, 27, 'w');
  rect(rows, 3, 29, 26, 1, 'o');
  rect(rows, 29, 3, 1, 26, 'o');
  const rivets = [[4, 4], [26, 4], [4, 26], [26, 26]];
  for (let i = 0; i < rivets.length; i++) {
    rect(rows, rivets[i][0], rivets[i][1], 2, 2, 'K');
    put(rows, rivets[i][0], rivets[i][1], 'W');
  }
  const qmark = [
    '..KKKK..',
    '.KKKKKK.',
    'KK....KK',
    'KK....KK',
    '......KK',
    '.....KK.',
    '....KK..',
    '...KK...',
    '...KK...',
    '........',
    '...KK...',
    '...KK...',
  ];
  for (let i = 0; i < qmark.length; i++) put(rows, 12, 9 + i, qmark[i]);
  return rows;
})();

// 用過的方塊：棕色、內凹立面、四角鉚釘
const used = (function () {
  const rows = grid(32, 32, 'M');
  rect(rows, 0, 0, 32, 1, 'N');
  rect(rows, 0, 31, 32, 1, 'N');
  rect(rows, 0, 0, 1, 32, 'N');
  rect(rows, 31, 0, 1, 32, 'N');
  rect(rows, 1, 1, 30, 1, 'N');
  rect(rows, 1, 30, 30, 1, 'N');
  rect(rows, 1, 1, 1, 30, 'N');
  rect(rows, 30, 1, 1, 30, 'N');
  rect(rows, 2, 2, 27, 1, 'D');
  rect(rows, 2, 2, 1, 27, 'D');
  rect(rows, 3, 29, 25, 1, 'N');
  rect(rows, 29, 3, 1, 25, 'N');
  const rivets = [[4, 4], [26, 4], [4, 26], [26, 26]];
  for (let i = 0; i < rivets.length; i++) {
    rect(rows, rivets[i][0], rivets[i][1], 2, 2, 'N');
  }
  return rows;
})();

// 水管上緣：寬口綠色管口
const pipeTop = (function () {
  const rows = grid(32, 32, 'G');
  rect(rows, 0, 0, 32, 1, 'K');
  rect(rows, 0, 15, 32, 1, 'g');
  rect(rows, 0, 0, 1, 16, 'K');
  rect(rows, 31, 0, 1, 16, 'K');
  rect(rows, 1, 1, 30, 1, 'L');
  rect(rows, 2, 2, 4, 12, 'L');
  rect(rows, 1, 14, 30, 1, 'g');
  // 下半：管身接續
  rect(rows, 4, 16, 24, 16, 'G');
  rect(rows, 4, 16, 1, 16, 'K');
  rect(rows, 27, 16, 1, 16, 'K');
  rect(rows, 5, 16, 22, 1, 'g');
  rect(rows, 6, 17, 4, 15, 'L');
  rect(rows, 25, 17, 1, 15, 'g');
  return rows;
})();

// 水管管身
const pipeBody = (function () {
  const rows = grid(32, 32, 'G');
  rect(rows, 4, 0, 1, 32, 'K');
  rect(rows, 27, 0, 1, 32, 'K');
  rect(rows, 5, 0, 22, 32, 'G');
  rect(rows, 6, 0, 4, 32, 'L');
  rect(rows, 25, 0, 1, 32, 'g');
  rect(rows, 26, 0, 1, 32, 'g');
  return rows;
})();

module.exports = { ground, brick, question, used, pipeTop, pipeBody };
