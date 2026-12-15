// 玩家角色：WASD 移動、跳躍、蹬牆緩降、蹬牆跳、火焰花／冰凍花技能
class Player {
  constructor(x, y) {
    const P = CONFIG.PLAYER;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.facing = 1;          // 1 右、-1 左
    this.coyote = 0;          // 離地寬容計時
    this.wallDir = 0;         // 0 無、-1 左邊有牆、1 右邊有牆
    this.wallSliding = false;
    this.wallJumpLock = 0;    // 蹬牆跳後鎖定水平操作的計時
    this.invincible = 0;      // 受傷後無敵計時
    this.form = 'small';      // 'small' | 'big'（小→大→變身 的形態梯度）
    this.power = 'small';     // 'small' | 'fire' | 'ice' | 'penguin' | 'fly'（技能＝變身）
    this.fireCooldown = 0;    // 發射火球／冰球的冷卻計時
    this.sliding = false;     // 企鵝：在雪地上高速滑行中
    this.flyBoostUsed = false;// 飛行帽：本次落地是否已用過上升助推（落地重置）
    this.starTimer = 0;       // 無敵星星：剩餘秒數（獨立計時，與形態無關）
    this.dead = false;
    // 初始為小形態
    this.w = P.SMALL_WIDTH;
    this.h = P.SMALL_HEIGHT;
  }

  // 吃到花朵：取得對應屬性並變身成大形態（花朵＝變身＋變大）
  getFlower(kind) {
    this.power = kind;
    this.sliding = false;
    this.flyBoostUsed = false;
    this.fireCooldown = 0;
    this.grow();
  }

  // 取得特殊道具（問號塊／商店裝備）：
  // 企鵝／飛行帽＝變身＋變大（與花朵相同梯度）；星星＝獨立計時，不影響形態
  getSpecial(kind) {
    if (kind === 'penguin' || kind === 'fly') {
      this.getFlower(kind);
    } else if (kind === 'star') {
      this.starTimer = CONFIG.STAR.DURATION;
    }
  }

  // 變大：小形態→大形態（腳錨定，往上長高）；已是大形態則不變
  grow() {
    if (this.form === 'big') return;
    const P = CONFIG.PLAYER;
    this.y -= P.HEIGHT - P.SMALL_HEIGHT;
    this.form = 'big';
    this.w = P.WIDTH;
    this.h = P.HEIGHT;
  }

  // 縮小：大形態→小形態（腳錨定，往下縮）；已是小形態則不變
  shrink() {
    if (this.form === 'small') return;
    const P = CONFIG.PLAYER;
    this.y += P.HEIGHT - P.SMALL_HEIGHT;
    this.form = 'small';
    this.w = P.SMALL_WIDTH;
    this.h = P.SMALL_HEIGHT;
  }

  // 嘗試發射火球／冰球（回傳 Projectile 或 null）
  // 飛行帽：技能鍵＝起飛（不發射彈幕，回傳 null）；企鵝：發射冰球
  tryFire() {
    if (this.power === 'small' || this.power === 'fly') return null;
    if (this.fireCooldown > 0) return null;
    this.fireCooldown = CONFIG.PLAYER.FIRE_COOLDOWN;
    const kind = this.power === 'penguin' ? 'ice' : this.power;
    const x = this.facing > 0 ? this.x + this.w : this.x - 12;
    const y = this.y + this.h * 0.35;
    return new Projectile(x, y, this.facing, kind);
  }

  // 飛行帽起飛：每次落地只有一次上升助推（落地後重置）
  flyTakeoff() {
    if (this.flyBoostUsed) return;
    this.flyBoostUsed = true;
    this.coyote = 0;
    this.vy = -CONFIG.FLY.LIFT_VELOCITY;
    this.onGround = false;
  }

  // 腳下是否為雪地（企鵝滑行判定）：檢查腳底兩格下方是否為 snow 地塊
  onSnow() {
    if (LEVELS[LEVEL.currentIndex].ice) {
      const tile = LEVEL.tileAt(Math.floor((this.x + this.w / 2) / CONFIG.TILE),
        Math.floor((this.y + this.h + 2) / CONFIG.TILE));
      return tile.type === 'solid';
    }
    const W = CONFIG.TILE;
    const row = Math.floor((this.y + this.h + 2) / W);
    const c0 = Math.floor((this.x + 2) / W);
    const c1 = Math.floor((this.x + this.w - 2) / W);
    for (let c = c0; c <= c1; c++) {
      if (LEVEL.tileAt(c, row).type === 'snow') return true;
    }
    return false;
  }

  update(dt, input) {
    const P = CONFIG.PLAYER;
    const level = LEVEL;

    this.coyote = Math.max(0, this.coyote - dt);
    this.invincible = Math.max(0, this.invincible - dt);
    this.wallJumpLock = Math.max(0, this.wallJumpLock - dt);
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.starTimer = Math.max(0, this.starTimer - dt);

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

    // --- 企鵝滑行：在雪地上、按住左／右＋按一次 S → 持續高速滑行 ---
    if (this.power === 'penguin' && !this.sliding &&
        this.onGround && dir !== 0 && this.onSnow() && input.consume('down')) {
      this.sliding = true;
      this.facing = dir;
    }

    if (this.sliding) {
      // 滑行中：固定高速，按左／右僅轉彎（操控方向）
      if (dir !== 0) this.facing = dir;
      this.vx = this.facing * CONFIG.PENGUIN.SLIDE_SPEED;
    } else {
      const accel = this.onGround ? P.ACCEL : P.AIR_ACCEL;
      if (dir !== 0) {
        this.vx += dir * accel * dt;
        this.vx = Math.max(-P.SPEED, Math.min(P.SPEED, this.vx));
        this.facing = dir;
      } else {
        // 摩擦力減速
        const ice = LEVELS[level.currentIndex].ice;
        const fr = P.FRICTION * dt * (this.onGround ? (ice ? 0.24 : 1) : 0.3);
        if (Math.abs(this.vx) <= fr) this.vx = 0;
        else this.vx -= Math.sign(this.vx) * fr;
      }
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
    // 按住跳躍鍵可連續跳：「剛按下」或「仍按著」都能觸發，落地瞬間會自動再跳
    const jumpHeld = input.isDown('jump');
    const wantsWallJump = !this.onGround && this.wallDir !== 0 &&
                          this.vy > 0 && this.wallDir === dir;
    if (this.onGround || this.coyote > 0 || wantsWallJump) {
      if (input.consumeJump() || jumpHeld) {
        this.sliding = false; // 企鵝：按 W 跳躍 → 結束滑行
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
        SOUND.play('jump');
      }
    }

    // 放開跳躍鍵提前放開 → 縮短跳躍高度（手把感；按住則維持完整跳躍並連續跳）
    if (!this.flyBoostUsed && !input.isDown('jump') && this.vy < -200) {
      this.vy = -200;
    }

    // --- 重力與快速落下 ---
    const fast = input.isDown('down') && !this.onGround && this.vy >= 0;
    this.vy += CONFIG.GRAVITY * (fast ? 2 : 1) * dt;
    let maxFall = fast ? CONFIG.FAST_FALL : CONFIG.MAX_FALL;
    if (this.wallSliding) maxFall = P.WALL_SLIDE_MAX; // 蹬牆時緩慢下降
    // 飛行帽：上升助推用過且已離地 → 滑翔緩降（限制下落速度）
    if (this.power === 'fly' && this.flyBoostUsed && !this.onGround) {
      maxFall = Math.min(maxFall, CONFIG.FLY.GLIDE_FALL_MAX);
    }
    if (this.vy > maxFall) this.vy = maxFall;

    // --- 移動與碰撞（先 X 後 Y）---
    this.onGround = false;
    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt);

    if (this.onGround) this.coyote = P.COYOTE_TIME;

    // 企鵝滑行結束判定：離地、或腳下不再是雪地 → 結束滑行
    if (this.sliding && (this.power !== 'penguin' || !this.onGround || !this.onSnow())) {
      this.sliding = false;
    }
  }

  moveX(dx) {
    if (dx === 0) return;
    this.x = Math.max(0, Math.min(LEVEL.width * CONFIG.TILE - this.w, this.x + dx));
    let hits = LEVEL.solidsOverlap(this.x, this.y + 4, this.w, this.h - 8);
    if (hits.length === 0) return;

    // 企鵝滑行：側面撞磚塊 → 撞碎磚塊並持續滑行；撞其他牆 → 結束滑行
    if (this.sliding) {
      const bricks = hits.filter(h => LEVEL.tileAt(h.col, h.row).type === 'brick');
      if (bricks.length > 0) {
        for (const h of bricks) GAME.onBrickBump(h.col, h.row, true);
        hits = hits.filter(h => LEVEL.isSolid(h.col, h.row));
        if (hits.length === 0) return; // 磚塊全碎：繼續滑行
      }
      this.sliding = false;
    }

    if (dx > 0) {
      const col = Math.min(...hits.map(h => h.col));
      this.x = col * CONFIG.TILE - this.w - 0.01;
    } else {
      const col = Math.max(...hits.map(h => h.col));
      this.x = (col + 1) * CONFIG.TILE + 0.01;
    }
    this.vx = 0;
  }

  moveY(dy) {
    if (dy === 0) return;
    this.y += dy;
    const hits = LEVEL.solidsOverlap(this.x + 2, this.y, this.w - 4, this.h);
    if (hits.length > 0) {
      if (dy > 0) {
        // 落地
        const row = Math.min(...hits.map(h => h.row));
        this.y = row * CONFIG.TILE - this.h - 0.01;
        this.vy = 0;
        this.onGround = true;
        this.flyBoostUsed = false; // 飛行帽：落地重置上升助推
      } else {
        // 頭頂到地塊：頂特殊塊（問號塊→金幣、火焰花塊／冰凍花塊→花朵）
        const row = Math.max(...hits.map(h => h.row));
        this.y = (row + 1) * CONFIG.TILE + 0.01;
        this.vy = 0;
        const col = Math.floor((this.x + this.w / 2) / CONFIG.TILE);
        const base = LEVEL.bumpBlock(col, row);
        if (base === 'question') {
          GAME.onQuestionBlock(col, row);
        } else if (base === 'fireBlock' || base === 'iceBlock') {
          GAME.onFlowerBlock(col, row, base === 'fireBlock' ? 'fire' : 'ice');
        } else if (base === 'brick') {
          // 磚塊：大形態／飛行帽狀態 → 撞碎；小形態 → 只晃動不碎
          const canBreak = this.form === 'big' || this.power === 'fly';
          GAME.onBrickBump(col, row, canBreak);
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
    // 無敵時閃爍：在無敵時間（1 秒）內正好閃爍 3 次
    if (this.invincible > 0 &&
        Math.floor(this.invincible / CONFIG.PLAYER.INVINCIBLE_TIME * 6) % 2 === 0) return;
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

      // 能力色調疊加（火焰花＝橘紅光暈、冰凍花＝冰藍光暈、企鵝＝深藍身體＋白肚皮）
      if (this.power === 'fire') {
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#ff7a1a';
        ctx.fillRect(x, y, this.w, this.h);
        ctx.restore();
      } else if (this.power === 'ice') {
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#59c2e8';
        ctx.fillRect(x, y, this.w, this.h);
        ctx.restore();
      } else if (this.power === 'penguin') {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#1e3a5f';
        ctx.fillRect(x, y, this.w, this.h);
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#f0f4f8';
        ctx.fillRect(x + this.w * 0.22, y + this.h * 0.35, this.w * 0.56, this.h * 0.62);
        ctx.restore();
        // 橘色嘴巴（朝面向方向）
        ctx.fillStyle = '#ff9f1a';
        const beakX = this.facing === 1 ? x + this.w - 2 : x - 6;
        ctx.fillRect(beakX, y + this.h * 0.22, 8, 5);
      }
    } else {
      // 備用：佔位圖形（依能力變色）
      let body = '#e52521';
      if (this.power === 'fire') body = '#ff7a1a';
      if (this.power === 'ice') body = '#59c2e8';
      ctx.fillStyle = body;
      ctx.fillRect(x + 2, y + 10, this.w - 4, this.h - 10);
      ctx.fillStyle = body;
      ctx.fillRect(x, y, this.w, 10);
      ctx.fillStyle = '#ffccaa';
      ctx.fillRect(x + 4, y + 10, this.w - 8, 12);
      ctx.fillStyle = '#000';
      const eyeX = this.facing === 1 ? x + this.w - 10 : x + 6;
      ctx.fillRect(eyeX, y + 12, 4, 6);
    }

    // 飛行帽：棕色飛行帽＋風鏡（精靈圖與備用圖都套用的外掛圖形）
    if (this.power === 'fly') {
      ctx.fillStyle = '#8b5a2b';
      ctx.fillRect(x + 2, y - 5, this.w - 4, 9);   // 帽頂
      ctx.fillRect(x - 2, y + 2, this.w + 4, 3);   // 帽檐
      ctx.fillStyle = '#cfe8ff';
      ctx.fillRect(x + 3, y + 5, this.w - 6, 3);   // 風鏡
    }

    // 無敵星星：金色閃爍光環（獨立於形態）
    if (this.starTimer > 0) {
      const flash = Math.floor(performance.now() / 100) % 2 === 0;
      ctx.save();
      ctx.globalAlpha = flash ? 0.6 : 0.3;
      ctx.strokeStyle = '#ffd700';
      ctx.lineWidth = 3;
      ctx.strokeRect(x - 3, y - 3, this.w + 6, this.h + 6);
      ctx.restore();
    }

    // 企鵝滑行：白色速度線（拖在身后）
    if (this.sliding) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2;
      const back = -this.facing; // 身後的延伸方向
      for (let i = 1; i <= 3; i++) {
        const ly = y + this.h * (0.25 + i * 0.22);
        const lx = this.facing === 1 ? x - 4 : x + this.w + 4;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + back * (6 + i * 3), ly);
        ctx.stroke();
      }
    }

    // 蹬牆狀態提示（半透明藍色光暈）
    if (this.wallSliding) {
      ctx.fillStyle = 'rgba(100, 180, 255, 0.5)';
      ctx.fillRect(x - 2, y - 2, this.w + 4, this.h + 4);
    }
  }
}