// 素材載入器：載入所有 PNG 圖片供遊戲使用
const ASSETS = {
  images: {},
  loaded: 0,
  total: 0,
  ready: false,

  // 素材路徑（相對於 index.html）
  paths: {
    // 角色
    marioStand:    '../02_美術素材/角色/mario_stand.png',
    marioRun1:     '../02_美術素材/角色/mario_run1.png',
    marioRun2:     '../02_美術素材/角色/mario_run2.png',
    marioRun3:     '../02_美術素材/角色/mario_run3.png',
    marioJump:     '../02_美術素材/角色/mario_jump.png',
    goomba1:       '../02_美術素材/角色/goomba1.png',
    goomba2:       '../02_美術素材/角色/goomba2.png',
    koopa1:        '../02_美術素材/角色/koopa1.png',
    koopa2:        '../02_美術素材/角色/koopa2.png',
    // 地塊
    ground:        '../02_美術素材/地塊/ground.png',
    brick:         '../02_美術素材/地塊/brick.png',
    question:      '../02_美術素材/地塊/question.png',
    used:          '../02_美術素材/地塊/used.png',
    pipeTop:       '../02_美術素材/地塊/pipeTop.png',
    pipeBody:      '../02_美術素材/地塊/pipeBody.png',
    // 道具
    coin1:         '../02_美術素材/道具/coin1.png',
    coin2:         '../02_美術素材/道具/coin2.png',
    coin3:         '../02_美術素材/道具/coin3.png',
    coin4:         '../02_美術素材/道具/coin4.png',
    mushroom:      '../02_美術素材/道具/mushroom.png',
    flower:        '../02_美術素材/道具/flower.png',
    star:          '../02_美術素材/道具/star.png',
    // UI
    heartFull:     '../02_美術素材/UI/heartFull.png',
    heartEmpty:    '../02_美術素材/UI/heartEmpty.png',
    coinUI:        '../02_美術素材/UI/coinUI.png',
    // 背景
    sky:           '../02_美術素材/背景/sky.png',
    cloud:         '../02_美術素材/背景/cloud_tile.png',
    bush:          '../02_美術素材/背景/bush_tile.png',
    mountain:      '../02_美術素材/背景/mountain.png',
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

  // 取得圖片（若未載入回傳 null）
  get(name) {
    return this.images[name] || null;
  }
};