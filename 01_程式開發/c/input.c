#include "api.h"
// 手把與方向鍵共用動作。軸值剛好等於臨界值時仍停在中間。
API(gamepad) int gamepad(double x, double y, int buttons) {
    int keys = 0;
    if ((buttons & (1 << 14)) || x < -0.45)
        keys |= 1;
    if ((buttons & (1 << 15)) || x > 0.45)
        keys |= 2;
    if ((buttons & (1 << 13)) || y > 0.45)
        keys |= 4;
    if (buttons & 1)
        keys |= 8;
    if (buttons & 4)
        keys |= 16;
    if (buttons & 2)
        keys |= 32;
    if (buttons & (1 << 9))
        keys |= 64;
    return keys;
}
API(bufferTime) double bufferTime(double remaining, double dt) {
    return remaining > 0 ? remaining - dt : remaining;
}
API(direction) int direction(int left, int right) { return right - left; }
