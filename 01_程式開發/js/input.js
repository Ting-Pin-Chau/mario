// 鍵盤輸入：WASD + 方向鍵 + 空白鍵（跳躍）＋ J（技能）
const Input = {
  down: {},      // 按住的鍵
  buffer: {},    // 按鍵緩衝（計時器）

  ACTIONS: {
    'a': 'left', 'arrowleft': 'left',
    'd': 'right', 'arrowright': 'right',
    'w': 'jump', 'arrowup': 'jump', ' ': 'jump',
    'j': 'fire',  // J＝技能（火球／冰球）
    's': 'down', 'arrowdown': 'down',
    'p': 'pause',          // P＝暫停／繼續（遊戲中）
    'm': 'mute', 'enter': 'accept',
    'escape': 'menu',      // ESC＝回主選單
    '[': 'sfxdown', ']': 'sfxup',   // ［ ］＝音效音量減／增
    '-': 'bgmdown', '=': 'bgmup'    // － ＝＝音樂音量減／增
  },

  sources: new Map(),

  set(source, action, pressed) {
    if (pressed) {
      if (!this.down[action]) this.buffer[action] = CONFIG.PLAYER.JUMP_BUFFER;
      this.sources.set(source, action);
      this.down[action] = true;
    } else if (this.sources.delete(source)) {
      this.down[action] = [...this.sources.values()].includes(action);
    }
  },

  init() {
    const binding = document.getElementById('binding');
    const refresh = () => {
      binding.textContent = SAVE.data.spaceSkill ? '空白鍵技能 ⇄' : '空白鍵跳躍 ⇄';
    };
    refresh();
    binding.addEventListener('click', () => {
      SAVE.data.spaceSkill = !SAVE.data.spaceSkill;
      SAVE.save();
      refresh();
      binding.blur();
    });
    for (const type of ['keydown', 'keyup']) {
      window.addEventListener(type, e => {
        const key = e.key.toLowerCase();
        const action = this.sources.get(key) ||
          (key === ' ' && SAVE.data.spaceSkill ? 'fire' : this.ACTIONS[key]);
        if (!action) return;
        if (type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === 'INPUT')) return;
        e.preventDefault();
        if (!e.repeat) this.set(key, action, type === 'keydown');
      });
    }
    for (const button of document.querySelectorAll('[data-action]')) {
      const action = button.dataset.action;
      button.addEventListener('pointerdown', e => {
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        this.set(e.pointerId, action, true);
      });
      button.addEventListener('lostpointercapture', e => this.set(e.pointerId, action, false));
    }
    window.addEventListener('blur', () => {
      this.sources.clear();
      this.down = {};
      this.buffer = {};
      GAME.pause();
    });
  },

  pollPad() {
    let pad;
    try {
      pad = navigator.getGamepads?.()?.[0];
    } catch {
      // 部分內嵌預覽禁止讀取手把，保留鍵盤與觸控。
      this.pollPad = () => {};
    }
    if (!pad && !this.connected) return;
    this.connected = !!pad;
    const held = i => !!pad?.buttons[i]?.pressed;
    const axis = i => pad?.axes[i] || 0;
    const controls = {
      left: held(14) || axis(0) < -0.45, right: held(15) || axis(0) > 0.45,
      down: held(13) || axis(1) > 0.45, jump: held(0), fire: held(2),
      menu: held(1), pause: held(9)
    };
    for (const [action, value] of Object.entries(controls)) this.set('pad-' + action, action, value);
  },

  confirm() {
    const result = this.consumeJump() || this.consumeFire() || this.consume('accept');
    if (result) this.buffer = {};
    return result;
  },

  isDown(action) {
    return !!this.down[action];
  },

  // 消耗跳躍緩衝（回傳 true 代表「玩家剛按過跳躍」）
  consumeJump() {
    if (this.buffer.jump > 0) {
      this.buffer.jump = 0;
      return true;
    }
    return false;
  },

  // 消耗技能緩衝（回傳 true 代表「玩家剛按過 J 鍵」）
  consumeFire() {
    if (this.buffer.fire > 0) {
      this.buffer.fire = 0;
      return true;
    }
    return false;
  },

  // 通用消耗（ESC／選單等動作）
  consume(action) {
    if (this.buffer[action] > 0) {
      this.buffer[action] = 0;
      return true;
    }
    return false;
  },

  update(dt) {
    this.pollPad();
    for (const key in this.buffer) {
      if (this.buffer[key] > 0) this.buffer[key] -= dt;
    }
  }
};