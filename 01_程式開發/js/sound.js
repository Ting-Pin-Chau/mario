// 音效管理器：載入並播放 WAV 音效
const SOUND = {
  sounds: {},
  bgm: null,
  loaded: 0,
  total: 0,
  ready: false,

  paths: {
    jump:     '../03_音效音樂/jump.wav',
    coin:     '../03_音效音樂/coin.wav',
    stomp:    '../03_音效音樂/stomp.wav',
    powerup:  '../03_音效音樂/powerup.wav',
    gameover: '../03_音效音樂/gameover.wav',
    bgm:      '../03_音效音樂/bgm_main.wav'
  },

  load(callback) {
    const keys = Object.keys(this.paths);
    this.total = keys.length;
    this.loaded = 0;

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const audio = new Audio();
      audio.src = this.paths[key];
      audio.load();

      audio.addEventListener('canplaythrough', () => {
        this.loaded++;
        if (this.loaded >= this.total) {
          this.ready = true;
          if (callback) callback();
        }
      });

      audio.addEventListener('error', () => {
        console.warn('音效載入失敗:', key, this.paths[key]);
        this.loaded++;
        if (this.loaded >= this.total) {
          this.ready = true;
          if (callback) callback();
        }
      });

      this.sounds[key] = audio;
    }
  },

  // 播放音效（可重疊）
  play(name) {
    const audio = this.sounds[name];
    if (!audio) return;

    // Clone for overlapping playback
    const clone = audio.cloneNode();
    clone.volume = audio.volume;
    clone.play().catch(err => {
      // 某些瀏覽器需要使用者互動才能播放
      console.debug('音效播放失敗:', err);
    });
  },

  // 播放 BGM（循環）
  playBGM() {
    if (this.bgm) {
      this.bgm.pause();
      this.bgm.currentTime = 0;
    }
    this.bgm = this.sounds['bgm'];
    if (this.bgm) {
      this.bgm.loop = true;
      this.bgm.volume = 0.3;
      this.bgm.play().catch(err => {
        console.debug('BGM 播放失敗（需要使用者互動）:', err);
      });
    }
  },

  // 停止 BGM
  stopBGM() {
    if (this.bgm) {
      this.bgm.pause();
      this.bgm.currentTime = 0;
    }
  }
};