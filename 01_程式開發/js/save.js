// 存檔系統：金幣、關卡解鎖、商店購買狀態（localStorage 跨 session 保存）
const SAVE = {
  KEY: 'mario_save_v1',

  persistent: true,
  defaults() {
    return {
      coins: 0, unlocked: 1, best: 0, finished: false, volume: 0.6, muted: false,
      owned: { mushroom: false, fire: false, ice: false, life: false, star: false, clock: false },
      equipped: 'small'
    };
  },

  load() {
    const data = this.data = this.defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(this.KEY));
      if (!saved) return;
      for (const key of ['coins', 'best', 'unlocked']) {
        if (Number.isSafeInteger(saved[key]) && saved[key] >= 0) data[key] = saved[key];
      }
      data.unlocked = Math.max(1, Math.min(LEVELS.length, data.unlocked));
      data.finished = data.unlocked === LEVELS.length && saved.finished === true;
      data.muted = saved.muted === true;
      if (Number.isFinite(saved.volume)) data.volume = Math.max(0, Math.min(1, saved.volume));
      for (const key of Object.keys(data.owned)) data.owned[key] = saved.owned?.[key] === true;
      if (typeof saved.equipped === 'string' && data.owned[saved.equipped] === true) data.equipped = saved.equipped;
    } catch {
      this.persistent = false;
    }
  },

  record(score) {
    if (score > this.data.best) {
      this.data.best = score;
      this.save();
    }
  },

  save() {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.data));
      this.persistent = true;
    } catch (e) {
      this.persistent = false;
    }
  },

  // 吃金幣：累積並立即存檔
  addCoins(n) {
    this.data.coins += n;
    this.save();
  },

  unlockLevel(levelNumber) {
    if (levelNumber === this.data.unlocked && levelNumber < LEVELS.length) this.data.unlocked++;
    if (levelNumber === LEVELS.length) this.data.finished = true;
    this.save();
  },

  // 購買與裝備一次寫入，避免中途只扣款。
  buy(kind, price) {
    if (this.data.owned[kind] !== false || !Number.isSafeInteger(price) ||
        price <= 0 || this.data.coins < price) return false;
    this.data.coins -= price;
    this.data.owned[kind] = true;
    this.data.equipped = kind;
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