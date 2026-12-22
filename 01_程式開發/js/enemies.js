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
  waiting(dt) {
    switch(Core.api.enemyState(this.frozen,this.frozenTimer,this.squishTimer,dt)) {
      case 1: this.frozenTimer-=dt; return true;
      case 2: this.thaw(); return true;
      case 3: this.squishTimer-=dt; return true;
      case 4: this.squishTimer-=dt; this.alive=false; return true;
      default: return false;
    }
  }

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
    const impact = Core.walk(this,dt);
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
    if(this.waiting(dt)) return;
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
    if(this.waiting(dt)) return;
    if (this.state==='shell' || this.state==='shellMove') {
      const moving=this.state==='shellMove';
      if(moving) this.spin=(this.spin+this.vx*dt/12)%(2*Math.PI);
      Core.load(this);
      const flags=Core.api.shell(dt,moving,LEVEL.height*CONFIG.TILE);
      Core.store(this);
      if(flags&1) SOUND.play('shell');
      if(flags&2) this.alive=false;
      return;
    }
    this.walkStep(dt);
  }

  stomped() {
    const state=['walk','shell','shellMove'].indexOf(this.state);
    switch(Core.api.stomp(this.frozen,state)) {
      case 1: return this.shatter();
      case 2: this.state='shell'; this.vx=0; this.h=26; this.y+=14; break;
      case 3: this.kickShell(GAME.player.x<this.x?1:-1); break;
      case 4: this.state='shell'; this.vx=0; break;
      default: return 0;
    }
    return CONFIG.ENEMY.STOMP_SCORE;
  }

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
    return !!Core.api.overlap(this.x,this.y,this.w,this.h,o.x,o.y,o.w,o.h);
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