const VIEW_W = 960, VIEW_H = 512;
// 地形和角色使用相同的左上光源。只有露出的邊緣加輪廓，連續地面不畫格線。
const Terrain = (() => {
  // 每種材質依序為輪廓、背光、底色、受光面、亮邊。
  const materials = [
    ['#45213a','#743341','#a24b35','#c66939','#ea9952'],
    ['#662f3d','#a74c33','#d46f38','#ee9748','#ffc96c'],
    ['#24376d','#36589a','#457fc1','#70c9ec','#bafaff'],
    ['#322554','#52357d','#7452a5','#a581d6','#e0b4f4'],
    ['#1a142e','#322241','#483652','#685374','#9e7d90']
  ];
  const caps = [
    ['#21423c','#187448','#51b33e','#a1de45','#e8ff91'],
    ['#71313b','#b6532d','#f89535','#ffcc5a','#fff6ae'],
    ['#2a477f','#407eb8','#67cbf6','#bcf6ff','#ffffff'],
    ['#4e347e','#7362bd','#ac9bf4','#f8deff','#fffdf1'],
    ['#1b1028','#812e40','#e45133','#ff9544','#ffdc81']
  ];
  const clay = ['#402039','#852d35','#c44b32','#f08045','#ffc377'];

  function masonry(box,p,row,col,index) {
    box(p[0],0,0,32,32);
    for (let n=0;n<2;n++) {
      const y=n*16;
      const edges=n ? [0,9,32] : [0,22,32];
      for (let i=0;i<2;i++) {
        const x=edges[i], w=edges[i+1]-x-1;
        box(p[1],x,y,w,15);
        box(p[2],x+1,y+1,w-3,11);
        box(p[3],x+1,y,w-2,2);
        box(p[3],x,y+2,2,8);
        box(p[4],x+2,y,4,1);
        box(p[1],x+w-5,y+11,3,2);
        if (w>15) {
          const v=(col*5+row*7+n)%8;
          box(p[1],x+6+v,y+7,3,1);
          box(p[3],x+5+v,y+8,3,1);
        }
      }
    }
    if (index===4) {
      // 玄武岩柱狀節理：暗色裂紋配一線受光，深色的要塞不再像普通磚。
      for (let k=0;k<3;k++) {
        const x=3+k*10+((col+k)%3);
        box(p[0],x,1,1,14);
        box(p[0],x,17,1,14);
        box(p[3],x+1,1,1,10);
        box(p[3],x+1,17,1,10);
      }
      box(p[1],0,15,32,2);
    } else if (index===3) {
      // 雲端石磚柔化直角，補一道圓潤雲紋，和玄武岩作出區別。
      for (let k=0;k<2;k++) {
        const cy=4+k*16;
        box(p[2],2,cy,2,2);
        box(p[2],28,cy,2,2);
        box(p[4],5,cy+2,6,1);
        box(p[3],19,cy+3,5,1);
      }
    }
  }

  function stone(box,p,v) {
    box(p[1],0,0,32,32);
    // 不規則的土石切面，上緣留一線反光。
    const a=9+v,b=22-v;
    for (const [x,y,w,h] of [[0,0,a,12],[a+1,0,31-a,11],[0,13,b,18],[b+1,12,31-b,19]]) {
      const d=2+(x+y+v)%3;
      box(p[2],x+1,y,w-2,h-1);
      box(p[2],x,y+2,w,h-5);
      box(p[3],x+d,y,w-d-1,2);
      box(p[3],x+1,y+2,2,Math.floor(h/2));
      box(p[3],x+d,y,4,1);
      box(p[3],x+d,y+4,3,2);
      box(p[1],x+w-4,y+h-4,3,2);
      // 下切面的受光細線粗細隨地塊錯開，石塊不再像整齊磁磚。
      box(p[3],x+2,y+h-1,w-4,1);
      if ((x+2*v)%3===0) box(p[3],x+3,y+h-2,w-6,1);
      // 小石粒／凹坑位置依 v 漂移，相鄰兩格不會重複同一個花點。
      const gx=x+3+((x+3*v)%5), gy=y+4+((y+2*v)%4);
      if (gx+2<x+w && gy+2<y+h) {
        box(p[1],gx,gy,2,2);
        box(p[3],gx,gy,2,1);
      }
    }
  }

  function sandstone(box,p,v) {
    box(p[2],0,0,32,32);
    // 水平沉積層：深淺交錯、層面起伏各異，讀起來像自然砂岩而非整齊條紋。
    const bands=[[0,6],[7,6],[14,6],[21,5],[27,4]];
    for (let k=0;k<bands.length;k++) {
      const [y0,h]=bands[k];
      const wave=(k+v)%3-1;
      const y=Math.max(0,Math.min(32-h,y0+wave));
      box(k%2 ? p[1] : p[2],0,y,32,h);
      box(p[3],0,y,32,1);
      if (h>=5) box(p[1],0,y+h-2,32,1);
    }
    // 局部薄層與沉積斑，位置隨 v 漂移，避免每格重複同一組花紋。
    box(p[1],3+v,10,4,2);
    box(p[3],4+v,12,3,1);
    box(p[1],19-v,23,7,2);
    for (let k=0;k<2;k++) {
      box(p[3],4+((v*3+k*13)%24),8+k*12+((v+k)%4),2,1);
    }
  }

  function crystal(box,p,v) {
    box(p[2],0,0,32,32);
    const peak=7+v, depth=9+v;
    for(let i=0;i<32;i++) {
      const side=i<peak;
      const h=Math.round(side ? depth*i/peak : depth*(32-i)/(32-peak));
      box(side ? p[3] : '#60afe1',i,0,1,h);
      box(side ? '#4276b5' : p[1],i,32-h,1,h);
      // 每數欄一道刻面接縫，深淺交替，讓冰塊讀出切割的立體角。
      if (i%3===0 && h>4) {
        box(side ? '#60afe1' : '#4276b5',i,1,1,h-2);
        box(p[4],i+1,1,1,Math.max(2,h-6));
      }
      if (side && v%2===0) box(p[4],i,h,1,1);
      if (!side) box('#568fd0',i,h,1,Math.floor((32-i)/2));
    }
    // 少量霜花：低密度的白點與短十字，位置隨 v 漂移。
    for (let k=0;k<2;k++) {
      const fx=5+((v*5+k*11)%22), fy=6+((v*3+k*7)%14);
      box(p[4],fx,fy,2,1);
      box('#ffffff',fx,fy,1,1);
      box('#ffffff',fx+1,fy+1,1,1);
    }
    if (v%4===0) {
      box(p[4],4+v,12,5,1);
      box(p[4],6+v,10,1,5);
    }
  }

  function rim(box,p,index,v,snow) {
    const depth=index===4 ? 5 : 8;
    box(p[0],0,0,32,depth+2);
    box(p[1],0,1,32,depth);
    box(p[2],0,1,32,depth-2);
    box(p[3],0,1,32,3);
    box(p[4],0,1,32,1);
    for (let j=0;j<4;j++) {
      const x=j*8, h=1+(v+3*j)%5;
      box(p[4],x+1,2,h,1);
      if (index===0) {
        box(p[0],x,8,7,h+1);
        box(p[1],x,6,7,h+2);
        box(p[2],x+1,5,5,h+1);
        box(p[3],x+2,3,2,h+1);
        if (h>2) {
          box(p[2],x+4,2-h,2,h-1);
          box(p[3],x+2,1-h,2,2);
        }
        // 草皮疏密：稀疏處只留短芽，茂密處多一片長葉。
        const lush=(v+2*j)%4;
        if (lush>=2) {
          box(p[2],x+5,3,1,h);
          box(p[3],x+5,2,1,2);
        }
        if (lush===3) box(p[2],x+6,4,1,Math.max(2,h-1));
      } else if (index===2) {
        const d=snow ? h : 2*h;
        box(p[1],x,6,7,d+2);
        box(p[2],x+1,5,5,d+2);
        box(p[3],x+2,4,3,d+1);
        box(p[4],x,2,8,snow ? 5 : 1);
        box(p[4],x+1,3,4,snow ? h+2 : 1);
      } else if (index===3) {
        // 雲朵狀包邊：相疊的圓瓣配一道亮邊，不同於冰雪的尖角。
        const d=h;
        box(p[1],x,7,7,d+1);
        box(p[2],x,5,7,d+2);
        box(p[3],x+1,3,5,d+1);
        box(p[4],x+1,3,5,1);
        box(p[3],x,4,2,2);
        box(p[3],x+6,4,2,2);
        box(p[2],x+1,2,3,2);
        box(p[3],x+2,2,2,1);
      } else {
        box(p[2],x,depth-2,3,h);
        box(p[3],x,depth-2,2,h-1);
        // 要塞暖邊：熔岩色細光從深色玄武岩透出。
        box('#ff9544',x+1,1,3,1);
        if (h>2) box('#e45133',x,2,2,1);
      }
    }
  }

  function draw(ctx,index,x,y,col,row,edges,snow=false,cover=0) {
    const box=(c,a,b,w,h)=>{
      ctx.fillStyle=c;
      ctx.fillRect(x+a,y+b,w,h);
    };
    const p=materials[index];
    const v=(col*7+row*3)%13;
    if(index===0) stone(box,p,v);
    else if(index===1) sandstone(box,p,v);
    else if(index===2) crystal(box,p,v);
    else masonry(box,p,row,col,index);
    // 地層往下柔和變暗：越被上方地塊覆蓋，疊一層漸深的冷色陰影，
    // 讓地面讀出厚度，同時保留頂面亮邊與接觸陰影的可讀性。
    if (cover>0) {
      const depth=Math.min(cover,6);
      ctx.fillStyle=`rgba(21,13,36,${(0.05+0.045*depth).toFixed(3)})`;
      ctx.fillRect(x,y,32,32);
    }
    if (index===3 && edges.top && col%4===0) {
      // 雲端石磚內鑲入菱形金飾。
      for(let i=-5;i<=5;i++) {
        const d=5-Math.abs(i);
        box(p[0],14-d,17+i,2*d+3,1);
        box(i<0?'#ffe9a0':'#d48c4a',15-d,17+i,2*d+1,1);
      }
      box('#fffbe1',14,15,3,3);
    }
    if (edges.top) {
      // 接觸陰影：頂面下方兩層漸淡陰影，讓亮邊更突出、地塊更有厚度。
      box('#2b123447',0,8,32,4);
      box('#2b123426',0,12,32,5);
      rim(box,caps[index],index,v,snow);
      if (snow) {
        box('#e4fbff',0,7,32,5);
        box('#ffffff',0,4,32,5);
        box('#b6eeff',0,12,32,2);
        box('#ffffff',5+v,10,5,1);
      }
    } else if (row===LEVEL.height-1) {
      box('#21153336',0,0,32,32);
      box('#21153329',0,16,32,16);
    }
    if (edges.bottom) {
      box(p[1],0,27,32,3);
      box(p[0],0,30,32,2);
      box(p[3],0,26,32,1);
      if(index===4) box('#dc633b',0,28,32,1);
      if(index===3) {
        box(caps[3][3],3,28,6,2);
        box(caps[3][2],17,29,7,2);
      }
    }
    if (edges.left) {
      box(p[0],0,0,2,32);
      box(p[4],2,2,1,27);
      if(index===3) {
        box(caps[3][3],0,3,3,5);
        box(caps[3][4],1,4,2,2);
        box(caps[3][2],1,14,3,5);
      } else if(index===4) {
        box('#e45133',2,3,1,8);
        box('#ffdc81',2,12,1,4);
      }
    }
    if (edges.right) {
      box(p[0],30,0,2,32);
      box(p[1],28,2,2,28);
      if(index===3) {
        box(caps[3][3],29,5,3,5);
        box(caps[3][4],30,6,2,2);
      } else if(index===4) {
        box('#ff9544',29,4,1,8);
        box('#ffdc81',29,13,1,4);
      }
    }
  }

  function pedestal(ctx,index) {
    for(let col=0;col<4;col++) {
      draw(ctx,index,48+32*col,325,col,0,
        {top:true,left:col===0,right:col===3,bottom:col===0 || col===3});
    }
    for(let col=1;col<3;col++) {
      draw(ctx,index,48+32*col,357,col,1,{left:col===1,right:col===2,bottom:true});
    }
  }

  // 互動方塊仍由遊戲逐幀決定位置與狀態，僅快取其外觀。
  const blocks = new Map();
  function block(kind) {
    if (blocks.has(kind)) return blocks.get(kind);
    const tile=document.createElement('canvas');
    tile.width=tile.height=32;
    const ctx=tile.getContext('2d');
    const box=(c,x,y,w,h)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
    if (kind==='brick') masonry(box,clay,0,0);
    else {
      const used=kind==='used';
      const p=used ? ['#382234','#694037','#9b6250','#b68055','#e6a86a']
                   : ['#482039','#af451b','#f49016','#ffce32','#fff5a1'];
      box(p[0],2,0,28,32);
      box(p[0],0,2,32,28);
      box(p[1],2,2,28,28);
      box(p[2],2,2,26,25);
      box(p[3],3,3,24,20);
      box(p[4],3,2,23,2);
      box(p[4],2,4,2,15);
      for (const x of [5,25]) for(const y of [5,25]) {
        box(p[1],x,y,2,2);
        box(p[4],x,y+2,2,1);
      }
      if (!used) {
        const mark=[[11,6,10,3],[9,8,4,5],[19,8,4,6],[17,13,5,3],[14,15,5,3],[14,18,4,2],[14,22,4,4]];
        for (const [x,y,w,h] of mark) box(p[4],x+1,y+1,w+1,h+1);
        for (const [x,y,w,h] of mark) box(p[0],x,y,w,h);
      }
    }
    blocks.set(kind,tile);
    return tile;
  }
  return {draw,pedestal,block};
})();

// 主遊戲：迴圈、攝影機、碰撞判定、計分與生命系統、UI、主選單（關卡選擇＋商店）、水管傳送
const GAME = {
  canvas: null,
  ctx: null,
  state: 'menu', // menu | shop | playing | paused | gameover | clear | transitioning
  player: null,
  enemies: [],
  projectiles: [],
  flowers: [],
  mushrooms: [],   // 從問號塊冒出、在地面行走的長大菇
  score: 0,
  lives: CONFIG.START_LIVES,
  time: CONFIG.LEVEL_TIME,
  camX: 0,
  floatTexts: [], // 得分提示浮字
  bumpAnims: [],  // 問號塊／磚塊頂起動畫
  popItems: [],   // 冒出的道具（金幣/蘑菇）
  debris: [],     // 磚塊碎裂碎片粒子
  castleParticles: [],     // 城堡關：餘燼／灰燼環境粒子
  fxTime: 0,               // 場景動作與火焰搖曳計時
  castleTorches: [],       // 城堡關：弔掛火把位置（延遲計算）
  castleParticleTimer: 0,  // 城堡關：粒子生成計時器
  pipeCooldown: 0,// 水管傳送冷卻（避免傳送後立刻重複觸發）
  flagTopBonusGiven: false,  // 旗桿頂部加命只給一次
  currentLevel: 0,            // 目前關卡編號（0~4）
  transitionTimer: 0,         // 水管傳送計時
  transitionTarget: null,     // 出口資料
  transitionPhase: 'none',    // none | fadeout | fadein
  menuCursor: 0,              // 主選單游標位置
  menuMsg: '',                // 主選單提示訊息
  menuMsgTimer: 0,
  shopCursor: 0,              // 商店頁面游標位置（0~8）
  shopConfirm: null,          // 購買確認視窗（防呆：已有裝備時買新道具須再確認）

  // 遊戲座標維持 960 × 512，只有畫布像素隨螢幕調整。
  fitCanvas() {
    const cssWidth = this.canvas.getBoundingClientRect().width;
    const physical = cssWidth * (window.devicePixelRatio || 1);
    const scale = Math.max(1, Math.min(2, Math.ceil(physical / VIEW_W * 8) / 8));
    if (scale === this.pixelScale) return;
    this.pixelScale = scale;
    this.canvas.width = VIEW_W * scale;
    this.canvas.height = VIEW_H * scale;
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.drawPause = true;
    this.lastMenu = null;
  },

  // 只記錄繪圖需要的上一個定步位置，不改動碰撞座標。
  snapshotMotion() {
    this.lastCamera = this.camX;
    const remember = obj => {
      obj.lastX = obj.x;
      obj.lastY = obj.y;
      obj.lastH = obj.h;
    };
    remember(this.player);
    for (const list of [this.enemies, this.projectiles, this.mushrooms, this.flowers]) {
      for (const actor of list) remember(actor);
    }
  },

  drawActor(ctx, actor, alpha) {
    const x = actor.x - this.viewX;
    if (x < -80 || x > VIEW_W + 48) return;
    // 瞬移、變身與出生直接使用本幀座標。
    if (alpha < 1 && actor.lastH === actor.h &&
        Math.abs(actor.lastX-actor.x) < 24 && Math.abs(actor.lastY-actor.y) < 24) {
      const dx = (actor.lastX-actor.x) * (1-alpha);
      const dy = (actor.lastY-actor.y) * (1-alpha);
      if (dy) ctx.translate(0, dy);
      actor.draw(ctx, this.viewX-dx, alpha);
      if (dy) ctx.translate(0, -dy);
    } else actor.draw(ctx, this.viewX);
  },

  // 靜止的選單僅在顯示內容改變時重畫。
  needsFrame() {
    if (this.state !== 'menu' && this.state !== 'shop') {
      this.lastMenu = null;
      return this.state !== 'paused' || this.drawPause;
    }
    const data = SAVE.data;
    const key = [this.state, this.menuCursor, this.shopCursor, this.shopConfirm?.choice,
      this.menuMsgTimer > 0 ? this.menuMsg : '', data.campaign, data.equipped, data.coins,
      data.spaceSkill, data.best, data.unlocked, data.finished, SAVE.persistent].join('|');
    if (this.lastMenu === key) return false;
    this.lastMenu = key;
    return true;
  },
  shakeTimer: 0,              // 畫面震動剩餘時間（秒）
  shakeMag: 0,                // 畫面震動幅度（像素）
  shakeDur: 1,                // 畫面震動原始持續時間（衰減用）

  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.fitCanvas();
    window.addEventListener('resize', () => this.fitCanvas());
    SAVE.load();
    Input.init();
    SOUND.controls();
    LEVEL.load(this.currentLevel);
    this.resetLevel();

    // 音訊可能延後，圖片就緒即可操作
    let assetsReady = false;
    let loopStarted = false;  // 防止迴圈被啟動多次

    const checkReady = () => {
      if (assetsReady && !loopStarted) {
        loopStarted = true;
        // 首次使用者互動後播放 BGM
        const startBGM = () => {
          SOUND.playBGM();
          document.removeEventListener('pointerdown', startBGM);
          document.removeEventListener('keydown', startBGM);
        };
        document.addEventListener('pointerdown', startBGM);
        document.addEventListener('keydown', startBGM);

        let last = performance.now();
        this.render();
        let acc = 0;
        const STEP = 1 / 60;
        const frame = (now) => {
          acc += Math.max(0, Math.min((now - last) / 1000, 0.1));
          last = now;
          // 避免時間戳的浮點誤差造成同一幀漏跑、下一幀補跑兩次。
          while (acc + 1e-8 >= STEP) {
            if (this.state === 'playing') this.snapshotMotion();
            this.update(STEP);
            acc = Math.max(0, acc - STEP);
          }
          if (this.needsFrame()) this.render(this.state === 'playing' ? acc / STEP : 1);
          this.drawPause = false;
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }
    };

    ASSETS.load(() => {
      assetsReady = true;
      checkReady();
    });

    SOUND.load();
  },

  resetLevel() {
    const spawn = LEVEL.spawns.player;
    this.player = new Player(spawn.x, spawn.y);
    // 套用在商店裝備的能力
    this.applyEquipped(this.player);
    this.enemies = LEVEL.spawns.enemies.map(e =>
      e.type === 'goomba' ? new Goomba(e.x, e.y) : new Koopa(e.x, e.y)
    );
    for (const c of LEVEL.coins) c.taken = false;
    this.mushrooms = [];
    this.projectiles = [];
    this.flowers = [];
    this.camX = 0;
    this.lastCamera = 0;
    this.terrain = null;
    this.bumpAnims = [];
    this.popItems = [];
    this.bonusTime = SAVE.data.equipped === 'clock' ? 30 : 0;
    this.time = CONFIG.LEVEL_TIME + this.bonusTime;
    this.floatTexts = [];
    this.debris = [];
    this.castleParticles = [];
    this.fxTime = 0;
    this.castleTorches = [];
    this.castleParticleTimer = 0;
    this.pipeCooldown = 0;
    this.pipeHintPipe = null;
    this.transitionTarget = null;
    this.transitionPhase = 'none';
    this.flagTopBonusGiven = false;
    this.shakeTimer = 0;
    this.shakeMag = 0;
  },

  pause() {
    if (!['playing', 'transitioning', 'clear'].includes(this.state)) return;
    this.beforePause = this.state;
    this.state = 'paused';
    this.drawPause = true;
    Input.buffer = {};
    SOUND.pauseMusic();
  },

  advance() {
    if (this.currentLevel + 1 < LEVELS.length) this.startLevel(this.currentLevel + 1, true);
    else this.enterMenu();
  },

  // 音量按鍵：［ ］＝音效音量、－ ＝＝音樂音量（所有狀態都生效，即時存檔）
  handleVolumeKeys() {
    const STEP = 0.05;
    let changed = false;
    if (Input.consume('sfxup'))   { SOUND.setSfxVolume(SAVE.getVol('sfx') + STEP); changed = true; }
    if (Input.consume('sfxdown')) { SOUND.setSfxVolume(SAVE.getVol('sfx') - STEP); changed = true; }
    if (Input.consume('bgmup'))   { SOUND.setBgmVolume(SAVE.getVol('bgm') + STEP); changed = true; }
    if (Input.consume('bgmdown')) { SOUND.setBgmVolume(SAVE.getVol('bgm') - STEP); changed = true; }
    if (!changed) return;

    // 回饋：遊戲中顯示漂浮文字，暫停中顯示提示（暫停時世界凍結但提示仍更新），
    // 選單／商店顯示提示訊息
    const text = `音效音量 ${Math.round(SAVE.getVol('sfx') * 100)}％｜音樂音量 ${Math.round(SAVE.getVol('bgm') * 100)}％`;
    if (this.state === 'playing') {
      this.addFloatText(text, this.player.x, this.player.y - 40);
    } else {
      this.menuMsg = text;
      this.menuMsgTimer = 2;
    }
  },

  update(dt) {
    Input.update(dt);
    this.handleVolumeKeys();
    if (Input.consume('mute')) SOUND.toggleMute();
    if (this.state === 'paused') {
      if (Input.consume('menu')) this.enterMenu();
      else if (Input.consume('pause')) {
        this.state = this.beforePause;
        this.snapshotMotion();
        Input.buffer = {};
        SOUND.resumeMusic();
      }
      // 暫停中：不更新遊戲邏輯，僅續行震動計時與提示訊息；提示顯示期間保持重繪
      this.updateShake(dt);
      if (this.menuMsgTimer > 0) {
        this.menuMsgTimer -= dt;
        this.drawPause = true;
      }
      return;
    }
    if (Input.consume('pause') && ['playing', 'transitioning', 'clear'].includes(this.state)) {
      this.pause();
      return;
    }

    if (this.state === 'menu') {
      this.updateMenu(dt);
      return;
    }

    if (this.state === 'shop') {
      this.updateShop(dt);
      return;
    }

    if (this.state === 'gameover' || this.state === 'clear') {
      if (Input.consume('menu')) { this.enterMenu(); return; }
      if (this.state === 'clear') {
        this.clearDelay -= dt;
        if (Input.confirm() || (this.clearDelay <= 0 && this.currentLevel + 1 < LEVELS.length)) this.advance();
      } else if (Input.confirm()) this.startLevel(this.currentLevel);
      return;
    }

    // ESC → 回主選單（金幣已即時存檔，不會遺失）
    if (Input.consume('menu')) {
      this.enterMenu();
      return;
    }

    // 水管傳送動畫中：不更新遊戲邏輯
    if (this.state === 'transitioning') {
      this.transitionTimer -= dt;
      if (this.transitionPhase === 'fadeout' && this.transitionTimer <= 0) {
        const target = this.transitionTarget;
        if (target.targetLevel !== undefined) {
          this.startLevel(target.targetLevel);
          this.state = 'transitioning';
        } else {
          const p = this.player;
          p.x = (target.col + 1) * CONFIG.TILE - p.w / 2;
          p.y = target.row * CONFIG.TILE - p.h - 0.01;
          p.vx = p.vy = 0;
          p.sliding = false;
          p.onGround = true;
          p.turnTime = p.landTime = p.phaseDelta = p.approach = 0;
          this.updateCamera();
          this.snapshotMotion();
        }
        this.transitionPhase = 'fadein';
        this.transitionTimer = CONFIG.PIPE.TRANSITION_TIME;
      } else if (this.transitionPhase === 'fadein' && this.transitionTimer <= 0) {
        // 淡入完成 →恢復遊戲
        this.transitionPhase = 'none';
        this.transitionTarget = null;
        this.state = 'playing';
      }
      return;
    }

    // 倒數計時
    this.time -= dt;
    if (this.time <= 0) {
      this.time = 0;
      this.loseLife();
      return;
    }
    this.pipeCooldown = Math.max(0, this.pipeCooldown - dt);

    // 共用遊戲時鐘，暫停時雲、風車與窗火保持在當前畫面。
    this.fxTime += dt;
    if (this.isCastleLevel()) this.updateCastleFx(dt);

    SOUND.zone(this.currentLevel, this.player.x > LEVEL.width * CONFIG.TILE / 2);
    // 向上入口和跳躍共用按鍵，站在入口時優先處理傳送。
    if (this.standingPipe()?.dir === 'up') {
      this.checkPipe();
      if (this.state === 'transitioning') return;
    }
    this.player.update(dt, Input);

    // 掉出地圖底部 → 死亡
    if (this.player.y > LEVEL.height * CONFIG.TILE + 60) {
      this.player.invincible = 0;
      this.loseLife();
      return;
    }

    // J 鍵＝技能（火球、冰球、飛行助推）
    if (Input.consumeFire()) {
      if (this.player.power === 'fly') {
        this.player.flyTakeoff();
      } else if (this.projectiles.length < CONFIG.PROJECTILE.MAX_ACTIVE) {
        const p = this.player.tryFire();
        if (p) {
          this.projectiles.push(p);
          SOUND.play('shoot');
        }
      }
    }

    this.updateProjectiles(dt);
    this.updateFlowers(dt);
    this.updateMushrooms(dt);

    // 敵人更新
    for (const e of this.enemies) {
      if (e.alive) e.update(dt);
    }
    this.enemies = this.enemies.filter(e => e.alive || e.squishTimer > 0);

    // 龜殼消滅其他敵人
    for (const e of this.enemies) {
      if (e instanceof Koopa) {
        this.score += e.shellHitCheck(this.enemies);
      }
    }

    this.playerEnemyCollision();
    if (this.state !== 'playing') return;
    this.coinCollision();
    this.flagCollision();
    if (this.state === 'playing') this.checkPipe();
    this.updateCamera();
    this.updateShake(dt);
    this.updateFloatTexts(dt);
    this.updateBumpAnims(dt);
    this.updatePopItems(dt);
    this.updateDebris(dt);
  },

  // 火球／冰球：移動、彈跳、命中敵人
  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      p.update(dt);
      if (p.dead) continue;
      for (const e of this.enemies) {
        if (!e.alive || e.squishTimer > 0 || e.frozen) continue;
        if (this.overlaps(p, e)) {
          SOUND.play('hit'); // 投射物命中音效
          if (p.kind === 'ice') {
            // 冰球：冰凍敵人（不殺死）
            e.freeze();
            p.dead = true;
            this.score += CONFIG.ENEMY.FREEZE_SCORE;
            this.addFloatText('冰凍!' + CONFIG.ENEMY.FREEZE_SCORE, e.x, e.y);
          } else {
            // 火球：壓扁敵人並計分
            e.squishTimer = 0.5;
            e.h = 14;
            p.dead = true;
            this.score += CONFIG.ENEMY.PROJECTILE_KILL_SCORE;
            this.addFloatText('+' + CONFIG.ENEMY.PROJECTILE_KILL_SCORE, e.x, e.y);
          }
          break;
        }
      }
    }
    this.projectiles = this.projectiles.filter(p => !p.dead);
  },

  updateFlowers(dt) {
    for (const f of this.flowers) {
      f.update(dt);
      if (f.taken) continue;
      if (this.overlaps(this.player, f)) {
        f.taken = true;
        if (f.kind === 'penguin' || f.kind === 'fly' || f.kind === 'star') {
          // 特殊道具（企鵝／飛行帽／星星）：企鵝／飛行帽＝變身＋變大；星星＝獨立計時
          this.player.getSpecial(f.kind);
          this.score += CONFIG.FLOWER.SCORE;
          const label = f.kind === 'penguin' ? '企鵝!' : f.kind === 'fly' ? '飛行帽!' : '無敵星星!';
          this.addFloatText(label + '+' + CONFIG.FLOWER.SCORE, f.x, f.y);
        } else {
          this.player.getFlower(f.kind);
          this.score += CONFIG.FLOWER.SCORE;
          this.addFloatText((f.kind === 'fire' ? '火焰花! ' : '冰凍花! ') + '+' + CONFIG.FLOWER.SCORE, f.x, f.y);
        }
        SOUND.play('powerup');
      }
    }
    this.flowers = this.flowers.filter(f => !f.taken);
  },

  // 長大菇（從問號塊冒出）：小人身吃→變大人；已是大身／變身狀態吃→只加分、不會退化
  updateMushrooms(dt) {
    const p = this.player;
    for (const m of this.mushrooms) {
      m.update(dt);
      if (m.taken || m.emerging) continue;
      if (this.overlaps(p, m)) {
        m.taken = true;
        SOUND.play('powerup');
        this.score += CONFIG.ITEM.MUSHROOM_SCORE;
        if (p.form === 'small') {
          p.grow();
          this.addFloatText('變大了! +' + CONFIG.ITEM.MUSHROOM_SCORE, m.x, m.y - 12);
        } else {
          // 已是大身或變身（火焰／冰凍）：只加分、不變身也不退化
          this.addFloatText('只加分 +' + CONFIG.ITEM.MUSHROOM_SCORE, m.x, m.y - 12);
        }
      }
    }
    this.mushrooms = this.mushrooms.filter(m => !m.taken);
  },

  playerEnemyCollision() {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive || e.squishTimer > 0) continue;
      if (!this.overlaps(p, e)) continue;

      const stomping = p.vy > 0 && (p.y + p.h) < e.y + e.h * 0.6;

      // 無敵星星：任何接觸直接撞飛（獨立於形態）
      if (p.starTimer > 0) {
        this.killByPower(e, CONFIG.STAR.KILL_SCORE, '星星撞飛!');
        continue;
      }

      // 企鵝滑行中：接觸直接撞飛
      if (p.sliding) {
        this.killByPower(e, CONFIG.PENGUIN.SLIDE_KILL_SCORE, '滑行撞飛!');
        continue;
      }

      // 飛行帽：上升中身體接觸直接撞飛（滑翔踩、側面接觸仍走一般規則）
      if (p.power === 'fly' && p.vy < 0) {
        this.killByPower(e, CONFIG.FLY.KILL_SCORE, '飛行撞飛!');
        continue;
      }

      // 冰凍敵人：踩上去碎冰
      if (e.frozen && stomping) {
        this.score += e.stomped();
        p.vy = -320;
        this.addFloatText('碎!' + CONFIG.ICE.SHATTER_SCORE, e.x, e.y);
        continue;
      }

      if (e instanceof Koopa && e.state === 'shell' && !stomping && !e.frozen) {
        e.kickShell(p.x < e.x ? 1 : -1);
        this.addFloatText('踢!', e.x, e.y);
        continue;
      }

      if (stomping) {
        this.score += e.stomped();
        p.vy = -320; // 踩敵人後彈起
        SOUND.play('stomp');
        this.addFloatText('+' + CONFIG.ENEMY.STOMP_SCORE, e.x, e.y);
      } else {
        if (e.isHarmful() && this.playerDamaged()) return;
      }
    }
  },

  // 能力撞飛（星星／企鵝滑行／飛行帽上升）：敵人直接消失並計分
  killByPower(e, score, label) {
    e.alive = false;
    e.squishTimer = 0;
    this.score += score;
    this.addFloatText(label + '+' + score, e.x, e.y);
  },

  // 受傷處理（梯度）：變身（火焰／冰凍）→失去變身變回大人；大人→縮成小人；小人→失去生命
  // 受傷／復活時角色閃爍 3 次、無敵 1 秒（由 player.hurt() 設定）
  playerDamaged() {
    const p = this.player;
    if (!p.hurt()) return false; // 已有無敵保護：這次傷害無效
    SOUND.play('hurt');
    this.shake(CONFIG.SHAKE.HURT_TIME, CONFIG.SHAKE.HURT_MAG); // 畫面震動：受傷
    if (p.power !== 'small') {
      // 失去變身（火焰／冰凍能力），變回大形態
      p.power = 'small';
      p.flyBoostUsed = false;
      p.sliding = false;
      p.fireCooldown = 0;
      p.grow(); // 保險：確保至少是大形態
      this.addFloatText('失去變身!', p.x, p.y - 16);
    } else if (p.form === 'big') {
      // 大 → 小
      p.shrink();
      this.addFloatText('縮小了!', p.x, p.y - 16);
    } else {
      // 小形態：失去生命並復活
      this.loseLife();
    }
    return true;
  },

  overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
  },

  coinCollision() {
    const p = this.player;
    for (const c of LEVEL.coins) {
      if (c.taken) continue;
      if (p.x < c.x + c.w && p.x + p.w > c.x &&
          p.y < c.y + c.h && p.y + p.h > c.y) {
        c.taken = true;
        this.score += CONFIG.COIN_SCORE;
        SAVE.addCoins(1); // 金幣即時存檔（跨 session 累積）
        this.addFloatText('+' + CONFIG.COIN_SCORE, c.x, c.y);
        SOUND.play('coin');
      }
    }
  },

  // 頂問號塊：播放頂起動畫；塊內藏有道具時冒出道具，否則冒出金幣
  onQuestionBlock(col, row) {
    const W = CONFIG.TILE;
    const cell = LEVEL.tileAt(col, row);
    // 設為 bumping 狀態（動畫中）
    cell.type = 'bumping';
    
    // 頂起動畫
    this.bumpAnims.push({ col, row, timer: 0 });
    
    // 塊內藏有長大菇：冒出後在地面行走
    if (cell.item === 'mushroom') {
      this.mushrooms.push(new Mushroom(col * W + (W - 24) / 2, row * W - 24));
      SOUND.play('powerup');
      return;
    }
    // 塊內藏有特殊道具（火焰花等）：花朵型，坐在塊上等玩家吃
    if (cell.item) {
      const size = CONFIG.FLOWER.SIZE;
      this.flowers.push(new Flower(col * W + (W - size) / 2, row * W - size, cell.item));
      SOUND.play('powerup');
      return;
    }
    
    // 一般問號塊：冒出金幣（向上飛）
    this.popItems.push({
      type: 'coin',
      x: col * W + W / 2 - 12,
      y: row * W - 12,
      vy: -300, // 向上初速
      timer: 0
    });
    
    SOUND.play('coin');
  },

  onFlowerBlock(col, row, kind) {
    const W = CONFIG.TILE;
    this.flowers.push(new Flower(col * W, row * W - CONFIG.FLOWER.SIZE, kind));
    this.addFloatText(kind === 'fire' ? '火焰花!' : '冰凍花!', col * W, row * W - 40);
  },

  // 頂／撞磚塊：大形態或飛行帽 → 撞碎（＋50 分＋碎片粒子）；小形態 → 只晃動不碎
  onBrickBump(col, row, canBreak) {
    const W = CONFIG.TILE;
    const cell = LEVEL.tileAt(col, row);
    if (cell.type !== 'brick') return;
    if (canBreak) {
      cell.type = 'empty'; // 撞碎：移除地塊
      this.score += CONFIG.BRICK.BREAK_SCORE;
      this.addFloatText('+' + CONFIG.BRICK.BREAK_SCORE, col * W + W / 2, row * W);
      this.spawnDebris(col, row);
      this.shake(CONFIG.SHAKE.BREAK_TIME, CONFIG.SHAKE.BREAK_MAG); // 畫面震動：撞碎磚塊
    } else {
      // 小形態：只晃動（重用頂起動畫，結束後保留brick類型）
      cell.type = 'bumping';
      this.bumpAnims.push({ col, row, timer: 0, revert: 'brick' });
    }
  },

  // 磚塊碎裂：八方向碎片粒子（純視覺，無音效）
  spawnDebris(col, row) {
    const W = CONFIG.TILE;
    const cx = col * W + W / 2;
    const cy = row * W + W / 2;
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + Math.random() * 0.6;
      const spd = 120 + Math.random() * 140;
      this.debris.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 130, // 向上噴
        size: 4 + Math.random() * 5,
        life: 0.6
      });
    }
  },

  updateDebris(dt) {
    for (const d of this.debris) {
      d.life -= dt;
      d.vy += 900 * dt; // 重力
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }
    this.debris = this.debris.filter(d => d.life > 0);
  },

  // 繪製磚塊碎片粒子（隨生命淡出）
  renderDebris(ctx) {
    for (const d of this.debris) {
      const alpha = Math.max(0, d.life / 0.6);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#b5651d';
      ctx.fillRect(d.x - d.size / 2 - this.viewX, d.y - d.size / 2, d.size, d.size);
      ctx.globalAlpha = 1;
    }
  },

  // 旗桿碰撞：頂部加命 + 過關
  flagCollision() {
    if (!LEVEL.flag) return;
    const f = LEVEL.flag;
    const W = CONFIG.TILE;
    const flagRect = { x: f.col * W + 12, y: (f.row - 7) * W, w: 8, h: 8 * W };
    if (this.overlaps(this.player, flagRect)) {
      // 旗桿頂部加命（只給一次）
      if (!this.flagTopBonusGiven) {
        const topY = (f.row - 7) * W;
        const topZone = { x: f.col * W, y: topY, w: W, h: CONFIG.FLAG.TOP_ZONE_TILES * W };
        if (this.overlaps(this.player, topZone)) {
          this.lives += CONFIG.FLAG.TOP_LIVES;
          this.flagTopBonusGiven = true;
          this.addFloatText('+1 生命!', f.col * W, topY - 20);
        }
      }
      this.state = 'clear';
      this.score += Math.floor(this.time) * CONFIG.TIME_BONUS;
      this.clearDelay = 3;
      Input.buffer = {};
      SAVE.record(this.score);
      SAVE.unlockLevel(this.currentLevel + 1); // 過關解鎖下一關
    }
  },

  // 冒險路線的出口可以通往已解鎖的下一關，沙漠出口只供落地。
  pipeDestination(pipe) {
    if (pipe.targetCol !== undefined) return { col: pipe.targetCol, row: pipe.targetRow };
    if (pipe.exit !== undefined) return { col: pipe.exit, row: pipe.row };
    const targetLevel = pipe.next ? this.currentLevel + 1 : pipe.targetLevel;
    if (LEVELS[targetLevel] && targetLevel < SAVE.data.unlocked) return { targetLevel };
    return null;
  },

  pipeDirArrow(dir) {
    return { left: '←', right: '→', up: '↑', down: '↓' }[dir] || '↓';
  },

  standingPipe() {
    const p = this.player;
    if (!p.onGround) return null;
    const col = Math.floor((p.x + p.w / 2) / CONFIG.TILE);
    const row = Math.floor((p.y + p.h + 1) / CONFIG.TILE);
    const pipe = LEVEL.getPipeAt(col, row);
    return pipe?.row === row ? pipe : null;
  },

  checkPipe() {
    const pipe = this.standingPipe();
    const target = pipe && this.pipeDestination(pipe);
    if (!target || this.pipeCooldown > 0) {
      this.pipeHintPipe = null;
      return;
    }
    const dir = pipe.dir || 'down';
    if (this.pipeHintPipe !== pipe) {
      this.pipeHintPipe = pipe;
      const action = target.targetLevel !== undefined ? '下一關' : pipe.exit !== undefined ? '捷徑' : '進入水管';
      this.addFloatText(`按 ${this.pipeDirArrow(dir)} ${action}`, (pipe.col + 1) * CONFIG.TILE, this.player.y - 16);
    }
    if (!Input.consume(dir === 'up' ? 'jump' : dir)) return;
    this.pipeHintPipe = null;
    this.transitionTarget = target;
    this.pipeCooldown = pipe.targetCol !== undefined ? 0.6 : 0;
    this.state = 'transitioning';
    this.transitionPhase = 'fadeout';
    this.transitionTimer = CONFIG.PIPE.TRANSITION_TIME;
  },

  enterMenu() {
    if (this.state !== 'shop') {
      SAVE.record(this.score);
      this.menuCursor = this.currentLevel;
    }
    this.state = 'menu';
    SOUND.zone(0, false);
    Input.buffer = {};
    this.menuMsg = '';
    this.menuMsgTimer = 0;
    SOUND.resumeMusic();
  },

  // --- 主選單：關卡選擇（1~5）＋商店（獨立頁面） ---
  getMenuItems() {
    const items = [];
    for (let i = 0; i < 5; i++) {
      items.push({
        type: 'level',
        index: i,
        label: `第 ${i + 1} 關 ${LEVELS[i] ? LEVELS[i].name : ''}`,
        locked: !LEVELS[i] || (i + 1) > SAVE.data.unlocked
      });
    }
    items.push({ type: 'shop' }); // 商店：進入獨立商店頁面
    return items;
  },

  updateMenu(dt) {
    if (Input.consume('down')) {
      SAVE.switchCampaign();
      // 切換到另一條路線時，游標停在可玩的關卡。
      if (this.menuCursor < LEVELS.length) {
        this.menuCursor = Math.min(this.menuCursor, SAVE.data.unlocked - 1);
      }
      this.menuMsgTimer = 0;
      Input.buffer = {};
      return;
    }
    if (this.menuMsgTimer > 0) this.menuMsgTimer -= dt;
    const items = this.getMenuItems();
    if (this.menuCursor >= items.length) this.menuCursor = 0;

    const move = Number(Input.consume('right')) - Number(Input.consume('left'));
    this.menuCursor = (this.menuCursor + items.length + move) % items.length;

    // 確認（W／↑ 或 空白鍵）
    if (Input.confirm()) {
      const item = items[this.menuCursor];
      if (item.type === 'level') {
        if (item.locked) {
          this.setMenuMsg(`先通過第 ${item.index} 關即可解鎖`);
        } else {
          this.startLevel(item.index);
        }
      } else {
        this.enterShop();
      }
    }
  },

  setMenuMsg(text) {
    this.menuMsg = text;
    this.menuMsgTimer = 2;
  },

  // --- 商店（獨立頁面）：9 個道具格 ---
  // 進入商店頁面
  enterShop() {
    this.state = 'shop';
    this.shopCursor = 0;
    this.shopConfirm = null;
    this.menuMsg = '';
    this.menuMsgTimer = 0;
  },

  getShopItems() {
    const skill = SAVE.data.spaceSkill ? 'J 或空白鍵' : 'J';
    return [
      { kind: 'mushroom', name: '長大菇', desc: '進關直接是大人身',
        detail: `進關與復活時變大，能從下方頂碎紅磚。受傷後縮小，保留一條命。`, price: CONFIG.SHOP.MUSHROOM_PRICE },
      { kind: 'fire', name: '火焰花', desc: '可發射火球',
        detail: `按 ${skill} 發射彈跳火球。每擊倒一名敵人加 200 分，場上最多兩顆火球。`, price: CONFIG.SHOP.FIRE_PRICE },
      { kind: 'ice', name: '冰凍花', desc: '可發射冰球',
        detail: `按 ${skill} 發射冰球，凍住敵人約 5 秒。趁機跳到敵人頭上，踩碎冰塊再得 150 分。`, price: CONFIG.SHOP.ICE_PRICE },
      { kind: 'life', name: '生命徽章', desc: '開局多 1 條命',
        detail: `每次開新局多一條命，從 4 命開始。連續過關時保留剩餘生命，不重複加命。`, price: CONFIG.SHOP.LIFE_PRICE },
      { kind: 'charm', name: '星光護符', desc: '出生保護 10 秒',
        detail: `進關與復活時，前 10 秒免受敵人碰撞傷害。掉坑或時間用盡仍會扣命。`, price: CONFIG.SHOP.CHARM_PRICE },
      { kind: 'clock', name: '時光沙漏', desc: '每關多 30 秒',
        detail: `每次進關或復活有 330 秒，比平時多 30 秒。過關時每剩一整秒加 10 分。`, price: CONFIG.SHOP.CLOCK_PRICE },
      { kind: 'penguin', name: '企鵝', desc: '冰球、雪地滑行',
        detail: `冰原或雪地按住 A／D 再按 S 滑行，可轉彎、撞敵、碎磚，按 ${skill} 發射冰球。跳躍、撞牆或離開雪地會停止。`, price: CONFIG.SHOP.PENGUIN_PRICE },
      { kind: 'fly', name: '飛行帽', desc: '助推起飛、滑翔',
        detail: `按 ${skill} 起飛再滑翔，落地後可再次助推。上升能撞飛敵人，滑翔時從上方踩敵，避開側面碰撞。`, price: CONFIG.SHOP.FLY_PRICE },
      { kind: 'star', name: '無敵星星', desc: '撞飛敵人 5 秒',
        detail: `進關與復活後有 5 秒無敵時間，每撞飛一名敵人加 200 分。畫面上方會顯示倒數。`, price: CONFIG.SHOP.STAR_PRICE }
    ];
  },

  // 商店頁面操作：左右選格、確認購買／裝備、ESC 回主選單
  updateShop(dt) {
    if (this.menuMsgTimer > 0) this.menuMsgTimer -= dt;
    const items = this.getShopItems();
    if (this.shopCursor >= items.length) this.shopCursor = 0;

    // 購買確認視窗開著：←→ 選「確定購買／取消」、W／空白鍵 選定、ESC 取消
    if (this.shopConfirm) {
      if (Input.consume('left')) this.shopConfirm.choice = 0;
      if (Input.consume('right')) this.shopConfirm.choice = 1;
      if (Input.consume('menu')) {
        this.shopConfirm = null;
        this.setMenuMsg('已取消購買');
        return;
      }
      if (Input.confirm()) {
        const item = this.shopConfirm.item;
        const ok = this.shopConfirm.choice === 0;
        this.shopConfirm = null;
        if (ok) this.doBuy(item);
        else this.setMenuMsg('已取消購買');
      }
      return;
    }

    const move = Number(Input.consume('right')) - Number(Input.consume('left')) +
      3 * Number(Input.consume('down'));
    this.shopCursor = (this.shopCursor + items.length + move) % items.length;

    // ESC → 回主選單
    if (Input.consume('menu')) {
      this.enterMenu();
      return;
    }

    // 確認（W／↑ 或 空白鍵）
    if (Input.confirm()) {
      this.buyShopItem(items[this.shopCursor]);
    }
  },

  buyShopItem(item) {
    if (SAVE.data.owned[item.kind]) {
      SAVE.toggleEquip(item.kind);
      this.setMenuMsg(SAVE.data.equipped === item.kind ? `已裝備${item.name}！` : `已卸下${item.name}`);
      SOUND.play('powerup');
      return;
    }
    // 防呆：已有裝備時，購買任何新道具都先再次確認
    // （避免按錯把已裝備的技能替換掉；金幣不足則直接提示，不繞路）
    const eq = SAVE.data.equipped;
    if (eq !== 'small' && SAVE.data.coins >= item.price) {
      this.shopConfirm = { item: item, choice: 1 }; // 預設停在「取消」，防誤買
      return;
    }
    this.doBuy(item);
  },

  // 實際完成購買並裝備
  doBuy(item) {
    if (SAVE.buy(item.kind, item.price)) {
      this.setMenuMsg(`購買${item.name}成功並裝備！`);
      SOUND.play('powerup');
    } else {
      this.setMenuMsg('金幣不足，先去吃金幣吧！');
    }
  },

  // 套用在商店裝備的能力：長大菇＝大人身；火焰花／冰凍花／企鵝／飛行帽＝變身＋技能；
  // 星星＝獨立計時（進關即啟動 5 秒無敵，不影響形態）
  applyEquipped(p) {
    const eq = SAVE.data.equipped;
    if (eq === 'mushroom') {
      p.grow();
    } else if (eq === 'fire' || eq === 'ice') {
      p.getFlower(eq);
    } else if (eq === 'charm') {
      p.invincible = 10;
    } else if (eq === 'penguin' || eq === 'fly' || eq === 'star') {
      p.getSpecial(eq);
    }
  },

  startLevel(index, carry = false) {
    if (!LEVELS[index] || index >= SAVE.data.unlocked) return;
    this.currentLevel = index;
    SOUND.zone(index, false);
    if (!carry) {
      this.score = 0;
      this.lives = CONFIG.START_LIVES + Number(SAVE.data.equipped === 'life');
    }
    Input.buffer = {};
    LEVEL.load(index);
    this.resetLevel();
    this.state = 'playing';
  },

  loseLife() {
    this.lives--;
    this.shake(CONFIG.SHAKE.DEATH_TIME, CONFIG.SHAKE.DEATH_MAG); // 畫面震動：失去生命
    if (this.lives <= 0) {
      this.state = 'gameover';
      SAVE.record(this.score);
      Input.buffer = {};
      SOUND.play('gameover');
      return;
    }
    this.time = CONFIG.LEVEL_TIME + this.bonusTime;
    const spawn = LEVEL.spawns.player;
    this.player = new Player(spawn.x, spawn.y);
    this.applyEquipped(this.player);
    this.player.invincible = Math.max(this.player.invincible, CONFIG.PLAYER.INVINCIBLE_TIME);
    this.projectiles = [];
    this.updateCamera();
  },

  updateCamera() {
    const target = this.player.x + this.player.w / 2 - VIEW_W / 2;
    this.camX = Math.max(0, Math.min(target, LEVEL.width * CONFIG.TILE - VIEW_W));
  },

  // 畫面震動：觸發（幅度越大越明顯；多次觸發取最強者）
  shake(time, mag) {
    if (mag > this.shakeMag) { this.shakeMag = mag; this.shakeTimer = time; this.shakeDur = time; }
  },

  // 震動計時：時間線性衰減幅度（開頭強、結尾弱），歸零後停止
  updateShake(dt) {
    if (this.shakeTimer <= 0) return;
    this.shakeTimer -= dt;
    if (this.shakeTimer <= 0) {
      this.shakeTimer = 0;
      this.shakeMag = 0;
    }
  },

  addFloatText(text, x, y) {
    this.floatTexts.push({ text, x, y, life: 0.8 });
  },

  updateFloatTexts(dt) {
    for (const t of this.floatTexts) {
      t.life -= dt;
      t.y -= 40 * dt;
    }
    this.floatTexts = this.floatTexts.filter(t => t.life > 0);
  },

  // 頂起動畫：0.15 秒上升，0.15 秒下降；結束後依 anim.revert 恢復類型
  // （問號塊→used；磚塊晃動→保留 brick）
  updateBumpAnims(dt) {
    for (const anim of this.bumpAnims) {
      anim.timer += dt;
      if (anim.timer >= 0.3) {
        // 動畫結束，恢復為基礎類型
        const cell = LEVEL.tileAt(anim.col, anim.row);
        if (cell.type === 'bumping') cell.type = anim.revert || 'used';
      }
    }
    this.bumpAnims = this.bumpAnims.filter(a => a.timer < 0.3);
  },

  // 冒出的道具：向上飛再落下，0.5 秒後消失
  updatePopItems(dt) {
    for (const item of this.popItems) {
      item.timer += dt;
      item.vy += 800 * dt; // 重力
      item.y += item.vy * dt;
      if (item.timer >= 0.5) {
        // 消失時給分
        if (item.type === 'coin') {
          this.score += CONFIG.QUESTION_SCORE;
          SAVE.addCoins(1); // 問號塊的金幣也存檔
          this.addFloatText('+' + CONFIG.QUESTION_SCORE, item.x, item.y);
        }
      }
    }
    this.popItems = this.popItems.filter(i => i.timer < 0.5);
  },

  render(alpha = 1) {
    const ctx = this.ctx;
    this.viewX = this.camX;
    if (alpha < 1 && Math.abs(this.lastCamera - this.camX) < 24) {
      this.viewX += (this.lastCamera - this.camX) * (1 - alpha);
    }

    // 主選單：關卡選擇＋商店入口
    if (this.state === 'menu') {
      this.renderMenu(ctx);
      return;
    }

    // 商店：獨立頁面
    if (this.state === 'shop') {
      this.renderShop(ctx);
      return;
    }

    // 畫面震動：世界層整體平移（HUD 在 restore 後繪製，不受影響）
    if (this.shakeTimer > 0) {
      ctx.save();
      const mag = this.shakeMag * this.shakeTimer / this.shakeDur;
      ctx.translate(Math.round(Math.sin(this.shakeTimer * 137) * mag), Math.round(Math.cos(this.shakeTimer * 173) * mag));
    }

    // 背景裝飾（山、雲、灌木）
    this.renderBackground(ctx);

    this.renderTiles(ctx);
    this.renderPipeHints(ctx);
    // 城堡關：弔掛火把（畫在地磚之上、角色之下）
    if (this.isCastleLevel()) this.renderCastleTorches(ctx);
    if (this.isCastleLevel()) this.renderCastleVignette(ctx);
    this.renderCoins(ctx);
    this.renderPopItems(ctx);
    this.renderFlag(ctx);
    for (const list of [this.flowers, this.mushrooms, this.projectiles, this.enemies]) {
      for (const actor of list) this.drawActor(ctx, actor, alpha);
    }
    this.drawActor(ctx, this.player, alpha);
    this.renderDebris(ctx);
    this.renderFloatTexts(ctx);
    // 暗角在角色和金幣後方，保留前景飄動的餘燼。
    if (this.isCastleLevel()) this.renderCastleParticles(ctx);
    if (this.shakeTimer > 0) ctx.restore();
    this.renderHUD(ctx);

    // 水管傳送淡入淡出
    if (this.state === 'transitioning') {
      const alpha = this.transitionPhase === 'fadeout'
        ? 1 - (this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME)
        : this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    if (this.state === 'gameover') this.renderOverlay(ctx, '遊戲結束', `得分 ${this.score}　空白鍵重試　／　Esc 返回選單`);
    if (this.state === 'paused') this.renderOverlay(ctx, '已暫停', this.menuMsgTimer > 0 ? this.menuMsg : 'P 繼續遊戲　／　Esc 返回選單');
    if (this.state === 'clear') {
      const last = this.currentLevel === LEVELS.length - 1;
      const next = last ? '空白鍵返回選單' : `${Math.ceil(this.clearDelay)} 秒後進入下一關　空白鍵立即繼續`;
      this.renderOverlay(ctx, last ? '五關全數完成！' : '過關！', `得分 ${this.score}　生命 ×${this.lives}　${next}`);
    }
  },

  // 主選單畫面：標題＋金幣＋關卡 1~5＋商店入口
  renderMenu(ctx) {
    const selected = this.menuCursor;
    const preview = Math.min(selected, 4);
    Scenery.draw(ctx, preview, 0);
    // 放大預覽裝備，與關內角色共用同一張快取圖。
    const power = SAVE.data.equipped;
    const costume = ['ice', 'fire', 'penguin', 'fly'].includes(power) ? power : 'small';
    const hero = PixelArt.sprite('marioStand', costume);
    if (hero) {
      Terrain.pedestal(ctx,preview);
      PixelArt.shadow(ctx, 68, 326, 88);
      ctx.drawImage(hero, 60, 150, 104, 176);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#142342';
    ctx.fillRect(226, 29, 508, 451);
    ctx.fillStyle = '#ffd267';
    ctx.fillRect(226, 29, 508, 5);
    ctx.font = 'bold 15px sans-serif';
    const route = SAVE.data.campaign ? 'B　挑戰路線' : 'A　冒險路線';
    ctx.fillText(`${route} ${SAVE.data.finished ? '★ 已全通' : ''}　　 S / ↓ 切換路線`, 480, 67);
    ctx.font = 'bold 35px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('五境大冒險', 480, 112);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#bfd4f0';
    ctx.fillText(`金幣  ${SAVE.data.coins}　　 最高分  ${SAVE.data.best}`, 480, 144);
    const equipped = this.getShopItems().find(i => i.kind === SAVE.data.equipped);
    this.getMenuItems().forEach((item, i) => {
      const y = 188 + i * 42;
      const shop = item.type === 'shop';
      ctx.fillStyle = selected === i ? '#ffd267' : '#223759';
      ctx.fillRect(264, y - 24, 432, 37);
      ctx.fillStyle = selected === i ? '#152646' : item.locked ? '#adbfda' : '#ffffff';
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(shop ? '商店' : item.label, 285, y);
      ctx.textAlign = 'right';
      const status = shop ? (equipped?.name || '尚未裝備') :
        item.locked ? '未解鎖' : (i + 1 < SAVE.data.unlocked || SAVE.data.finished) ? '已通關' : '挑戰';
      ctx.fillText(status, 676, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd267';
    ctx.font = '16px sans-serif';
    ctx.fillText(!SAVE.persistent ? '無法寫入存檔，進度只保留到關閉頁面' :
      this.menuMsgTimer > 0 ? this.menuMsg : '←  →　選擇　　　 空白鍵 / Enter　確認', 480, 453);
    ctx.textAlign = 'left';
  },

  renderShop(ctx) {
    const w = VIEW_W, h = VIEW_H;
    Scenery.draw(ctx, 4, 0);
    ctx.fillStyle = 'rgba(12, 22, 50, 0.78)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 29px sans-serif';
    ctx.fillText('道具商店', 480, 44);
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#ffd267';
    ctx.fillText(`金幣  ${SAVE.data.coins}`, 480, 74);

    const items = this.getShopItems();
    const slotW = 270, slotH = 76, gap = 10;
    const startX = (w - 3 * slotW - 2 * gap) / 2;
    ctx.textAlign = 'left';
    items.forEach((item, i) => {
      const x = startX + i % 3 * (slotW + gap);
      const y = 86 + Math.floor(i / 3) * (slotH + gap);
      const selected = i === this.shopCursor;
      ctx.fillStyle = selected ? '#2c4569' : '#15243e';
      ctx.fillRect(x, y, slotW, slotH);
      ctx.lineWidth = selected ? 3 : 1;
      ctx.strokeStyle = selected ? '#ffd267' : '#526585';
      ctx.strokeRect(x, y, slotW, slotH);
      this.drawShopIcon(ctx, item.kind, x + 37, y + 38);
      ctx.font = 'bold 18px sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(item.name, x + 73, y + 30);
      ctx.font = '15px sans-serif';
      ctx.fillStyle = '#c4d6ed';
      ctx.fillText(item.desc, x + 73, y + 55);
      const equipped = SAVE.data.equipped === item.kind;
      const status = equipped ? '裝備中' : SAVE.data.owned[item.kind] ? '已擁有' : `${item.price} 金幣`;
      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = equipped ? '#89ffbf' : '#ffd267';
      ctx.textAlign = 'right';
      ctx.fillText(status, x + slotW - 14, y + 30);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    // 道具說明與操作回饋分列，購買訊息不蓋住道具效果。
    const item = items[this.shopCursor];
    ctx.fillStyle = '#0f1d32';
    ctx.fillRect(startX, 346, w - 2 * startX, 87);
    ctx.fillStyle = '#ffd267';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(item.name, w / 2, 370);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#edf4ff';
    let line = '';
    let lineY = 395;
    for (const ch of item.detail) {
      if (ctx.measureText(line + ch).width > w - 2 * startX - 48) {
        ctx.fillText(line, w / 2, lineY);
        line = '';
        lineY += 22;
      }
      line += ch;
    }
    ctx.fillText(line, w / 2, lineY);
    ctx.fillStyle = this.menuMsgTimer > 0 ? '#ffe14d' : '#c4d6ed';
    ctx.fillText(this.menuMsgTimer > 0 ? this.menuMsg : '兩條路線共用裝備，重選可卸下。', 480, 462);

    // 操作說明
    ctx.fillStyle = '#fff';
    ctx.font = '16px sans-serif';
    ctx.fillText('← → 選擇　↓ 換列　空白鍵 購買／裝備　Esc 回主選單', w / 2, h - 20);

    // 購買確認視窗（防呆：已有裝備時買新道具要先確認）——最後畫，壓暗整個畫面
    if (this.shopConfirm) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(0, 0, w, h);
      const bw = 640, bh = 184;
      const bx = (w - bw) / 2, by = (h - bh) / 2;
      ctx.fillStyle = 'rgba(16, 16, 40, 0.95)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, bw, bh);

      const eqName = items.find(i => i.kind === SAVE.data.equipped).name;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`你已裝備${eqName}，購買「${this.shopConfirm.item.name}」會替換它！`, w / 2, by + 50);
      ctx.fillText('確定要購買嗎？', w / 2, by + 80);

      // 兩個選項：確定購買／取消
      const opts = ['確定購買', '取消'];
      for (let i = 0; i < 2; i++) {
        const ox = w / 2 + (i === 0 ? -120 : 120);
        const sel = this.shopConfirm.choice === i;
        ctx.fillStyle = sel ? '#ffe14d' : 'rgba(255, 255, 255, 0.55)';
        ctx.font = sel ? 'bold 24px sans-serif' : '22px sans-serif';
        ctx.fillText((sel ? '▶ ' : '') + opts[i], ox, by + 128);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.font = '14px sans-serif';
      ctx.fillText('← → 選擇  W／空白鍵 確認  ESC 取消', w / 2, by + 160);
    }

    ctx.textAlign = 'left';
  },

  // 商店道具圖示（像素風簡筆：長大菇＝紅帽白點；花朵＝花瓣＋莖）
  drawShopIcon(ctx, kind, cx, cy) {
    if (kind === 'charm') {
      ctx.fillStyle = '#5ccbcf';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 22);
      ctx.lineTo(cx + 19, cy - 15);
      ctx.lineTo(cx + 15, cy + 8);
      ctx.lineTo(cx, cy + 22);
      ctx.lineTo(cx - 15, cy + 8);
      ctx.lineTo(cx - 19, cy - 15);
      ctx.closePath();
      ctx.fill();
      const star = ASSETS.get('star');
      if (star) ctx.drawImage(star, cx - 12, cy - 13, 24, 24);
    } else if (kind === 'life') {
      const icon = ASSETS.get('heartFull');
      if (icon) ctx.drawImage(icon, cx - 21, cy - 21, 42, 42);
    } else if (kind === 'clock') {
      ctx.strokeStyle = '#ffd267';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy - 18);
      ctx.lineTo(cx + 15, cy - 18);
      ctx.lineTo(cx - 15, cy + 18);
      ctx.lineTo(cx + 15, cy + 18);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#fff4c0';
      ctx.fillRect(cx - 7, cy + 10, 14, 5);
    } else if (kind === 'mushroom') {
      // 菇柄
      ctx.fillStyle = '#f8e0c8';
      ctx.fillRect(cx - 9, cy - 2, 18, 18);
      // 菇傘（上半圓）
      ctx.fillStyle = '#e03030';
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 20, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // 白點
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(cx - 9, cy - 8, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 8, cy - 10, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy - 16, 3.5, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'fire' || kind === 'ice') {
      const petal = kind === 'fire' ? '#ff5a3c' : '#5ad0ff';
      const core = kind === 'fire' ? '#ffd23c' : '#e8f8ff';
      // 莖
      ctx.strokeStyle = '#2e8b57';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 20);
      ctx.lineTo(cx, cy + 2);
      ctx.stroke();
      // 花瓣（4 瓣環繞）
      ctx.fillStyle = petal;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 11, cy - 4 + Math.sin(a) * 11, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      // 花心
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'penguin') {
      // 企鵝：深藍身體＋白肚皮＋橘嘴
      ctx.fillStyle = '#1e3a5f';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 14, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0f4f8';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 5, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9f1a';
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy - 6);
      ctx.lineTo(cx + 4, cy - 6);
      ctx.lineTo(cx, cy + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(cx - 6, cy - 10, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 6, cy - 10, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'fly') {
      // 飛行帽：棕色帽＋帽檐＋風鏡
      ctx.fillStyle = '#8b5a2b';
      ctx.beginPath();
      ctx.ellipse(cx, cy - 4, 16, 12, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(cx - 20, cy - 4, 40, 6); // 帽檐
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(cx - 16, cy - 14, 32, 4); // 帽頂高光
      ctx.fillStyle = '#cfe8ff';
      ctx.fillRect(cx - 11, cy + 6, 22, 6); // 風鏡
      ctx.strokeStyle = '#8b5a2b';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 11, cy + 6, 22, 6);
    } else if (kind === 'star') {
      // 無敵星星：金色五角星
      ctx.fillStyle = '#ffd700';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 18 : 7.5;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 眼睛
      ctx.fillStyle = '#000';
      ctx.fillRect(cx - 5, cy - 3, 3, 5);
      ctx.fillRect(cx + 2, cy - 3, 3, 5);
    }
  },

  renderBackground(ctx) {
    Scenery.draw(ctx, this.currentLevel, this.viewX, this.pixelScale, this.fxTime);
  },

  // ── 城堡關（L5）氛圍效果 ────────────────────────────────────────────
  isCastleLevel() {
    return (LEVELS[LEVEL.currentIndex] || {}).theme === 5;
  },

  // 環境粒子更新：餘燼（向上飄）＋灰燼（緩慢落下）
  updateCastleFx(dt) {
    // 生成：約每 0.09 秒一個，上限 70
    this.castleParticleTimer -= dt;
    while (this.castleParticleTimer <= 0) {
      this.castleParticleTimer += 0.09;
      if (this.castleParticles.length >= 70) continue;
      const isEmber = Math.random() < 0.55;
      const levelH = LEVEL.height * CONFIG.TILE;
      this.castleParticles.push({
        kind: isEmber ? 'ember' : 'ash',
        x: this.camX + Math.random() * VIEW_W,
        y: isEmber ? levelH - 20 - Math.random() * 90 : Math.random() * levelH * 0.75,
        vx: (Math.random() - 0.5) * 14,
        vy: isEmber ? -(22 + Math.random() * 34) : 12 + Math.random() * 16,
        size: isEmber ? 1.6 + Math.random() * 1.8 : 1.2 + Math.random() * 1.4,
        life: 0,
        maxLife: isEmber ? 2.2 + Math.random() * 2.2 : 4 + Math.random() * 3,
        seed: Math.random() * Math.PI * 2,
      });
    }
    for (const p of this.castleParticles) {
      p.life += dt;
      p.x += (p.vx + Math.sin(this.fxTime * 1.8 + p.seed) * (p.kind === 'ember' ? 9 : 5)) * dt;
      p.y += p.vy * dt;
    }
    this.castleParticles = this.castleParticles.filter(p => p.life < p.maxLife);
  },

  // 火把位置：從天花板（最上方實心地磚）每 9 格弔掛一支（延遲計算＋快取）
  ensureCastleTorches() {
    if (this.castleTorches.length) return;
    const W = CONFIG.TILE;
    for (let col = 5; col < LEVEL.width - 3; col += 9) {
      let ceilRow = -1;
      for (let row = 0; row < 6; row++) {
        const t = LEVEL.tileAt(col, row).type;
        if (t === 'solid' || t === 'brick' || t === 'snow') { ceilRow = row; break; }
      }
      if (ceilRow >= 0) {
        this.castleTorches.push({
          x: col * W + W / 2,
          y: (ceilRow + 1) * W,
          phase: (col * 0.7) % (Math.PI * 2),
        });
      }
    }
  },

  // 弔掛火把：鐵鏈＋搖曳火焰＋光暈（程序繪製，雙頻不規則搖曳）
  renderCastleTorches(ctx) {
    this.ensureCastleTorches();
    const t = this.fxTime;
    for (const torch of this.castleTorches) {
      const x = torch.x - this.viewX;
      if (x < -60 || x > VIEW_W + 60) continue;
      const yTop = torch.y;
      // 鐵鏈
      ctx.strokeStyle = '#3a3a48';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, yTop);
      ctx.lineTo(x, yTop + 12);
      ctx.stroke();
      // 搖曳
      const sway = Math.sin(t * 2.1 + torch.phase) * 2;
      const fx = x + sway, fy = yTop + 14;
      // 閃爍強度
      const flick = 0.72 + 0.18 * Math.sin(t * 10.7 + torch.phase * 3) + 0.10 * Math.sin(t * 23.3 + torch.phase);
      // 光暈
      const g = ctx.createRadialGradient(fx, fy + 4, 2, fx, fy + 4, 52 * flick);
      g.addColorStop(0, `rgba(255, 150, 40, ${0.32 * flick})`);
      g.addColorStop(1, 'rgba(255, 110, 20, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 56, fy - 52, 112, 112);
      // 火把柄
      ctx.fillStyle = '#4a3222';
      ctx.fillRect(x - 2, yTop + 10, 5, 14);
      // 火焰外層（橘）
      ctx.fillStyle = `rgba(255, 110, 20, ${0.85 * flick})`;
      ctx.beginPath();
      ctx.ellipse(fx, fy + 2, 6 * flick + 2, 11 * flick + 3, 0, 0, Math.PI * 2);
      ctx.fill();
      // 火焰內層（黃）
      ctx.fillStyle = `rgba(255, 216, 90, ${0.9 * flick})`;
      ctx.beginPath();
      ctx.ellipse(fx, fy + 4, 3 * flick + 1, 6 * flick + 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // 暗角漸暈＋血紅邊緣脈動：心跳式「呼吸」，製造王關壓迫感
  renderCastleVignette(ctx) {
    const w = VIEW_W, h = VIEW_H;
    const pulse = 0.5 + 0.5 * Math.sin(this.fxTime * 1.5);
    // 黑色暗角
    let g = ctx.createRadialGradient(w / 2, h / 2, h * 0.32, w / 2, h / 2, h * 0.92);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, `rgba(4, 2, 10, ${0.60 + pulse * 0.12})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 血紅邊緣脈動
    g = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
    g.addColorStop(0, 'rgba(130, 10, 20, 0)');
    g.addColorStop(1, `rgba(150, 12, 24, ${0.10 + pulse * 0.13})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  },

  // 環境粒子繪製：餘燼亮橘隨上升淡出、灰燼灰白緩落
  renderCastleParticles(ctx) {
    for (const p of this.castleParticles) {
      const x = p.x - this.viewX;
      if (x < -8 || x > VIEW_W + 8) continue;
      const a = Math.max(0, 1 - p.life / p.maxLife);
      if (p.kind === 'ember') {
        ctx.fillStyle = `rgba(255, ${110 + Math.floor(100 * a)}, 30, ${0.85 * a})`;
        ctx.fillRect(x, p.y, p.size, p.size);
      } else {
        ctx.fillStyle = `rgba(170, 160, 175, ${0.38 * a})`;
        ctx.fillRect(x, p.y, p.size, p.size);
      }
    }
  },

  // 每 16 欄合成一張靜態地形圖。可互動方塊始終從目前關卡讀取。
  renderTiles(ctx) {
    const W = CONFIG.TILE;
    const width = 16 * W;
    const first = Math.max(0, Math.floor((this.viewX - 2*W - 3) / width));
    const end = Math.ceil((this.viewX + VIEW_W+3) / width);
    if (!this.terrain || this.terrain.grid !== LEVEL.grid) {
      this.terrain = {grid: LEVEL.grid, chunks: new Map()};
    }
    const chunks = this.terrain.chunks;
    const offset = Math.round(this.viewX*this.pixelScale) / this.pixelScale;
    for (let i = first; i < end; i++) {
      if (!chunks.has(i)) chunks.set(i, this.buildChunk(i * 16, width));
      const {canvas} = chunks.get(i);
      ctx.drawImage(canvas, i*width - offset, 0);
    }
    // 先畫完地形再畫突出格線的管口，避免被相鄰區塊蓋掉。
    for (let i = first; i < end; i++) {
      for (const {col, row} of chunks.get(i).objects) {
        const x = col * W - this.viewX;
        if (x >= -2*W-3 && x < VIEW_W+3) this.renderBlock(ctx, col, row, x, row*W, W);
      }
    }
    for (const i of chunks.keys()) {
      if (i < first-1 || i > end) chunks.delete(i);
    }
  },

  buildChunk(start, width) {
    const W = CONFIG.TILE;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = VIEW_H;
    const ctx = canvas.getContext('2d');
    const objects = [];
    const joined=(col,row)=>{
      const type=LEVEL.tileAt(col,row).type;
      return type==='solid' || type==='snow';
    };
    for (let col=start; col<Math.min(start+16, LEVEL.width); col++) {
      let cover = 0; // 上方連續地塊數：0＝頂面，越大越深，用於地層往下變暗
      for (let row=0; row<LEVEL.height; row++) {
        const t = LEVEL.tileAt(col, row);
        if (t.type === 'empty') { cover = 0; continue; }
        if (t.type !== 'solid' && t.type !== 'snow') {
          objects.push({col, row});
          continue;
        }
        const x = (col-start)*W, y = row*W;
        const edges = {
          top: !joined(col,row-1),
          bottom: row<LEVEL.height-1 && !joined(col,row+1),
          left: !joined(col-1,row),
          right: !joined(col+1,row)
        };
        Terrain.draw(ctx,this.currentLevel,x,y,col,row,edges,t.type==='snow',cover);
        cover += 1;
      }
    }
    return {canvas, objects};
  },

  renderBlock(ctx, col, row, x, y, W) {
    const t = LEVEL.tileAt(col, row);
    // 頂起動畫：向上偏移
    let wobbleBrick = false;
    if (t.type === 'bumping') {
      const anim = this.bumpAnims.find(a => a.col === col && a.row === row);
      if (anim) {
        // 0~0.15 秒上升，0.15~0.3 秒下降
        const progress = anim.timer / 0.3;
        const offset = progress < 0.5
          ? -12 * (progress / 0.5)
          : -12 * (1 - (progress - 0.5) / 0.5);
        y += offset;
        wobbleBrick = anim.revert === 'brick'; // 磚塊晃動動畫：仍畫磚塊
      }
    }

    if (t.type === 'brick' || wobbleBrick) {
      ctx.drawImage(Terrain.block('brick'),x,y,W,W);
    } else if (t.type==='question' || t.type==='bumping' || t.type==='fireBlock' || t.type==='iceBlock') {
      ctx.drawImage(Terrain.block('question'),x,y,W,W);
    } else if (t.type==='used') {
      ctx.drawImage(Terrain.block('used'),x,y,W,W);
    } else if (t.type === 'pipe') {
      // 水管：綠色圓柱
      this.renderPipeTile(ctx, x, y, col, row, W);
    }
  },

  // 水管方向指示牌：在水管旁邊立一個小木牌，上面畫箭頭，告訴玩家要按哪個方向鍵
  renderPipeHints(ctx) {
    const W = CONFIG.TILE;
    for (const pipe of LEVEL.pipes) {
      // 只畫有目標（可傳送）的水管；出口水管不畫
      if (!this.pipeDestination(pipe)) continue;
      const dir = pipe.dir || 'down';
      const px = pipe.col * W - this.viewX;
      const py = pipe.row * W;
      // 超出畫面不畫
      if (px < -W * 3 || px > VIEW_W + W) continue;

      // 指示牌位置：水管左側，柱子插在水管底部（地面）
      const groundY = py + 2 * W;               // 水管底部＝地面
      const boardW = 30, boardH = 26;
      const boardX = px - W * 0.9 - boardW / 2; // 牌子中心在水管左側
      const boardY = py + 0.2 * W;              // 牌子靠近水管頂部

      ctx.save();
      // 柱子
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(boardX + boardW / 2 - 2, boardY + boardH, 4, groundY - (boardY + boardH));
      // 牌面（圓角木牌）
      ctx.fillStyle = '#a0703c';
      ctx.strokeStyle = '#5c3a1e';
      ctx.lineWidth = 3;
      this.roundRectPath(ctx, boardX, boardY, boardW, boardH, 5);
      ctx.fill();
      ctx.stroke();
      // 牌面箭頭
      this.drawSignArrow(ctx, boardX + boardW / 2, boardY + boardH / 2, dir, 9);
      ctx.restore();
    }
  },

  // 圓角矩形路徑
  roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  // 在牌面上畫箭頭（依方向鍵方向旋轉）
  drawSignArrow(ctx, cx, cy, dir, size) {
    ctx.save();
    ctx.translate(cx, cy);
    const rot = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir] ?? Math.PI / 2;
    ctx.rotate(rot);
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    // 箭頭預設指向右，再旋轉到目標方向
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.lineTo(size * 0.4, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(size * 0.15, -size * 0.55);
    ctx.lineTo(size * 0.15, size * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },

  renderPipeTile(ctx, x, y, col, row, W) {
    const pipe = LEVEL.getPipeAt(col, row);
    if (!pipe || pipe.col !== col || pipe.row !== row) return;
    const tube = (left, top, width, height) => {
      const shine = ctx.createLinearGradient(left, 0, left+width, 0);
      for (const [p,c] of [[0,'#10543f'],[0.16,'#26ad65'],[0.3,'#85ea81'],[0.45,'#38c768'],
                           [0.72,'#14985d'],[0.93,'#0e624d'],[1,'#20916a']]) shine.addColorStop(p,c);
      ctx.fillStyle = '#123c3e';
      ctx.fillRect(left,top,width,height);
      ctx.fillStyle = shine;
      ctx.fillRect(left+2,top+2,width-4,height-2);
      ctx.fillStyle = '#dcffc993';
      ctx.fillRect(left+width*0.2,top+2,3,height-2);
      ctx.fillRect(left+2,top+2,width-4,2);
    };
    tube(x, y+8, 2*W, 2*W-8);
    ctx.fillStyle = '#06243863';
    ctx.fillRect(x,y+12,2*W,6);
    tube(x-2, y, 2*W+4, 13);
    ctx.fillStyle = '#0a433f';
    ctx.fillRect(x-2,y+12,2*W+4,2);
  },

  renderCoins(ctx) {
    const W = CONFIG.TILE;
    // 金幣動畫：4 幀循環
    const frame = Math.floor(performance.now() / 150) % 4;
    const coinFrames = ['coin1', 'coin2', 'coin3', 'coin4'];
    const coinImg = ASSETS.get(coinFrames[frame]);

    for (const c of LEVEL.coins) {
      if (c.taken) continue;
      if (c.x + c.w < this.viewX || c.x > this.viewX + VIEW_W) continue;
      if (coinImg) {
        ctx.drawImage(coinImg, c.x - this.viewX, c.y, c.w, c.h);
      } else {
        ctx.fillStyle = '#ffd700';
        ctx.beginPath();
        ctx.ellipse(c.x + c.w / 2 - this.viewX, c.y + c.h / 2, c.w / 2, c.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#b8860b';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  },

  // 渲染冒出的道具（金幣動畫）
  renderPopItems(ctx) {
    const frame = Math.floor(performance.now() / 80) % 4;
    const coinFrames = ['coin1', 'coin2', 'coin3', 'coin4'];
    const coinImg = ASSETS.get(coinFrames[frame]);

    for (const item of this.popItems) {
      if (item.type === 'coin') {
        if (coinImg) {
          ctx.drawImage(coinImg, item.x - this.viewX, item.y, 24, 24);
        } else {
          ctx.fillStyle = '#ffd700';
          ctx.beginPath();
          ctx.ellipse(item.x + 8 - this.viewX, item.y + 8, 8, 8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  },

  renderFlag(ctx) {
    if (!LEVEL.flag) return;
    const f = LEVEL.flag;
    const W = CONFIG.TILE;
    const x = f.col * W + 14 - this.viewX;
    const topY = (f.row - 7) * W;
    // 桿
    ctx.fillStyle = '#d0d0d0';
    ctx.fillRect(x, topY, 6, 8 * W);
    // 旗
    ctx.fillStyle = '#2ecc40';
    ctx.beginPath();
    ctx.moveTo(x + 6, topY);
    ctx.lineTo(x + 40, topY + 14);
    ctx.lineTo(x + 6, topY + 28);
    ctx.closePath();
    ctx.fill();
    // 頂部加命提示（如果還沒給）
    if (!this.flagTopBonusGiven) {
      ctx.fillStyle = '#ff6b6b';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+1', x + 3, topY - 5);
    }
  },

  renderFloatTexts(ctx) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    for (const t of this.floatTexts) {
      ctx.globalAlpha = Math.max(0, t.life / 0.8);
      ctx.fillText(t.text, t.x - this.viewX, t.y);
    }
    ctx.globalAlpha = 1;
  },

  renderHUD(ctx) {
    const heartFull = ASSETS.get('heartFull');
    ctx.fillStyle = '#142342eb';
    ctx.fillRect(0, 0, 960, 46);
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'left';
    if (heartFull) ctx.drawImage(heartFull, 18, 12, 23, 23);
    ctx.fillStyle = '#fff';
    ctx.fillText(`${heartFull ? '' : '命'} ×${this.lives}`, 44, 30);
    ctx.fillText(`得分 ${this.score}`, 115, 30);
    ctx.fillStyle = '#ffda74';
    ctx.fillText(`金幣 ${SAVE.data.coins}`, 274, 30, 130);
    ctx.fillStyle = this.time < 30 ? '#ff847b' : '#fff';
    ctx.fillText(`時間 ${Math.ceil(this.time)}`, 420, 30);
    ctx.fillStyle = '#9aece1';
    const skill = {
      fire: 'J 火球', ice: 'J 冰球', penguin: 'J 冰球  S 滑行',
      fly: this.player.flyBoostUsed ? '滑翔中' : 'J 起飛'
    }[this.player.power] || '';
    ctx.fillText(skill, 540, 30);
    const seconds = this.player.starTimer;
    const shield = this.player.invincible;
    if (seconds > 0 || shield > 1) {
      ctx.fillStyle = '#ffdc77';
      const star = seconds > 0 ? `★ ${seconds.toFixed(1)}s` : '';
      const charm = shield > 1 ? `護 ${Math.ceil(shield)}s` : '';
      ctx.fillText(`${star} ${charm}`, 664, 30, 105);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.fillText(`${SAVE.data.campaign ? 'B' : 'A'}-${this.currentLevel + 1}　${LEVEL.getLevelName()}`, 940, 30);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffce57';
    ctx.fillRect(0, 43, 960 * Math.min(1, this.player.x / (LEVEL.flag.col * CONFIG.TILE)), 3);
  },

  renderOverlay(ctx, title, subtitle) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 20);
    ctx.font = '22px sans-serif';
    ctx.fillText(subtitle, VIEW_W / 2, VIEW_H / 2 + 30);
    ctx.textAlign = 'left';
  }
};

window.addEventListener('load', () => GAME.init());
