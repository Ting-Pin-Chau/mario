// 主遊戲：迴圈、攝影機、碰撞判定、計分與生命系統、UI、多區域水管切換
const GAME = {
  canvas: null,
  ctx: null,
  state: 'playing', // playing | gameover | clear | transitioning
  player: null,
  enemies: [],
  projectiles: [],
  flowers: [],
  score: 0,
  lives: CONFIG.START_LIVES,
  time: CONFIG.LEVEL_TIME,
  camX: 0,
  floatTexts: [],
  flagTopBonusGiven: false,  // 旗桿頂部加命只給一次
  transitionTimer: 0,        // 水管切換計時
  transitionTarget: -1,      // 目標區域
  transitionPhase: 'none',   // none | fadeout | fadein

  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    Input.init();
    LEVEL.load();
    this.resetLevel();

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
  },

  resetLevel() {
    const spawn = LEVEL.spawns.player;
    this.player = new Player(spawn.x, spawn.y);
    this.enemies = LEVEL.spawns.enemies.map(e =>
      e.type === 'goomba' ? new Goomba(e.x, e.y) : new Koopa(e.x, e.y)
    );
    for (const c of LEVEL.coins) c.taken = false;
    this.projectiles = [];
    this.flowers = [];
    this.time = CONFIG.LEVEL_TIME;
    this.floatTexts = [];
    this.flagTopBonusGiven = false;
  },

  restart() {
    this.score = 0;
    this.lives = CONFIG.START_LIVES;
    // 重設所有區域的特殊塊
    for (let i = 0; i < LEVEL_AREAS.length; i++) {
      // 重新載入區域以重設格子
    }
    LEVEL.loadArea(0);
    for (const row of LEVEL.grid) {
      for (const cell of row) {
        if (cell.type === 'used') cell.type = cell.baseTile || 'question';
      }
    }
    this.resetLevel();
    this.state = 'playing';
  },

  update(dt) {
    Input.update(dt);

    if (this.state === 'gameover' || this.state === 'clear') {
      if (Input.consumeJump() || Input.consumeFire()) this.restart();
      return;
    }

    // 水管切換動畫中：不更新遊戲邏輯
    if (this.state === 'transitioning') {
      this.transitionTimer -= dt;
      if (this.transitionPhase === 'fadeout' && this.transitionTimer <= 0) {
        // 淡出完成 → 切換區域
        this.transitionPhase = 'fadein';
        this.transitionTimer = CONFIG.PIPE.TRANSITION_TIME;
        LEVEL.loadArea(this.transitionTarget);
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

    // 空白鍵＝技能
    if (Input.consumeFire()) {
      if (this.projectiles.length < CONFIG.PROJECTILE.MAX_ACTIVE) {
        const p = this.player.tryFire();
        if (p) this.projectiles.push(p);
      }
    }

    this.updateProjectiles(dt);
    this.updateFlowers(dt);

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
        this.addFloatText('+' + CONFIG.FLOWER.SCORE, f.x, f.y);
      }
    }
    this.flowers = this.flowers.filter(f => !f.taken);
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
        p.vy = -320;
        this.addFloatText('+' + CONFIG.ENEMY.STOMP_SCORE, e.x, e.y);
      } else {
        if (e.isHarmful() && p.hurt()) {
          this.loseLife();
          return;
        }
      }
    }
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
        this.addFloatText('+' + CONFIG.COIN_SCORE, c.x, c.y);
      }
    }
  },

  onQuestionBlock(col, row) {
    this.score += CONFIG.QUESTION_SCORE;
    this.addFloatText('+' + CONFIG.QUESTION_SCORE, col * CONFIG.TILE, row * CONFIG.TILE - 20);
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
    }
  },

  // 水管切換判定：玩家站在水管上 → 切換區域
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
    if (!pipe) return;
    
    // 觸發區域切換
    this.startTransition(pipe.targetArea);
  },

  startTransition(targetArea) {
    this.state = 'transitioning';
    this.transitionPhase = 'fadeout';
    this.transitionTimer = CONFIG.PIPE.TRANSITION_TIME;
    this.transitionTarget = targetArea;
  },

  loseLife() {
    this.lives--;
    if (this.lives <= 0) {
      this.state = 'gameover';
      return;
    }
    this.time = CONFIG.LEVEL_TIME;
    const spawn = LEVEL.spawns.player;
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.invincible = CONFIG.PLAYER.INVINCIBLE_TIME;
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

  render() {
    const ctx = this.ctx;
    // 天空（依區域顏色）
    ctx.fillStyle = LEVEL.getSkyColor();
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // 背景雲朵（草原區域才畫）
    if (LEVEL.currentArea === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 331) % (LEVEL.width * CONFIG.TILE)) - this.camX * 0.4;
        const x = ((cx % (this.canvas.width + 200)) + this.canvas.width + 200) % (this.canvas.width + 200) - 100;
        ctx.beginPath();
        ctx.arc(x, 60 + (i % 3) * 40, 24, 0, Math.PI * 2);
        ctx.arc(x + 22, 60 + (i % 3) * 40, 20, 0, Math.PI * 2);
        ctx.arc(x - 22, 64 + (i % 3) * 40, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    this.renderTiles(ctx);
    this.renderCoins(ctx);
    this.renderFlag(ctx);
    for (const f of this.flowers) f.draw(ctx, this.camX);
    for (const p of this.projectiles) p.draw(ctx, this.camX);
    for (const e of this.enemies) e.draw(ctx, this.camX);
    this.player.draw(ctx, this.camX);
    this.renderFloatTexts(ctx);
    this.renderHUD(ctx);

    // 水管切換淡入淡出
    if (this.state === 'transitioning') {
      const alpha = this.transitionPhase === 'fadeout'
        ? 1 - (this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME)
        : this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    if (this.state === 'gameover') this.renderOverlay(ctx, '遊戲結束', '按 W 或 空白鍵 重新開始');
    if (this.state === 'clear') this.renderOverlay(ctx, '關卡完成!', `得分：${this.score} 按 W 或 空白鍵 再玩一次`);
  },

  renderTiles(ctx) {
    const W = CONFIG.TILE;
    const c0 = Math.floor(this.camX / W);
    const c1 = Math.min(LEVEL.width - 1, Math.ceil((this.camX + this.canvas.width) / W));
    for (let row = 0; row < LEVEL.height; row++) {
      for (let col = c0; col <= c1; col++) {
        const t = LEVEL.tileAt(col, row);
        const x = col * W - this.camX, y = row * W;
        if (t.type === 'solid') {
          // 地洞區域用深灰色地塊
          ctx.fillStyle = LEVEL.currentArea === 1 ? '#4a4a5a' : '#c84c0c';
          ctx.fillRect(x, y, W, W);
          ctx.fillStyle = LEVEL.currentArea === 1 ? '#5a5a6a' : '#e07840';
          ctx.fillRect(x + 2, y + 2, W - 4, 6);
        } else if (t.type === 'question') {
          // 問號塊：黃色（維持經典顏色）
          ctx.fillStyle = '#ffb42c';
          ctx.fillRect(x, y, W, W);
          ctx.fillStyle = '#7a4a00';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('?', x + W / 2, y + W - 8);
        } else if (t.type === 'fireBlock' || t.type === 'iceBlock') {
          // 火焰花塊／冰凍花塊：也顯示為黃色問號塊（經典瑪利歐風格）
          ctx.fillStyle = '#ffb42c';
          ctx.fillRect(x, y, W, W);
          ctx.fillStyle = '#7a4a00';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('?', x + W / 2, y + W - 8);
        } else if (t.type === 'used') {
          ctx.fillStyle = '#8a6d3b';
          ctx.fillRect(x, y, W, W);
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
    for (const c of LEVEL.coins) {
      if (c.taken) continue;
      if (c.x + c.w < this.camX || c.x > this.camX + this.canvas.width) continue;
      ctx.fillStyle = '#ffd700';
      ctx.beginPath();
      ctx.ellipse(c.x + c.w / 2 - this.camX, c.y + c.h / 2, c.w / 2, c.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 2;
      ctx.stroke();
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
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`得分 ${this.score}`, 20, 32);
    ctx.fillText(`生命 ×${this.lives}`, 200, 32);
    ctx.fillText(`時間 ${Math.ceil(this.time)}`, 380, 32);
    const powerText = this.player.power === 'fire' ? '火焰花' :
                      this.player.power === 'ice' ? '冰凍花' : '無';
    ctx.fillText(`技能 ${powerText}`, 540, 32);
    ctx.textAlign = 'right';
    ctx.fillText(LEVEL.getAreaName(), this.canvas.width - 20, 32);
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