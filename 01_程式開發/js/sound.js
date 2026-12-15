// 音效管理器：載入並播放 WAV 音效
const SOUND = {
  sounds: {},
  bgm: null,
  effects: new Set(),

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

  sync() {
    const gain = SAVE.data.muted ? 0 : SAVE.data.volume;
    this.button.textContent = SAVE.data.muted ? '開啟聲音' : '靜音 M';
    if (this.bgm) this.bgm.volume = 0.32 * gain;
    for (const audio of this.effects) audio.volume = gain;
  },

  paths: {
    jump:     'assets/音效/jump.wav',
    coin:     'assets/音效/coin.wav',
    stomp:    'assets/音效/stomp.wav',
    powerup:  'assets/音效/powerup.wav',
    gameover: 'assets/音效/gameover.wav',
    bgm:      'assets/音效/bgm_main.wav',
    finale:   'assets/音效/finale.wav'
  },

  load() {
    for (const [key, path] of Object.entries(this.paths)) {
      this.sounds[key] = new Audio(path);
    }
  },

  play(name) {
    if (!this.sounds[name] || SAVE.data.muted || !SAVE.data.volume) return;
    const audio = this.sounds[name].cloneNode();
    audio.volume = SAVE.data.volume;
    this.effects.add(audio);
    const release = () => this.effects.delete(audio);
    audio.addEventListener('ended', release, { once: true });
    audio.play().catch(release);
  },

  playBGM() {
    this.bgm = this.sounds[this.track || 'bgm'];
    this.bgm.loop = true;
    this.sync();
    this.resumeMusic();
  },

  // 關卡後半段切換到衝刺曲，回頭探索時切回原曲。
  zone(level, late) {
    this.track = late ? 'finale' : 'bgm';
    if (!this.bgm) return;
    if (this.bgm !== this.sounds[this.track]) {
      this.bgm.pause();
      this.playBGM();
    }
    const pace = [1, 0.94, 0.88, 1.04, 1.1][level];
    if (this.bgm.playbackRate !== pace) this.bgm.playbackRate = pace;
  },

  pauseMusic() {
    this.bgm?.pause();
  },

  resumeMusic() {
    if (this.bgm && GAME.state !== 'paused') this.bgm.play().catch(() => {});
  }
};
