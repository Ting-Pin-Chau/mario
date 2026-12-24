#pragma once
#include "api.h"
HOST int solid(int col, int row);
HOST int consumeJump(void), startSlide(void);
HOST void sound(int id);
// 與 bridge.js 共用的連續 double 欄位，避免每幀配置物件。
typedef struct {
    double x, y, w, h, vx, vy, facing, onGround, coyote, invincible, wallJumpLock;
    double fireCooldown, starTimer, sliding, flyBoostUsed, pivot, wallDir, wallSliding;
    double tile, accel, airAccel, speed, friction, slideSpeed, wallY, wallX, lock;
    double jump, gravity, fastFall, maxFall, wallMax, glideMax;
} Player;
extern Player p;
int cell(double a);
bool edge(double x, double y, double w, double h, bool horizontal, bool pickMin, int *out);
double boundary(double delta, double index, double tile, double size);
double fall(double speed, double gravity, double dt, double limit);
typedef struct {
    double x, y, w, h, vx, vy, life, bounces;
} Body;
extern Body body;
