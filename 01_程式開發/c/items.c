#include "api.h"
#include "world.h"

API(rise) double rise(double y, double target, double speed, double dt) {
    double next = y - speed * dt;
    return next < target ? target : next;
}

// 長大菇先從磚塊升起，再開始受重力影響。撞牆時只反向，不穿過地塊。
API(mushroom) int mushroom(double dt, double target, int emerging, double bottom) {
    Body *b = &body;
    if (emerging) {
        b->y = rise(b->y, target, 60, dt);
        return b->y > target ? 1 : 0;
    }
    b->vy = fall(b->vy, p.gravity, dt, p.maxFall);
    double next = b->x + b->vx * dt;
    int index;
    if (edge(next, b->y, b->w, b->h, true, true, &index))
        b->vx = -b->vx;
    else
        b->x = next;
    b->y += b->vy * dt;
    if (b->vy > 0 && edge(b->x, b->y, b->w, b->h, false, true, &index)) {
        b->y = boundary(b->vy, index, p.tile, b->h);
        b->vy = 0;
    }
    return b->y > bottom + 100 ? 2 : 0;
}
API(blockReward) int blockReward(int kind) {
    if (kind == 1)
        return 1;
    return kind > 1 ? 2 : 0;
}
API(pickup) int pickup(int kind, int small) {
    if (kind == 1)
        return small ? 1 : 0;
    if (kind == 7 || kind == 8 || kind == 9)
        return 3;
    return 2;
}
