// 主遊戲：迴圈、攝影機、碰撞判定、計分與生命系統、UI、主選單（關卡選擇＋商店）、水管傳送
const GAME = {
  canvas: null,
  ctx: null,
  state: 'menu', // menu | shop | playing | gameover | clear | transitioning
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
  bumpAnims: [],  // 問號塊頂起動畫
  popItems: [],   // 冒出的道具（金幣/蘑菇）
  flagTopBonusGiven: false,  // 旗桿頂部加命只給一次
  currentLevel: 0,            // 目前關卡編號（0~4）
  transitionTimer: 0,         // 水管傳送計時
  transitionTarget: -1,       // 目標關卡
  transitionPhase: 'none',    // none | fadeout | fadein
  menuCursor: 0,              // 主選單游標位置
  prevMenuL: false,           // 主選單左右鍵邊界偵測
  prevMenuR: false,
  menuMsg: '',                // 主選單提示訊息
  menuMsgTimer: 0,
  shopCursor: 0,              // 商店頁面游標位置（0~5）
  prevShopL: false,           // 商店左右鍵邊界偵測
  prevShopR: false,
  shopConfirm: null,          // 購買確認視窗（防呆：已裝備火／冰時買新道具須再確認）

  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false; // 像素風格：關閉平滑縮放，畫面更清晰
    Input.init();
    SAVE.load();
    LEVEL.load(this.currentLevel);
    this.resetLevel();

    // 等待素材與音效載入完成後才開始遊戲迴圈
    let assetsReady = false;
    let soundsReady = false;
    let loopStarted = false;  // 防止迴圈被啟動多次

    const checkReady = () => {
      if (assetsReady && soundsReady && !loopStarted) {
        loopStarted = true;
        // 首次使用者互動後播放 BGM
        const startBGM = () => {
          SOUND.playBGM();
          document.removeEventListener('click', startBGM);
          document.removeEventListener('keydown', startBGM);
        };
        document.addEventListener('click', startBGM);
        document.addEventListener('keydown', startBGM);

        let last = performance.now();
        let acc = 0;
        const STEP = 1 / 60;
        const frame = (now) => {
          acc += Math.min((now - last) / 1000, 0.1);
          last = now;
          while (acc >= STEP) {
            this.update(STEP);
            acc -= STEP;
          }
          this.render();
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }
    };

    ASSETS.load(() => {
      assetsReady = true;
      checkReady();
    });

    SOUND.load(() => {
      soundsReady = true;
      checkReady();
    });
  },

  resetLevel() {
    const spawn = LEVEL.spawns.player;
    this.player = new Player(spawn.x, spawn.y);
    // 套用在商店裝備的能力（長大菇／火焰花／冰凍花）
    this.applyEquipped(this.player);
    this.enemies = LEVEL.spawns.enemies.map(e =>
      e.type === 'goomba' ? new Goomba(e.x, e.y) : new Koopa(e.x, e.y)
    );
    for (const c of LEVEL.coins) c.taken = false;
    this.mushrooms = [];
    this.projectiles = [];
    this.flowers = [];
    this.time = CONFIG.LEVEL_TIME;
    this.floatTexts = [];
    this.flagTopBonusGiven = false;
  },

  restart() {
    this.score = 0;
    this.lives = CONFIG.START_LIVES;
    // 重新載入目前關卡，重設特殊塊（包含 bumping 狀態）
    LEVEL.load(this.currentLevel);
    for (const row of LEVEL.grid) {
      for (const cell of row) {
        if (cell.type === 'used' || cell.type === 'bumping') cell.type = cell.baseTile || 'question';
      }
    }
    this.bumpAnims = [];
    this.popItems = [];
    this.resetLevel();
    this.state = 'playing';
  },

  update(dt) {
    Input.update(dt);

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
      if (Input.consumeJump() || Input.consumeFire()) this.restart();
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
        // 淡出完成 → 傳送到目標關卡
        this.transitionPhase = 'fadein';
        this.transitionTimer = CONFIG.PIPE.TRANSITION_TIME;
        LEVEL.load(this.transitionTarget);
        this.currentLevel = this.transitionTarget;
        this.resetLevel();
      } else if (this.transitionPhase === 'fadein' && this.transitionTimer <= 0) {
        // 淡入完成 →恢復遊戲
        this.transitionPhase = 'none';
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

    this.player.update(dt, Input);

    // 掉出地圖底部 → 死亡
    if (this.player.y > LEVEL.height * CONFIG.TILE + 60) {
      this.player.invincible = 0;
      this.loseLife();
      return;
    }

    // J 鍵＝技能（火球／冰球）
    if (Input.consumeFire()) {
      if (this.projectiles.length < CONFIG.PROJECTILE.MAX_ACTIVE) {
        const p = this.player.tryFire();
        if (p) this.projectiles.push(p);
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
    this.coinCollision();
    this.flagCollision();
    this.checkPipe();
    this.updateCamera();
    this.updateFloatTexts(dt);
    this.updateBumpAnims(dt);
    this.updatePopItems(dt);
  },

  // 火球／冰球：移動、彈跳、命中敵人
  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      p.update(dt);
      if (p.dead) continue;
      for (const e of this.enemies) {
        if (!e.alive || e.squishTimer > 0 || e.frozen) continue;
        if (this.overlaps(p, e)) {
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
        this.player.getFlower(f.kind);
        this.score += CONFIG.FLOWER.SCORE;
        this.addFloatText((f.kind === 'fire' ? '火焰花! ' : '冰凍花! ') + '+' + CONFIG.FLOWER.SCORE, f.x, f.y);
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

  // 受傷處理（梯度）：變身（火焰／冰凍）→失去變身變回大人；大人→縮成小人；小人→失去生命
  // 受傷／復活時角色閃爍 3 次、無敵 1 秒（由 player.hurt() 設定）
  playerDamaged() {
    const p = this.player;
    if (!p.hurt()) return false; // 已有無敵保護：這次傷害無效
    if (p.power !== 'small') {
      // 失去變身（火焰／冰凍能力），變回大形態
      p.power = 'small';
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
      SAVE.unlockLevel(this.currentLevel + 1); // 過關解鎖下一關
    }
  },

  // 水管傳送判定：玩家站在水管上 → 傳送到目標關卡
  checkPipe() {
    if (!this.player.onGround) return;
    const p = this.player;
    const footY = p.y + p.h;
    const footRow = Math.floor((footY + 1) / CONFIG.TILE);
    const footCol = Math.floor((p.x + p.w / 2) / CONFIG.TILE);

    // 檢查腳下是否為水管
    const tile = LEVEL.tileAt(footCol, footRow);
    if (tile.type !== 'pipe') return;

    // 查找水管資料
    const pipe = LEVEL.getPipeAt(footCol, footRow);
    if (!pipe || pipe.targetLevel === undefined) return;

    // 觸發水管傳送（只傳送到目標關卡，不切換主題）
    this.startTransition(pipe.targetLevel);
  },

  startTransition(targetLevel) {
    this.state = 'transitioning';
    this.transitionPhase = 'fadeout';
    this.transitionTimer = CONFIG.PIPE.TRANSITION_TIME;
    this.transitionTarget = targetLevel;
  },

  // 回到主選單（重設目前關卡供背景預覽）
  enterMenu() {
    this.state = 'menu';
    this.menuMsg = '';
    this.menuMsgTimer = 0;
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
    if (this.menuMsgTimer > 0) this.menuMsgTimer -= dt;
    const items = this.getMenuItems();
    if (this.menuCursor >= items.length) this.menuCursor = 0;

    // 左右移動（邊界偵測，按住不連掃）
    const left = Input.isDown('left');
    const right = Input.isDown('right');
    if (left && !this.prevMenuL) {
      this.menuCursor = (this.menuCursor - 1 + items.length) % items.length;
    }
    if (right && !this.prevMenuR) {
      this.menuCursor = (this.menuCursor + 1) % items.length;
    }
    this.prevMenuL = left;
    this.prevMenuR = right;

    // 確認（W／↑ 或 空白鍵）
    if (Input.consumeJump() || Input.consumeFire()) {
      const item = items[this.menuCursor];
      if (item.type === 'level') {
        if (item.locked) {
          this.setMenuMsg('敬請期待！');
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

  // --- 商店（獨立頁面）：6 個道具格 ---
  // 進入商店頁面
  enterShop() {
    this.state = 'shop';
    this.shopCursor = 0;
    this.prevShopL = false;
    this.prevShopR = false;
    this.shopConfirm = null;
    this.menuMsg = '';
    this.menuMsgTimer = 0;
  },

  // 商店 6 個格子：長大菇、火、冰＋3 個待定（？？？鎖定，預示 20 金幣）
  getShopItems() {
    return [
      { kind: 'mushroom', name: '長大菇', desc: '進關直接是大人身', price: CONFIG.SHOP.MUSHROOM_PRICE },
      { kind: 'fire', name: '火焰花', desc: '可發射火球', price: CONFIG.SHOP.FIRE_PRICE },
      { kind: 'ice', name: '冰凍花', desc: '可發射冰球', price: CONFIG.SHOP.ICE_PRICE },
      { kind: 'tbd1', name: '？？？', desc: '敬請期待', locked: true, price: CONFIG.SHOP.FUTURE_PRICE },
      { kind: 'tbd2', name: '？？？', desc: '敬請期待', locked: true, price: CONFIG.SHOP.FUTURE_PRICE },
      { kind: 'tbd3', name: '？？？', desc: '敬請期待', locked: true, price: CONFIG.SHOP.FUTURE_PRICE }
    ];
  },

  // 商店頁面操作：左右選格、確認購買／裝備、ESC 回主選單
  updateShop(dt) {
    if (this.menuMsgTimer > 0) this.menuMsgTimer -= dt;
    const items = this.getShopItems();
    if (this.shopCursor >= items.length) this.shopCursor = 0;

    // 購買確認視窗開著：←→ 選「確定購買／取消」、W／空白鍵 選定、ESC 取消
    if (this.shopConfirm) {
      const left = Input.isDown('left');
      const right = Input.isDown('right');
      if (left && !this.prevShopL) this.shopConfirm.choice = 0;
      if (right && !this.prevShopR) this.shopConfirm.choice = 1;
      this.prevShopL = left;
      this.prevShopR = right;

      if (Input.consume('menu')) {
        this.shopConfirm = null;
        this.setMenuMsg('已取消購買');
        return;
      }
      if (Input.consumeJump() || Input.consumeFire()) {
        const item = this.shopConfirm.item;
        const ok = this.shopConfirm.choice === 0;
        this.shopConfirm = null;
        if (ok) this.doBuy(item);
        else this.setMenuMsg('已取消購買');
      }
      return;
    }

    // 左右移動（邊界偵測，按住不連掃）
    const left = Input.isDown('left');
    const right = Input.isDown('right');
    if (left && !this.prevShopL) {
      this.shopCursor = (this.shopCursor - 1 + items.length) % items.length;
    }
    if (right && !this.prevShopR) {
      this.shopCursor = (this.shopCursor + 1) % items.length;
    }
    this.prevShopL = left;
    this.prevShopR = right;

    // ESC → 回主選單
    if (Input.consume('menu')) {
      this.enterMenu();
      return;
    }

    // 確認（W／↑ 或 空白鍵）
    if (Input.consumeJump() || Input.consumeFire()) {
      this.buyShopItem(items[this.shopCursor]);
    }
  },

  // 商店：未購買→花金幣購買並裝備（已裝備火／冰時先跳確認視窗）；
  // 已購買→切換裝備；？？？格→敬請期待
  buyShopItem(item) {
    if (item.locked) {
      this.setMenuMsg('敬請期待！');
      return;
    }
    if (SAVE.data.owned[item.kind]) {
      SAVE.toggleEquip(item.kind);
      this.setMenuMsg(SAVE.data.equipped === item.kind ? `已裝備${item.name}！` : `已卸下${item.name}`);
      SOUND.play('powerup');
      return;
    }
    // 防呆：目前裝備著火焰花／冰凍花時，購買任何新道具都先再次確認
    // （避免按錯把已裝備的技能替換掉；金幣不足則直接提示，不繞路）
    const eq = SAVE.data.equipped;
    if ((eq === 'fire' || eq === 'ice') && SAVE.data.coins >= item.price) {
      this.shopConfirm = { item: item, choice: 1 }; // 預設停在「取消」，防誤買
      return;
    }
    this.doBuy(item);
  },

  // 實際完成購買並裝備
  doBuy(item) {
    if (SAVE.buy(item.kind, item.price)) {
      SAVE.data.equipped = item.kind; // 買完直接裝備
      SAVE.save();
      this.setMenuMsg(`購買${item.name}成功並裝備！`);
      SOUND.play('powerup');
    } else {
      this.setMenuMsg('金幣不足，先去吃金幣吧！');
    }
  },

  // 套用在商店裝備的能力：長大菇＝大人身；火焰花／冰凍花＝變身＋技能
  applyEquipped(p) {
    const eq = SAVE.data.equipped;
    if (eq === 'mushroom') {
      p.grow();
    } else if (eq === 'fire' || eq === 'ice') {
      p.getFlower(eq);
    }
  },

  // 從選單開始一個關卡
  startLevel(index) {
    this.currentLevel = index;
    this.score = 0;
    this.lives = CONFIG.START_LIVES;
    LEVEL.load(index);
    this.resetLevel();
    this.state = 'playing';
  },

  loseLife() {
    this.lives--;
    if (this.lives <= 0) {
      this.state = 'gameover';
      SOUND.play('gameover');
      return;
    }
    this.time = CONFIG.LEVEL_TIME;
    const spawn = LEVEL.spawns.player;
    // 復活：回到商店裝備的基礎形態（沒裝備＝小人；有裝備花朵＝重新變身）
    const p = this.player;
    p.power = 'small';
    p.fireCooldown = 0;
    p.form = 'small';
    p.w = CONFIG.PLAYER.SMALL_WIDTH;
    p.h = CONFIG.PLAYER.SMALL_HEIGHT;
    p.x = spawn.x;
    p.y = spawn.y;
    p.vx = 0;
    p.vy = 0;
    this.applyEquipped(p);
    // 復活無敵：閃爍 3 次、1 秒內不會再受傷
    p.invincible = CONFIG.PLAYER.INVINCIBLE_TIME;
  },

  updateCamera() {
    const target = this.player.x + this.player.w / 2 - this.canvas.width / 2;
    this.camX = Math.max(0, Math.min(target, LEVEL.width * CONFIG.TILE - this.canvas.width));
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

  // 問號塊頂起動畫：0.15 秒上升，0.15 秒下降
  updateBumpAnims(dt) {
    for (const anim of this.bumpAnims) {
      anim.timer += dt;
      if (anim.timer >= 0.3) {
        // 動畫結束，標記為已用
        const cell = LEVEL.tileAt(anim.col, anim.row);
        if (cell.type === 'bumping') cell.type = 'used';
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

  render() {
    const ctx = this.ctx;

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

    // 天空（依關卡顏色）
    ctx.fillStyle = LEVEL.getSkyColor();
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // 背景裝飾（山、雲、灌木）
    this.renderBackground(ctx);

    this.renderTiles(ctx);
    this.renderCoins(ctx);
    this.renderPopItems(ctx);
    this.renderFlag(ctx);
    for (const f of this.flowers) f.draw(ctx, this.camX);
    for (const m of this.mushrooms) m.draw(ctx, this.camX);
    for (const p of this.projectiles) p.draw(ctx, this.camX);
    for (const e of this.enemies) e.draw(ctx, this.camX);
    this.player.draw(ctx, this.camX);
    this.renderFloatTexts(ctx);
    this.renderHUD(ctx);

    // 水管傳送淡入淡出
    if (this.state === 'transitioning') {
      const alpha = this.transitionPhase === 'fadeout'
        ? 1 - (this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME)
        : this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    if (this.state === 'gameover') this.renderOverlay(ctx, '遊戲結束', '按 W 或 空白鍵 重新開始｜ESC 回主選單');
    if (this.state === 'clear') this.renderOverlay(ctx, '關卡完成!', `得分：${this.score} 按 W 或 空白鍵 再玩一次｜ESC 回主選單`);
  },

  // 主選單畫面：標題＋金幣＋關卡 1~5＋商店入口
  renderMenu(ctx) {
    const w = this.canvas.width, h = this.canvas.height;

    // 背景與地面
    ctx.fillStyle = '#5c94fc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c84c0c';
    ctx.fillRect(0, h - 56, w, 56);
    ctx.fillStyle = '#e07840';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x + 2, h - 54, 28, 6);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('超級瑪利歐', w / 2, 76);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`金幣：${SAVE.data.coins}`, w / 2, 112);

    // 選項列表
    const items = this.getMenuItems();
    const startY = 160;
    const rowH = 40;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const y = startY + i * rowH;
      const selected = i === this.menuCursor;

      if (selected) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(w / 2 - 230, y - 24, 460, 32);
      }

      let label;
      if (item.type === 'level') {
        label = item.label + (item.locked ? '（鎖定）' : '');
        ctx.fillStyle = item.locked ? '#b8b8b8' : '#fff';
      } else {
        // 商店欄：顯示目前裝備的能力
        const eqName = { mushroom: '長大菇', fire: '火焰花', ice: '冰凍花' }[SAVE.data.equipped];
        label = eqName ? `商店（裝備中：${eqName}）` : '商店';
        ctx.fillStyle = '#ffe14d';
      }
      ctx.font = selected ? 'bold 21px sans-serif' : '19px sans-serif';
      ctx.fillText(label, w / 2, y);
    }

    // 提示訊息（購買／鎖定等）
    if (this.menuMsgTimer > 0) {
      ctx.fillStyle = '#ffe14d';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(this.menuMsg, w / 2, h - 96);
    }

    // 操作說明
    ctx.fillStyle = '#fff';
    ctx.font = '16px sans-serif';
    ctx.fillText('← → 選擇  W／空白鍵 確認', w / 2, h - 20);
    ctx.textAlign = 'left';
  },

  // 商店畫面：標題＋金幣＋6 個道具格（長大菇、火、冰＋3 個？？？）
  renderShop(ctx) {
    const w = this.canvas.width, h = this.canvas.height;

    // 背景與地面（與主選單同風格）
    ctx.fillStyle = '#5c94fc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c84c0c';
    ctx.fillRect(0, h - 56, w, 56);
    ctx.fillStyle = '#e07840';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x + 2, h - 54, 28, 6);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('商店', w / 2, 60);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`金幣：${SAVE.data.coins}`, w / 2, 94);

    // 6 個道具格
    const items = this.getShopItems();
    const slotW = 128, slotH = 170, gap = 16;
    const totalW = items.length * slotW + (items.length - 1) * gap;
    const startX = (w - totalW) / 2;
    const slotY = 130;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const x = startX + i * (slotW + gap);
      const selected = i === this.shopCursor;
      const cx = x + slotW / 2;

      // 格子面板（選取時高亮＋黃框）
      ctx.fillStyle = selected ? 'rgba(255, 255, 255, 0.30)' : 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(x, slotY, slotW, slotH);
      ctx.lineWidth = selected ? 4 : 2;
      ctx.strokeStyle = selected ? '#ffe14d' : 'rgba(255, 255, 255, 0.5)';
      ctx.strokeRect(x, slotY, slotW, slotH);

      // 圖示（鎖定格顯示灰色？字樣）
      const iconY = slotY + 44;
      if (item.locked) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.font = 'bold 44px sans-serif';
        ctx.fillText('？', cx, iconY + 14);
      } else {
        this.drawShopIcon(ctx, item.kind, cx, iconY);
      }

      // 名稱
      ctx.fillStyle = item.locked ? 'rgba(255, 255, 255, 0.5)' : '#fff';
      ctx.font = selected ? 'bold 19px sans-serif' : '18px sans-serif';
      ctx.fillText(item.locked ? '？？？' : item.name, cx, slotY + 96);

      // 簡介
      if (item.desc) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.font = '12px sans-serif';
        ctx.fillText(item.desc, cx, slotY + 116);
      }

      // 狀態：價格／已擁有／裝備中（？？？格也顯示預示價格）
      let status, statusColor;
      if (SAVE.data.owned[item.kind]) {
        if (SAVE.data.equipped === item.kind) { status = '【裝備中】'; statusColor = '#7cfc00'; }
        else { status = '已擁有｜按此裝備'; statusColor = '#ffe14d'; }
      } else {
        status = `${item.price} 金幣`;
        statusColor = item.locked ? 'rgba(255, 255, 255, 0.6)' : '#ffe14d';
      }
      ctx.fillStyle = statusColor;
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(status, cx, slotY + 148);
    }

    // 提示訊息（購買／裝備等）
    if (this.menuMsgTimer > 0) {
      ctx.fillStyle = '#ffe14d';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(this.menuMsg, w / 2, slotY + slotH + 46);
    }

    // 操作說明
    ctx.fillStyle = '#fff';
    ctx.font = '16px sans-serif';
    ctx.fillText('← → 選擇  W／空白鍵 購買／裝備  ESC 回主選單', w / 2, h - 20);

    // 購買確認視窗（防呆：已裝備火／冰時買新道具要先確認）——最後畫，壓暗整個畫面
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

      const eqName = { fire: '火焰花', ice: '冰凍花' }[SAVE.data.equipped];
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
    if (kind === 'mushroom') {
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
    }
  },

  renderBackground(ctx) {
    const W = CONFIG.TILE;
    const levelW = LEVEL.width * W;

    // 山（視差滾動，較慢）
    const mtImg = ASSETS.get('mountain');
    if (mtImg) {
      const parallax = this.camX * 0.3;
      for (let i = 0; i < 4; i++) {
        const mx = i * 500 - parallax % 2000;
        if (mx > -200 && mx < this.canvas.width + 100) {
          ctx.drawImage(mtImg, mx, this.canvas.height - 128 - 64, 128, 64);
        }
      }
    }

    // 雲朵（視差滾動）
    const cloudImg = ASSETS.get('cloud');
    if (cloudImg) {
      const parallax = this.camX * 0.4;
      for (let i = 0; i < 8; i++) {
        const cx = i * 280 - parallax % 2240;
        const x = ((cx % (this.canvas.width + 300)) + this.canvas.width + 300) % (this.canvas.width + 300) - 150;
        const y = 40 + (i % 3) * 50;
        ctx.drawImage(cloudImg, 0, 0, 128, 32, x, y, 128, 32);
      }
    }

    // 灌木（地面層，跟隨攝影機）
    const bushImg = ASSETS.get('bush');
    if (bushImg) {
      for (let i = 0; i < 10; i++) {
        const bx = i * 350 - this.camX;
        if (bx > -100 && bx < this.canvas.width + 50) {
          const by = (LEVEL.height - 2) * W - 24;
          ctx.drawImage(bushImg, 0, 0, 128, 16, bx, by, 128, 16);
        }
      }
    }
  },

  renderTiles(ctx) {
    const W = CONFIG.TILE;
    const c0 = Math.floor(this.camX / W);
    const c1 = Math.min(LEVEL.width - 1, Math.ceil((this.camX + this.canvas.width) / W));
    const groundImg = ASSETS.get('ground');
    const brickImg = ASSETS.get('brick');
    const questionImg = ASSETS.get('question');
    const usedImg = ASSETS.get('used');

    for (let row = 0; row < LEVEL.height; row++) {
      for (let col = c0; col <= c1; col++) {
        const t = LEVEL.tileAt(col, row);
        let x = col * W - this.camX, y = row * W;
        
        // 頂起動畫：向上偏移
        if (t.type === 'bumping') {
          const anim = this.bumpAnims.find(a => a.col === col && a.row === row);
          if (anim) {
            // 0~0.15 秒上升，0.15~0.3 秒下降
            const progress = anim.timer / 0.3;
            const offset = progress < 0.5 
              ? -12 * (progress / 0.5) 
              : -12 * (1 - (progress - 0.5) / 0.5);
            y += offset;
          }
        }
        
        if (t.type === 'solid') {
          // 底部兩列用地面材質，其餘（浮空平台）用磚塊材質
          const isGround = row >= LEVEL.height - 2;
          const solidImg = isGround ? groundImg : brickImg;
          if (solidImg) {
            ctx.drawImage(solidImg, x, y, W, W);
          } else {
            ctx.fillStyle = '#c84c0c';
            ctx.fillRect(x, y, W, W);
            ctx.fillStyle = '#e07840';
            ctx.fillRect(x + 2, y + 2, W - 4, 6);
          }
        } else if (t.type === 'question' || t.type === 'bumping') {
          // 問號塊：黃色（維持經典顏色）
          if (questionImg) {
            ctx.drawImage(questionImg, x, y, W, W);
          } else {
            ctx.fillStyle = '#ffb42c';
            ctx.fillRect(x, y, W, W);
            ctx.fillStyle = '#7a4a00';
            ctx.font = 'bold 20px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('?', x + W / 2, y + W - 8);
          }
        } else if (t.type === 'fireBlock' || t.type === 'iceBlock') {
          // 火焰花塊／冰凍花塊：也顯示為黃色問號塊（經典瑪利歐風格）
          if (questionImg) {
            ctx.drawImage(questionImg, x, y, W, W);
          } else {
            ctx.fillStyle = '#ffb42c';
            ctx.fillRect(x, y, W, W);
            ctx.fillStyle = '#7a4a00';
            ctx.font = 'bold 20px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('?', x + W / 2, y + W - 8);
          }
        } else if (t.type === 'used') {
          if (usedImg) {
            ctx.drawImage(usedImg, x, y, W, W);
          } else {
            ctx.fillStyle = '#8a6d3b';
            ctx.fillRect(x, y, W, W);
          }
        } else if (t.type === 'pipe') {
          // 水管：綠色圓柱
          this.renderPipeTile(ctx, x, y, col, row, W);
        }
      }
    }
  },

  renderPipeTile(ctx, x, y, col, row, W) {
    // 水管主體
    ctx.fillStyle = '#2e8b57';
    ctx.fillRect(x, y, W, W);
    // 水管高光
    ctx.fillStyle = '#3cb371';
    ctx.fillRect(x + 2, y, 6, W);
    // 水管頂部（如果上面沒有水管格）
    const above = LEVEL.tileAt(col, row - 1);
    if (above.type !== 'pipe') {
      // 頂部邊緣
      ctx.fillStyle = '#228b22';
      ctx.fillRect(x - 2, y, W + 4, 8);
      ctx.fillStyle = '#2e8b57';
      ctx.fillRect(x, y + 2, W, 6);
    }
  },

  renderCoins(ctx) {
    const W = CONFIG.TILE;
    // 金幣動畫：4 幀循環
    const frame = Math.floor(performance.now() / 150) % 4;
    const coinFrames = ['coin1', 'coin2', 'coin3', 'coin4'];
    const coinImg = ASSETS.get(coinFrames[frame]);

    for (const c of LEVEL.coins) {
      if (c.taken) continue;
      if (c.x + c.w < this.camX || c.x > this.camX + this.canvas.width) continue;
      if (coinImg) {
        ctx.drawImage(coinImg, c.x - this.camX, c.y, c.w, c.h);
      } else {
        ctx.fillStyle = '#ffd700';
        ctx.beginPath();
        ctx.ellipse(c.x + c.w / 2 - this.camX, c.y + c.h / 2, c.w / 2, c.h / 2, 0, 0, Math.PI * 2);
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
          ctx.drawImage(coinImg, item.x - this.camX, item.y, 24, 24);
        } else {
          ctx.fillStyle = '#ffd700';
          ctx.beginPath();
          ctx.ellipse(item.x + 8 - this.camX, item.y + 8, 8, 8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  },

  renderFlag(ctx) {
    if (!LEVEL.flag) return;
    const f = LEVEL.flag;
    const W = CONFIG.TILE;
    const x = f.col * W + 14 - this.camX;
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
      ctx.fillText(t.text, t.x - this.camX, t.y);
    }
    ctx.globalAlpha = 1;
  },

  renderHUD(ctx) {
    const heartFull = ASSETS.get('heartFull');
    const heartEmpty = ASSETS.get('heartEmpty');
    const coinUI = ASSETS.get('coinUI');

    // 生命（愛心圖示）
    if (heartFull && heartEmpty) {
      for (let i = 0; i < 3; i++) {
        const img = i < this.lives ? heartFull : heartEmpty;
        ctx.drawImage(img, 20 + i * 24, 12, 16, 16);
      }
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`生命 ×${this.lives}`, 200, 32);
    }

    // 得分與金幣（金幣為跨 session 累積的存檔數）
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    if (coinUI) {
      ctx.drawImage(coinUI, 110, 12, 16, 16);
      ctx.fillText(`${this.score}`, 132, 28);
      ctx.drawImage(coinUI, 240, 12, 16, 16);
      ctx.fillText(`${SAVE.data.coins}`, 262, 28);
    } else {
      ctx.fillText(`得分 ${this.score}  金幣 ${SAVE.data.coins}`, 20, 32);
    }

    // 時間
    ctx.fillText(`時間 ${Math.ceil(this.time)}`, 400, 32);
    const powerText = this.player.power === 'fire' ? '火焰花' :
                      this.player.power === 'ice' ? '冰凍花' : '無';
    ctx.fillText(`技能 ${powerText}`, 540, 32);
    ctx.textAlign = 'right';
    ctx.fillText(`第 ${this.currentLevel + 1} 關 ${LEVEL.getLevelName()}`, this.canvas.width - 20, 32);
    ctx.textAlign = 'left';
  },

  renderOverlay(ctx, title, subtitle) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, this.canvas.width / 2, this.canvas.height / 2 - 20);
    ctx.font = '22px sans-serif';
    ctx.fillText(subtitle, this.canvas.width / 2, this.canvas.height / 2 + 30);
    ctx.textAlign = 'left';
  }
};

window.addEventListener('load', () => GAME.init());