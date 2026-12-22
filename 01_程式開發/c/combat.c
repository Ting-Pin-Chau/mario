#include "api.h"
// 接觸結果依優先順序判斷，星星與滑行優先於一般踩踏。
enum Impact { DAMAGE, STAR_HIT, SLIDE_HIT, FLY_HIT, SHATTER, KICK, STOMP };
API(contact)
int contact(double vy, double feet, double top, double height, double star, int sliding, int flying,
            int frozen, int shell) {
    bool stomp = vy > 0 && feet < top + height * 0.6;
    if (star > 0)
        return STAR_HIT;
    if (sliding)
        return SLIDE_HIT;
    if (flying && vy < 0)
        return FLY_HIT;
    if (frozen && stomp)
        return SHATTER;
    if (shell && !stomp && !frozen)
        return KICK;
    return stomp ? STOMP : DAMAGE;
}
API(damage) int damage(double immunity, int transformed, int big) {
    if (immunity > 0)
        return 0;
    if (transformed)
        return 1;
    return big ? 2 : 3;
}
API(skill) int skill(int flying, int active, int maximum) {
    if (flying)
        return 1;
    return active < maximum ? 2 : 0;
}
API(shot) int shot(int power, double cooldown) {
    if (cooldown > 0)
        return 0;
    switch (power) {
    case 2:
        return 1; // 火焰花
    case 3:
    case 7:
        return 2; // 冰凍花或企鵝
    default:
        return 0;
    }
}
API(stomp) int stomp(int frozen, int state) {
    if (frozen)
        return 1;
    switch (state) {
    case 0:
        return 2; // 行走轉為龜殼
    case 1:
        return 3; // 踢出靜止龜殼
    case 2:
        return 4; // 移動龜殼停止
    default:
        return 0;
    }
}
API(projectileHit) int projectileHit(int alive, double squish, int frozen, int ice) {
    if (!alive || squish > 0 || frozen)
        return 0;
    return ice ? 1 : 2;
}
