// 遊戲全域設定（數值調整都在這裡）
const CONFIG = {
  TILE: 32,            // 每格地塊像素
  GRAVITY: 1500,       // 重力（像素/秒²）
  MAX_FALL: 700,       // 最大落下速度
  FAST_FALL: 1100,     // 按 S 的快速落下速度

  PLAYER: {
    WIDTH: 26,          // 大形態寬
    HEIGHT: 44,         // 大形態高
    SMALL_WIDTH: 20,    // 小形態寬
    SMALL_HEIGHT: 30,   // 小形態高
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
    INVINCIBLE_TIME: 1.0, // 受傷／復活後的無敵時間（期間閃爍 3 次）
    FIRE_COOLDOWN: 0.35   // 發射火球／冰球的間隔（秒）
  },

  ENEMY: {
    WALK_SPEED: 60,      // 烏龜/蘑菇怪行走速度
    SHELL_SPEED: 380,    // 龜殼踢出後的速度
    STOMP_SCORE: 100,    // 踩敵人得分
    SHELL_KILL_SCORE: 200, // 龜殼消滅其他敵人得分
    PROJECTILE_KILL_SCORE: 200, // 火球消滅敵人得分
    FREEZE_SCORE: 100    // 冰凍敵人得分
  },

  FLOWER: {
    SIZE: 24,            // 花朵尺寸
    SCORE: 500           // 吃到花朵得分
  },

  PROJECTILE: {
    SPEED: 380,          // 火球/冰球水平速度
    BOUNCE_VY: 320,      // 彈跳時的向上速度
    FIRE_BOUNCES: 5,     // 火球可彈跳次數
    ICE_BOUNCES: 1,      // 冰球可彈跳次數
    FIRE_GRAVITY: 2.8,   // 火球重力較大：彈跳弧線縮短，每次碰地約前進 2 格
    LIFETIME: 4,         // 最長存活時間（秒）
    MAX_ACTIVE: 2        // 同畫面上限的投射物數量
  },

  ITEM: {
    MUSHROOM_SCORE: 500 // 吃到長大菇得分（已是大身／變身時只加分、不會退化）
  },

  ICE: {
    FREEZE_DURATION: 5,  // 冰凍持續時間（秒），之後自動解凍
    SHATTER_SCORE: 150   // 踩碎冰凍敵人的得分
  },

  FLAG: {
    TOP_LIVES: 1,        // 摸到旗桿頂部額外獲得的生命數
    TOP_ZONE_TILES: 3    // 旗桿頂部判定區域（前 N 格算頂部）
  },

  PIPE: {
    WIDTH_TILES: 2,      // 水管寬（格）
    TRANSITION_TIME: 0.4 // 區域切換淡入淡出時間（秒）
  },

  SHOP: {
    MUSHROOM_PRICE: 10,  // 長大菇價格（金幣）：裝備後進關直接是大人身
    FIRE_PRICE: 20,      // 火焰花價格（金幣）
    ICE_PRICE: 20,       // 冰凍花價格（金幣）
    LIFE_PRICE: 25,
    CHARM_PRICE: 30,
    CLOCK_PRICE: 20,
    PENGUIN_PRICE: 25,   // 企鵝價格（金幣）：雪地快速滑行＋撞殺敵人
    FLY_PRICE: 25,       // 飛行帽價格（金幣）：技能鍵起飛、滑翔下降變慢
    STAR_PRICE: 30       // 無敵星星價格（金幣）：進關即觸碰秒殺 5 秒
  },

  PENGUIN: {
    SLIDE_SPEED: 260,    // 滑行速度（比走路 180 快）
    SLIDE_KILL_SCORE: 200 // 滑行撞殺敵人得分
  },

  FLY: {
    LIFT_VELOCITY: 520,  // 起飛（技能鍵）上升初速
    GLIDE_FALL_MAX: 160, // 起飛後滑翔的最大下落速度（下降變慢）
    FLY_KILL_SCORE: 200  // 飛行狀態撞殺／踩踏得分
  },

  STAR: {
    DURATION: 5,         // 無敵星星持續時間（秒）
    KILL_SCORE: 200      // 星星碰觸消滅敵人得分
  },

  BRICK: {
    BREAK_SCORE: 50      // 撞碎磚塊得分
  },

  SHAKE: {
    HURT_TIME: 0.25,     // 受傷震動持續時間（秒）
    HURT_MAG: 4,         // 受傷震動幅度（像素）
    DEATH_TIME: 0.45,    // 失去生命震動持續時間（秒）
    DEATH_MAG: 7,        // 失去生命震動幅度（像素）
    BREAK_TIME: 0.12,    // 撞碎磚塊震動持續時間（秒）
    BREAK_MAG: 2.5       // 撞碎磚塊震動幅度（像素）
  },

  COIN_SCORE: 100,       // 吃金幣得分
  QUESTION_SCORE: 50,    // 頂問號塊得分
  START_LIVES: 3,        // 初始生命
  LEVEL_TIME: 300,       // 關卡時間（秒）
  TIME_BONUS: 10         // 過關時每秒剩餘時間的加分
};