// 存檔系統：金幣、關卡解鎖、商店購買狀態（localStorage 跨 session 保存）
const SAVE = {
  KEY: 'mario_save_v1',

  persistent: true,
  defaults() {
    return {
      coins: 0, unlocked: 1, best: 0, finished: false, volume: 0.6, muted: false,
      sfxVol: 1.0, bgmVol: 0.3,  // 音效／音樂獨立音量（0～1）
      campaign: 0, spaceSkill: false,
      alternate: { unlocked: 1, best: 0, finished: false },
      owned: {
        mushroom: false, fire: false, ice: false, life: false, charm: false,
        clock: false, penguin: false, fly: false, star: false
      },
      equipped: 'small'
    };
  },

  progress(saved) {
    const unlocked = Number.isSafeInteger(saved?.unlocked)
      ? Math.max(1, Math.min(LEVELS.length, saved.unlocked)) : 1;
    const best = Number.isSafeInteger(saved?.best) && saved.best >= 0 ? saved.best : 0;
    return { unlocked, best, finished: unlocked === LEVELS.length && saved.finished === true };
  },

  switchCampaign() {
    const data = this.data;
    const previous = this.progress(data);
    Object.assign(data, data.alternate);
    data.alternate = previous;
    data.campaign = 1 - data.campaign;
    LEVEL.selectCampaign(data.campaign);
    this.save();
  },

  load() {
    const data = this.data = this.defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(this.KEY));
      if (!saved) return;
      // 舊版都叫 star。用各版獨有的欄位區分護符和星星。
      const legacy = saved.campaign === undefined;
      const teamSave = legacy && (saved.owned?.penguin !== undefined || saved.owned?.fly !== undefined);
      const charmSave = legacy && !teamSave;
      data.campaign = teamSave || saved.campaign === 1 ? 1 : 0;
      data.spaceSkill = teamSave || saved.spaceSkill === true;
      Object.assign(data, this.progress(saved));
      data.alternate = this.progress(saved.alternate);
      if (Number.isSafeInteger(saved.coins) && saved.coins >= 0) data.coins = saved.coins;
      data.muted = saved.muted === true;
      if (Number.isFinite(saved.volume)) data.volume = Math.max(0, Math.min(1, saved.volume));
      for (const key of Object.keys(data.owned)) data.owned[key] = saved.owned?.[key] === true;
      if (charmSave) {
        data.owned.charm = data.owned.star;
        data.owned.star = false;
      }
      const equipped = charmSave && saved.equipped === 'star' ? 'charm' : saved.equipped;
      if (typeof equipped === 'string' && data.owned[equipped] === true) data.equipped = equipped;
      if (typeof saved.sfxVol === 'number') data.sfxVol = Math.max(0, Math.min(1, saved.sfxVol));
      if (typeof saved.bgmVol === 'number') data.bgmVol = Math.max(0, Math.min(1, saved.bgmVol));
    } catch {
      this.persistent = false;
    } finally {
      LEVEL.selectCampaign(data.campaign);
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
    this.data.unlocked=Core.api.unlockNext(levelNumber,LEVELS.length,this.data.unlocked);
    if (levelNumber === LEVELS.length) this.data.finished = true;
    this.save();
  },

  // 購買與裝備一次寫入，避免中途只扣款。
  buy(kind, price) {
    const balance=Core.api.purchase(this.data.owned[kind]===false,this.data.coins,typeof price==='number'?price:NaN);
    if(balance<0) return false;
    this.data.coins=balance;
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
  },

  // 取得音量（kind：'sfx'＝音效｜'bgm'＝音樂）
  getVol(kind) {
    return kind === 'bgm' ? this.data.bgmVol : this.data.sfxVol;
  }
};