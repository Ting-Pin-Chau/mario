// 關卡資料：共 5 關（草原／沙漠／雪地／空中／城堡），全部完成
// 水管只做傳送：之後的關卡可用水管 { col, row, targetLevel } 傳送到其他關卡（不切換主題）
// 圖例：# 地塊  B 紅磚  s 雪地  ? 問號塊  X 已用過  o 金幣  P 玩家出生  S 水管出生點
//       G 蘑菇怪  T 烏龜  F 旗桿  f 火焰花塊  i 冰凍花塊  n 水管  空白 空氣
// 關卡道具（items 資料：藏在問號塊內，頂到塊時才冒出，不直接放置在地上）：
//   每關配置 2 個長大菇＋2 個特殊道具，分佈在開局／中局／尾聲
//   kind: 'mushroom' 長大菇｜'special' 該關特殊道具（由 level.special 決定，第 1 關＝火焰花）
//   長大菇規則：小人身吃→變大人；已是大身／變身狀態吃→只加分、不會退化

const LEVELS = [
  {
    name: '草原',
    skyColor: '#5c94fc',
    special: 'fire',    // 本關特殊道具：火焰花（吃到後可發射彈跳火球）
    items: [
      { col: 26,  row: 10, kind: 'mushroom' },  // 開局：長大菇（問號塊內）
      { col: 44,  row: 10, kind: 'special' },   // 中局：火焰花（問號塊內）
      { col: 110, row: 10, kind: 'mushroom' },  // 中尾：長大菇（問號塊內）
      { col: 136, row: 10, kind: 'special' }    // 尾聲：火焰花（問號塊內）
    ],
    map: [
      '                                                                                                                                                                                         ',
      '                                                                                                                                                                                         ',
      '                                                                                                                                                                                         ',
      '                                                                      oo  oo                                                                                                             ',
      '                                                                      ##  ##                                                                                                             ',
      '                                                                      ##  ##                    oo                                                                                       ',
      '                                                                      ##oo##                    ##                                                                          #            ',
      '                                                                      ##  ##               oo                                                                              ##            ',
      '                                                                      ##  ##               ##                                                                             ###            ',
      '                                                                      ##oo##          oo                                                                                 ####            ',
      '                          ?                 ?         oo   oo   oo    ##  ##          ##                      ?       ooo               ?                               #####            ',
      '                                                         o    o    o  ##  ##     oo                                                                                    ######            ',
      '                                                      ##   ##   ##        ##     ##                                                             ooo                   #######            ',
      '   P   ooo  G              T     G          G  T                          ##  G                        G    T      G                      G      T      GG           ######## oo  F      ',
      '####################   #############   ############                  #############################################################   ####################################################',
      '####################   #############   ############                  #############################################################   ####################################################'
    ],
    pipes: []  // 第 1 關沒有水管；之後加關卡時可放 { col, row, targetLevel }
  },
  {
    name: '沙漠',
    skyColor: '#e8c878',
    theme: 2,
    special: 'ice',    // 本關特殊道具：冰凍花（吃到後可發射冰球）
    items: [
      { col: 6,   row: 10, kind: 'mushroom' },
      { col: 48,  row: 10, kind: 'special' },
      { col: 128, row: 10, kind: 'mushroom' },
      { col: 166, row: 10, kind: 'special' }
    ],
    map: [
      '',
      '',
      '',
      '',
      '',
      '                                                                                                                                                                                       #',
      '                                                                                                                                                                                      ##',
      '                                                                                                                                                                                     ###',
      '                                                                                                                                                                                ooooooo#',
      '                                                                                      oooo                                                                                         #####',
      '      ?               oooo                      ?                                     ####                    BBBBB  BBBB       ?                                     ?           ######',
      '                      ####                        ooo                               ########                                                                                     #######',
      '                    ########                      ######                          ############                 ooooooooo                                                        ########',
      '   P              ############          G         ######                G       ################    G   G                           T            G    G         T              #########  F',
      '########################################################            ##########################################################################################################################',
      '########################################################            ##########################################################################################################################'
    ],
    pipes: [
      { col: 53, row: 10, targetCol: 69, targetRow: 12, dir: 'down' },  // 入口水管（往下進）→按↓傳送到坑洞對側的出口水管頂
      { col: 69, row: 12 }                                  // 出口水管：玩家從這裡冒出來（無 target，不會重複觸發）
    ]
  },
  {
    name: '雪地',
    skyColor: '#c8e0f0',
    theme: 3,
    special: 'penguin',
    items: [
      { col: 8,   row: 10, kind: 'mushroom' },
      { col: 55,  row: 10, kind: 'special' },
      { col: 135, row: 8,  kind: 'mushroom' },
      { col: 175, row: 10, kind: 'special' }
    ],
    map: [

      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '                                                                                                                                       ?',
      '                                                                                                                                                                                 ooooo',
      '        ?                                              ?         ooooo          BBBBBB                                                  oooo          BBBBBB                   ?',
      '                                                                #######                                                               #######',
      '                                oooooo                          #######                     oooooo                       oooooo       #######                     oooooo',
      '   P           G      T  G    sssssssssssssssssssssssssssssss         G         G      T  sssssssssssssssssssssssss    ssssssssssss         G         G      T  sssssssssssssssssssssssssssssss  G    F',
      '###################################################################################################################    ####################################################################################',
      '###################################################################################################################    ####################################################################################'
    ],
    pipes: []
  },
  {
    name: '空中',
    skyColor: '#d0e8f8',
    theme: 4,
    special: 'fly',
    items: [
      { col: 16,  row: 9,  kind: 'mushroom' },
      { col: 52,  row: 6,  kind: 'special' },
      { col: 107, row: 8,  kind: 'mushroom' },
      { col: 152, row: 7,  kind: 'special' }
    ],
    map: [

      '',
      '',
      '',
      '',
      '',
      '',
      '                                                    ?                          BBB',
      '                                                                ooo                                                     BBB                             ?',
      '                                                      G       #########         T                          ?                           oooG              ',
      '                ?                                #########                 ##########                                               ###########',
      '                           ooo       ########                                            ##########         G        ###########                   ###########          T',
      '                  G      ########                                                                      ##########                                                 ###########       ooo',
      '             ########                                                                                                                                                            ###########        G',
      '   P                                                                                                                                                                                            #########         F',
      '###########                                                                                                                                                                                                  ###########',
      '###########                                                                                                                                                                                                  ###########'
    ],
    pipes: []
  },
  {
    name: '城堡',
    skyColor: '#3a2a4a',
    theme: 5,
    special: 'star',
    items: [
      { col: 8,   row: 10, kind: 'mushroom' },
      { col: 50,  row: 8,  kind: 'special' },
      { col: 140, row: 7,  kind: 'mushroom' },
      { col: 178, row: 10, kind: 'special' }
    ],
    // 怪物配置：配合無敵星星出現，吃到星星後可一路衝殺（與地圖 G/T 字元並存）
    enemies: [
      // 第一顆星星（col 50）周圍：先少量暖場，吃到星星後右側密集連殺
      { col: 45,  row: 13, type: 'goomba' },
      { col: 48,  row: 13, type: 'koopa' },
      { col: 53,  row: 13, type: 'goomba' },
      { col: 55,  row: 13, type: 'koopa' },
      { col: 57,  row: 13, type: 'goomba' },
      { col: 59,  row: 13, type: 'koopa' },
      { col: 62,  row: 13, type: 'goomba' },
      { col: 64,  row: 13, type: 'koopa' },
      { col: 66,  row: 13, type: 'goomba' },
      { col: 68,  row: 13, type: 'koopa' },
      { col: 72,  row: 13, type: 'goomba' },
      { col: 74,  row: 13, type: 'koopa' },
      // 第二顆星星（col 210）周圍：左側暖場，吃到星星後往旗幟方向密集連殺
      { col: 193, row: 13, type: 'goomba' },
      { col: 197, row: 13, type: 'koopa' },
      { col: 203, row: 13, type: 'goomba' },
      { col: 212, row: 13, type: 'goomba' },
      { col: 214, row: 13, type: 'koopa' },
      { col: 216, row: 13, type: 'goomba' },
      { col: 218, row: 13, type: 'koopa' },
      { col: 220, row: 13, type: 'goomba' },
      { col: 222, row: 13, type: 'koopa' },
      { col: 224, row: 13, type: 'goomba' }
    ],
    map: [
      '',
      '',
      '',
      '##########################################################################################################################################################################################################################',
      '',
      '',
      '                                                                                                                                                                                                                   ',
      '                                                                                                                                            ?',
      '                                                  ?',
      '                                                                                               oo                                                                                                               ooooo',
      '        ?           BBBBB                       ooooo       oo                                 ##                     BBBBB       ##      ooooo                                   ?                             #####',
      '                                                #####    ########                              ##                                 ##      #####                      ##                            BBBBBB',
      '                    ooooo                                                                   ########                           ########                           ########                                  ###',
      '   P                          G                                       G              T         ##   G                             ##             G              T    ##   G                             G                       F',
      '########################################    ###############################    ###############################    ####################################    ###############################    ########################################',
      '########################################    ###############################    ###############################    ####################################    ###############################    ########################################'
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
  currentIndex: 0,
  pipes: [],

  // 載入指定編號的關卡（0~4）；該關尚未製作（null）時不做任何事
  load(index) {
    const level = LEVELS[index];
    if (!level) return;

    this.currentIndex = index;
    const W = CONFIG.TILE;
    this.height = level.map.length;
    this.width = Math.max(...level.map.map(r => r.length));
    this.grid = [];
    this.spawns = { player: null, enemies: [] };
    this.flag = null;
    this.coins = [];
    this.pipes = level.pipes || [];

    // 先解析地圖
    for (let row = 0; row < this.height; row++) {
      const line = level.map[row].padEnd(this.width, ' ');
      const cells = [];
      for (let col = 0; col < this.width; col++) {
        const ch = line[col];
        const x = col * W, y = row * W;
        switch (ch) {
          case '#': cells.push({ type: 'solid' }); break;
          case 'B': cells.push({ type: 'brick', baseTile: 'brick' }); break;
          case 's': cells.push({ type: 'snow' }); break;
          case '?': {
            // 問號塊：若 items 資料配置在此塊，道具藏在塊內（頂到時才冒出）
            const itemData = (level.items || []).find(it => it.col === col && it.row === row);
            const cell = { type: 'question', baseTile: 'question' };
            if (itemData) {
              cell.item = itemData.kind === 'special' ? (level.special || 'fire') : itemData.kind;
            }
            cells.push(cell);
            break;
          }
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

    // 額外怪物配置（level.enemies）：與地圖 G/T 字元並存，供關卡微調怪物分布
    for (const e of (level.enemies || [])) {
      const x = e.col * W, y = e.row * W;
      if (e.type === 'koopa') {
        this.spawns.enemies.push({ type: 'koopa', x, y: y + W - 40 });
      } else {
        this.spawns.enemies.push({ type: 'goomba', x, y: y + W - 28 });
      }
    }
  },

  getLevelName() {
    const level = LEVELS[this.currentIndex];
    return level ? level.name : '';
  },

  getSkyColor() {
    const level = LEVELS[this.currentIndex];
    return level ? level.skyColor : '#5c94fc';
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
           t.type === 'brick' || t.type === 'snow' || t.type === 'bumping';
  },

  // 頂特殊塊：回傳 baseTile，沒頂到則回傳 null
  // 磚塊：只回傳 'brick'（類型不改，碎裂／晃動由 GAME.onBrickBump 決定）
  bumpBlock(col, row) {
    const t = this.tileAt(col, row);
    if (t.type === 'question' || t.type === 'fireBlock' || t.type === 'iceBlock') {
      t.type = 'used';
      return t.baseTile;
    }
    if (t.type === 'brick') return 'brick';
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