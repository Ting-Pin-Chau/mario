// 敵人：蘑菇怪（Goomba）、烏龜（Koopa，被踩變龜殼、可踢）
// 冰凍機制：被冰球命中→進入冰凍狀態（停止移動、外觀變冰塊），可被踩碎或自動解凍
class Enemy {
  constructor(x, y, w, h) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.vx = -CONFIG.ENEMY.WALK_SPEED; // 初始往左走
    this.vy = 0;
    this.alive = true;
    this.onGround = false;
    this.walkPhase = 0;
    this.landTime = 0;
    this.spin = 0;
    this.squishTimer = 0; // 被踩後 flattening 的計時
    this.frozen = false;      // 是否被冰凍
    this.frozenTimer = 0;     // 冰凍剩餘時間（秒）
  }

  // 冰凍敵人：停止移動、進入冰凍狀態
  freeze() {
    if (this.frozen) return false; // 已經冰凍了
    this.thawSpeed = this.vx;
    this.frozen = true;
    this.frozenTimer = CONFIG.ICE.FREEZE_DURATION;
    this.vx = 0;
    this.vy = 0;
    return true;
  }

  // 解凍
  thaw() {
    this.frozen = false;
    this.frozenTimer = 0;
    this.vx = this.thawSpeed;
  }

  // 踩碎冰凍敵人：回傳分數
  shatter() {
    this.alive = false;
    return CONFIG.ICE.SHATTER_SCORE;
  }

  // 通用物理：重力 + 地塊碰撞，撞牆或到邊緣就轉向
  walkStep(dt) {
    const oldX = this.x;
    const wasGrounded = this.onGround;
    this.vy += CONFIG.GRAVITY * dt;
    if (this.vy > CONFIG.MAX_FALL) this.vy = CONFIG.MAX_FALL;

    // 水平移動（撞牆轉向）
    this.x += this.vx * dt;
    let hits = LEVEL.solidsOverlap(this.x, this.y + 4, this.w, this.h - 8);
    if (hits.length > 0) {
      if (this.vx > 0) {
        const col = Math.min(...hits.map(h => h.col));
        this.x = col * CONFIG.TILE - this.w - 0.01;
      } else {
        const col = Math.max(...hits.map(h => h.col));
        this.x = (col + 1) * CONFIG.TILE + 0.01;
      }
      this.vx = -this.vx;
    }

    // 垂直移動
    const impact = this.vy;
    this.y += this.vy * dt;
    let grounded = false;
    hits = LEVEL.solidsOverlap(this.x + 2, this.y, this.w - 4, this.h);
    if (hits.length > 0) {
      if (this.vy > 0) {
        const row = Math.max(...hits.map(h => h.row));
        this.y = row * CONFIG.TILE - this.h - 0.01;
        this.vy = 0;
        grounded = true;
      } else {
        const row = Math.min(...hits.map(h => h.row));
        this.y = (row + 1) * CONFIG.TILE + 0.01;
        this.vy = 0;
      }
    }

    // 邊緣轉向：前方沒有地塊就轉彎（避免掉出平臺）
    this.onGround = grounded;
    this.turnAhead = 0;
    if (grounded) {
      const aheadX = this.vx > 0 ? this.x + this.w + 2 : this.x - 2;
      const col = Math.floor(aheadX / CONFIG.TILE);
      const row = Math.floor((this.y + this.h + 4) / CONFIG.TILE);
      if (!LEVEL.isSolid(col, row)) this.vx = -this.vx;
      else {
        // 只預告轉身姿勢。真正反向仍取決於原本的碰牆與邊緣判定。
        const dir = Math.sign(this.vx);
        const bodyRow = Math.floor((this.y + this.h/2)/CONFIG.TILE);
        for (let offset=1; offset<=7; offset++) {
          const next = Math.floor((aheadX + dir*offset)/CONFIG.TILE);
          if (!LEVEL.isSolid(next,row) || LEVEL.isSolid(next,bodyRow)) {
            this.turnAhead = (8-offset)/8;
            break;
          }
        }
      }
    }

    Motion.advance(this,dt,oldX,wasGrounded,impact,false);

    // 掉出地圖底部 → 移除
    if (this.y > LEVEL.height * CONFIG.TILE + 100) this.alive = false;
  }

  // 被踩：回傳分數
  stomped() { return 0; }

  // 是否會傷害玩家（側面接觸時）；冰凍中的敵人無害
  isHarmful() { return this.alive && this.squishTimer <= 0 && !this.frozen; }

  // 蘑菇怪與烏龜的轉身、踏步、騰空和落地共用相同的時序。
  motionPose() {
    if (!this.onGround) return this.vy < 0 ? 'up' : 'down';
    if (this.landTime > 0) return 'touch';
    return 'walk' + Math.floor(this.walkPhase*8);
  }

  drawWalk(ctx,x,y,kind,alpha) {
    const name = kind + (this.walkPhase < 0.5 ? 1 : 2);
    const img = PixelArt.sprite(name,'',false,this.motionPose(),false,Motion.sample(this,alpha,false));
    if (!img) return false;
    if (this.onGround) PixelArt.shadow(ctx,x,y+this.h,this.w);
    ctx.save();
    ctx.translate(x+this.w/2, y+this.h);
    ctx.scale(this.vx < 0 ? -1 : 1, 1);
    ctx.imageSmoothingEnabled = true;
    // 動作圖按兩倍像素繪製，鞋底對齊腳下地形。
    ctx.drawImage(img, -img.width/4, -img.height/2, img.width/2, img.height/2);
    ctx.restore();
    return true;
  }

  get dead() { return !this.alive; }
}

// 蘑菇怪：被踩就扁
class Goomba extends Enemy {
  constructor(x, y) {
    super(x, y, 28, 28);
  }

  update(dt) {
    if (this.frozen) {
      this.frozenTimer -= dt;
      if (this.frozenTimer <= 0) this.thaw();
      return;
    }
    if (this.squishTimer > 0) {
      this.squishTimer -= dt;
      if (this.squishTimer <= 0) this.alive = false;
      return;
    }
    this.walkStep(dt);
  }

  stomped() {
    if (this.frozen) {
      return this.shatter(); // 踩碎冰凍的蘑菇怪
    }
    this.squishTimer = 0.5;
    this.h = 14; // 扁掉
    return CONFIG.ENEMY.STOMP_SCORE;
  }

  draw(ctx, camX, alpha = 1) {
    const x = this.x - camX, y = this.y;
    if (this.frozen) {
      this.drawFrozen(ctx, x, y);
      return;
    }
    if (this.squishTimer > 0) {
      // 扁掉樣：用備用圖形
      ctx.fillStyle = '#8b4513';
      ctx.fillRect(x, y + this.h - 10, this.w, 10);
    } else {
      if (!this.drawWalk(ctx,x,y,'goomba',alpha)) {
        // 備用：佔位圖形
        ctx.fillStyle = '#8b4513';
        ctx.fillRect(x, y, this.w, this.h);
        ctx.fillStyle = '#fff';
        ctx.fillRect(x + 4, y + 6, 7, 8);
        ctx.fillRect(x + this.w - 11, y + 6, 7, 8);
        ctx.fillStyle = '#000';
        ctx.fillRect(x + 7, y + 9, 3, 4);
        ctx.fillRect(x + this.w - 9, y + 9, 3, 4);
      }
    }
  }

  // 冰凍外觀：冰塊包住敵人
  drawFrozen(ctx, x, y) {
    // 先畫本體（半透明）
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#8b4513';
    ctx.fillRect(x, y, this.w, this.h);
    ctx.globalAlpha = 1;
    // 冰塊外殼
    ctx.fillStyle = 'rgba(127, 212, 255, 0.6)';
    ctx.fillRect(x - 2, y - 2, this.w + 4, this.h + 4);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 2, y - 2, this.w + 4, this.h + 4);
    // 冰晶高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(x + 2, y + 2, 4, 4);
  }
}

// 烏龜：被踩 → 龜殼（靜止）→ 可踢（移動）→ 殼消滅其他敵人
class Koopa extends Enemy {
  constructor(x, y) {
    super(x, y, 30, 40);
    this.state = 'walk'; // walk | shell（靜止殼）| shellMove（踢出的殼）
  }

  update(dt) {
    if (this.frozen) {
      this.frozenTimer -= dt;
      if (this.frozenTimer <= 0) this.thaw();
      return;
    }
    if (this.squishTimer > 0) {
      // 被龜殼撞飛：短時間後消失
      this.squishTimer -= dt;
      if (this.squishTimer <= 0) this.alive = false;
      return;
    }
    if (this.state === 'shell') {
      // 靜止的殼：不動，但被碰到會踢出去（邏輯在 game.js）
      this.vy += CONFIG.GRAVITY * dt;
      this.y += this.vy * dt;
      const hits = LEVEL.solidsOverlap(this.x + 2, this.y, this.w - 4, this.h);
      if (hits.length > 0 && this.vy > 0) {
        const row = Math.max(...hits.map(h => h.row));
        this.y = row * CONFIG.TILE - this.h - 0.01;
        this.vy = 0;
      }
      if (this.y > LEVEL.height * CONFIG.TILE + 100) this.alive = false;
      return;
    }

    if (this.state === 'shellMove') {
      // 踢出的殼：水平高速移動、撞牆反彈
      this.spin = (this.spin + this.vx*dt/12) % (2*Math.PI);
      this.vy += CONFIG.GRAVITY * dt;
      if (this.vy > CONFIG.MAX_FALL) this.vy = CONFIG.MAX_FALL;

      this.x += this.vx * dt;
      const hitsX = LEVEL.solidsOverlap(this.x, this.y + 4, this.w, this.h - 8);
      if (hitsX.length > 0) {
        if (this.vx > 0) {
          const col = Math.min(...hitsX.map(h => h.col));
          this.x = col * CONFIG.TILE - this.w - 0.01;
        } else {
          const col = Math.max(...hitsX.map(h => h.col));
          this.x = (col + 1) * CONFIG.TILE + 0.01;
        }
        this.vx = -this.vx; // 撞牆反彈
        SOUND.play('shell'); // 龜殼撞牆：清脆撞擊聲
      }

      this.y += this.vy * dt;
      const hitsY = LEVEL.solidsOverlap(this.x + 2, this.y, this.w - 4, this.h);
      if (hitsY.length > 0) {
        if (this.vy > 0) {
          const row = Math.max(...hitsY.map(h => h.row));
          this.y = row * CONFIG.TILE - this.h - 0.01;
          this.vy = 0;
        } else {
          const row = Math.min(...hitsY.map(h => h.row));
          this.y = (row + 1) * CONFIG.TILE + 0.01;
          this.vy = 0;
        }
      }

      if (this.y > LEVEL.height * CONFIG.TILE + 100) this.alive = false;
      return;
    }

    // walk：正常行走
    this.walkStep(dt);
  }

  stomped() {
    if (this.frozen) {
      return this.shatter(); // 踩碎冰凍的烏龜
    }
    if (this.state === 'walk') {
      // 第一次被踩：變成靜止龜殼
      this.state = 'shell';
      this.vx = 0;
      this.h = 26; // 殼比較扁
      this.y += 14;
      return CONFIG.ENEMY.STOMP_SCORE;
    }
    if (this.state === 'shell') {
      // 踩靜止的殼：直接踢出去（往玩家相反方向）
      this.kickShell(GAME.player.x < this.x ? 1 : -1);
      return CONFIG.ENEMY.STOMP_SCORE;
    }
    if (this.state === 'shellMove') {
      // 踩移動中的殼：讓它停下來
      this.state = 'shell';
      this.vx = 0;
      return CONFIG.ENEMY.STOMP_SCORE;
    }
    return 0;
  }

  // 踢龜殼：dir 為水平方向（1 右、-1 左）
  kickShell(dir) {
    this.state = 'shellMove';
    this.vx = dir * CONFIG.ENEMY.SHELL_SPEED;
  }

  // 龜殼撞到其它敵人 → 消滅它們（冰凍中的敵人會被殼撞碎）
  shellHitCheck(others) {
    if (this.state !== 'shellMove' || !this.alive || this.frozen || this.squishTimer > 0) return 0;
    let score = 0;
    for (const other of others) {
      if (other === this || !other.alive || other.squishTimer > 0) continue;
      if (this.overlaps(other)) {
        SOUND.play('shell'); // 龜殼撞擊敵人
        if (other.frozen) {
          // 龜殼撞碎冰凍敵人
          other.shatter();
          score += CONFIG.ENEMY.SHELL_KILL_SCORE;
        } else {
          other.squishTimer = 0.5;
          other.h = 14;
          score += CONFIG.ENEMY.SHELL_KILL_SCORE;
        }
      }
    }
    return score;
  }

  overlaps(o) {
    return this.x < o.x + o.w && this.x + this.w > o.x &&
           this.y < o.y + o.h && this.y + this.h > o.y;
  }

  isHarmful() {
    if (!this.alive) return false;
    if (this.frozen) return false;               // 冰凍中無害
    if (this.state === 'shell') return false;      // 靜止殼無害（碰它會踢）
    if (this.state === 'shellMove') return true;   // 移動中的殼會傷人
    return true;                                    // 行走中的烏龜：側面接觸會受傷（可從上面踩）
  }

  draw(ctx, camX, alpha = 1) {
    const x = this.x - camX, y = this.y;
    if (this.frozen) {
      this.drawFrozen(ctx, x, y);
      return;
    }
    if (this.state === 'walk') {
      if (!this.drawWalk(ctx,x,y,'koopa',alpha)) {
        // 備用：佔位圖形
        ctx.fillStyle = '#2e8b57';
        ctx.fillRect(x, y + 10, this.w, this.h - 10);
        ctx.fillStyle = '#90ee90';
        const headX = this.vx > 0 ? x + this.w - 14 : x;
        ctx.fillRect(headX, y, 14, 14);
        ctx.fillStyle = '#228b22';
        ctx.fillRect(x + 3, y + 14, this.w - 6, this.h - 18);
      }
    } else {
      // 殼紋按滾動距離旋轉，反彈後反轉。
      ctx.save();
      ctx.translate(x+this.w/2,y+this.h/2);
      ctx.scale(this.w/30,this.h/26);
      for (const [r,c] of [[13,'#122344'],[12,'#dfedff'],[10,'#126944']]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(0,0,r+2,r,0,0,Math.PI*2);
        ctx.fill();
      }
      ctx.rotate(this.spin);
      for (let i=0;i<5;i++) {
        ctx.fillStyle = '#78db49';
        ctx.fillRect(-2,-9,4,5);
        ctx.rotate(Math.PI*2/5);
      }
      ctx.fillStyle = '#35c16b';
      ctx.fillRect(-3,-3,6,6);
      ctx.restore();
    }
  }

  // 冰凍外觀：冰塊包住烏龜
  drawFrozen(ctx, x, y) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#2e8b57';
    ctx.fillRect(x, y, this.w, this.h);
    ctx.globalAlpha = 1;
    // 冰塊外殼
    ctx.fillStyle = 'rgba(127, 212, 255, 0.6)';
    ctx.fillRect(x - 2, y - 2, this.w + 4, this.h + 4);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 2, y - 2, this.w + 4, this.h + 4);
    // 冰晶高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(x + 2, y + 2, 4, 4);
  }
}