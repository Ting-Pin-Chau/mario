// 音效管理器：Web Audio API（低延遲、可重疊播放、支援音量控制）
const SOUND = {
  ctx: null,        // AudioContext（load 時建立）
  buffers: {},      // key → 解碼後的 AudioBuffer
  sfxGain: null,    // 音效總音量節點
  bgmGain: null,    // 音樂總音量節點
  bgmSource: null,  // 目前播放中的 BGM 來源節點（供停止）
  bgmTrack: null,   // 目前播放中的 BGM 曲名（'bgm' 或 'finale'）
  track: 'bgm',     // 目標 BGM 曲名（zone() 會切換）
  loaded: 0,
  total: 0,
  ready: false,

  // UI 控制：總音量滑桿＋靜音按鈕（load 之前建立，sync 會節制未初始化的節點）
  controls() {
    this.slider = document.getElementById('volume');
    this.button = document.getElementById('mute');
    this.slider.value = SAVE.data.volume;
    this.slider.addEventListener('input', () => {
      SAVE.data.volume = Number(this.slider.value);
      SAVE.data.muted = false;
      this.sync();
      SAVE.save();
    });
    this.slider.addEventListener('change', () => this.slider.blur());
    this.button.addEventListener('click', () => this.toggleMute());
    this.sync();
  },

  toggleMute() {
    SAVE.data.muted = !SAVE.data.muted;
    this.sync();
    SAVE.save();
  },

  // 套用音量：總音量 × 各通道音量（靜音時歸零）。
  // controls() 在 load() 之前呼叫，增益節點可能還未建立，需防守。
  sync() {
    if (this.button) this.button.textContent = SAVE.data.muted ? '開啟聲音' : '靜音 M';
    if (!this.sfxGain || !this.bgmGain) return;
    const master = SAVE.data.muted ? 0 : SAVE.data.volume;
    this.sfxGain.gain.value = master * SAVE.getVol('sfx');
    this.bgmGain.gain.value = master * SAVE.getVol('bgm');
  },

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
    bgm:      'assets/音效/bgm_main.wav',
    finale:   'assets/音效/finale.wav'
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
    this.bgmGain = this.ctx.createGain();
    this.sfxGain.connect(this.ctx.destination);
    this.bgmGain.connect(this.ctx.destination);
    this.sync();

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

  // 播放 BGM（循環；依 this.track 取曲，預設主題曲）
  playBGM() {
    this.stopBGM();
    const key = this.track || 'bgm';
    const buf = this.buffers[key];
    if (!buf || !this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.bgmGain);
    src.start();
    this.bgmSource = src;
    this.bgmTrack = key;
  },

  // 停止 BGM
  stopBGM() {
    if (this.bgmSource) {
      try { this.bgmSource.stop(); } catch (e) { /* 已停止 */ }
      this.bgmSource = null;
    }
    this.bgmTrack = null;
  },

  // 關卡後半段切換到衝刺曲，回頭探索時切回原曲。
  zone(level, late) {
    this.track = late ? 'finale' : 'bgm';
    if (!this.bgmSource) return;
    if (this.bgmTrack !== this.track) this.playBGM();
    const pace = [1, 0.94, 0.88, 1.04, 1.1][level];
    if (this.bgmSource && this.bgmSource.playbackRate.value !== pace) {
      this.bgmSource.playbackRate.value = pace;
    }
  },

  pauseMusic() {
    // 掛起整個音訊上下文以保留播放位置（暫停期間本來就不會有音效）
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  },

  resumeMusic() {
    if (GAME.state === 'paused') return;
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },

  // 音量控制（0～1，立即存檔並反映到增益節點）
  setSfxVolume(v) {
    v = Math.max(0, Math.min(1, Math.round(v * 100) / 100));
    SAVE.data.sfxVol = v;
    SAVE.save();
    this.sync();
  },

  setBgmVolume(v) {
    v = Math.max(0, Math.min(1, Math.round(v * 100) / 100));
    SAVE.data.bgmVol = v;
    SAVE.save();
    this.sync();
  }
};