// 鍵盤輸入：WASD + 方向鍵 + 空白鍵（技能）
const Input = {
  down: {},      // 按住的鍵
  buffer: {},    // 按鍵緩衝（計時器）

  ACTIONS: {
    'a': 'left', 'arrowleft': 'left',
    'd': 'right', 'arrowright': 'right',
    'w': 'jump', 'arrowup': 'jump',
    ' ': 'fire',  // 空白鍵＝技能（火球／冰球）
    's': 'down', 'arrowdown': 'down',
    'p': 'pause',          // P＝暫停／繼續（遊戲中）
    'escape': 'menu', // ESC＝回主選單
    '[': 'sfxdown', ']': 'sfxup',   // ［ ］＝音效音量減／增
    '-': 'bgmdown', '=': 'bgmup'    // － ＝＝音樂音量減／增
  },

  init() {
    window.addEventListener('keydown', (e) => {
      const action = this.ACTIONS[e.key.toLowerCase()];
      if (!action) return;
      e.preventDefault();
      if (!this.down[action]) {
        // 剛按下：記錄緩衝時間（給跳躍／技能判定用）
        this.buffer[action] = CONFIG.PLAYER.JUMP_BUFFER;
      }
      this.down[action] = true;
    });
    window.addEventListener('keyup', (e) => {
      const action = this.ACTIONS[e.key.toLowerCase()];
      if (!action) return;
      this.down[action] = false;
    });
    // 視窗失焦時清空按鍵，避免按鍵卡住
    window.addEventListener('blur', () => { this.down = {}; });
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

  // 消耗技能緩衝（回傳 true 代表「玩家剛按過空白鍵」）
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
    for (const key in this.buffer) {
      if (this.buffer[key] > 0) this.buffer[key] -= dt;
    }
  }
};