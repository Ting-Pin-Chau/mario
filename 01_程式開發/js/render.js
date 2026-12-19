// 主題配色：每關地塊／磚塊的色調（theme 1 草原＝原始棕／綠，不做色調）
// tint：疊加在 ground／brick 圖片上的色調（半透明覆蓋）；fallback：圖片載入失敗時的程序繪製色
const THEMES = {
  1: { tint: null,                            fallback: '#c84c0c', fallbackTop: '#e07840' }, // 草原：棕／綠
  2: { tint: '#e8c170', alpha: 0.55,          fallback: '#d9b36a', fallbackTop: '#e8cd8f' }, // 沙漠：砂黃
  3: { tint: '#dcefff', alpha: 0.60,          fallback: '#cfe8f7', fallbackTop: '#e8f6ff' }, // 雪地：白／藍
  4: { tint: '#e6f2ff', alpha: 0.50,          fallback: '#dceafa', fallbackTop: '#f2faff' }, // 空中：淡白／藍
  5: { tint: '#5a5a72', alpha: 0.60,          fallback: '#4a4a5e', fallbackTop: '#6a6a80' }  // 城堡：深灰／紫
};

// 色調圖片快取：把 ground／brick 圖預先調色成各主題版本（離線 canvas，只生成一次）
const TINT_CACHE = {};
function getTintedImg(name, theme) {
  const t = THEMES[theme];
  if (!t || !t.tint) return ASSETS.get(name); // 草原：直接用原圖
  const key = name + '|' + theme;
  if (TINT_CACHE[key]) return TINT_CACHE[key];
  const img = ASSETS.get(name);
  if (!img) return null;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cx = c.getContext('2d');
  cx.drawImage(img, 0, 0);
  cx.globalCompositeOperation = 'source-atop'; // 只染圖內不透明像素
  cx.globalAlpha = t.alpha;
  cx.fillStyle = t.tint;
  cx.fillRect(0, 0, c.width, c.height);
  TINT_CACHE[key] = c;
  return c;
}

// ============================================================
// 繪製模組：所有 render／畫面繪製方法（掛載到 GAME 物件）
// 依賴 game.js 先定義 GAME；index.html 需在其之後載入
// ============================================================
Object.assign(GAME, {
  render() {
    const ctx = this.ctx;
    const w = this.canvas.width, h = this.canvas.height;

    // 主選單：關卡選擇＋商店入口
    if (this.state === 'menu') {
      this.renderMenu(ctx);
      return;
    }

    // 商店：獨立頁面
    if (this.state === 'shop') {
      this.renderShop(ctx);
      return;
    }

    // 畫面震動：平移整個世界（HUD 不受影響），幅度隨時間線性衰減
    let sx = 0, sy = 0;
    if (this.shakeTimer > 0) {
      const scale = this.shakeTimer / this.shakeDur;
      sx = (Math.random() * 2 - 1) * this.shakeMag * scale;
      sy = (Math.random() * 2 - 1) * this.shakeMag * scale;
    }

    ctx.save();
    ctx.translate(sx, sy);

    // 天空（依關卡顏色）
    ctx.fillStyle = LEVEL.getSkyColor();
    ctx.fillRect(-16, -16, w + 32, h + 32);

    // 背景裝飾（山、雲、灌木）
    this.renderBackground(ctx);

    this.renderTiles(ctx);
    // 水管方向提示箭頭（畫在地磚之上、角色之下）
    this.renderPipeHints(ctx);
    // 城堡關：弔掛火把（畫在地磚之上、角色之下）
    if (this.isCastleLevel()) this.renderCastleTorches(ctx);
    this.renderCoins(ctx);
    this.renderPopItems(ctx);
    this.renderFlag(ctx);
    for (const f of this.flowers) f.draw(ctx, this.camX);
    for (const m of this.mushrooms) m.draw(ctx, this.camX);
    for (const p of this.projectiles) p.draw(ctx, this.camX);
    for (const e of this.enemies) e.draw(ctx, this.camX);
    this.player.draw(ctx, this.camX);
    this.renderDebris(ctx);
    this.renderFloatTexts(ctx);
    // 城堡關：暗角漸暈＋血紅脈動＋餘燼粒子（蓋在角色上、HUD 下）
    if (this.isCastleLevel()) {
      this.renderCastleVignette(ctx);
      this.renderCastleParticles(ctx);
    }

    // 水管傳送淡入淡出
    if (this.state === 'transitioning') {
      const alpha = this.transitionPhase === 'fadeout'
        ? 1 - (this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME)
        : this.transitionTimer / CONFIG.PIPE.TRANSITION_TIME;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    ctx.restore(); // 世界繪製結束：HUD 與覆蓋層不受震動影響

    this.renderHUD(ctx);

    if (this.state === 'gameover') this.renderOverlay(ctx, '遊戲結束', '按 W 或 空白鍵 重新開始｜ESC 回主選單');
    if (this.state === 'clear') this.renderOverlay(ctx, '關卡完成!', `得分：${this.score} 按 W 或 空白鍵 再玩一次｜ESC 回主選單`);

    // 暫停覆蓋層（最後繪製，蓋在所有元素上）
    if (this.paused) this.renderPauseOverlay(ctx);
  },

  // 暫停畫面：半透明黑底＋提示文字（P 繼續、ESC 回主選單）
  renderPauseOverlay(ctx) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暫停', this.canvas.width / 2, this.canvas.height / 2 - 20);
    ctx.font = '22px sans-serif';
    ctx.fillText('按 P 繼續｜ESC 回主選單', this.canvas.width / 2, this.canvas.height / 2 + 30);
    ctx.textAlign = 'left';
  },

  // 主選單畫面：標題＋金幣＋關卡 1~5＋商店入口
  renderMenu(ctx) {
    const w = this.canvas.width, h = this.canvas.height;

    // 背景與地面
    ctx.fillStyle = '#5c94fc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c84c0c';
    ctx.fillRect(0, h - 56, w, 56);
    ctx.fillStyle = '#e07840';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x + 2, h - 54, 28, 6);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('超級瑪利歐', w / 2, 76);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`金幣：${SAVE.data.coins}`, w / 2, 112);

    // 選項列表
    const items = this.getMenuItems();
    const startY = 160;
    const rowH = 40;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const y = startY + i * rowH;
      const selected = i === this.menuCursor;

      if (selected) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(w / 2 - 230, y - 24, 460, 32);
      }

      let label;
      if (item.type === 'level') {
        label = item.label + (item.locked ? '（鎖定）' : '');
        ctx.fillStyle = item.locked ? '#b8b8b8' : '#fff';
      } else {
        // 商店欄：顯示目前裝備的能力
        const eqName = { mushroom: '長大菇', fire: '火焰花', ice: '冰凍花', penguin: '企鵝', fly: '飛行帽', star: '無敵星星' }[SAVE.data.equipped];
        label = eqName ? `商店（裝備中：${eqName}）` : '商店';
        ctx.fillStyle = '#ffe14d';
      }
      ctx.font = selected ? 'bold 21px sans-serif' : '19px sans-serif';
      ctx.fillText(label, w / 2, y);
    }

    // 提示訊息（購買／鎖定等）
    if (this.menuMsgTimer > 0) {
      ctx.fillStyle = '#ffe14d';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(this.menuMsg, w / 2, h - 96);
    }

    // 操作說明
    ctx.fillStyle = '#fff';
    ctx.font = '16px sans-serif';
    ctx.fillText('← → 選擇  W／空白鍵 確認', w / 2, h - 20);
    ctx.textAlign = 'left';
  },

  // 繪製磚塊碎片粒子（隨生命淡出）
  renderDebris(ctx) {
    for (const d of this.debris) {
      const alpha = Math.max(0, d.life / 0.6);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#b5651d';
      ctx.fillRect(d.x - d.size / 2 - this.camX, d.y - d.size / 2, d.size, d.size);
      ctx.globalAlpha = 1;
    }
  },

  renderBackground(ctx) {
    const W = CONFIG.TILE;
    const levelW = LEVEL.width * W;

    // 城堡關：深色城堡尖塔剪影取代山／雲／灌木（壓迫感）
    if (this.isCastleLevel()) {
      this.renderCastleBackground(ctx);
      return;
    }

    // 山（視差滾動，較慢）
    const mtImg = ASSETS.get('mountain');
    if (mtImg) {
      const parallax = this.camX * 0.3;
      for (let i = 0; i < 4; i++) {
        const mx = i * 500 - parallax % 2000;
        if (mx > -200 && mx < this.canvas.width + 100) {
          ctx.drawImage(mtImg, mx, this.canvas.height - 128 - 64, 128, 64);
        }
      }
    }

    // 雲朵（視差滾動）
    const cloudImg = ASSETS.get('cloud');
    if (cloudImg) {
      const parallax = this.camX * 0.4;
      for (let i = 0; i < 8; i++) {
        const cx = i * 280 - parallax % 2240;
        const x = ((cx % (this.canvas.width + 300)) + this.canvas.width + 300) % (this.canvas.width + 300) - 150;
        const y = 40 + (i % 3) * 50;
        ctx.drawImage(cloudImg, 0, 0, 128, 32, x, y, 128, 32);
      }
    }

    // 灌木（地面層，跟隨攝影機）
    const bushImg = ASSETS.get('bush');
    if (bushImg) {
      for (let i = 0; i < 10; i++) {
        const bx = i * 350 - this.camX;
        if (bx > -100 && bx < this.canvas.width + 50) {
          const by = (LEVEL.height - 2) * W - 24;
          ctx.drawImage(bushImg, 0, 0, 128, 16, bx, by, 128, 16);
        }
      }
    }
  },

  // ── 城堡關（L5）氛圍效果 ────────────────────────────────────────────
  isCastleLevel() {
    return (LEVELS[LEVEL.currentIndex] || {}).theme === 5;
  },

  // 城堡背景：兩層視差尖塔剪影＋微弱窗火（城堡深處的恐懼感）
  renderCastleBackground(ctx) {
    const h = this.canvas.height;
    const layers = [
      { parallax: 0.15, period: 1920, spacing: 340, color: '#251a33', hMin: 110, hVar: 60 },
      { parallax: 0.35, period: 1440, spacing: 260, color: '#191024', hMin: 70,  hVar: 50 },
    ];
    for (const L of layers) {
      const off = (this.camX * L.parallax) % L.period;
      const count = Math.ceil(this.canvas.width / L.spacing) + 2;
      for (let i = -1; i < count; i++) {
        const sx = i * L.spacing - off;
        if (sx < -160 || sx > this.canvas.width + 60) continue;
        const idx = ((i % 5) + 5) % 5; // 以索引決定固定變化
        const th = L.hMin + ((idx * 37) % 5) * (L.hVar / 5);
        const top = h - th;
        const tw = 84;
        ctx.fillStyle = L.color;
        ctx.fillRect(sx, top, tw, th);
        // 尖塔頂
        ctx.beginPath();
        ctx.moveTo(sx - 6, top);
        ctx.lineTo(sx + tw / 2, top - 40 - (idx % 2) * 18);
        ctx.lineTo(sx + tw + 6, top);
        ctx.closePath();
        ctx.fill();
        // 城垛
        for (let c = 0; c < 4; c++) ctx.fillRect(sx + 4 + c * 21, top - 8, 12, 8);
        // 微弱窗火：城堡深處有火光的暗示
        const wy = top + 24 + (idx % 3) * 18;
        ctx.fillStyle = `rgba(255, 120, 30, ${0.10 + 0.06 * Math.sin(this.fxTime * 1.3 + idx * 2.1)})`;
        ctx.fillRect(sx + tw / 2 - 4, wy, 8, 12);
      }
    }
  },

  // 環境粒子更新：餘燼（向上飄）＋灰燼（緩慢落下）
  updateCastleFx(dt) {
    this.fxTime += dt;
    // 生成：約每 0.09 秒一個，上限 70
    this.castleParticleTimer -= dt;
    while (this.castleParticleTimer <= 0) {
      this.castleParticleTimer += 0.09;
      if (this.castleParticles.length >= 70) continue;
      const isEmber = Math.random() < 0.55;
      const levelH = LEVEL.height * CONFIG.TILE;
      this.castleParticles.push({
        kind: isEmber ? 'ember' : 'ash',
        x: this.camX + Math.random() * this.canvas.width,
        y: isEmber ? levelH - 20 - Math.random() * 90 : Math.random() * levelH * 0.75,
        vx: (Math.random() - 0.5) * 14,
        vy: isEmber ? -(22 + Math.random() * 34) : 12 + Math.random() * 16,
        size: isEmber ? 1.6 + Math.random() * 1.8 : 1.2 + Math.random() * 1.4,
        life: 0,
        maxLife: isEmber ? 2.2 + Math.random() * 2.2 : 4 + Math.random() * 3,
        seed: Math.random() * Math.PI * 2,
      });
    }
    for (const p of this.castleParticles) {
      p.life += dt;
      p.x += (p.vx + Math.sin(this.fxTime * 1.8 + p.seed) * (p.kind === 'ember' ? 9 : 5)) * dt;
      p.y += p.vy * dt;
    }
    this.castleParticles = this.castleParticles.filter(p => p.life < p.maxLife);
  },

  // 火把位置：從天花板（最上方實心地磚）每 9 格弔掛一支（延遲計算＋快取）
  ensureCastleTorches() {
    if (this.castleTorches.length) return;
    const W = CONFIG.TILE;
    for (let col = 5; col < LEVEL.width - 3; col += 9) {
      let ceilRow = -1;
      for (let row = 0; row < 6; row++) {
        const t = LEVEL.tileAt(col, row).type;
        if (t === 'solid' || t === 'brick' || t === 'snow') { ceilRow = row; break; }
      }
      if (ceilRow >= 0) {
        this.castleTorches.push({
          x: col * W + W / 2,
          y: (ceilRow + 1) * W,
          phase: (col * 0.7) % (Math.PI * 2),
        });
      }
    }
  },

  // 弔掛火把：鐵鏈＋搖曳火焰＋光暈（程序繪製，雙頻不規則搖曳）
  renderCastleTorches(ctx) {
    this.ensureCastleTorches();
    const t = this.fxTime;
    for (const torch of this.castleTorches) {
      const x = torch.x - this.camX;
      if (x < -60 || x > this.canvas.width + 60) continue;
      const yTop = torch.y;
      // 鐵鏈
      ctx.strokeStyle = '#3a3a48';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, yTop);
      ctx.lineTo(x, yTop + 12);
      ctx.stroke();
      // 搖曳
      const sway = Math.sin(t * 2.1 + torch.phase) * 2;
      const fx = x + sway, fy = yTop + 14;
      // 閃爍強度
      const flick = 0.72 + 0.18 * Math.sin(t * 10.7 + torch.phase * 3) + 0.10 * Math.sin(t * 23.3 + torch.phase);
      // 光暈
      const g = ctx.createRadialGradient(fx, fy + 4, 2, fx, fy + 4, 52 * flick);
      g.addColorStop(0, `rgba(255, 150, 40, ${0.32 * flick})`);
      g.addColorStop(1, 'rgba(255, 110, 20, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 56, fy - 52, 112, 112);
      // 火把柄
      ctx.fillStyle = '#4a3222';
      ctx.fillRect(x - 2, yTop + 10, 5, 14);
      // 火焰外層（橘）
      ctx.fillStyle = `rgba(255, 110, 20, ${0.85 * flick})`;
      ctx.beginPath();
      ctx.ellipse(fx, fy + 2, 6 * flick + 2, 11 * flick + 3, 0, 0, Math.PI * 2);
      ctx.fill();
      // 火焰內層（黃）
      ctx.fillStyle = `rgba(255, 216, 90, ${0.9 * flick})`;
      ctx.beginPath();
      ctx.ellipse(fx, fy + 4, 3 * flick + 1, 6 * flick + 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // 暗角漸暈＋血紅邊緣脈動：心跳式「呼吸」，製造王關壓迫感
  renderCastleVignette(ctx) {
    const w = this.canvas.width, h = this.canvas.height;
    const pulse = 0.5 + 0.5 * Math.sin(this.fxTime * 1.5);
    // 黑色暗角
    let g = ctx.createRadialGradient(w / 2, h / 2, h * 0.32, w / 2, h / 2, h * 0.92);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, `rgba(4, 2, 10, ${0.60 + pulse * 0.12})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 血紅邊緣脈動
    g = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
    g.addColorStop(0, 'rgba(130, 10, 20, 0)');
    g.addColorStop(1, `rgba(150, 12, 24, ${0.10 + pulse * 0.13})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  },

  // 環境粒子繪製：餘燼亮橘隨上升淡出、灰燼灰白緩落
  renderCastleParticles(ctx) {
    for (const p of this.castleParticles) {
      const x = p.x - this.camX;
      if (x < -8 || x > this.canvas.width + 8) continue;
      const a = Math.max(0, 1 - p.life / p.maxLife);
      if (p.kind === 'ember') {
        ctx.fillStyle = `rgba(255, ${110 + Math.floor(100 * a)}, 30, ${0.85 * a})`;
        ctx.fillRect(x, p.y, p.size, p.size);
      } else {
        ctx.fillStyle = `rgba(170, 160, 175, ${0.38 * a})`;
        ctx.fillRect(x, p.y, p.size, p.size);
      }
    }
  },

  renderTiles(ctx) {
    const W = CONFIG.TILE;
    const c0 = Math.floor(this.camX / W);
    const c1 = Math.min(LEVEL.width - 1, Math.ceil((this.camX + this.canvas.width) / W));
    const theme = (LEVELS[LEVEL.currentIndex] || {}).theme || 1;
    const th = THEMES[theme] || THEMES[1];
    const groundImg = getTintedImg('ground', theme);
    const brickImg = getTintedImg('brick', theme);
    const questionImg = ASSETS.get('question');
    const usedImg = ASSETS.get('used');

    for (let row = 0; row < LEVEL.height; row++) {
      for (let col = c0; col <= c1; col++) {
        const t = LEVEL.tileAt(col, row);
        let x = col * W - this.camX, y = row * W;

        // 頂起動畫：向上偏移
        let wobbleBrick = false;
        if (t.type === 'bumping') {
          const anim = this.bumpAnims.find(a => a.col === col && a.row === row);
          if (anim) {
            // 0~0.15 秒上升，0.15~0.3 秒下降
            const progress = anim.timer / 0.3;
            const offset = progress < 0.5
              ? -12 * (progress / 0.5)
              : -12 * (1 - (progress - 0.5) / 0.5);
            y += offset;
            wobbleBrick = anim.revert === 'brick'; // 磚塊晃動動畫：仍畫磚塊
          }
        }

        if (t.type === 'solid') {
          // 底部兩列用地面材質，其餘（浮空平台）用磚塊材質
          const isGround = row >= LEVEL.height - 2;
          const solidImg = isGround ? groundImg : brickImg;
          if (solidImg) {
            ctx.drawImage(solidImg, x, y, W, W);
          } else {
            ctx.fillStyle = th.fallback;
            ctx.fillRect(x, y, W, W);
            ctx.fillStyle = th.fallbackTop;
            ctx.fillRect(x + 2, y + 2, W - 4, 6);
          }
        } else if (t.type === 'brick' || wobbleBrick) {
          // 可破壞磚塊：磚塊圖＋紅色調（與浮空平台區隔，提示「可撞碎」）
          if (brickImg) {
            ctx.drawImage(brickImg, x, y, W, W);
            ctx.globalAlpha = 0.30;
            ctx.fillStyle = '#c0392b';
            ctx.fillRect(x, y, W, W);
            ctx.globalAlpha = 1;
          } else {
            ctx.fillStyle = '#b03a2e';
            ctx.fillRect(x, y, W, W);
            ctx.fillStyle = '#d35445';
            ctx.fillRect(x + 2, y + 2, W - 4, 6);
            ctx.strokeStyle = '#7b241c';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 1, y + 1, W - 2, W - 2);
          }
        } else if (t.type === 'snow') {
          // 雪地塊：白雪＋藍影（企鵝滑行判定地塊）
          ctx.fillStyle = '#e8f4fc';
          ctx.fillRect(x, y, W, W);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 2, y + 2, W - 4, 8); // 頂層雪高光
          ctx.fillStyle = '#bcd8ea';
          ctx.fillRect(x + 2, y + W - 10, W - 4, 8); // 底部藍影
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + 6, y + 14, 3, 3); // 雪花點
          ctx.fillRect(x + 16, y + 18, 3, 3);
          ctx.fillRect(x + 24, y + 12, 3, 3);
          ctx.strokeStyle = '#a8c8e0';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, W - 1, W - 1);
        } else if (t.type === 'question' || t.type === 'bumping') {
          // 問號塊：黃色（維持經典顏色）
          if (questionImg) {
            ctx.drawImage(questionImg, x, y, W, W);
          } else {
            ctx.fillStyle = '#ffb42c';
            ctx.fillRect(x, y, W, W);
            ctx.fillStyle = '#7a4a00';
            ctx.font = 'bold 20px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('?', x + W / 2, y + W - 8);
          }
        } else if (t.type === 'fireBlock' || t.type === 'iceBlock') {
          // 火焰花塊／冰凍花塊：也顯示為黃色問號塊（經典瑪利歐風格）
          if (questionImg) {
            ctx.drawImage(questionImg, x, y, W, W);
          } else {
            ctx.fillStyle = '#ffb42c';
            ctx.fillRect(x, y, W, W);
            ctx.fillStyle = '#7a4a00';
            ctx.font = 'bold 20px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('?', x + W / 2, y + W - 8);
          }
        } else if (t.type === 'used') {
          if (usedImg) {
            ctx.drawImage(usedImg, x, y, W, W);
          } else {
            ctx.fillStyle = '#8a6d3b';
            ctx.fillRect(x, y, W, W);
          }
        } else if (t.type === 'pipe') {
          // 水管：綠色圓柱
          this.renderPipeTile(ctx, x, y, col, row, W);
        }
      }
    }
  },

  // 水管方向指示牌：在水管旁邊立一個小木牌，上面畫箭頭，告訴玩家要按哪個方向鍵
  renderPipeHints(ctx) {
    const W = CONFIG.TILE;
    for (const pipe of LEVEL.pipes) {
      // 只畫有目標（可傳送）的水管；出口水管不畫
      if (pipe.targetLevel === undefined && pipe.targetCol === undefined) continue;
      const dir = pipe.dir || 'down';
      const px = pipe.col * W - this.camX;
      const py = pipe.row * W;
      // 超出畫面不畫
      if (px < -W * 3 || px > this.canvas.width + W) continue;

      // 指示牌位置：水管左側，柱子插在水管底部（地面）
      const groundY = py + 2 * W;               // 水管底部＝地面
      const boardW = 30, boardH = 26;
      const boardX = px - W * 0.9 - boardW / 2; // 牌子中心在水管左側
      const boardY = py + 0.2 * W;              // 牌子靠近水管頂部

      ctx.save();
      // 柱子
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(boardX + boardW / 2 - 2, boardY + boardH, 4, groundY - (boardY + boardH));
      // 牌面（圓角木牌）
      ctx.fillStyle = '#a0703c';
      ctx.strokeStyle = '#5c3a1e';
      ctx.lineWidth = 3;
      this.roundRectPath(ctx, boardX, boardY, boardW, boardH, 5);
      ctx.fill();
      ctx.stroke();
      // 牌面箭頭
      this.drawSignArrow(ctx, boardX + boardW / 2, boardY + boardH / 2, dir, 9);
      ctx.restore();
    }
  },

  // 圓角矩形路徑
  roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  // 在牌面上畫箭頭（依方向鍵方向旋轉）
  drawSignArrow(ctx, cx, cy, dir, size) {
    ctx.save();
    ctx.translate(cx, cy);
    const rot = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir] || Math.PI / 2;
    ctx.rotate(rot);
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    // 箭頭預設指向右，再旋轉到目標方向
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.lineTo(size * 0.4, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(size * 0.15, -size * 0.55);
    ctx.lineTo(size * 0.15, size * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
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
    // 金幣動畫：4 幀循環
    const frame = Math.floor(performance.now() / 150) % 4;
    const coinFrames = ['coin1', 'coin2', 'coin3', 'coin4'];
    const coinImg = ASSETS.get(coinFrames[frame]);

    for (const c of LEVEL.coins) {
      if (c.taken) continue;
      if (c.x + c.w < this.camX || c.x > this.camX + this.canvas.width) continue;
      if (coinImg) {
        ctx.drawImage(coinImg, c.x - this.camX, c.y, c.w, c.h);
      } else {
        ctx.fillStyle = '#ffd700';
        ctx.beginPath();
        ctx.ellipse(c.x + c.w / 2 - this.camX, c.y + c.h / 2, c.w / 2, c.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#b8860b';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  },

  // 渲染冒出的道具（金幣動畫）
  renderPopItems(ctx) {
    const frame = Math.floor(performance.now() / 80) % 4;
    const coinFrames = ['coin1', 'coin2', 'coin3', 'coin4'];
    const coinImg = ASSETS.get(coinFrames[frame]);

    for (const item of this.popItems) {
      if (item.type === 'coin') {
        if (coinImg) {
          ctx.drawImage(coinImg, item.x - this.camX, item.y, 24, 24);
        } else {
          ctx.fillStyle = '#ffd700';
          ctx.beginPath();
          ctx.ellipse(item.x + 8 - this.camX, item.y + 8, 8, 8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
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
    const heartFull = ASSETS.get('heartFull');
    const heartEmpty = ASSETS.get('heartEmpty');
    const coinUI = ASSETS.get('coinUI');

    // 生命（愛心圖示）
    if (heartFull && heartEmpty) {
      for (let i = 0; i < 3; i++) {
        const img = i < this.lives ? heartFull : heartEmpty;
        ctx.drawImage(img, 20 + i * 24, 12, 16, 16);
      }
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`生命 ×${this.lives}`, 200, 32);
    }

    // 得分與金幣（金幣為跨 session 累積的存檔數）
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    if (coinUI) {
      ctx.drawImage(coinUI, 110, 12, 16, 16);
      ctx.fillText(`${this.score}`, 132, 28);
      ctx.drawImage(coinUI, 240, 12, 16, 16);
      ctx.fillText(`${SAVE.data.coins}`, 262, 28);
    } else {
      ctx.fillText(`得分 ${this.score}  金幣 ${SAVE.data.coins}`, 20, 32);
    }

    // 時間
    ctx.fillText(`時間 ${Math.ceil(this.time)}`, 400, 32);
    const powerText = this.player.power === 'fire' ? '火焰花' :
                      this.player.power === 'ice' ? '冰凍花' :
                      this.player.power === 'penguin' ? '企鵝' :
                      this.player.power === 'fly' ? '飛行帽' : '無';
    ctx.fillText(`技能 ${powerText}`, 540, 32);
    // 無敵星星倒數（獨立於技能欄）
    if (this.player.starTimer > 0) {
      ctx.fillStyle = '#ffd700';
      ctx.fillText(`★ ${this.player.starTimer.toFixed(1)}s`, 540, 56);
      ctx.fillStyle = '#fff';
    }
    ctx.textAlign = 'right';
    ctx.fillText(`第 ${this.currentLevel + 1} 關 ${LEVEL.getLevelName()}`, this.canvas.width - 20, 32);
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
});
