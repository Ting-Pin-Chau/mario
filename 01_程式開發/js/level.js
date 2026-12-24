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

// C 保存兩條路線的地圖。只在啟動時解碼，繪圖與測試沿用原本的 JS 結構。
const CAMPAIGNS = [0,1].map(route => Array.from({length:5},(_,index)=>{
  const id=route*5+index;
  const memory=new Uint8Array(Core.api.memory.buffer);
  function string(ptr) {
    const end=memory.indexOf(0,ptr);
    return new TextDecoder().decode(memory.subarray(ptr,end));
  }
  const level=JSON.parse(string(Core.api.metadata(id)));
  level.map=Array.from({length:16},(_,row)=>string(Core.api.mapRow(id,row)).padEnd(Core.api.mapWidth(id),' '));
  return level;
}));
const [ADVENTURE,CHALLENGE] = CAMPAIGNS;
let LEVELS = ADVENTURE;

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
    const types=['empty','solid','brick','snow','question','used','fireBlock','iceBlock','pipe'];
    const cells=new Int32Array(Core.api.memory.buffer,Core.api.loadMap(CAMPAIGNS.indexOf(LEVELS)*5+index,W,CONFIG.PLAYER.SMALL_HEIGHT),this.width*this.height);
    for(let r=0;r<this.height;r++) {
      const line=[];
      for(let c=0;c<this.width;c++) {
        const code=cells[r*this.width+c];
        const type=types[code];
        const tile={type};
        if(code===2 || code===4 || code===6 || code===7) tile.baseTile=type;
        line.push(tile);
      }
      this.grid.push(line);
    }
    for(const item of level.items) {
      const cell=this.grid[item.row][item.col];
      if(cell.type==='question') cell.item=item.kind==='special' ? level.special || 'fire' : item.kind;
    }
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
