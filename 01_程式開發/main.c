// C17 遊戲主程式。瀏覽器提供時鐘、輸入、畫面與地圖查詢。
#include "c/api.h"
HOST int playing(void), needsFrame(void);
HOST void snapshot(void), tick(double), draw(double);

static double last, accumulator;
API(start) void start(double now) {
    last = now;
    accumulator = 0;
    draw(1);
}

// 固定時間步長，保留原版背景分頁回來時的 100 ms 上限。
API(frame) void frame(double now) {
    const double step = 1.0 / 60;
    double elapsed = (now - last) / 1000;
    last = now;
    accumulator += elapsed < 0 ? 0 : elapsed > 0.1 ? 0.1 : elapsed;
    while (accumulator + 1e-8 >= step) {
        if (playing())
            snapshot();
        tick(step);
        accumulator -= step;
        if (accumulator < 0)
            accumulator = 0;
    }
    if (needsFrame())
        draw(playing() ? accumulator / step : 1);
}

HOST int prepareWorld(double), movePlayer(double), firePressed(void);
HOST void lose(void), useSkill(void), updateObjects(double), hitEnemies(void);
HOST void coins(void), flag(void), pipe(void), effects(double);

// 關卡中的事件順序會影響同一幀碰到敵人、金幣與終點的結果。
API(play) void play(double dt, double timeLeft) {
    if (timeLeft <= 0) {
        lose();
        return;
    }
    if (prepareWorld(dt))
        return; // 進入水管
    if (movePlayer(dt)) {
        lose();
        return;
    }
    if (firePressed())
        useSkill();
    updateObjects(dt);
    hitEnemies();
    if (!playing())
        return;
    coins();
    flag();
    if (playing())
        pipe();
    effects(dt);
}
