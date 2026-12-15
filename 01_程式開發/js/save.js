// 存檔系統：金幣、關卡解鎖、商店購買狀態（localStorage 跨 session 保存）
const SAVE = {
  KEY: 'mario_save_v1',

  data: {
    coins: 0,                    // 累計金幣（吃金幣獲得，商店消費）
    unlocked: 1,                 // 已解鎖的最高關卡編號（1~5）
    owned: { mushroom: false, fire: false, ice: false, penguin: false, fly: false, star: false },  // 商店已購買的道具（長大菇／火焰花／冰凍花／企鵝／飛行帽／星星）
    equipped: 'small'            // 進關時攜帶的能力：'small' | 'mushroom' | 'fire' | 'ice' | 'penguin' | 'fly' | 'star'
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved.coins === 'number') this.data.coins = saved.coins;
      if (typeof saved.unlocked === 'number') this.data.unlocked = Math.max(1, Math.min(5, saved.unlocked));
      if (saved.owned) {
        for (const k of ['mushroom', 'fire', 'ice', 'penguin', 'fly', 'star']) {
          this.data.owned[k] = !!saved.owned[k];
        }
      }
      if (['small', 'mushroom', 'fire', 'ice', 'penguin', 'fly', 'star'].includes(saved.equipped)) {
        this.data.equipped = saved.equipped;
      }
    } catch (e) {
      console.warn('存檔讀取失敗:', e);
    }
  },

  save() {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('存檔寫入失敗:', e);
    }
  },

  // 吃金幣：累積並立即存檔
  addCoins(n) {
    this.data.coins += n;
    this.save();
  },

  // 花金幣：餘額不足回傳 false
  spendCoins(n) {
    if (this.data.coins < n) return false;
    this.data.coins -= n;
    this.save();
    return true;
  },

  // 過關：解鎖下一關（最多 5）
  unlockLevel(levelNumber) {
    if (levelNumber >= this.data.unlocked && levelNumber < 5) {
      this.data.unlocked = levelNumber + 1;
    }
    this.save();
  },

  // 購買商店道具（火焰花／冰凍花），成功回傳 true
  buy(kind, price) {
    if (this.data.owned[kind]) return false;
    if (!this.spendCoins(price)) return false;
    this.data.owned[kind] = true;
    this.save();
    return true;
  },

  // 裝備／卸下已購買的能力
  toggleEquip(kind) {
    if (!this.data.owned[kind]) return false;
    this.data.equipped = this.data.equipped === kind ? 'small' : kind;
    this.save();
    return true;
  }
};