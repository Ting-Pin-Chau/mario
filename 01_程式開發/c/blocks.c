#include "api.h"
#include "world.h"
HOST void breakBrick(int col, int row);

// 企鵝側撞先打碎紅磚，再重新檢查剩餘的牆面。
API(horizontal) int horizontal(double dx, double width, int sliding) {
    Body *b = &body;
    if (!dx)
        return 0;
    b->x += dx;
    if (b->x > width - b->w)
        b->x = width - b->w;
    if (b->x < 0)
        b->x = 0;
    int index;
    if (sliding) {
        int left = cell(b->x), right = cell(b->x + b->w - 0.01);
        int top = cell(b->y + 4), bottom = cell(b->y + 4 + (b->h - 8) - 0.01);
        for (int r = top; r <= bottom; r++)
            for (int c = left; c <= right; c++)
                if (solid(c, r))
                    breakBrick(c, r);
    }
    if (!edge(b->x, b->y + 4, b->w, b->h - 8, true, dx > 0, &index))
        return 0;
    b->x = boundary(dx, index, p.tile, b->w);
    b->vx = 0;
    return 1;
}
// -1 代表無碰撞。回傳撞到的列號供方塊事件使用。
API(vertical) int vertical(double dy) {
    Body *b = &body;
    if (!dy)
        return -1;
    b->y += dy;
    int row;
    if (!edge(b->x + 2, b->y, b->w - 4, b->h, false, dy > 0, &row))
        return -1;
    b->y = boundary(dy, row, p.tile, b->h);
    b->vy = 0;
    return row;
}
