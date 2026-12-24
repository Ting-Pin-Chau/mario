#include "api.h"
#include "world.h"
// 倒數、彈跳次數與碰撞順序一致。先撞牆再處理落地反彈。
API(projectile)
int projectile(double dt, double scale, int maxBounces, double rebound, double bottom) {
    Body *b = &body;
    int index;
    b->life -= dt;
    if (b->life <= 0)
        return 1;
    b->vy = fall(b->vy, p.gravity * 0.9 * scale, dt, p.maxFall);
    b->x += b->vx * dt;
    if (edge(b->x, b->y, b->w, b->h, true, true, &index))
        return 1;
    b->y += b->vy * dt;
    if (edge(b->x, b->y, b->w, b->h, false, false, &index)) {
        if (b->vy <= 0)
            return 1;
        b->y = boundary(b->vy, index, p.tile, b->h);
        if (b->bounces >= maxBounces)
            return 1;
        b->bounces++;
        b->vy = -rebound;
    }
    return b->y > bottom + 60;
}
