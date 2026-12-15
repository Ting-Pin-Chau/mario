// 關卡資料：多區域 + 水管切換
// 圖例：# 地塊  ? 問號塊  X 已用過  o 金幣  P 玩家出生  G 蘑菇怪  T 烏龜
//       F 旗桿  f 火焰花塊  i 冰凍花塊  n 水管  S 水管出生點  空白 空氣

const LEVEL_AREAS = [
  {
    name: '草原',
    skyColor: '#5c94fc',
    map: [
      '                                                                                                                                                    ',
      '                                                                                                                                                    ',
      '                                                                                                                                                    ',
      '                                                                                                                                                    ',
      '                                    ##   ##                                                                                                         ',
      '                                    ##   ##                                                                                                         ',
      '                                    ##   ##                                                                                                         ',
      '                                    ##   ##ooo G                                                                                                    ',
      '                                    ##   ########                                                                                                   ',
      '                        oooo        ##   ########                oo                     #                                                           ',
      '              f i                   ##   ########   ?           ####            ?      ##                                                           ',
      '                                         ########                                     ###                                                           ',
      '       ooo                               ########                           ooo      ####                                                           ',
      '   P        G            T       G       ########           T           G G         #####                                                              ',
      '####################   #######  ####################################################################     #################################',
      '####################   #######  ####################################################################     #################################'
    ],
    pipes: [
      { col: 128, row: 12, targetArea: 1 }  // 草原末端的水管連到地洞（突出地面 2 格）
    ]
  },
  {
    name: '地洞',
    skyColor: '#1a1a2e',
    map: [
      '####################################################################################################################################',
      '####################################################################################################################################',
      '####################################################################################################################################',
      '                                                                                                                                    ',
      '                                                                                                                                    ',
      '                                                                                                                                    ',
      '                                                                                                                                    ',
      '                    G                              T                              G                                                  ',
      '              #######                          ########                        #######                                               ',
      '                                                                                                                                    ',
      '        S     oo oo oo                    ?        ?        ?        oo oo oo                                                       ',
      '              ########                ########  ########  ########    ########                                                     ',
      '                                                                                                                                    ',
      '     G          T          G          T          G          T          G          T                                                 ',
      '####################   #######  ######################################################################      ',
      '####################   #######  ######################################################################      '
    ],
    pipes: [
      { col: 5, row: 12, targetArea: 0 },    // 地洞入口的水管連回草原
      { col: 100, row: 12, targetArea: 2 }   // 地洞末端的水管連到城堡
    ]
  },
  {
    name: '城堡',
    skyColor: '#2d1b2e',
    map: [
      '                                                                                                                                                    ',
      '                                                                                                                                                    ',
      '                                                                                                                                                    ',
      '                                                                                                                                                    ',
      '                    ##   ##                                                                                                                          ',
      '                    ##   ##                                                                                                                          ',
      '                    ##   ##                                                                                                                          ',
      '                    ##   ##ooo G                                                                                                                     ',
      '                    ##   ########                                                                                                                   ',
      '         oooo       ##   ########                oo                     #                                                                           ',
      '       f i          ##   ########   ?           ####            ?      ##                                                                           ',
      '                    ########                                     ###                                                                           ',
      '       ooo          ########                           ooo      ####                                                                           ',
      '   S       G        ########           T           G G         #####    F                                                                          ',
      '################   #######  ####################################################################        ',
      '################   #######  ####################################################################        '
    ],
    pipes: []
  }
];

const LEVEL = {
  grid: [],
  width: 0,
  height: 0,
  spawns: { player: null, enemies: [] },
  flag: null,
  coins: [],
  currentArea: 0,
  pipes: [],

  load() {
    this.loadArea(0);
  },

  loadArea(index) {
    const area = LEVEL_AREAS[index];
    if (!area) return;
    
    this.currentArea = index;
    const W = CONFIG.TILE;
    this.height = area.map.length;
    this.width = Math.max(...area.map.map(r => r.length));
    this.grid = [];
    this.spawns = { player: null, enemies: [] };
    this.flag = null;
    this.coins = [];
    this.pipes = area.pipes || [];

    // 先解析地圖
    for (let row = 0; row < this.height; row++) {
      const line = area.map[row].padEnd(this.width, ' ');
      const cells = [];
      for (let col = 0; col < this.width; col++) {
        const ch = line[col];
        const x = col * W, y = row * W;
        switch (ch) {
          case '#': cells.push({ type: 'solid' }); break;
          case '?': cells.push({ type: 'question', baseTile: 'question' }); break;
          case 'X': cells.push({ type: 'used' }); break;
          case 'f': cells.push({ type: 'fireBlock', baseTile: 'fireBlock' }); break;
          case 'i': cells.push({ type: 'iceBlock', baseTile: 'iceBlock' }); break;
          case 'n': cells.push({ type: 'pipe' }); break;
          case 'o':
            cells.push({ type: 'empty' });
            this.coins.push({ x: x + 4, y: y + 4, w: 24, h: 24, taken: false });
            break;
          case 'P':
            cells.push({ type: 'empty' });
            this.spawns.player = { x, y: y + W - CONFIG.PLAYER.HEIGHT };
            break;
          case 'S':
            cells.push({ type: 'empty' });
            this.spawns.player = { x, y: y + W - CONFIG.PLAYER.HEIGHT };
            break;
          case 'G':
            cells.push({ type: 'empty' });
            this.spawns.enemies.push({ type: 'goomba', x, y: y + W - 28 });
            break;
          case 'T':
            cells.push({ type: 'empty' });
            this.spawns.enemies.push({ type: 'koopa', x, y: y + W - 40 });
            break;
          case 'F':
            cells.push({ type: 'empty' });
            if (!this.flag) this.flag = { col, row };
            break;
          default: cells.push({ type: 'empty' });
        }
      }
      this.grid.push(cells);
    }

    // 根據 pipes 資料自動放置水管格子（2x2）
    for (const pipe of this.pipes) {
      for (let dr = 0; dr < 2; dr++) {
        for (let dc = 0; dc < 2; dc++) {
          const r = pipe.row + dr;
          const c = pipe.col + dc;
          if (r >= 0 && r < this.height && c >= 0 && c < this.width) {
            this.grid[r][c] = { type: 'pipe' };
          }
        }
      }
    }
  },

  getAreaName() {
    return LEVEL_AREAS[this.currentArea].name;
  },

  getSkyColor() {
    return LEVEL_AREAS[this.currentArea].skyColor;
  },

  tileAt(col, row) {
    if (col < 0 || col >= this.width || row < 0 || row >= this.height) {
      return { type: 'empty' };
    }
    return this.grid[row][col];
  },

  isSolid(col, row) {
    const t = this.tileAt(col, row);
    return t.type === 'solid' || t.type === 'question' || t.type === 'used' ||
           t.type === 'fireBlock' || t.type === 'iceBlock' || t.type === 'pipe' ||
           t.type === 'bumping';
  },

  // 頂特殊塊：回傳 baseTile，沒頂到則回傳 null
  bumpBlock(col, row) {
    const t = this.tileAt(col, row);
    if (t.type === 'question' || t.type === 'fireBlock' || t.type === 'iceBlock') {
      t.type = 'used';
      return t.baseTile;
    }
    return null;
  },

  // 檢查 AABB 是否碰到地塊
  solidsOverlap(x, y, w, h) {
    const W = CONFIG.TILE;
    const c0 = Math.floor(x / W), c1 = Math.floor((x + w - 0.01) / W);
    const r0 = Math.floor(y / W), r1 = Math.floor((y + h - 0.01) / W);
    const hits = [];
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (this.isSolid(c, r)) hits.push({ col: c, row: r });
      }
    }
    return hits;
  },

  // 取得某位置的水管資料（如果有）
  getPipeAt(col, row) {
    for (const pipe of this.pipes) {
      // 水管佔 2x2 格：(col, row), (col+1, row), (col, row+1), (col+1, row+1)
      if (col >= pipe.col && col <= pipe.col + 1 &&
          row >= pipe.row && row <= pipe.row + 1) {
        return pipe;
      }
    }
    return null;
  }
};