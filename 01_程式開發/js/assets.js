// 素材載入器：載入所有 PNG 圖片供遊戲使用
const ASSETS = {
  images: {},
  loaded: 0,
  total: 0,
  ready: false,

  // 素材路徑（相對於 index.html，素材已複製到 assets/ 資料夾）
  paths: {
    // 角色
    marioStand:    'assets/角色/mario_stand.png',
    marioRun1:     'assets/角色/mario_run1.png',
    marioRun2:     'assets/角色/mario_run2.png',
    marioRun3:     'assets/角色/mario_run3.png',
    marioJump:     'assets/角色/mario_jump.png',
    goomba1:       'assets/角色/goomba1.png',
    goomba2:       'assets/角色/goomba2.png',
    koopa1:        'assets/角色/koopa1.png',
    koopa2:        'assets/角色/koopa2.png',
    // 地塊
    ground:        'assets/地塊/ground.png',
    brick:         'assets/地塊/brick.png',
    question:      'assets/地塊/question.png',
    used:          'assets/地塊/used.png',
    pipeTop:       'assets/地塊/pipeTop.png',
    pipeBody:      'assets/地塊/pipeBody.png',
    // 道具
    coin1:         'assets/道具/coin1.png',
    coin2:         'assets/道具/coin2.png',
    coin3:         'assets/道具/coin3.png',
    coin4:         'assets/道具/coin4.png',
    mushroom:      'assets/道具/mushroom.png',
    flower:        'assets/道具/flower.png',
    star:          'assets/道具/star.png',
    // UI
    heartFull:     'assets/UI/heartFull.png',
    heartEmpty:    'assets/UI/heartEmpty.png',
    coinUI:        'assets/UI/coinUI.png',
    // 背景
    sky:           'assets/背景/sky.png',
    cloud:         'assets/背景/cloud_tile.png',
    bush:          'assets/背景/bush_tile.png',
    mountain:      'assets/背景/mountain.png',
  },

  load(callback) {
    const keys = Object.keys(this.paths);
    this.total = keys.length;
    this.loaded = 0;

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const img = new Image();
      img.onload = () => {
        this.loaded++;
        if (this.loaded >= this.total) {
          this.ready = true;
          if (callback) callback();
        }
      };
      img.onerror = () => {
        console.warn('素材載入失敗:', key, this.paths[key]);
        this.loaded++;
        if (this.loaded >= this.total) {
          this.ready = true;
          if (callback) callback();
        }
      };
      img.src = this.paths[key];
      this.images[key] = img;
    }
  },

  // 取得圖片（若未載入或載入失敗回傳 null）
  get(name) {
    const img = this.images[name];
    if (img && img.complete && img.naturalWidth > 0) {
      return img;
    }
    return null;
  }
};