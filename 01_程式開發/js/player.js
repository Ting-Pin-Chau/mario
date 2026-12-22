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
    const shot=Core.api.shot(Core.item(this.power),this.fireCooldown);
    if (!shot) return null;
    this.fireCooldown=CONFIG.PLAYER.FIRE_COOLDOWN;
    const kind=shot===1?'fire':'ice';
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
    const P = CONFIG.PLAYER;
    Core.move(this, input, dt);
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
    Core.load(this);
    if(Core.api.horizontal(dx,LEVEL.width*CONFIG.TILE,this.sliding)) this.sliding=false;
    Core.store(this);
  }

  moveY(dy) {
    Core.load(this);
    const row=Core.api.vertical(dy);
    Core.store(this);
    if(row>=0) {
      if(dy>0) {
        this.onGround=true;
        this.flyBoostUsed=false;
      } else {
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