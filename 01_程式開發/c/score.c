#include "api.h"
// 分數表由設定檔載入。只在遊戲事件發生時發放獎勵。
enum Reward {
    COIN,
    QUESTION,
    BRICK,
    FLOWER,
    MUSHROOM,
    FREEZE,
    FIRE,
    STAR,
    SLIDE,
    FLIGHT,
    REWARD_COUNT
};
static double points[REWARD_COUNT];
API(rewards) double *rewards(void) { return points; }
HOST void grant(double score, int coins);
API(award) void award(double score, int reward) {
    if (reward < 0 || reward >= REWARD_COUNT)
        return;
    grant(score + points[reward], reward == COIN || reward == QUESTION);
}

typedef struct {
    double x, y, vx, vy, timer;
} Particle;
static Particle effect;
API(effectData) Particle *effectData(void) { return &effect; }
// 頂出金幣上升再落下，滿半秒才入帳。碎磚則從出生時開始倒數。
API(particle) int particle(double dt, int coin) {
    effect.timer += coin ? dt : -dt;
    effect.vy += (coin ? 800 : 900) * dt;
    effect.x += effect.vx * dt;
    effect.y += effect.vy * dt;
    return coin ? effect.timer >= 0.5 : effect.timer <= 0;
}
