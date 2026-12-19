const VIEW_W = 960, VIEW_H = 512;
// 主題配色：每關地塊／磚塊的色調（theme 1 草原＝原始棕／綠，不做色調）
// tint：疊加在 ground／brick 圖片上的色調（半透明覆蓋）；fallback：圖片載入失敗時的程序繪製色
const THEMES = {
  1: { tint: null,                            fallback: '#c84c0c', fallbackTop: '#e07840' }, // 草原：棕／綠
  2: { tint: '#e8c170', alpha: 0.55,          fallback: '#d9b36a', fallbackTop: '#e8cd8f' }, // 沙漠：砂黃
  3: { tint: '#dcefff', alpha: 0.60,          fallback: '#cfe8f7', fallbackTop: '#e8f6ff' }, // 雪地：白／藍
  4: { tint: '#e6f2ff', alpha: 0.50,          fallback: '#dceafa', fallbackTop: '#f2faff' }, // 空中：淡白／藍
  5: { tint: '#5a5a72', alpha: 0.60,          fallback: '#4a4a5e', fallbackTop: '#6a6a80' }  // 城堡：深灰／紫
};

// 色調圖片快取：把 ground／brick 圖預先調色成各主題版本（離線 canvas，只生成一次）
const TINT_CACHE = {};
function getTintedImg(name, theme) {
  const t = THEMES[theme];
  if (!t || !t.tint) return ASSETS.get(name); // 草原：直接用原圖
  const key = name + '|' + theme;
  if (TINT_CACHE[key]) return TINT_CACHE[key];
  const img = ASSETS.get(name);
  if (!img) return null;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cx = c.getContext('2d');
  cx.drawImage(img, 0, 0);
  cx.globalCompositeOperation = 'source-atop'; // 只染圖內不透明像素
  cx.globalAlpha = t.alpha;
  cx.fillStyle = t.tint;
  cx.fillRect(0, 0, c.width, c.height);
  TINT_CACHE[key] = c;
  return c;
}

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
  fxTime: 0,               // 城堡關：火焰搖曳／脈動計時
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

  update(dt) {
    Input.update(dt);
    if (Input.consume('mute')) SOUND.toggleMute();
    if (this.state === 'paused') {
      if (Input.consume('menu')) this.enterMenu();
      else if (Input.consume('pause')) {
        this.state = this.beforePause;
        this.snapshotMotion();
        Input.buffer = {};
        SOUND.resumeMusic();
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

    // 城堡關：環境粒子（餘燼／灰燼）＋火焰搖曳計時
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
    if (this.state !== 'playing') return;
    this.coinCollision();
    this.flagCollision();
    if (this.state === 'playing') this.checkPipe();
    this.updateCamera();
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

    // 背景裝飾（山、雲、灌木）
    this.renderBackground(ctx);

    this.renderTiles(ctx);
    this.renderPipeHints(ctx);
    // 城堡關：弔掛火把（畫在地磚之上、角色之下）
    if (this.isCastleLevel()) this.renderCastleTorches(ctx);
    this.renderCoins(ctx);
    this.renderPopItems(ctx);
    this.renderFlag(ctx);
    for (const list of [this.flowers, this.mushrooms, this.projectiles, this.enemies]) {
      for (const actor of list) this.drawActor(ctx, actor, alpha);
    }
    this.drawActor(ctx, this.player, alpha);
    this.renderDebris(ctx);
    this.renderFloatTexts(ctx);
    // 城堡關：暗角漸暈＋血紅脈動＋餘燼粒子（蓋在角色上、HUD 下）
    if (this.isCastleLevel()) {
      this.renderCastleVignette(ctx);
      this.renderCastleParticles(ctx);
    }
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
    if (this.state === 'paused') this.renderOverlay(ctx, '已暫停', 'P 繼續遊戲　／　Esc 返回選單');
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
      const rock = getTintedImg('ground', LEVELS[preview].theme || 1);
      if (rock) {
        for (let i=0; i<4; i++) ctx.drawImage(rock, 48+32*i, 330, 32, 32);
        for (let i=0; i<2; i++) ctx.drawImage(rock, 80+32*i, 362, 32, 24);
        ctx.fillStyle = '#21133057';
        ctx.fillRect(80,362,64,5);
        ctx.fillStyle = ['#55ba38','#ef9b3e','#86caec','#b5a4ed','#ca563d'][preview];
        ctx.fillRect(46,325,132,9);
        ctx.fillStyle = ['#c7f966','#ffe685','#f2ffff','#fff4ff','#ffb856'][preview];
        ctx.fillRect(46,325,132,3);
      }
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
    if (this.isCastleLevel()) {
      ctx.fillStyle = LEVEL.getSkyColor();
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this.renderCastleBackground(ctx);
    } else {
      Scenery.draw(ctx, this.currentLevel, this.viewX, this.pixelScale);
    }
  },

  // ── 城堡關（L5）氛圍效果 ────────────────────────────────────────────
  isCastleLevel() {
    return (LEVELS[LEVEL.currentIndex] || {}).theme === 5;
  },

  // 城堡背景：兩層視差尖塔剪影＋微弱窗火（城堡深處的恐懼感）
  renderCastleBackground(ctx) {
    const h = VIEW_H;
    const layers = [
      { parallax: 0.15, spacing: 340, color: '#251a33', hMin: 110, hVar: 60 },
      { parallax: 0.35, spacing: 260, color: '#191024', hMin: 70,  hVar: 50 },
    ];
    for (const L of layers) {
      const distance = this.viewX * L.parallax;
      const off = distance % L.spacing;
      const count = Math.ceil(VIEW_W / L.spacing) + 2;
      for (let i = -1; i < count; i++) {
        const sx = i * L.spacing - off;
        if (sx < -160 || sx > VIEW_W + 60) continue;
        const idx = (i + Math.floor(distance / L.spacing) + 5) % 5; // 以索引決定固定變化
        const th = L.hMin + ((idx * 37) % 5) * (L.hVar / 5);
        const top = h - th;
        const tw = 84;
        ctx.fillStyle = L.color;
        ctx.fillRect(sx, top, tw, th);
        // 尖塔頂
        ctx.beginPath();
        ctx.moveTo(sx - 6, top);
        ctx.lineTo(sx + tw / 2, top - 40 - (idx % 2) * 18);
        ctx.lineTo(sx + tw + 6, top);
        ctx.closePath();
        ctx.fill();
        // 城垛
        for (let c = 0; c < 4; c++) ctx.fillRect(sx + 4 + c * 21, top - 8, 12, 8);
        // 微弱窗火：城堡深處有火光的暗示
        const wy = top + 24 + (idx % 3) * 18;
        ctx.fillStyle = `rgba(255, 120, 30, ${0.10 + 0.06 * Math.sin(this.fxTime * 1.3 + idx * 2.1)})`;
        ctx.fillRect(sx + tw / 2 - 4, wy, 8, 12);
      }
    }
  },

  // 環境粒子更新：餘燼（向上飄）＋灰燼（緩慢落下）
  updateCastleFx(dt) {
    this.fxTime += dt;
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
    const theme = LEVELS[LEVEL.currentIndex].theme || 1;
    const th = THEMES[theme] || THEMES[1];
    const groundImg = getTintedImg('ground', theme);
    const brickImg = getTintedImg('brick', theme);
    const rims = [
      ['#34502b','#449f39','#94da42','#ddff85'], ['#aa542a','#ed9637','#ffca5d','#fff3ab'],
      ['#488ab9','#60c1e7','#aff4ff','#fff'], ['#7e72b8','#a699ea','#f2e4ff','#fff'],
      ['#281d41','#713747','#df5840','#ffbf63']
    ][this.currentLevel];
    for (let col=start; col<Math.min(start+16, LEVEL.width); col++) {
      for (let row=0; row<LEVEL.height; row++) {
        const t = LEVEL.tileAt(col, row);
        if (t.type === 'empty') continue;
        if (t.type !== 'solid' && t.type !== 'snow') {
          objects.push({col, row});
          continue;
        }
        const x = (col-start)*W, y = row*W;
        if (t.type === 'solid') {
          // 底部兩列用地面材質，其餘（浮空平台）用磚塊材質
          const isGround = row >= LEVEL.height - 2;
          const solidImg = isGround ? groundImg : brickImg;
          if (solidImg) {
            ctx.drawImage(solidImg, Math.round(x), y, W, W);
            const tint = ['', '#ffb34166', '#75d9ffb0', '#bc96e699', '#45284e99'][this.currentLevel];
            if (tint && theme === 1) {
              ctx.fillStyle = tint;
              ctx.fillRect(Math.round(x), y, W, W);
              if (!LEVEL.isSolid(col, row - 1)) {
                ctx.fillStyle = ['', '#ffdf89', '#e5ffff', '#fff1ff', '#ff925b'][this.currentLevel];
                ctx.fillRect(Math.round(x), y, W, 4);
              }
            }
          } else {
            ctx.fillStyle = th.fallback;
            ctx.fillRect(x, y, W, W);
            ctx.fillStyle = th.fallbackTop;
            ctx.fillRect(x + 2, y + 2, W - 4, 6);
          }
        } else if (t.type === 'snow') {
          // 雪地塊：白雪＋藍影（企鵝滑行判定地塊）
          ctx.fillStyle = '#e8f4fc';
          ctx.fillRect(x, y, W, W);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 2, y + 2, W - 4, 8); // 頂層雪高光
          ctx.fillStyle = '#bcd8ea';
          ctx.fillRect(x + 2, y + W - 10, W - 4, 8); // 底部藍影
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 6, y + 14, 3, 3); // 雪花點
          ctx.fillRect(x + 16, y + 18, 3, 3);
          ctx.fillRect(x + 24, y + 12, 3, 3);
          ctx.strokeStyle = '#a8c8e0';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, W - 1, W - 1);
        }
        if (LEVEL.tileAt(col,row-1).type !== t.type) {
          const depth = row >= LEVEL.height-2 ? 7 : 3;
          ctx.fillStyle = '#26113440';
          ctx.fillRect(x,y+depth,W,3);
          ctx.fillStyle = rims[0];
          ctx.fillRect(x,y,W,depth+1);
          ctx.fillStyle = rims[1];
          ctx.fillRect(x,y,W,depth);
          ctx.fillStyle = rims[2];
          ctx.fillRect(x,y,W,Math.ceil(depth*0.6));
          ctx.fillStyle = rims[3];
          ctx.fillRect(x,y,W,1);
          if (depth === 7) {
            for (let j=0; j<4; j++) {
              const h = (col*7+j*5)%3 + 1;
              ctx.fillStyle = rims[1];
              ctx.fillRect(x+8*j+2,y+5,4,h+1);
              ctx.fillStyle = rims[3];
              ctx.fillRect(x+8*j+3,y+2,h,1);
              if (!this.currentLevel) {
                ctx.fillStyle = rims[2];
                ctx.fillRect(x+8*j+5,y-h,2,h);
              }
            }
          }
        }
      }
    }
    return {canvas, objects};
  },

  renderBlock(ctx, col, row, x, y, W) {
    const t = LEVEL.tileAt(col, row);
    const questionImg = ASSETS.get('question');
    const usedImg = ASSETS.get('used');
    const brickImg = getTintedImg('brick', LEVELS[LEVEL.currentIndex].theme || 1);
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
      // 可破壞磚塊：磚塊圖＋紅色調（與浮空平台區隔，提示「可撞碎」）
      if (brickImg) {
        ctx.drawImage(brickImg, x, y, W, W);
        ctx.globalAlpha = 0.30;
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(x, y, W, W);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#b03a2e';
        ctx.fillRect(x, y, W, W);
        ctx.fillStyle = '#d35445';
        ctx.fillRect(x + 2, y + 2, W - 4, 6);
        ctx.strokeStyle = '#7b241c';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, W - 2, W - 2);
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