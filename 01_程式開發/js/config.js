// 遊戲全域設定（數值調整都在這裡）
const CONFIG = {
  TILE: 32,            // 每格地塊像素
  GRAVITY: 1500,       // 重力（像素/秒²）
  MAX_FALL: 700,       // 最大落下速度
  FAST_FALL: 1100,     // 按 S 的快速落下速度

  PLAYER: {
    WIDTH: 26,
    HEIGHT: 44,
    SPEED: 180,          // 地面移動速度（下調讓操作更穩定）
    ACCEL: 1400,         // 加速率
    AIR_ACCEL: 900,      // 空中加速率
    FRICTION: 1800,      // 摩擦力（放開按鍵減速）
    JUMP_VELOCITY: 660,  // 跳躍初速（可跳約 4.5 格高）
    WALL_SLIDE_MAX: 90,  // 蹬牆緩降的最大速度
    WALL_JUMP_X: 280,    // 蹬牆跳的水平速度
    WALL_JUMP_Y: 620,    // 蹬牆跳的垂直速度
    WALL_JUMP_LOCK: 0.18,// 蹬牆跳後短時間鎖定水平操作（讓跳躍感明顯）
    COYOTE_TIME: 0.1,    // 離地後仍可跳的寬容時間
    JUMP_BUFFER: 0.12,   // 落地前按跳的緩衝時間
    INVINCIBLE_TIME: 1.5 // 受傷後的無敵時間
  },

  ENEMY: {
    WALK_SPEED: 60,      // 烏龜/蘑菇怪行走速度
    SHELL_SPEED: 380,    // 龜殼踢出後的速度
    STOMP_SCORE: 100,    // 踩敵人得分
    SHELL_KILL_SCORE: 200 // 龜殼消滅其他敵人得分
  },

  COIN_SCORE: 100,       // 吃金幣得分
  QUESTION_SCORE: 50,    // 頂問號塊得分
  START_LIVES: 3,        // 初始生命
  LEVEL_TIME: 300,       // 關卡時間（秒）
  TIME_BONUS: 10         // 過關時每秒剩餘時間的加分
};
