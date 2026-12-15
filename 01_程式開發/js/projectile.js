// 投射物：火球（可彈跳 5 次）／冰球（只彈跳 1 次），以及從花朵塊冒出的花朵
class Projectile {
  constructor(x, y, dir, kind) {
    this.x = x;
    this.y = y;
    this.w = 12;
    this.h = 12;
    this.dir = dir;                 // 1 右、-1 左
    this.kind = kind;               // 'fire' | 'ice'
    this.vx = dir * CONFIG.PROJECTILE.SPEED;
    this.vy = -100;                 // 發射時微微上飄
    this.bounces = 0;
    this.maxBounces = kind === 'fire' ? CONFIG.PROJECTILE.FIRE_BOUNCES : CONFIG.PROJECTILE.ICE_BOUNCES;
    this.life = CONFIG.PROJECTILE.LIFETIME;
    this.dead = false;
  }

  update(dt) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }

    this.vy += CONFIG.GRAVITY * 0.9 * dt;
    if (this.vy > CONFIG.MAX_FALL) this.vy = CONFIG.MAX_FALL;

    // 水平移動：撞牆或撞到側面地塊 → 消失
    this.x += this.vx * dt;
    if (LEVEL.solidsOverlap(this.x, this.y, this.w, this.h).length > 0) {
      this.dead = true;
      return;
    }

    // 垂直移動
    this.y += this.vy * dt;
    const hits = LEVEL.solidsOverlap(this.x, this.y, this.w, this.h);
    if (hits.length > 0) {
      if (this.vy > 0) {
        // 落地：還有彈跳次數就彈起，用完就消失
        const row = Math.max(...hits.map(h => h.row));
        this.y = row * CONFIG.TILE - this.h - 0.01;
        if (this.bounces < this.maxBounces) {
          this.bounces++;
          this.vy = -CONFIG.PROJECTILE.BOUNCE_VY;
        } else {
          this.dead = true;
        }
      } else {
        this.dead = true; // 撞到天花板
      }
    }

    // 掉出地圖 → 消失
    if (this.y > LEVEL.height * CONFIG.TILE + 60) this.dead = true;
  }

  draw(ctx, camX) {
    const cx = this.x + this.w / 2 - camX;
    const cy = this.y + this.h / 2;
    const r = this.w / 2;
    if (this.kind === 'fire') {
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#7fd4ff';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// 花朵：從火焰花塊／冰凍花塊頂出，坐在塊上等玩家吃
class Flower {
  constructor(x, targetY, kind) {
    this.x = x;
    this.y = targetY + CONFIG.FLOWER.SIZE; // 從塊內開始冒出
    this.targetY = targetY;
    this.w = CONFIG.FLOWER.SIZE;
    this.h = CONFIG.FLOWER.SIZE;
    this.kind = kind;       // 'fire' | 'ice'
    this.t = 0;             // 計時（浮動動效用）
    this.taken = false;
  }

  update(dt) {
    this.t += dt;
    // 緩慢從塊中冒出
    if (this.y > this.targetY) {
      this.y = Math.max(this.targetY, this.y - 70 * dt);
    }
  }

  get settled() { return this.y <= this.targetY + 0.01; }

  draw(ctx, camX) {
    const bob = this.settled ? Math.sin(this.t * 4) * 2 : 0;
    const cx = this.x + this.w / 2 - camX;
    const cy = this.y + this.h / 2 + bob;
    const petal = this.kind === 'fire' ? '#ff5a2c' : '#7fd4ff';
    const core = this.kind === 'fire' ? '#ffd23e' : '#ffffff';
    // 四片花瓣
    ctx.fillStyle = petal;
    ctx.beginPath();
    ctx.arc(cx - 6, cy, 6, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy, 6, 0, Math.PI * 2);
    ctx.arc(cx, cy - 6, 6, 0, Math.PI * 2);
    ctx.arc(cx, cy + 6, 6, 0, Math.PI * 2);
    ctx.fill();
    // 花心
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    // 葉子
    ctx.fillStyle = '#2e8b57';
    ctx.fillRect(cx - 2, this.y + this.h - 6, 4, 6);
  }
}