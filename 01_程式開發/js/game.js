// 主遊戲：迴圈、攝影機、碰撞判定、計分與生命系統、UI
const GAME = {
  canvas: null,
  ctx: null,
  state: 'playing', // playing | gameover | clear
  player: null,
  enemies: [],
  projectiles: [], // 火球／冰球
  flowers: [],     // 頂出來的火焰花／冰凍花
  score: 0,
  lives: CONFIG.START_LIVES,
  time: CONFIG.LEVEL_TIME,
  camX: 0,
  floatTexts: [], // 得分提示浮字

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
    // 重設金幣
    for (const c of LEVEL.coins) c.taken = false;
    this.projectiles = [];
    this.flowers = [];
    this.time = CONFIG.LEVEL_TIME;
    this.floatTexts = [];
  },

  restart() {
    this.score = 0;
    this.lives = CONFIG.START_LIVES;
    // 重設特殊塊（問號塊→question、火焰花塊→fireBlock、冰凍花塊→iceBlock）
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
      this.player.invincible = 0; // 掉出地圖直接扣命（無敵也救不了）
      this.loseLife();
      return;
    }

    // 空白鍵＝技能：發射火球／冰球（同畫面上限 MAX_ACTIVE 顆）
    if (Input.consumeFire()) {
      if (this.projectiles.length < CONFIG.PROJECTILE.MAX_ACTIVE) {
        const p = this.player.tryFire();
        if (p) this.projectiles.push(p);
      }
    }

    // 投射物更新＋命中敵人判定
    this.updateProjectiles(dt);

    // 花朵更新＋玩家吃花朵判定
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
    this.updateCamera();
    this.updateFloatTexts(dt);
  },

  // 火球／冰球：移動、彈跳、命中敵人
  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      p.update(dt);
      if (p.dead) continue;
      for (const e of this.enemies) {
        if (!e.alive || e.squishTimer > 0) continue;
        if (this.overlaps(p, e)) {
          // 命中：壓扁敵人並計分
          e.squishTimer = 0.5;
          e.h = 14;
          p.dead = true;
          this.score += CONFIG.ENEMY.PROJECTILE_KILL_SCORE;
          this.addFloatText('+' + CONFIG.ENEMY.PROJECTILE_KILL_SCORE, e.x, e.y);
          break;
        }
      }
    }
    this.projectiles = this.projectiles.filter(p => !p.dead);
  },

  // 花朵：冒出動畫、玩家碰到就吃下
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

  // 玩家與敵人碰撞：踩上去 or 側面受傷
  playerEnemyCollision() {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive || e.squishTimer > 0) continue;
      if (!this.overlaps(p, e)) continue;

      const stomping = p.vy > 0 && (p.y + p.h) < e.y + e.h * 0.6;

      if (e instanceof Koopa && e.state === 'shell' && !stomping) {
        // 碰到靜止龜殼 → 踢出去（往玩家相反方向）
        e.kickShell(p.x < e.x ? 1 : -1);
        this.addFloatText('踢!', e.x, e.y);
        continue;
      }

      if (stomping) {
        this.score += e.stomped();
        p.vy = -320; // 踩敵人後彈起
        if (e instanceof Koopa) {
          this.addFloatText('+' + CONFIG.ENEMY.STOMP_SCORE, e.x, e.y);
        } else {
          this.addFloatText('+' + CONFIG.ENEMY.STOMP_SCORE, e.x, e.y);
        }
      } else {
        // 側面接觸：受傷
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

  // 頂問號塊：冒出金幣動畫並直接計分
  onQuestionBlock(col, row) {
    this.score += CONFIG.QUESTION_SCORE;
    this.addFloatText('+' + CONFIG.QUESTION_SCORE, col * CONFIG.TILE, row * CONFIG.TILE - 20);
  },

  // 頂火焰花塊／冰凍花塊：從塊頂冒出對應屬性的花朵
  onFlowerBlock(col, row, kind) {
    const W = CONFIG.TILE;
    this.flowers.push(new Flower(col * W, row * W - CONFIG.FLOWER.SIZE, kind));
    this.addFloatText(kind === 'fire' ? '火焰花!' : '冰凍花!', col * W, row * W - 40);
  },

  flagCollision() {
    if (!LEVEL.flag) return;
    const f = LEVEL.flag;
    const W = CONFIG.TILE;
    const flagRect = { x: f.col * W + 12, y: (f.row - 7) * W, w: 8, h: 8 * W };
    if (this.overlaps(this.player, flagRect)) {
      this.state = 'clear';
      this.score += Math.floor(this.time) * CONFIG.TIME_BONUS; // 時間獎勵
    }
  },

  loseLife() {
    this.lives--;
    if (this.lives <= 0) {
      this.state = 'gameover';
      return;
    }
    // 重生：回到出生點、時間重設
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
    // 天空
    ctx.fillStyle = '#5c94fc';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // 背景雲朵（簡易裝飾）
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

    this.renderTiles(ctx);
    this.renderCoins(ctx);
    this.renderFlag(ctx);
    for (const f of this.flowers) f.draw(ctx, this.camX);
    for (const p of this.projectiles) p.draw(ctx, this.camX);
    for (const e of this.enemies) e.draw(ctx, this.camX);
    this.player.draw(ctx, this.camX);
    this.renderFloatTexts(ctx);
    this.renderHUD(ctx);

    if (this.state === 'gameover') this.renderOverlay(ctx, '遊戲結束', '按 W 或 空白鍵 重新開始');
    if (this.state === 'clear') this.renderOverlay(ctx, '關卡完成!', `得分：${this.score}　按 W 或 空白鍵 再玩一次`);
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
          ctx.fillStyle = '#c84c0c';
          ctx.fillRect(x, y, W, W);
          ctx.fillStyle = '#e07840';
          ctx.fillRect(x + 2, y + 2, W - 4, 6);
        } else if (t.type === 'question') {
          ctx.fillStyle = '#ffb42c';
          ctx.fillRect(x, y, W, W);
          ctx.fillStyle = '#7a4a00';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('?', x + W / 2, y + W - 8);
        } else if (t.type === 'fireBlock') {
          ctx.fillStyle = '#d43f16';
          ctx.fillRect(x, y, W, W);
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('?', x + W / 2, y + W - 8);
        } else if (t.type === 'iceBlock') {
          ctx.fillStyle = '#4aa8d8';
          ctx.fillRect(x, y, W, W);
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('?', x + W / 2, y + W - 8);
        } else if (t.type === 'used') {
          ctx.fillStyle = '#8a6d3b';
          ctx.fillRect(x, y, W, W);
        }
      }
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
    // 技能狀態
    const powerText = this.player.power === 'fire' ? '火焰花' :
                      this.player.power === 'ice' ? '冰凍花' : '無';
    ctx.fillText(`技能 ${powerText}`, 540, 32);
    ctx.textAlign = 'right';
    ctx.fillText('第 1 關', this.canvas.width - 20, 32);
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