// 玩家角色：WASD 移動、跳躍、蹬牆緩降、蹬牆跳
class Player {
  constructor(x, y) {
    const P = CONFIG.PLAYER;
    this.x = x;
    this.y = y;
    this.w = P.WIDTH;
    this.h = P.HEIGHT;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.facing = 1;          // 1 右、-1 左
    this.coyote = 0;          // 離地寬容計時
    this.wallDir = 0;         // 0 無、-1 左邊有牆、1 右邊有牆
    this.wallSliding = false;
    this.wallJumpLock = 0;    // 蹬牆跳後鎖定水平操作的計時
    this.invincible = 0;      // 受傷後無敵計時
    this.dead = false;
  }

  update(dt, input) {
    const P = CONFIG.PLAYER;
    const level = LEVEL;

    this.coyote = Math.max(0, this.coyote - dt);
    this.invincible = Math.max(0, this.invincible - dt);
    this.wallJumpLock = Math.max(0, this.wallJumpLock - dt);

    // --- 水平移動 ---
    const left = input.isDown('left');
    const right = input.isDown('right');
    let dir = 0;
    if (left && !right) dir = -1;
    if (right && !left) dir = 1;

    if (this.wallJumpLock > 0) {
      // 蹬牆跳剛出去：維持水平速度，不給玩家轉彎（跳躍感才明顯）
      dir = 0;
    }

    const accel = this.onGround ? P.ACCEL : P.AIR_ACCEL;
    if (dir !== 0) {
      this.vx += dir * accel * dt;
      this.vx = Math.max(-P.SPEED, Math.min(P.SPEED, this.vx));
      this.facing = dir;
    } else {
      // 摩擦力減速
      const fr = P.FRICTION * dt * (this.onGround ? 1 : 0.3);
      if (Math.abs(this.vx) <= fr) this.vx = 0;
      else this.vx -= Math.sign(this.vx) * fr;
    }

    // --- 貼牆偵測（身體上、中、下三個點）---
    this.wallDir = 0;
    if (!this.onGround) {
      const probeY = [this.y + 6, this.y + this.h / 2, this.y + this.h - 6];
      for (const py of probeY) {
        const row = Math.floor(py / CONFIG.TILE);
        if (dir === -1 && level.isSolid(Math.floor((this.x - 2) / CONFIG.TILE), row)) { this.wallDir = -1; break; }
        if (dir === 1 && level.isSolid(Math.floor((this.x + this.w + 2) / CONFIG.TILE), row)) { this.wallDir = 1; break; }
      }
    }

    // --- 蹬牆緩降：空中、朝牆按、正在下落 → 限制下落速度 ---
    this.wallSliding =
      !this.onGround && this.wallDir !== 0 &&
      dir === this.wallDir && this.vy > 0;

    // --- 跳躍判定（含土狼時間、跳躍緩衝、蹬牆跳）---
    // 注意：緩衝只在「真的能跳」時才消耗，否則落地前按跳會失效
    const wantsWallJump = !this.onGround && this.wallDir !== 0 &&
                          this.vy > 0 && this.wallDir === dir;
    if (this.onGround || this.coyote > 0 || wantsWallJump) {
      if (input.consumeJump()) {
        if (wantsWallJump) {
          // 蹬牆跳：往反方向彈出
          this.vy = -P.WALL_JUMP_Y;
          this.vx = -this.wallDir * P.WALL_JUMP_X;
          this.wallJumpLock = P.WALL_JUMP_LOCK;
          this.facing = -this.wallDir;
          this.wallDir = 0;
        } else {
          // 一般跳躍
          this.vy = -P.JUMP_VELOCITY;
          this.coyote = 0;
        }
      }
    }

    // 放開跳躍鍵提前放開 → 縮短跳躍高度（手把感）
    if (!input.isDown('jump') && this.vy < -200) {
      this.vy = -200;
    }

    // 跳躍音效
    if (input.buffer.jump > 0 && this.onGround) {
      SOUND.play('jump');
    }

    // --- 重力與快速落下 ---
    let g = CONFIG.GRAVITY;
    if (input.isDown('down') && !this.onGround) g = CONFIG.FAST_FALL;
    this.vy += g * dt;

    let maxFall = CONFIG.MAX_FALL;
    if (this.wallSliding) maxFall = P.WALL_SLIDE_MAX; // 蹬牆時緩慢下降
    if (this.vy > maxFall) this.vy = maxFall;

    // --- 移動與碰撞（先 X 後 Y）---
    this.onGround = false;
    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt);

    if (this.onGround) this.coyote = P.COYOTE_TIME;
  }

  moveX(dx) {
    if (dx === 0) return;
    this.x += dx;
    const hits = LEVEL.solidsOverlap(this.x, this.y + 4, this.w, this.h - 8);
    if (hits.length > 0) {
      if (dx > 0) {
        const col = Math.min(...hits.map(h => h.col));
        this.x = col * CONFIG.TILE - this.w - 0.01;
      } else {
        const col = Math.max(...hits.map(h => h.col));
        this.x = (col + 1) * CONFIG.TILE + 0.01;
      }
      this.vx = 0;
    }
  }

  moveY(dy) {
    if (dy === 0) return;
    this.y += dy;
    const hits = LEVEL.solidsOverlap(this.x + 2, this.y, this.w - 4, this.h);
    if (hits.length > 0) {
      if (dy > 0) {
        // 落地
        const row = Math.max(...hits.map(h => h.row));
        this.y = row * CONFIG.TILE - this.h - 0.01;
        this.vy = 0;
        this.onGround = true;
      } else {
        // 頭頂到地塊：若為問號塊則頂出金幣
        const row = Math.min(...hits.map(h => h.row));
        this.y = (row + 1) * CONFIG.TILE + 0.01;
        this.vy = 0;
        const col = Math.floor((this.x + this.w / 2) / CONFIG.TILE);
        if (LEVEL.bumpQuestion(col, row)) {
          GAME.onQuestionBlock(col, row);
        }
      }
    }
  }

  hurt() {
    if (this.invincible > 0) return false;
    this.invincible = CONFIG.PLAYER.INVINCIBLE_TIME;
    return true;
  }

  draw(ctx, camX) {
    // 無敵時閃爍
    if (this.invincible > 0 && Math.floor(this.invincible * 10) % 2 === 0) return;
    const x = this.x - camX, y = this.y;

    // 選擇精靈圖
    let imgName = 'marioStand';
    if (!this.onGround) {
      imgName = 'marioJump';
    } else if (Math.abs(this.vx) > 20) {
      // 跑步動畫：3 幀循環
      const frame = Math.floor(performance.now() / 100) % 3;
      imgName = ['marioRun1', 'marioRun2', 'marioRun3'][frame];
    }

    const img = ASSETS.get(imgName);
    if (img) {
      // 繪製精靈圖（縮放至角色大小）
      ctx.save();
      if (this.facing === -1) {
        // 向左：翻轉
        ctx.translate(x + this.w, y);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, this.w, this.h);
      } else {
        ctx.drawImage(img, x, y, this.w, this.h);
      }
      ctx.restore();
    } else {
      // 備用：佔位圖形
      ctx.fillStyle = '#e52521';
      ctx.fillRect(x + 2, y + 10, this.w - 4, this.h - 10);
      ctx.fillStyle = '#e52521';
      ctx.fillRect(x, y, this.w, 10);
      ctx.fillStyle = '#ffccaa';
      ctx.fillRect(x + 4, y + 10, this.w - 8, 12);
    }

    // 蹬牆狀態提示（半透明藍色光暈）
    if (this.wallSliding) {
      ctx.fillStyle = 'rgba(100, 180, 255, 0.5)';
      ctx.fillRect(x - 2, y - 2, this.w + 4, this.h + 4);
    }
  }
}
