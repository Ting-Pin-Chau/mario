// 主遊戲核心：迴圈、攝影機、碰撞判定、計分與生命系統、主選單、水管傳送
// 繪製方法見 render.js、商店邏輯與畫面見 shop.js（皆掛載到 GAME，需在本檔之後載入）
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
  transitionTarget: -1,       // 目標關卡
  transitionPhase: 'none',    // none | fadeout | fadein
  transitionInLevel: false,   // true＝關內水管通道（不重載關卡，只淡入淡出）
  menuCursor: 0,              // 主選單游標位置
  prevMenuL: false,           // 主選單左右鍵邊界偵測
  prevMenuR: false,
  menuMsg: '',                // 主選單提示訊息
  menuMsgTimer: 0,
  paused: false,              // 暫停中（遊戲中按 P 切換）
  shakeTimer: 0,              // 畫面震動剩餘時間（秒）
  shakeMag: 0,                // 畫面震動幅度（像素）
  shakeDur: 1,                // 畫面震動原始持續時間（衰減用）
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
    this.debris = [];
    this.castleParticles = [];
    this.fxTime = 0;
    this.castleTorches = [];
    this.castleParticleTimer = 0;
    this.pipeCooldown = 0;
    this.transitionInLevel = false;
    this.pipeHintPipe = null;
    this.flagTopBonusGiven = false;
    this.paused = false;
    this.shakeTimer = 0;
    this.shakeMag = 0;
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
    if (this.state === 'playing' && !this.paused) {
      this.addFloatText(text, this.player.x, this.player.y - 40);
    } else {
      this.menuMsg = text;
      this.menuMsgTimer = 2;
    }
  },

  update(dt) {
    Input.update(dt);
    this.handleVolumeKeys(); // 音量按鍵在所有狀態都生效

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

    // P → 暫停／繼續（僅遊戲中；音量鍵已在上方處理，暫停時仍可用）
    if (Input.consume('pause') && this.state === 'playing') {
      this.paused = !this.paused;
    }
    // 暫停中：不更新任何遊戲邏輯（震動計時與提示訊息除外）
    if (this.paused) {
      this.updateShake(dt);
      if (this.menuMsgTimer > 0) this.menuMsgTimer -= dt;
      return;
    }

    // 水管傳送動畫中：不更新遊戲邏輯
    if (this.state === 'transitioning') {
      this.transitionTimer -= dt;
      if (this.transitionPhase === 'fadeout' && this.transitionTimer <= 0) {
        // 淡出完成 → 傳送到目標關卡（關內水管通道則不重載，只淡入）
        this.transitionPhase = 'fadein';
        this.transitionTimer = CONFIG.PIPE.TRANSITION_TIME;
        if (this.transitionInLevel) {
          // 全黑時：玩家移到出口水管頂，淡入後就像「從水管冒出來」
          const p = this.player;
          p.x = this.pipeExitPos.x;
          p.y = this.pipeExitPos.y;
          p.vx = 0;
          p.vy = 0;
          p.sliding = false;
          p.onGround = true;
        } else {
          LEVEL.load(this.transitionTarget);
          this.currentLevel = this.transitionTarget;
          this.resetLevel();
        }
      } else if (this.transitionPhase === 'fadein' && this.transitionTimer <= 0) {
        // 淡入完成 →恢復遊戲
        this.transitionPhase = 'none';
        this.transitionInLevel = false;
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

    this.player.update(dt, Input);

    // 掉出地圖底部 → 死亡
    if (this.player.y > LEVEL.height * CONFIG.TILE + 60) {
      this.player.invincible = 0;
      this.loseLife();
      return;
    }

    // 空白鍵＝技能（飛行帽＝起飛；其他＝發射彈幕）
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
    this.coinCollision();
    this.flagCollision();
    this.checkPipe();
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

  // 水管傳送判定：玩家站在水管上 → 需「按下水管方向鍵」才會傳送（不再自動傳送）
  // 關內高度調整（同關卡傳送到前方較低處）或傳送到目標關卡（targetLevel）
  checkPipe() {
    if (!this.player.onGround || this.pipeCooldown > 0) return;
    const p = this.player;
    const footY = p.y + p.h;
    const footRow = Math.floor((footY + 1) / CONFIG.TILE);
    const footCol = Math.floor((p.x + p.w / 2) / CONFIG.TILE);

    // 檢查腳下是否為水管
    const tile = LEVEL.tileAt(footCol, footRow);
    if (tile.type !== 'pipe') return;

    // 查找水管資料
    const pipe = LEVEL.getPipeAt(footCol, footRow);
    if (!pipe) return;

    // 無目標＝出口水管，不觸發
    if (pipe.targetLevel === undefined && pipe.targetCol === undefined) return;

    // 水管方向：未指定 dir 預設為 'down'（水管由上方進入，按↓）
    const dir = pipe.dir || 'down';

    // 站上新水管時提示要按哪個鍵（同一根只提示一次）
    if (this.pipeHintPipe !== pipe) {
      this.pipeHintPipe = pipe;
      this.addFloatText('按 ' + this.pipeDirArrow(dir) + ' 進入水管', p.x - 24, p.y - 20);
    }

    // 必須「按下」方向鍵才傳送（消耗緩衝，避免按住走路誤觸）
    if (!Input.consume(dir)) return;

    // 關內傳送（高度調整）：同一關卡、前方較低位置（非捷徑、不改關卡）
    if (pipe.targetLevel === undefined && pipe.targetCol !== undefined) {
      const W = CONFIG.TILE;
      this.pipeCooldown = 0.6; // 冷卻：避免落點又是水管時重複觸發
      this.pipeHintPipe = null;
      this.addFloatText('水管傳送!', p.x, p.y - 16);
      // 關內水管通道：先淡出（玩家留在入口），全黑時移到出口水管頂再淡入
      this.state = 'transitioning';
      this.transitionPhase = 'fadeout';
      this.transitionTimer = CONFIG.PIPE.TRANSITION_TIME;
      this.transitionInLevel = true;
      this.pipeExitPos = {
        x: pipe.targetCol * W + (W - p.w) / 2,
        y: pipe.targetRow * W - p.h - 0.01
      };
      return;
    }

    // 跨關卡傳送
    this.pipeHintPipe = null;
    this.startTransition(pipe.targetLevel);
  },

  // 方向鍵箭頭符號
  pipeDirArrow(dir) {
    return { left: '←', right: '→', up: '↑', down: '↓' }[dir] || '↓';
  },

  startTransition(targetLevel) {
    this.state = 'transitioning';
    this.transitionPhase = 'fadeout';
    this.transitionTimer = CONFIG.PIPE.TRANSITION_TIME;
    this.transitionTarget = targetLevel;
    this.transitionInLevel = false;
  },

  // 回到主選單（重設目前關卡供背景預覽）
  enterMenu() {
    this.state = 'menu';
    this.menuMsg = '';
    this.menuMsgTimer = 0;
    this.paused = false;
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
    this.shake(CONFIG.SHAKE.DEATH_TIME, CONFIG.SHAKE.DEATH_MAG); // 畫面震動：失去生命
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

};

window.addEventListener('load', () => GAME.init());
