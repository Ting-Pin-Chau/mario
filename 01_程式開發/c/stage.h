#pragma once
typedef struct {
    int width;
    const char *metadata;
    const char *rows[16];
} Stage;
extern const Stage *const adventure[5];
extern const Stage *const challenge[5];
