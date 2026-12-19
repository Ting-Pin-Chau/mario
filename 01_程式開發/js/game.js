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

  // 繪製磚塊碎片粒子（隨生命淡出）
  renderDebris(ctx) {
    for (const d of this.debris) {
      const alpha = Math.max(0, d.life / 0.6);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#b5651d';
      ctx.fillRect(d.x - d.size / 2 - this.camX, d.y - d.size / 2, d.size, d.size);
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

  // 商店 6 個格子：長大菇、火、冰、企鵝、飛行帽、無敵星星
  getShopItems() {
    return [
      { kind: 'mushroom', name: '長大菇', desc: '進關直接是大人身', detail: '進關直接是大人身，體型變大、可用頭槌撞破紅磚', price: CONFIG.SHOP.MUSHROOM_PRICE },
      { kind: 'fire', name: '火焰花', desc: '可發射火球', detail: '空白鍵發射火球消滅敵人', price: CONFIG.SHOP.FIRE_PRICE },
      { kind: 'ice', name: '冰凍花', desc: '可發射冰球', detail: '空白鍵發射冰球消滅敵人', price: CONFIG.SHOP.ICE_PRICE },
      { kind: 'penguin', name: '企鵝', desc: '雪地上滑行撞飛敵人', detail: '雪地上按住 A/D＋按一次 S 高速滑行，撞怪即殺、側撞可破紅磚；可轉彎、可發冰球，撞牆／離雪／按 W 結束', price: CONFIG.SHOP.PENGUIN_PRICE },
      { kind: 'fly', name: '飛行帽', desc: '空白鍵起飛、滑翔緩降', detail: '空白鍵起飛，落地後可再按一次向上助推（滑翔緩降）；上升碰怪即殺、滑翔踩怪可殺、側撞受傷', price: CONFIG.SHOP.FLY_PRICE },
      { kind: 'star', name: '無敵星星', desc: '進關即帶 5 秒無敵', detail: '進關即帶 5 秒無敵光環，碰到怪物即殺＋200 分，HUD 顯示倒數', price: CONFIG.SHOP.STAR_PRICE }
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
    // 防呆：目前裝備著任何變身／技能道具時，購買新道具都先再次確認
    // （避免按錯把已裝備的技能替換掉；金幣不足則直接提示，不繞路）
    const eq = SAVE.data.equipped;
    const POWER_KINDS = ['fire', 'ice', 'penguin', 'fly', 'star'];
    if (POWER_KINDS.includes(eq) && SAVE.data.coins >= item.price) {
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

  // 套用在商店裝備的能力：長大菇＝大人身；火焰花／冰凍花／企鵝／飛行帽＝變身＋技能；
  // 星星＝獨立計時（進關即啟動 5 秒無敵，不影響形態）
  applyEquipped(p) {
    const eq = SAVE.data.equipped;
    if (eq === 'mushroom') {
      p.grow();
    } else if (eq === 'fire' || eq === 'ice') {
      p.getFlower(eq);
    } else if (eq === 'penguin' || eq === 'fly' || eq === 'star') {
      p.getSpecial(eq);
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

  render() {
    const ctx = this.ctx;
    const w = this.canvas.width, h = this.canvas.height;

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

    // 畫面震動：平移整個世界（HUD 不受影響），幅度隨時間線性衰減
    let sx = 0, sy = 0;
    if (this.shakeTimer > 0) {
      const scale = this.shakeTimer / this.shakeDur;
      sx = (Math.random() * 2 - 1) * this.shakeMag * scale;
      sy = (Math.random() * 2 - 1) * this.shakeMag * scale;
    }

    ctx.save();
    ctx.translate(sx, sy);

    // 天空（依關卡顏色）
    ctx.fillStyle = LEVEL.getSkyColor();
    ctx.fillRect(-16, -16, w + 32, h + 32);

    // 背景裝飾（山、雲、灌木）
    this.renderBackground(ctx);

    this.renderTiles(ctx);
    // 水管方向提示箭頭（畫在地磚之上、角色之下）
    this.renderPipeHints(ctx);
    // 城堡關：弔掛火把（畫在地磚之上、角色之下）
    if (this.isCastleLevel()) this.renderCastleTorches(ctx);
    this.renderCoins(ctx);
    this.renderPopItems(ctx);
    this.renderFlag(ctx);
    for (const f of this.flowers) f.draw(ctx, this.camX);
    for (const m of this.mushrooms) m.draw(ctx, this.camX);
    for (const p of this.projectiles) p.draw(ctx, this.camX);
    for (const e of this.enemies) e.draw(ctx, this.camX);
    this.player.draw(ctx, this.camX);
    this.renderDebris(ctx);
    this.renderFloatTexts(ctx);
    // 城堡關：暗角漸暈＋血紅脈動＋餘燼粒子（蓋在角色上、HUD 下）
    if (this.isCastleLevel()) {
      this.renderCastleVignette(ctx);
      this.renderCastleParticles(ctx);
    }

    // 水管傳送淡入淡出
    if (this.state === 'transitioning') {
      const alpha = this.transitionPhase === 'fadeout'
        ? 1 - (this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME)
        : this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    ctx.restore(); // 世界繪製結束：HUD 與覆蓋層不受震動影響

    this.renderHUD(ctx);

    if (this.state === 'gameover') this.renderOverlay(ctx, '遊戲結束', '按 W 或 空白鍵 重新開始｜ESC 回主選單');
    if (this.state === 'clear') this.renderOverlay(ctx, '關卡完成!', `得分：${this.score} 按 W 或 空白鍵 再玩一次｜ESC 回主選單`);

    // 暫停覆蓋層（最後繪製，蓋在所有元素上）
    if (this.paused) this.renderPauseOverlay(ctx);
  },

  // 暫停畫面：半透明黑底＋提示文字（P 繼續、ESC 回主選單）
  renderPauseOverlay(ctx) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暫停', this.canvas.width / 2, this.canvas.height / 2 - 20);
    ctx.font = '22px sans-serif';
    ctx.fillText('按 P 繼續｜ESC 回主選單', this.canvas.width / 2, this.canvas.height / 2 + 30);
    ctx.textAlign = 'left';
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
        const eqName = { mushroom: '長大菇', fire: '火焰花', ice: '冰凍花', penguin: '企鵝', fly: '飛行帽', star: '無敵星星' }[SAVE.data.equipped];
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

    // 選取道具的詳細說明面板（道具介紹集中在这里）
    {
      const item = items[this.shopCursor];
      if (item && item.detail) {
        const bw = 720, bh = 112;
        const bx = (w - bw) / 2, by = 336;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#ffd75e';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText(item.name, w / 2, by + 26);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.font = '13px sans-serif';
        const maxW = bw - 40;
        const lines = [];
        let cur = '';
        for (const ch of item.detail) {
          if (ctx.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; }
          else cur += ch;
        }
        if (cur) lines.push(cur);
        lines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, w / 2, by + 50 + i * 20));
      }
    }

    // 提示訊息（購買／裝備等）
    if (this.menuMsgTimer > 0) {
      ctx.fillStyle = '#ffe14d';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(this.menuMsg, w / 2, slotY + slotH + 22);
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

      const eqName = { fire: '火焰花', ice: '冰凍花', penguin: '企鵝', fly: '飛行帽', star: '無敵星星' }[SAVE.data.equipped];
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
    const W = CONFIG.TILE;
    const levelW = LEVEL.width * W;

    // 城堡關：深色城堡尖塔剪影取代山／雲／灌木（壓迫感）
    if (this.isCastleLevel()) {
      this.renderCastleBackground(ctx);
      return;
    }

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

  // ── 城堡關（L5）氛圍效果 ────────────────────────────────────────────
  isCastleLevel() {
    return (LEVELS[LEVEL.currentIndex] || {}).theme === 5;
  },

  // 城堡背景：兩層視差尖塔剪影＋微弱窗火（城堡深處的恐懼感）
  renderCastleBackground(ctx) {
    const h = this.canvas.height;
    const layers = [
      { parallax: 0.15, period: 1920, spacing: 340, color: '#251a33', hMin: 110, hVar: 60 },
      { parallax: 0.35, period: 1440, spacing: 260, color: '#191024', hMin: 70,  hVar: 50 },
    ];
    for (const L of layers) {
      const off = (this.camX * L.parallax) % L.period;
      const count = Math.ceil(this.canvas.width / L.spacing) + 2;
      for (let i = -1; i < count; i++) {
        const sx = i * L.spacing - off;
        if (sx < -160 || sx > this.canvas.width + 60) continue;
        const idx = ((i % 5) + 5) % 5; // 以索引決定固定變化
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
        x: this.camX + Math.random() * this.canvas.width,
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
      const x = torch.x - this.camX;
      if (x < -60 || x > this.canvas.width + 60) continue;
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
    const w = this.canvas.width, h = this.canvas.height;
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
      const x = p.x - this.camX;
      if (x < -8 || x > this.canvas.width + 8) continue;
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

  renderTiles(ctx) {
    const W = CONFIG.TILE;
    const c0 = Math.floor(this.camX / W);
    const c1 = Math.min(LEVEL.width - 1, Math.ceil((this.camX + this.canvas.width) / W));
    const theme = (LEVELS[LEVEL.currentIndex] || {}).theme || 1;
    const th = THEMES[theme] || THEMES[1];
    const groundImg = getTintedImg('ground', theme);
    const brickImg = getTintedImg('brick', theme);
    const questionImg = ASSETS.get('question');
    const usedImg = ASSETS.get('used');

    for (let row = 0; row < LEVEL.height; row++) {
      for (let col = c0; col <= c1; col++) {
        const t = LEVEL.tileAt(col, row);
        let x = col * W - this.camX, y = row * W;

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

        if (t.type === 'solid') {
          // 底部兩列用地面材質，其餘（浮空平台）用磚塊材質
          const isGround = row >= LEVEL.height - 2;
          const solidImg = isGround ? groundImg : brickImg;
          if (solidImg) {
            ctx.drawImage(solidImg, x, y, W, W);
          } else {
            ctx.fillStyle = th.fallback;
            ctx.fillRect(x, y, W, W);
            ctx.fillStyle = th.fallbackTop;
            ctx.fillRect(x + 2, y + 2, W - 4, 6);
          }
        } else if (t.type === 'brick' || wobbleBrick) {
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

  // 水管方向指示牌：在水管旁邊立一個小木牌，上面畫箭頭，告訴玩家要按哪個方向鍵
  renderPipeHints(ctx) {
    const W = CONFIG.TILE;
    for (const pipe of LEVEL.pipes) {
      // 只畫有目標（可傳送）的水管；出口水管不畫
      if (pipe.targetLevel === undefined && pipe.targetCol === undefined) continue;
      const dir = pipe.dir || 'down';
      const px = pipe.col * W - this.camX;
      const py = pipe.row * W;
      // 超出畫面不畫
      if (px < -W * 3 || px > this.canvas.width + W) continue;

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
    const rot = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir] || Math.PI / 2;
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
                      this.player.power === 'ice' ? '冰凍花' :
                      this.player.power === 'penguin' ? '企鵝' :
                      this.player.power === 'fly' ? '飛行帽' : '無';
    ctx.fillText(`技能 ${powerText}`, 540, 32);
    // 無敵星星倒數（獨立於技能欄）
    if (this.player.starTimer > 0) {
      ctx.fillStyle = '#ffd700';
      ctx.fillText(`★ ${this.player.starTimer.toFixed(1)}s`, 540, 56);
      ctx.fillStyle = '#fff';
    }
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