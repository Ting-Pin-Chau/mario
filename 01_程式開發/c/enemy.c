#include "world.h"
// 敵人的移動與轉身。沿用舊版多格碰撞時選取的行列順序。
typedef struct {
    double x, y, w, h, vx, vy, grounded, turnAhead, impact;
} Enemy;
static Enemy e;
API(enemyData) Enemy *enemyData(void) { return &e; }

API(walk) void walk(double dt) {
    int index;
    e.vy = fall(e.vy, p.gravity, dt, p.maxFall);
    e.x += e.vx * dt;
    if (edge(e.x, e.y + 4, e.w, e.h - 8, true, e.vx > 0, &index)) {
        e.x = boundary(e.vx, index, p.tile, e.w);
        e.vx = -e.vx;
    }
    e.impact = e.vy;
    e.y += e.vy * dt;
    e.grounded = 0;
    e.turnAhead = 0;
    if (edge(e.x + 2, e.y, e.w - 4, e.h, false, e.vy <= 0, &index)) {
        e.y = boundary(e.vy, index, p.tile, e.h);
        e.grounded = e.vy > 0;
        e.vy = 0;
    }
    if (!e.grounded)
        return;
    double ahead = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
    int row = cell(e.y + e.h + 4);
    if (!solid(cell(ahead), row)) {
        e.vx = -e.vx;
        return;
    }
    int dir = (e.vx > 0) - (e.vx < 0);
    for (int i = 1; i <= 7; i++) {
        int col = cell(ahead + dir * i);
        if (!solid(col, row) || solid(col, cell(e.y + e.h / 2))) {
            e.turnAhead = (8 - i) / 8.0;
            break;
        }
    }
}

// 冰凍優先於被踩扁；狀態解除當幀不移動。
API(enemyState) int enemyState(int frozen, double iceTime, double flatTime, double dt) {
    if (frozen)
        return iceTime - dt <= 0 ? 2 : 1;
    if (flatTime > 0)
        return flatTime - dt <= 0 ? 4 : 3;
    return 0;
}
