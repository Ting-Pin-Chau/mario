#include "api.h"
extern int overlap(double, double, double, double, double, double, double, double);
HOST void gameOver(void), respawn(void);
HOST void finish(double score, int extraLives);

// 從零起算的關卡編號，進度存檔則以已開放的關卡數記錄。
API(unlocked) int unlocked(int index, int count, int progress) {
    return index >= 0 && index < count && index < progress;
}
API(unlockNext) int unlockNext(int completed, int count, int progress) {
    if (completed == progress && completed < count)
        return progress + 1;
    return progress;
}
API(death) void death(int lives) {
    if (lives <= 0)
        gameOver();
    else
        respawn();
}
API(camera) double camera(double x, double w, double mapWidth, double viewWidth) {
    double target = x + w / 2 - viewWidth / 2;
    if (target > mapWidth - viewWidth)
        target = mapWidth - viewWidth;
    return target < 0 ? 0 : target;
}
API(checkGoal)
void checkGoal(double x, double y, double w, double h, int col, int row, double tile, int awarded,
               int zone, int lives, double score, double time, int bonus) {
    double left = col * tile, top = (row - 7) * tile;
    if (!overlap(x, y, w, h, left + 12, top, 8, 8 * tile))
        return;
    bool high = !awarded && overlap(x, y, w, h, left, top, tile, zone * tile);
    finish(score + __builtin_floor(time) * bonus, high ? lives : 0);
}
