#include "world.h"
// 腳底中心須落在管口最上層，並且玩家已著地。
API(atPipe) int atPipe(double x, double y, double w, double h, int col, int row) {
    int cx = cell(x + w / 2);
    int cy = cell(y + h + 1);
    return cx >= col && cx <= col + 1 && cy == row;
}
API(arrive) void arrive(int col, int row) {
    body.x = (col + 1) * p.tile - body.w / 2;
    body.y = row * p.tile - body.h - 0.01;
    body.vx = 0;
    body.vy = 0;
}
API(pipeDelay) double pipeDelay(int linked) { return linked ? 0.6 : 0; }

extern int unlocked(int, int, int);
API(pipeTarget) int pipeTarget(int next, int current, int target, int count, int progress) {
    int destination = next ? current + 1 : target;
    return unlocked(destination, count, progress) ? destination : -1;
}
API(transition) int transition(int fadingOut, double remaining) {
    if (remaining > 0)
        return 0;
    return fadingOut ? 1 : 2;
}
