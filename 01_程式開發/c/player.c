#include "world.h"
Player p;
API(playerData) Player *playerData(void) { return &p; }

static double countdown(double t, double dt) { return t > dt ? t - dt : 0; }
int cell(double a) { return (int)__builtin_floor(a / p.tile); }
static bool nearWall(int dir) {
    int col = cell(dir < 0 ? p.x - 2 : p.x + p.w + 2);
    return solid(col, cell(p.y + 6)) || solid(col, cell(p.y + p.h / 2)) ||
           solid(col, cell(p.y + p.h - 6));
}

API(physics)
void physics(double dt, int dir, int ice, int penguin, int flying, int held, int down) {
    p.coyote = countdown(p.coyote, dt);
    p.invincible = countdown(p.invincible, dt);
    p.wallJumpLock = countdown(p.wallJumpLock, dt);
    p.fireCooldown = countdown(p.fireCooldown, dt);
    p.starTimer = countdown(p.starTimer, dt);

    double old = p.vx;
    if (p.wallJumpLock > 0)
        dir = 0;
    if (penguin && !p.sliding && p.onGround && dir && startSlide()) {
        p.sliding = 1;
        sound(0);
    }
    if (dir)
        p.facing = dir;
    if (p.sliding) {
        p.vx = p.facing * p.slideSpeed;
    } else if (dir) {
        p.vx += dir * (p.onGround ? p.accel : p.airAccel) * dt;
        if (p.vx > p.speed)
            p.vx = p.speed;
        if (p.vx < -p.speed)
            p.vx = -p.speed;
    } else {
        double friction = p.friction * dt * (p.onGround ? (ice ? 0.24 : 1) : 0.3);
        if (__builtin_fabs(p.vx) <= friction)
            p.vx = 0;
        else
            p.vx -= p.vx < 0 ? -friction : friction;
    }
    p.pivot = dir * old < 0 && __builtin_fabs(p.vx) < 0.001;
    p.wallDir = !p.onGround && dir && nearWall(dir) ? dir : 0;
    p.wallSliding = p.wallDir && p.vy > 0;
    if ((p.onGround || p.coyote > 0 || p.wallSliding) && (consumeJump() || held)) {
        p.sliding = 0;
        if (p.wallSliding) {
            p.vy = -p.wallY;
            p.vx = -p.wallDir * p.wallX;
            p.wallJumpLock = p.lock;
            p.facing = -p.wallDir;
            p.wallDir = 0;
            sound(1);
        } else {
            p.vy = -p.jump;
            p.coyote = 0;
            sound(2);
        }
    }
    if (!p.flyBoostUsed && !held && p.vy < -200)
        p.vy = -200;
    bool fast = down && !p.onGround && p.vy >= 0;
    p.vy += p.gravity * (fast ? 2 : 1) * dt;
    double limit = p.wallSliding ? p.wallMax : fast ? p.fastFall : p.maxFall;
    if (flying && p.flyBoostUsed && !p.onGround && limit > p.glideMax)
        limit = p.glideMax;
    if (p.vy > limit)
        p.vy = limit;
    p.onGround = 0;
}
