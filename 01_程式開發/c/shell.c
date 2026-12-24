#include "api.h"
#include "world.h"
// 靜止的龜殼只垂直下落。移動中的龜殼會反彈，並回報是否要播放撞牆聲。
API(shell) int shell(double dt, int moving, double bottom) {
    Body *b = &body;
    int index;
    bool bounced = false;
    b->vy += p.gravity * dt;
    if (moving) {
        if (b->vy > p.maxFall)
            b->vy = p.maxFall;
        b->x += b->vx * dt;
        if (edge(b->x, b->y + 4, b->w, b->h - 8, true, b->vx > 0, &index)) {
            b->x = boundary(b->vx, index, p.tile, b->w);
            b->vx = -b->vx;
            bounced = true;
        }
    }
    b->y += b->vy * dt;
    if ((moving || b->vy > 0) && edge(b->x + 2, b->y, b->w - 4, b->h, false, b->vy <= 0, &index)) {
        b->y = boundary(b->vy, index, p.tile, b->h);
        b->vy = 0;
    }
    return (bounced ? 1 : 0) | (b->y > bottom + 100 ? 2 : 0);
}
