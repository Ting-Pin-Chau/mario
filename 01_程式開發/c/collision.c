#include "world.h"
// 將角色推回碰撞邊界，保留原版 0.01 像素間隔。
API(boundary) double boundary(double delta, double index, double tile, double size) {
    return delta > 0 ? index * tile - size - 0.01 : (index + 1) * tile + 0.01;
}
API(overlap)
int overlap(double x, double y, double w, double h, double bx, double by, double bw, double bh) {
    return x < bx + bw && x + w > bx && y < by + bh && y + h > by;
}

bool edge(double x, double y, double w, double h, bool horizontal, bool pickMin, int *out) {
    int left = cell(x), right = cell(x + w - 0.01);
    int top = cell(y), bottom = cell(y + h - 0.01);
    bool found = false;
    for (int row = top; row <= bottom; row++) {
        for (int col = left; col <= right; col++) {
            if (!solid(col, row))
                continue;
            int index = horizontal ? col : row;
            if (!found || (pickMin ? index < *out : index > *out))
                *out = index;
            found = true;
        }
    }
    return found;
}
API(fall) double fall(double speed, double gravity, double dt, double limit) {
    double v = speed + gravity * dt;
    return v > limit ? limit : v;
}

Body body;
API(bodyData) Body *bodyData(void) { return &body; }
