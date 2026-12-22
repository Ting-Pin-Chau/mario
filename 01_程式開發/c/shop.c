#include "api.h"
// 操作順序與鍵盤緩衝一致，同時左右會互相抵消。
enum Action { BUY, TOGGLE, ASK };
enum Effect { NONE, GROW, FLOWER, EXTRA_LIFE, SHIELD, CLOCK, SPECIAL };
enum Item { SMALL, MUSHROOM, FIRE, ICE, LIFE, CHARM, HOURGLASS, PENGUIN, FLY, STAR };

API(cursor) int cursor(int current, int size, int right, int left, int down) {
    if (size <= 0)
        return 0;
    if (current >= size)
        current = 0;
    return (current + size + right - left + 3 * down) % size;
}
API(choice) int choice(int current, int left, int right) {
    if (right)
        return 1;
    if (left)
        return 0;
    return current;
}
API(shopAction) int shopAction(int owned, int equipped, double coins, double price) {
    if (owned)
        return TOGGLE;
    if (equipped && coins >= price)
        return ASK;
    return BUY;
}
// 金幣只允許安全整數交易。負數表示拒絕，零表示剛好用完。
API(purchase) double purchase(int available, double coins, double price) {
    if (!available || !(price > 0 && price <= 9007199254740991.0))
        return -1;
    if (price != __builtin_floor(price) || coins < price)
        return -1;
    return coins - price;
}
API(equipment) int equipment(int kind) {
    switch (kind) {
    case MUSHROOM:
        return GROW;
    case FIRE:
    case ICE:
        return FLOWER;
    case LIFE:
        return EXTRA_LIFE;
    case CHARM:
        return SHIELD;
    case HOURGLASS:
        return CLOCK;
    case PENGUIN:
    case FLY:
    case STAR:
        return SPECIAL;
    default:
        return NONE;
    }
}
API(startLives) int startLives(int base, int kind) {
    return base + (equipment(kind) == EXTRA_LIFE);
}
API(bonusTime) int bonusTime(int kind) { return equipment(kind) == CLOCK ? 30 : 0; }
