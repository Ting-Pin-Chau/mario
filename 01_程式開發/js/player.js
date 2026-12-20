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
    this.walkPhase = 0;
    this.landTime = 0;
    this.pivot = false;
    this.blinkClock = 0;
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
    SOUND.play('fly');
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
    this.blinkClock = (this.blinkClock + dt) % 3.8;
    const grounded = this.onGround;
    const oldX = this.x;
    const oldVX = this.vx;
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
      SOUND.play('slide');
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

    // 反向加速恰好停在零的那一幀保持側身，不插入正面待機圖。
    this.pivot = dir * oldVX < 0 && Math.abs(this.vx) < 0.001;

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
        SOUND.play(wantsWallJump ? 'walljump' : 'jump');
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
    const impact = this.vy;
    this.moveY(this.vy * dt);
    Motion.advance(this,dt,oldX,grounded,impact,true);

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
        if (base) SOUND.play('bump'); // 頭頂撞到特殊塊：悶響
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

  // 與 Motion.sample 相同的 1/48 相位量化與 12 格步態索引，跑步圖不會落後實際步伐一格。
  strideIndex() {
    return Math.floor((Math.round(this.walkPhase*48)%48)/4);
  }

  motionPose() {
    if (this.onGround) {
      if (this.sliding) return 'slide';
      // 前段深屈膝、後段回正；切換點跟著 Motion.landing，緩衝尾段不再突然換姿勢。
      if (this.landTime > 0) return this.landTime > Motion.landing*0.4 ? 'land' : 'recover';
      if (this.pivot || this.vx*this.facing < 0) return 'brake';
      return this.vx !== 0 ? 'run'+this.strideIndex() : '';
    }
    if (this.wallSliding && this.wallDir && this.vy >= 0) return 'wall';
    if (this.flyBoostUsed && this.power === 'fly' && this.vy >= 0) {
      return Math.floor(this.blinkClock*7)%2 ? 'glide' : 'soar';
    }
    // 分級取相鄰 arc 關鍵速度（-660/-435/-200/0/240/570）的中點，六段停留更平均。
    if (this.vy < -540) return 'launch';
    if (this.vy < -320) return 'rise';
    if (this.vy < -100) return 'tuck';
    if (this.vy < 120) return 'apex';
    return this.vy < 405 ? 'fall' : 'drop';
  }

  draw(ctx, camX, alpha = 1) {
    // 無敵時閃爍：在無敵時間（1 秒）內正好閃爍 3 次
    if (this.invincible > 0 &&
        Math.floor(this.invincible / CONFIG.PLAYER.INVINCIBLE_TIME * 6) % 2 === 0) return;
    const x = this.x - camX, y = this.y;

    const pose = this.motionPose();
    // 12 格步態對應三張跑圖：接觸與伸展各停留兩格，左右擺幅較容易讀出。
    const frame = [1,2,3,3,2,1,1,2,3,3,2,1][this.strideIndex()];
    const name = !this.onGround ? 'marioJump' : pose.startsWith('run') ? 'marioRun'+frame : 'marioStand';
    // 過彎煞車時按實際速度決定側臉方向，瞄準與碰撞仍由原本的物理狀態決定。
    const moving = !this.pivot && this.vx !== 0;
    const side = !!pose && (moving || this.pivot || this.sliding || pose === 'wall');
    const direction = moving ? Math.sign(this.vx) : this.facing;
    const motion = pose ? Motion.sample(this,alpha,true) : null;
    const img = PixelArt.sprite(name, this.power, !pose && this.blinkClock > 3.68, pose, side, motion, this.form);
    if (img) {
      const w = this.w + 4;
      const h = this.h;
      const extraX = pose ? w*PixelArt.padX/52 : 0;
      const extraY = pose ? h*PixelArt.padY/88 : 0;
      // 落地時鞋邊揚起短塵：擴散用 easeOut、透明度平方淡出，緩衝尾段更平順；只影響繪圖。
      if (this.landTime > 0 && ctx.fillRect) {
        const t = 1 - this.landTime/Motion.landing;
        const fade = Math.max(0, this.landTime/Motion.landing);
        const spread = t*(2-t);
        const strength = Math.min(1, this.impact || 1);
        ctx.save();
        ctx.globalAlpha = 0.42 * fade * fade * (0.55 + 0.45*strength);
        ctx.fillStyle = '#e8f4e1';
        for (const s of [-1,1]) {
          const dx = x + this.w/2 + s*(this.w*0.32 + 3 + spread*10);
          const dy = y + this.h - 3 - Math.round(spread*2);
          ctx.fillRect(dx-2, dy, 4+Math.round(spread*4), 2);
          ctx.fillRect(dx+s*3, dy-3-Math.round(spread*2), 2, 2);
        }
        ctx.restore();
      }
      if (this.onGround) PixelArt.shadow(ctx, x, y+this.h, this.w);
      ctx.save();
      ctx.translate(x + this.w/2, y + this.h);
      ctx.scale(direction, 1);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, -w/2-extraX, -h-extraY, w+2*extraX, h+extraY);
      ctx.restore();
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
      const eyeX = direction === 1 ? x + this.w - 10 : x + 6;
      ctx.fillRect(eyeX, y + 12, 4, 6);
    }

    // 星光沿輪廓環繞，讓表情與服裝保持可見。
    if (this.starTimer > 0) {
      for (let i=0; i<5; i++) {
        const angle = this.starTimer * 4 + i * Math.PI * 0.4;
        const px = x + this.w/2 + Math.cos(angle) * (this.w/2+5);
        const py = y + this.h/2 + Math.sin(angle) * (this.h/2+3);
        ctx.fillStyle = '#ffb521';
        ctx.fillRect(px-3,py-1,7,3);
        ctx.fillRect(px-1,py-3,3,7);
        ctx.fillStyle = '#fffeaf';
        ctx.fillRect(px-1,py-1,3,3);
      }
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
      ctx.fillRect(x + (this.wallDir > 0 ? this.w : -3), y+4, 3, this.h-8);
    }
  }
}