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
    this.maxBounces = kind === 'fire' ? CONFIG.PROJECTILE.FIRE_BOUNCES
                    : CONFIG.PROJECTILE.ICE_BOUNCES;
    this.gravityScale = kind === 'fire' ? CONFIG.PROJECTILE.FIRE_GRAVITY : 1;
    this.life = CONFIG.PROJECTILE.LIFETIME;
    this.dead = false;
  }

  update(dt) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }

    this.vy += CONFIG.GRAVITY * 0.9 * this.gravityScale * dt;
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

// 花朵／特殊道具：從火焰花塊／冰凍花塊／問號塊頂出，坐在塊上等玩家吃
// kind: 'fire' | 'ice' | 'penguin' | 'fly' | 'star'
class Flower {
  constructor(x, targetY, kind) {
    this.x = x;
    this.y = targetY + CONFIG.FLOWER.SIZE; // 從塊內開始冒出
    this.targetY = targetY;
    this.w = CONFIG.FLOWER.SIZE;
    this.h = CONFIG.FLOWER.SIZE;
    this.kind = kind;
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

    // 特殊道具（企鵝／飛行帽／星星）：各自的圖示
    if (this.kind === 'penguin' || this.kind === 'fly' || this.kind === 'star') {
      this.drawSpecial(ctx, cx, cy);
      return;
    }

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

  // 特殊道具圖示：企鵝＝黑白身體＋橘嘴；飛行帽＝棕帽＋風鏡；星星＝金色五角星
  drawSpecial(ctx, cx, cy) {
    if (this.kind === 'penguin') {
      ctx.fillStyle = '#1e3a5f';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0f4f8';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 5.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9f1a';
      ctx.fillRect(cx - 2, cy - 4, 5, 4); // 嘴
      ctx.fillStyle = '#000';
      ctx.fillRect(cx - 5, cy - 7, 2, 2);
      ctx.fillRect(cx + 3, cy - 7, 2, 2);
    } else if (this.kind === 'fly') {
      ctx.fillStyle = '#8b5a2b';
      ctx.beginPath();
      ctx.ellipse(cx, cy - 2, 10, 7, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(cx - 12, cy - 2, 24, 4); // 帽檐
      ctx.fillStyle = '#cfe8ff';
      ctx.fillRect(cx - 7, cy + 1, 14, 4);  // 風鏡
    } else {
      // 星星：金色五角＋閃爍
      const flash = Math.floor(this.t * 6) % 2 === 0;
      ctx.fillStyle = flash ? '#ffd700' : '#ffec6e';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 11 : 4.5;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

// 長大菇：從問號塊冒出後在地面行走，玩家碰到即收集
// 階段 1（emerging）：從塊內緩緩升起（此期間不可收集）
// 階段 2：重力＋水平行走，碰牆反向，走離塊邊會掉落；掉出關卡即移除
class Mushroom {
  constructor(x, targetY) {
    this.x = x;
    this.y = targetY + 24;    // 從塊內開始冒出
    this.targetY = targetY;   // 塊頂上的最終位置
    this.w = 24;
    this.h = 24;
    this.vx = 60;             // 行走速度（像素/秒）
    this.vy = 0;
    this.emerging = true;
    this.taken = false;
  }

  update(dt) {
    if (this.emerging) {
      this.y = Math.max(this.targetY, this.y - 60 * dt);
      if (this.y <= this.targetY) this.emerging = false;
      return;
    }
    const W = CONFIG.TILE;
    // 重力
    this.vy = Math.min(this.vy + CONFIG.GRAVITY * dt, CONFIG.MAX_FALL);
    // 水平移動：碰牆反向
    const nx = this.x + this.vx * dt;
    if (LEVEL.solidsOverlap(nx, this.y, this.w, this.h).length > 0) {
      this.vx = -this.vx;
    } else {
      this.x = nx;
    }
    // 垂直移動：落地停住
    const ny = this.y + this.vy * dt;
    if (this.vy > 0) {
      const hits = LEVEL.solidsOverlap(this.x, ny, this.w, this.h);
      if (hits.length > 0) {
        this.y = Math.min(...hits.map(h => h.row)) * W - this.h - 0.01;
        this.vy = 0;
      } else {
        this.y = ny;
      }
    } else {
      this.y = ny;
    }
    // 掉出關卡底部：移除
    if (this.y > LEVEL.height * W + 100) this.taken = true;
  }

  draw(ctx, camX) {
    const x = this.x - camX, y = this.y;
    const mushImg = ASSETS.get('mushroom');
    if (mushImg) {
      ctx.drawImage(mushImg, x, y, this.w, this.h);
    } else {
      // 備用：紅色菇＋白柄
      ctx.fillStyle = '#e52521';
      ctx.beginPath();
      ctx.arc(x + this.w / 2, y + this.h / 2 - 2, this.w / 2, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffe0c2';
      ctx.fillRect(x + 6, y + this.h / 2 - 2, this.w - 12, this.h / 2 + 2);
    }
  }
}