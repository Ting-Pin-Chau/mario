#include "api.h"
#include "stage.h"
HOST void spawn(int type, int x, int y);

static const Stage *stage(int id) {
    if (id < 0 || id >= 10)
        return adventure[0];
    return id < 5 ? adventure[id] : challenge[id - 5];
}
API(metadata) const char *metadata(int id) { return stage(id)->metadata; }
API(mapWidth) int mapWidth(int id) { return stage(id)->width; }
API(mapRow) const char *mapRow(int id, int row) {
    return row >= 0 && row < 16 ? stage(id)->rows[row] : "";
}

enum Tile { EMPTY, GROUND, BRICK, SNOW, QUESTION, USED, FIRE, ICE, PIPE };
static int grid[16 * 256];

// 空白尾端省略，讀取時補回原本寬度。先掃描地圖，再由瀏覽器套用可變道具。
API(loadMap) int *loadMap(int id, int tile, int smallHeight) {
    const Stage *s = stage(id);
    if (s->width > 256)
        return 0;
    for (int r = 0; r < 16; r++) {
        const char *line = s->rows[r];
        for (int c = 0; c < s->width; c++) {
            int x = c * tile, y = r * tile;
            enum Tile value = EMPTY;
            switch (*line) {
            case '#':
                value = GROUND;
                break;
            case 'B':
                value = BRICK;
                break;
            case 's':
                value = SNOW;
                break;
            case '?':
                value = QUESTION;
                break;
            case 'X':
                value = USED;
                break;
            case 'f':
                value = FIRE;
                break;
            case 'i':
                value = ICE;
                break;
            case 'n':
                value = PIPE;
                break;
            case 'P':
            case 'S':
                spawn(0, x, y + tile - smallHeight);
                break;
            case 'o':
                spawn(1, x + 4, y + 4);
                break;
            case 'G':
                spawn(2, x, y + tile - 28);
                break;
            case 'T':
                spawn(3, x, y + tile - 40);
                break;
            case 'F':
                spawn(4, c, r);
                break;
            }
            grid[r * s->width + c] = value;
            if (*line)
                line++;
        }
    }
    return grid;
}
