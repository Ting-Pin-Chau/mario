// 關卡資料：兩條路線——主線 ADVENTURE 5 關（草原／琥珀沙丘／霜河冰原／雲端群島／星火要塞）
//       與挑戰 CHALLENGE 5 關（草原／沙漠／雪地／空中／城堡），選單以 LEVEL.selectCampaign() 切換。
// 水管只做傳送（不切換主題）：{ col, row, targetCol, targetRow } 傳送到同關指定位置；
//       { col, row, exit } 為入口水管，站在出口水管上即前往下一關。
// 圖例：# 地塊  B 紅磚  s 雪地  ? 問號塊  X 已用過  o 金幣  P 玩家出生  S 水管出生點
//       G 蘑菇怪  T 烏龜  F 旗桿  f 火焰花塊  i 冰凍花塊  n 水管  空白 空氣
// 關卡道具（items 資料：藏在問號塊內，頂到塊時才冒出，不直接放置在地上）：
//   每關配置 2 個長大菇＋2 個特殊道具，分佈在開局／中局／尾聲
//   kind: 'mushroom' 長大菇｜'special' 該關特殊道具（由 level.special 決定，第 1 關＝火焰花）
//   長大菇規則：小人身吃→變大人；已是大身／變身狀態吃→只加分、不會退化

const ADVENTURE = [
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
      '                          ?                 ?        ooo  ooo  ooo    ##  ##          ##                      ?       ooo               ?                               #####            ',
      '                                                         o    o    o  ##  ##     oo                                                                                    ######            ',
      '                                                     ###  ###  ###               ##                                                             ooo                   #######            ',
      '   P   ooo  G              T     G       T                                    G               G        G    T      G                      G      T      GG           ######## oo  F      ',
      '####################   #############   ############                  #############################################################   ####################################################',
      '####################   #############   ############                  #############################################################   ####################################################'
    ],
    pipes: []
  },
  buildStage({
    name: '琥珀沙丘', skyColor: '#ffb86b', special: 'fire',
    gaps: [[20, 2], [38, 3], [57, 3], [74, 9], [101, 3], [126, 3], [148, 3]],
    ledges: [[15,12,3], [34,12,2], [49,11,4], [76,12,3], [81,11,3], [92,11,4],
             [114,12,3], [118,10,4], [133,12,3], [144,11,3], [154,12,4]],
    foes: [13, -31, 52, 68, -90, 111, -123, 138, 157, -162],
    blocks: [8, 44, 96, 141], pipe: [62, 85]
  }),
  buildStage({
    name: '霜河冰原', skyColor: '#80d5ed', special: 'ice', ice: true,
    gaps: [[18,3], [34,3], [53,10], [78,3], [103,9], [129,3], [149,4]],
    ledges: [[14,12,2], [25,11,4], [49,12,2], [55,12,3], [60,10,3], [72,11,4],
             [88,12,4], [92,10,4], [105,12,3], [110,12,2], [122,12,4], [143,11,3], [155,12,3]],
    foes: [-12, 29, -47, 70, 86, -99, 119, 137, -145, 160],
    blocks: [8, 40, 83, 140], pipe: [65, 97]
  }),
  buildStage({
    name: '雲端群島', skyColor: '#9d93e4', special: 'ice',
    gaps: [[17,11], [40,12], [68,15], [98,12], [125,10], [146,13]],
    ledges: [[19,12,3], [24,10,3], [42,12,3], [47,10,3], [53,12,3],
             [70,12,3], [75,10,3], [80,12,3], [100,12,3], [105,10,3],
             [127,11,3], [132,12,3], [148,12,3], [153,10,3], [158,12,3]],
    foes: [13, -36, 58, 65, -89, 94, -114, 122, 139, -163],
    blocks: [8, 31, 86, 142], pipe: [60, 84]
  }),
  buildStage({
    name: '星火要塞', skyColor: '#433765', special: 'fire',
    gaps: [[19,3], [35,10], [54,4], [71,12], [99,3], [119,13], [146,12]],
    ledges: [[14,12,3], [27,11,3], [37,12,3], [42,10,3], [50,12,2],
             [66,11,3], [73,12,3], [78,10,3], [84,12,2], [94,12,3],
             [108,11,4], [121,12,3], [126,10,3], [131,12,2], [141,12,3],
             [148,11,3], [153,10,3], [157,12,2]],
    foes: [-13, 26, -32, 48, -62, 68, 89, -97, 106, -114, 138, -143, 161, 164],
    blocks: [8, 24, 92, 135], pipe: [103, 116]
  })
];

// 以格為單位。負數敵人欄位表示龜，最後一段階梯提供衝刺旗頂的起跳點。
function buildStage(spec) {
  const grid = Array.from({ length: 16 }, () => Array(185).fill(' '));
  const strip = (x, y, length, tile) => grid[y].fill(tile, x, x + length);
  for (const y of [14, 15]) {
    grid[y].fill('#');
    for (const [x, length] of spec.gaps) strip(x, y, length, ' ');
  }
  for (const [x, y, length] of spec.ledges) {
    strip(x, y, length, '#');
    strip(x, y - 1, length, 'o');
  }
  for (let n = 0; n < 5; n++) strip(165 + n * 2, 13 - n, 10 - n * 2, '#');
  strip(172, 7, 3, 'o');
  grid[13][3] = 'P';
  grid[13][178] = 'F';
  for (const foe of spec.foes) grid[13][Math.abs(foe)] = foe < 0 ? 'T' : 'G';
  const items = spec.blocks.map((col, i) => {
    grid[10][col] = '?';
    return { col, row: 10, kind: i % 2 ? 'special' : 'mushroom' };
  });
  for (const x of [5, 6, 7, 30, 31, 32, 87, 88, 89, 138, 139, 140, 160, 161, 162]) {
    if (grid[13][x] === ' ' && grid[14][x] === '#') grid[13][x] = 'o';
  }
  const [col, exit] = spec.pipe;
  const pipes = [{ col, row: 12, exit }, { col: exit, row: 12, next: true }];
  return { ...spec, map: grid.map(row => row.join('')), items, pipes };
}

// 挑戰路線保留另一套地形、道具和主題。各關寬度直接由地圖決定。
const CHALLENGE = [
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
    pipes: []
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
      '                                oooooo                          #######                     oooooo      BB               oooooo       #######                     oooooo',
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
      // 第二顆星星（col 178）周圍：左側暖場，吃到星星後往旗幟方向密集連殺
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

const CAMPAIGNS = [ADVENTURE, CHALLENGE];
let LEVELS = ADVENTURE;

// 選配小跳台階梯（每關手工挑一個安全點）：[跳台左欄, 基底面列, 級數]，基底面為起跳地面／平台頂列。
// 首跳升 3 格（< 完整跳高約 4.5 格），第二級再升 1 格、間隔 1 欄（放開跳躍鍵的短跳即可上）後落回基底面。
// 金幣沿斜線上升、越過跳台頂端再沿拋物線下降指向落點；只填空白格，不覆蓋原有方塊／道具／敵人／水管。
const HIGH_ROADS = {
  '0,0': [30, 14, 1], '0,1': [116, 12, 1], '0,2': [76, 11, 2], '0,3': [35, 14, 1], '0,4': [90, 14, 1],
  '1,0': [30, 14, 1], '1,1': [135, 14, 2], '1,2': [92, 13, 2], '1,3': [40, 10, 1], '1,4': [65, 14, 1]
};

function addHighRoad(level, start, surf, steps) {
  const width = Math.max(...level.map.map(row => row.length));
  const grid = level.map.map(row => row.padEnd(width, ' ').split(''));
  const put = (col, row, ch) => {
    if (row >= 0 && row < grid.length && col >= 0 && col < width && grid[row][col] === ' ') {
      grid[row][col] = ch;
    }
  };
  const platform = (col, row, length) => {
    for (let i = 0; i < length; i++) put(col + i, row, '#');
  };
  platform(start, surf - 3, 2);
  const leftRow = grid[surf - 3][start - 1] === ' ' ? surf - 3 : surf - 4;
  const coins = [
    [start - 1, leftRow], [start, surf - 4], [start + 1, surf - 4], // 斜線上升
    [start + 2, surf - 3]                                            // 弧頂
  ];
  if (steps > 1) {
    platform(start + 3, surf - 4, 2);
    coins.push(
      [start + 3, surf - 5], [start + 4, surf - 5],                  // 越過第二級
      [start + 5, surf - 4], [start + 6, surf - 3], [start + 7, surf - 2] // 拋物線下降至落點
    );
  } else {
    coins.push([start + 3, surf - 2]);                               // 下降至下一平台／地面
  }
  for (const [col, row] of coins) put(col, row, 'o');
  level.map = grid.map(row => row.join(''));
}

CAMPAIGNS.forEach((route, ci) => route.forEach((level, li) => {
  const road = HIGH_ROADS[`${ci},${li}`];
  if (road) addHighRoad(level, road[0], road[1], road[2]);
}));

const LEVEL = {
  selectCampaign(index) {
    LEVELS = CAMPAIGNS[index];
  },

  grid: [],
  width: 0,
  height: 0,
  spawns: { player: null, enemies: [] },
  flag: null,
  coins: [],
  currentIndex: 0,
  pipes: [],

  // 載入指定編號的關卡（0~4）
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
            this.spawns.player = { x, y: y + W - CONFIG.PLAYER.SMALL_HEIGHT };
            break;
          case 'S':
            cells.push({ type: 'empty' });
            this.spawns.player = { x, y: y + W - CONFIG.PLAYER.SMALL_HEIGHT };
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
