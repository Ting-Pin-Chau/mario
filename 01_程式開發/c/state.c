#include "api.h"
// 由 C 控制每一步的狀態分派。按鍵只有在對應狀態才消耗，避免吞掉跳躍緩衝。
enum State { MENU, SHOP, PLAYING, PAUSED, TRANSITION, CLEAR, GAME_OVER };
enum Key { ESC, PAUSE, CONFIRM, LEFT, RIGHT, DOWN };
HOST int key(int action);
HOST void enterMenu(void), pauseGame(void), resumeGame(void), advance(void), retry(void);
HOST void pausedEffects(double), menuStep(double), shopStep(double), pipeStep(double);
HOST void setDelay(double), setTime(double);
extern void play(double dt, double timeLeft);

API(update) void update(int state, double dt, double time, double delay, int nextAvailable) {
    if (state == PAUSED) {
        if (key(ESC))
            enterMenu();
        else if (key(PAUSE))
            resumeGame();
        pausedEffects(dt);
        return;
    }
    if (key(PAUSE) && (state == PLAYING || state == TRANSITION || state == CLEAR)) {
        pauseGame();
        return;
    }
    if (state == MENU) {
        menuStep(dt);
        return;
    }
    if (state == SHOP) {
        shopStep(dt);
        return;
    }
    if (key(ESC)) {
        enterMenu();
        return;
    }
    switch (state) {
    case CLEAR:
        delay -= dt;
        setDelay(delay);
        if (key(CONFIRM) || (delay <= 0 && nextAvailable))
            advance();
        return;
    case GAME_OVER:
        if (key(CONFIRM))
            retry();
        return;
    case TRANSITION:
        pipeStep(dt);
        return;
    default:
        time -= dt;
        if (time < 0)
            time = 0;
        setTime(time);
        play(dt, time);
    }
}

// 以目前欄位回傳下一步。取消的優先度高於購買。
enum Dialog { WAIT, CANCEL, PURCHASE };
API(dialog) int dialog(int choice) {
    if (key(ESC))
        return CANCEL;
    if (!key(CONFIRM))
        return WAIT;
    return choice == 0 ? PURCHASE : CANCEL;
}
API(menuSelection) int menuSelection(int index, int count, int progress) {
    if (!key(CONFIRM))
        return 0;
    if (index == count)
        return 1;
    if (index >= progress)
        return 2;
    return 3;
}
