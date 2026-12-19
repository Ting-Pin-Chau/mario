// 音效管理器：Web Audio API（低延遲、可重疊播放、支援音量控制）
const SOUND = {
  ctx: null,        // AudioContext（load 時建立）
  buffers: {},      // key → 解碼後的 AudioBuffer
  sfxGain: null,    // 音效總音量節點
  bgmGain: null,    // 音樂總音量節點
  bgmSource: null,  // 目前播放中的 BGM 來源節點（供停止）
  loaded: 0,
  total: 0,
  ready: false,

  paths: {
    jump:     'assets/音效/jump.wav',
    coin:     'assets/音效/coin.wav',
    stomp:    'assets/音效/stomp.wav',
    powerup:  'assets/音效/powerup.wav',
    gameover: 'assets/音效/gameover.wav',
    bump:     'assets/音效/bump.wav',
    hurt:     'assets/音效/hurt.wav',
    walljump: 'assets/音效/walljump.wav',
    shell:    'assets/音效/shell.wav',
    shoot:    'assets/音效/shoot.wav',
    fly:      'assets/音效/fly.wav',
    slide:    'assets/音效/slide.wav',
    hit:      'assets/音效/hit.wav',
    bgm:      'assets/音效/bgm_main.wav'
  },

  load(callback) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      // 不支援 Web Audio 的舊瀏覽器：無聲降級，遊戲仍可玩
      console.warn('瀏覽器不支援 Web Audio，音效功能停用');
      this.ready = true;
      if (callback) callback();
      return;
    }

    this.ctx = new AC();
    // 兩個增益節點：音效與音樂獨立控制音量
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = SAVE.getVol('sfx');
    this.sfxGain.connect(this.ctx.destination);
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = SAVE.getVol('bgm');
    this.bgmGain.connect(this.ctx.destination);

    const keys = Object.keys(this.paths);
    this.total = keys.length;
    this.loaded = 0;

    const onOne = () => {
      this.loaded++;
      if (this.loaded >= this.total) {
        this.ready = true;
        if (callback) callback();
      }
    };

    for (const key of keys) {
      fetch(this.paths[key])
        .then(res => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.arrayBuffer();
        })
        .then(data => this.ctx.decodeAudioData(data))
        .then(buf => { this.buffers[key] = buf; onOne(); })
        .catch(err => {
          console.warn('音效載入失敗:', key, this.paths[key], err);
          onOne();
        });
    }
  },

  // 播放音效（可重疊；Web Audio 每次建立新來源，無需 cloneNode）
  play(name) {
    const buf = this.buffers[name];
    if (!buf || !this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.sfxGain);
    src.start();
  },

  // 播放 BGM（循環）
  playBGM() {
    this.stopBGM();
    const buf = this.buffers['bgm'];
    if (!buf || !this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.bgmGain);
    src.start();
    this.bgmSource = src;
  },

  // 停止 BGM
  stopBGM() {
    if (this.bgmSource) {
      try { this.bgmSource.stop(); } catch (e) { /* 已停止 */ }
      this.bgmSource = null;
    }
  },

  // 音量控制（0～1，立即存檔並反映到增益節點）
  setSfxVolume(v) {
    v = Math.max(0, Math.min(1, Math.round(v * 100) / 100));
    SAVE.data.sfxVol = v;
    SAVE.save();
    if (this.sfxGain) this.sfxGain.gain.value = v;
  },

  setBgmVolume(v) {
    v = Math.max(0, Math.min(1, Math.round(v * 100) / 100));
    SAVE.data.bgmVol = v;
    SAVE.save();
    if (this.bgmGain) this.bgmGain.gain.value = v;
  }
};