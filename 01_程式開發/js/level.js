// 關卡資料：字元地圖 + 地塊查詢
// 圖例：# 地塊  ? 問號塊  X 已用過的問號塊  o 金幣  P 玩家出生點
//       G 蘑菇怪  T 烏龜  F 旗桿  f 火焰花塊  i 冰凍花塊  空白 空氣
const LEVEL_MAP = [
  '                                                                                                    ',
  '                                                                                                    ',
  '                                                                                                    ',
  '                                                                                                    ',
  '                                    ##   ##                                                         ',
  '                                    ##   ##                                                         ',
  '                                    ##   ##                                                         ',
  '                                    ##   ##ooo G                                                    ',
  '                                    ##   ########                                                   ',
  '                        oooo        ##   ########                oo                     #           ',
  '              f i                   ##   ########   ?           ####            ?      ##           ',
  '                                         ########                                     ###           ',
  '       ooo                               ########                           ooo      ####           ',
  '   P        G            T       G       ########           T           G G         #####    F      ',
  '####################   #######  ####################################################################',
  '####################   #######  ####################################################################'
];

const LEVEL = {
  grid: [],
  width: 0,
  height: 0,
  spawns: { player: null, enemies: [] },
  flag: null,
  coins: [],

  load() {
    const W = CONFIG.TILE;
    this.height = LEVEL_MAP.length;
    this.width = Math.max(...LEVEL_MAP.map(r => r.length));
    this.grid = [];
    this.spawns = { player: null, enemies: [] };
    this.flag = null;
    this.coins = [];

    for (let row = 0; row < this.height; row++) {
      const line = LEVEL_MAP[row].padEnd(this.width, ' ');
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
          case 'o':
            cells.push({ type: 'empty' });
            this.coins.push({ x: x + 8, y: y + 8, w: 16, h: 16, taken: false });
            break;
          case 'P':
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
  },

  tileAt(col, row) {
    if (col < 0 || col >= this.width || row < 0 || row >= this.height) {
      return { type: 'empty' }; // 地圖外視為空氣（掉出地圖下面會另外判定死亡）
    }
    return this.grid[row][col];
  },

  isSolid(col, row) {
    const t = this.tileAt(col, row);
    return t.type === 'solid' || t.type === 'question' || t.type === 'used' ||
           t.type === 'fireBlock' || t.type === 'iceBlock';
  },

  // 頂特殊塊（問號塊／火焰花塊／冰凍花塊）：
  // 回傳該塊的原始類型（baseTile），沒頂到則回傳 null
  bumpBlock(col, row) {
    const t = this.tileAt(col, row);
    if (t.type === 'question' || t.type === 'fireBlock' || t.type === 'iceBlock') {
      t.type = 'used';
      return t.baseTile;
    }
    return null;
  },

  // 檢查一個 AABB 是否碰到地塊（回傳碰到的格子清單）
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
  }
};