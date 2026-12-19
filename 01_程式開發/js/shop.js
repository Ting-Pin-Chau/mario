// ============================================================
// 商店模組：商店邏輯（進入／道具格／購買／裝備）＋商店畫面繪製
// 依賴 game.js 先定義 GAME；index.html 需在其之後載入
// ============================================================
Object.assign(GAME, {
  // --- 商店（獨立頁面）：6 個道具格 ---
  // 進入商店頁面
  enterShop() {
    this.state = 'shop';
    this.shopCursor = 0;
    this.prevShopL = false;
    this.prevShopR = false;
    this.shopConfirm = null;
    this.menuMsg = '';
    this.menuMsgTimer = 0;
  },

  // 商店 6 個格子：長大菇、火、冰、企鵝、飛行帽、無敵星星
  getShopItems() {
    return [
      { kind: 'mushroom', name: '長大菇', desc: '進關直接是大人身', detail: '進關直接是大人身，體型變大、可用頭槌撞破紅磚', price: CONFIG.SHOP.MUSHROOM_PRICE },
      { kind: 'fire', name: '火焰花', desc: '可發射火球', detail: '空白鍵發射火球消滅敵人', price: CONFIG.SHOP.FIRE_PRICE },
      { kind: 'ice', name: '冰凍花', desc: '可發射冰球', detail: '空白鍵發射冰球消滅敵人', price: CONFIG.SHOP.ICE_PRICE },
      { kind: 'penguin', name: '企鵝', desc: '雪地上滑行撞飛敵人', detail: '雪地上按住 A/D＋按一次 S 高速滑行，撞怪即殺、側撞可破紅磚；可轉彎、可發冰球，撞牆／離雪／按 W 結束', price: CONFIG.SHOP.PENGUIN_PRICE },
      { kind: 'fly', name: '飛行帽', desc: '空白鍵起飛、滑翔緩降', detail: '空白鍵起飛，落地後可再按一次向上助推（滑翔緩降）；上升碰怪即殺、滑翔踩怪可殺、側撞受傷', price: CONFIG.SHOP.FLY_PRICE },
      { kind: 'star', name: '無敵星星', desc: '進關即帶 5 秒無敵', detail: '進關即帶 5 秒無敵光環，碰到怪物即殺＋200 分，HUD 顯示倒數', price: CONFIG.SHOP.STAR_PRICE }
    ];
  },

  // 商店頁面操作：左右選格、確認購買／裝備、ESC 回主選單
  updateShop(dt) {
    if (this.menuMsgTimer > 0) this.menuMsgTimer -= dt;
    const items = this.getShopItems();
    if (this.shopCursor >= items.length) this.shopCursor = 0;

    // 購買確認視窗開著：←→ 選「確定購買／取消」、W／空白鍵 選定、ESC 取消
    if (this.shopConfirm) {
      const left = Input.isDown('left');
      const right = Input.isDown('right');
      if (left && !this.prevShopL) this.shopConfirm.choice = 0;
      if (right && !this.prevShopR) this.shopConfirm.choice = 1;
      this.prevShopL = left;
      this.prevShopR = right;

      if (Input.consume('menu')) {
        this.shopConfirm = null;
        this.setMenuMsg('已取消購買');
        return;
      }
      if (Input.consumeJump() || Input.consumeFire()) {
        const item = this.shopConfirm.item;
        const ok = this.shopConfirm.choice === 0;
        this.shopConfirm = null;
        if (ok) this.doBuy(item);
        else this.setMenuMsg('已取消購買');
      }
      return;
    }

    // 左右移動（邊界偵測，按住不連掃）
    const left = Input.isDown('left');
    const right = Input.isDown('right');
    if (left && !this.prevShopL) {
      this.shopCursor = (this.shopCursor - 1 + items.length) % items.length;
    }
    if (right && !this.prevShopR) {
      this.shopCursor = (this.shopCursor + 1) % items.length;
    }
    this.prevShopL = left;
    this.prevShopR = right;

    // ESC → 回主選單
    if (Input.consume('menu')) {
      this.enterMenu();
      return;
    }

    // 確認（W／↑ 或 空白鍵）
    if (Input.consumeJump() || Input.consumeFire()) {
      this.buyShopItem(items[this.shopCursor]);
    }
  },

  // 商店：未購買→花金幣購買並裝備（已裝備火／冰時先跳確認視窗）；
  // 已購買→切換裝備；？？？格→敬請期待
  buyShopItem(item) {
    if (item.locked) {
      this.setMenuMsg('敬請期待！');
      return;
    }
    if (SAVE.data.owned[item.kind]) {
      SAVE.toggleEquip(item.kind);
      this.setMenuMsg(SAVE.data.equipped === item.kind ? `已裝備${item.name}！` : `已卸下${item.name}`);
      SOUND.play('powerup');
      return;
    }
    // 防呆：目前裝備著任何變身／技能道具時，購買新道具都先再次確認
    // （避免按錯把已裝備的技能替換掉；金幣不足則直接提示，不繞路）
    const eq = SAVE.data.equipped;
    const POWER_KINDS = ['fire', 'ice', 'penguin', 'fly', 'star'];
    if (POWER_KINDS.includes(eq) && SAVE.data.coins >= item.price) {
      this.shopConfirm = { item: item, choice: 1 }; // 預設停在「取消」，防誤買
      return;
    }
    this.doBuy(item);
  },

  // 實際完成購買並裝備
  doBuy(item) {
    if (SAVE.buy(item.kind, item.price)) {
      SAVE.data.equipped = item.kind; // 買完直接裝備
      SAVE.save();
      this.setMenuMsg(`購買${item.name}成功並裝備！`);
      SOUND.play('powerup');
    } else {
      this.setMenuMsg('金幣不足，先去吃金幣吧！');
    }
  },

  // 套用在商店裝備的能力：長大菇＝大人身；火焰花／冰凍花／企鵝／飛行帽＝變身＋技能；
  // 星星＝獨立計時（進關即啟動 5 秒無敵，不影響形態）
  applyEquipped(p) {
    const eq = SAVE.data.equipped;
    if (eq === 'mushroom') {
      p.grow();
    } else if (eq === 'fire' || eq === 'ice') {
      p.getFlower(eq);
    } else if (eq === 'penguin' || eq === 'fly' || eq === 'star') {
      p.getSpecial(eq);
    }
  },

  // 商店畫面：標題＋金幣＋6 個道具格（長大菇、火、冰＋3 個？？？）
  renderShop(ctx) {
    const w = this.canvas.width, h = this.canvas.height;

    // 背景與地面（與主選單同風格）
    ctx.fillStyle = '#5c94fc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c84c0c';
    ctx.fillRect(0, h - 56, w, 56);
    ctx.fillStyle = '#e07840';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x + 2, h - 54, 28, 6);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('商店', w / 2, 60);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`金幣：${SAVE.data.coins}`, w / 2, 94);

    // 6 個道具格
    const items = this.getShopItems();
    const slotW = 128, slotH = 170, gap = 16;
    const totalW = items.length * slotW + (items.length - 1) * gap;
    const startX = (w - totalW) / 2;
    const slotY = 130;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const x = startX + i * (slotW + gap);
      const selected = i === this.shopCursor;
      const cx = x + slotW / 2;

      // 格子面板（選取時高亮＋黃框）
      ctx.fillStyle = selected ? 'rgba(255, 255, 255, 0.30)' : 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(x, slotY, slotW, slotH);
      ctx.lineWidth = selected ? 4 : 2;
      ctx.strokeStyle = selected ? '#ffe14d' : 'rgba(255, 255, 255, 0.5)';
      ctx.strokeRect(x, slotY, slotW, slotH);

      // 圖示（鎖定格顯示灰色？字樣）
      const iconY = slotY + 44;
      if (item.locked) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.font = 'bold 44px sans-serif';
        ctx.fillText('？', cx, iconY + 14);
      } else {
        this.drawShopIcon(ctx, item.kind, cx, iconY);
      }

      // 名稱
      ctx.fillStyle = item.locked ? 'rgba(255, 255, 255, 0.5)' : '#fff';
      ctx.font = selected ? 'bold 19px sans-serif' : '18px sans-serif';
      ctx.fillText(item.locked ? '？？？' : item.name, cx, slotY + 96);

      // 簡介
      if (item.desc) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.font = '12px sans-serif';
        ctx.fillText(item.desc, cx, slotY + 116);
      }

      // 狀態：價格／已擁有／裝備中（？？？格也顯示預示價格）
      let status, statusColor;
      if (SAVE.data.owned[item.kind]) {
        if (SAVE.data.equipped === item.kind) { status = '【裝備中】'; statusColor = '#7cfc00'; }
        else { status = '已擁有｜按此裝備'; statusColor = '#ffe14d'; }
      } else {
        status = `${item.price} 金幣`;
        statusColor = item.locked ? 'rgba(255, 255, 255, 0.6)' : '#ffe14d';
      }
      ctx.fillStyle = statusColor;
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(status, cx, slotY + 148);
    }

    // 選取道具的詳細說明面板（道具介紹集中在这里）
    {
      const item = items[this.shopCursor];
      if (item && item.detail) {
        const bw = 720, bh = 112;
        const bx = (w - bw) / 2, by = 336;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#ffd75e';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText(item.name, w / 2, by + 26);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.font = '13px sans-serif';
        const maxW = bw - 40;
        const lines = [];
        let cur = '';
        for (const ch of item.detail) {
          if (ctx.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; }
          else cur += ch;
        }
        if (cur) lines.push(cur);
        lines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, w / 2, by + 50 + i * 20));
      }
    }

    // 提示訊息（購買／裝備等）
    if (this.menuMsgTimer > 0) {
      ctx.fillStyle = '#ffe14d';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(this.menuMsg, w / 2, slotY + slotH + 22);
    }

    // 操作說明
    ctx.fillStyle = '#fff';
    ctx.font = '16px sans-serif';
    ctx.fillText('← → 選擇  W／空白鍵 購買／裝備  ESC 回主選單', w / 2, h - 20);

    // 購買確認視窗（防呆：已裝備火／冰時買新道具要先確認）——最後畫，壓暗整個畫面
    if (this.shopConfirm) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(0, 0, w, h);
      const bw = 640, bh = 184;
      const bx = (w - bw) / 2, by = (h - bh) / 2;
      ctx.fillStyle = 'rgba(16, 16, 40, 0.95)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, bw, bh);

      const eqName = { fire: '火焰花', ice: '冰凍花', penguin: '企鵝', fly: '飛行帽', star: '無敵星星' }[SAVE.data.equipped];
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`你已裝備${eqName}，購買「${this.shopConfirm.item.name}」會替換它！`, w / 2, by + 50);
      ctx.fillText('確定要購買嗎？', w / 2, by + 80);

      // 兩個選項：確定購買／取消
      const opts = ['確定購買', '取消'];
      for (let i = 0; i < 2; i++) {
        const ox = w / 2 + (i === 0 ? -120 : 120);
        const sel = this.shopConfirm.choice === i;
        ctx.fillStyle = sel ? '#ffe14d' : 'rgba(255, 255, 255, 0.55)';
        ctx.font = sel ? 'bold 24px sans-serif' : '22px sans-serif';
        ctx.fillText((sel ? '▶ ' : '') + opts[i], ox, by + 128);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.font = '14px sans-serif';
      ctx.fillText('← → 選擇  W／空白鍵 確認  ESC 取消', w / 2, by + 160);
    }

    ctx.textAlign = 'left';
  },

  // 商店道具圖示（像素風簡筆：長大菇＝紅帽白點；花朵＝花瓣＋莖）
  drawShopIcon(ctx, kind, cx, cy) {
    if (kind === 'mushroom') {
      // 菇柄
      ctx.fillStyle = '#f8e0c8';
      ctx.fillRect(cx - 9, cy - 2, 18, 18);
      // 菇傘（上半圓）
      ctx.fillStyle = '#e03030';
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 20, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // 白點
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(cx - 9, cy - 8, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 8, cy - 10, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy - 16, 3.5, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'fire' || kind === 'ice') {
      const petal = kind === 'fire' ? '#ff5a3c' : '#5ad0ff';
      const core = kind === 'fire' ? '#ffd23c' : '#e8f8ff';
      // 莖
      ctx.strokeStyle = '#2e8b57';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 20);
      ctx.lineTo(cx, cy + 2);
      ctx.stroke();
      // 花瓣（4 瓣環繞）
      ctx.fillStyle = petal;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 11, cy - 4 + Math.sin(a) * 11, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      // 花心
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'penguin') {
      // 企鵝：深藍身體＋白肚皮＋橘嘴
      ctx.fillStyle = '#1e3a5f';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 14, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0f4f8';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 5, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9f1a';
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy - 6);
      ctx.lineTo(cx + 4, cy - 6);
      ctx.lineTo(cx, cy + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(cx - 6, cy - 10, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 6, cy - 10, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'fly') {
      // 飛行帽：棕色帽＋帽檐＋風鏡
      ctx.fillStyle = '#8b5a2b';
      ctx.beginPath();
      ctx.ellipse(cx, cy - 4, 16, 12, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(cx - 20, cy - 4, 40, 6); // 帽檐
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(cx - 16, cy - 14, 32, 4); // 帽頂高光
      ctx.fillStyle = '#cfe8ff';
      ctx.fillRect(cx - 11, cy + 6, 22, 6); // 風鏡
      ctx.strokeStyle = '#8b5a2b';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 11, cy + 6, 22, 6);
    } else if (kind === 'star') {
      // 無敵星星：金色五角星
      ctx.fillStyle = '#ffd700';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 18 : 7.5;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 眼睛
      ctx.fillStyle = '#000';
      ctx.fillRect(cx - 5, cy - 3, 3, 5);
      ctx.fillRect(cx + 2, cy - 3, 3, 5);
    }
  },
});
