'use strict';
// 主產生腳本：輸出所有美術素材 PNG 到 02_美術素材/ 各子資料夾。
// 執行方式：node 02_美術素材/產生器/generate.js
const fs = require('fs');
const path = require('path');
const { encodePNG, buildPalette, rasterize, scaleImage, hcat, vcat } = require('./png.js');
const PALETTE_MAP = require('./palette_v3.js');
const mario = require('./sprites_mario_v3.js');
const enemies = require('./sprites_enemies_v3.js');
const tiles = require('./sprites_tiles_v3.js');
const items = require('./sprites_items_v3.js');
const ui = require('./sprites_ui_v3.js');
const bg = require('./sprites_bg.js');

const OUT = path.join(__dirname, '..');
const pal = buildPalette(PALETTE_MAP);

// ---------- 工具 ----------
function savePNG(img, file) {
  const buf = encodePNG(img.width, img.height, img.rgba);
  fs.writeFileSync(file, buf);
  console.log('  ✓', path.relative(OUT, file), `(${img.width}x${img.height})`);
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function render(rows) {
  return rasterize(rows, pal);
}

// 填色圖（用於背景）
function fill(w, h, hex) {
  const c = buildPalette({ '#': hex })['#'];
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = c[0];
    rgba[i * 4 + 1] = c[1];
    rgba[i * 4 + 2] = c[2];
    rgba[i * 4 + 3] = c[3];
  }
  return { width: w, height: h, rgba };
}

// 平鋪：把小圖重複貼滿大圖
function tile(img, w, h) {
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const src = ((y % img.height) * img.width + (x % img.width)) * 4;
      const dst = (y * w + x) * 4;
      out[dst] = img.rgba[src];
      out[dst + 1] = img.rgba[src + 1];
      out[dst + 2] = img.rgba[src + 2];
      out[dst + 3] = img.rgba[src + 3];
    }
  }
  return { width: w, height: h, rgba: out };
}

// 山：三角形，含Snow頂
function mountain(w, h) {
  const rgba = Buffer.alloc(w * h * 4);
  const green = buildPalette({ '#': '#2c7830' })['#'];
  const dark = buildPalette({ '#': '#1a5c20' })['#'];
  const snow = buildPalette({ '#': '#f4f4f4' })['#'];
  const cx = w / 2;
  for (let y = 0; y < h; y++) {
    const halfW = (y / h) * cx;
    for (let x = 0; x < w; x++) {
      if (Math.abs(x - cx) <= halfW) {
        const off = (y * w + x) * 4;
        let c;
        if (y < h * 0.25) c = snow;
        else if (x < cx - halfW * 0.3) c = dark;
        else c = green;
        rgba[off] = c[0];
        rgba[off + 1] = c[1];
        rgba[off + 2] = c[2];
        rgba[off + 3] = c[3];
      }
    }
  }
  return { width: w, height: h, rgba };
}

// ---------- 輸出 ----------
console.log('=== 美術素材產生器 ===\n');

// 1. 角色
console.log('[角色]');
const charDir = path.join(OUT, '角色');
ensureDir(charDir);
const marioKeys = Object.keys(mario);
for (let i = 0; i < marioKeys.length; i++) {
  const name = marioKeys[i];
  savePNG(render(mario[name]), path.join(charDir, `mario_${name}.png`));
}
const enemyKeys = Object.keys(enemies);
for (let i = 0; i < enemyKeys.length; i++) {
  const name = enemyKeys[i];
  savePNG(render(enemies[name]), path.join(charDir, `${name}.png`));
}
// 瑪利歐 spritesheet（站立/跑步x3/跳躍 橫向排列）
const marioSheet = hcat(marioKeys.map((k) => render(mario[k])));
savePNG(marioSheet, path.join(charDir, 'mario_spritesheet.png'));
// 敵人 spritesheet
const enemySheet = hcat(enemyKeys.map((k) => render(enemies[k])));
savePNG(enemySheet, path.join(charDir, 'enemies_spritesheet.png'));

// 2. 地塊
console.log('\n[地塊]');
const tileDir = path.join(OUT, '地塊');
ensureDir(tileDir);
const tileKeys = Object.keys(tiles);
for (let i = 0; i < tileKeys.length; i++) {
  const name = tileKeys[i];
  savePNG(render(tiles[name]), path.join(tileDir, `${name}.png`));
}
// tileset（橫向排列所有地塊）
const tileset = hcat(tileKeys.map((k) => render(tiles[k])));
savePNG(tileset, path.join(tileDir, 'tileset.png'));

// 3. 道具
console.log('\n[道具]');
const itemDir = path.join(OUT, '道具');
ensureDir(itemDir);
const itemKeys = Object.keys(items);
for (let i = 0; i < itemKeys.length; i++) {
  const name = itemKeys[i];
  savePNG(render(items[name]), path.join(itemDir, `${name}.png`));
}
// 道具 spritesheet
const itemSheet = hcat(itemKeys.map((k) => render(items[k])));
savePNG(itemSheet, path.join(itemDir, 'items_spritesheet.png'));

// 4. UI
console.log('\n[UI]');
const uiDir = path.join(OUT, 'UI');
ensureDir(uiDir);
const uiKeys = Object.keys(ui);
for (let i = 0; i < uiKeys.length; i++) {
  const name = uiKeys[i];
  savePNG(render(ui[name]), path.join(uiDir, `${name}.png`));
}
const uiSheet = hcat(uiKeys.map((k) => render(ui[k])));
savePNG(uiSheet, path.join(uiDir, 'ui_spritesheet.png'));

// 5. 背景
console.log('\n[背景]');
const bgDir = path.join(OUT, '背景');
ensureDir(bgDir);
// 天空（640x360，純色）
savePNG(fill(640, 360, bg.SKY_COLOR), path.join(bgDir, 'sky.png'));
// 山（128x64）
savePNG(mountain(128, 64), path.join(bgDir, 'mountain.png'));
// 雲朵（平鋪 256x64，放大 3 倍）
savePNG(tile(scaleImage(render(bg.CLOUD), 3), 256, 64), path.join(bgDir, 'cloud_tile.png'));
// 灌木（平鋪 256x32，放大 3 倍）
savePNG(tile(scaleImage(render(bg.BUSH), 3), 256, 32), path.join(bgDir, 'bush_tile.png'));
// 完整背景（天空+山+灌木 組合，640x360）
const skyBg = fill(640, 360, bg.SKY_COLOR);
// 把山貼在底部
const mtn = mountain(128, 64);
// 把山重複貼在底部
for (let x = 0; x < 640; x += 128) {
  for (let y = 0; y < 64; y++) {
    for (let xx = 0; xx < 128; xx++) {
      const src = (y * 128 + xx) * 4;
      const dst = ((360 - 64 + y) * 640 + (x + xx)) * 4;
      skyBg.rgba[dst] = mtn.rgba[src];
      skyBg.rgba[dst + 1] = mtn.rgba[src + 1];
      skyBg.rgba[dst + 2] = mtn.rgba[src + 2];
      skyBg.rgba[dst + 3] = mtn.rgba[src + 3];
    }
  }
}
// 把雲朵貼在中間（放大 3 倍）
const cloud = scaleImage(render(bg.CLOUD), 3);
for (let x = 0; x < 640; x += 48) {
  for (let y = 0; y < cloud.height; y++) {
    for (let xx = 0; xx < cloud.width; xx++) {
      const src = (y * cloud.width + xx) * 4;
      const dst = ((60 + y) * 640 + (x + xx)) * 4;
      if (cloud.rgba[src + 3] > 0) {
        skyBg.rgba[dst] = cloud.rgba[src];
        skyBg.rgba[dst + 1] = cloud.rgba[src + 1];
        skyBg.rgba[dst + 2] = cloud.rgba[src + 2];
        skyBg.rgba[dst + 3] = cloud.rgba[src + 3];
      }
    }
  }
}
// 把灌木貼在底部（山前面，放大 3 倍）
const bush = scaleImage(render(bg.BUSH), 3);
for (let x = 0; x < 640; x += 48) {
  for (let y = 0; y < bush.height; y++) {
    for (let xx = 0; xx < bush.width; xx++) {
      const src = (y * bush.width + xx) * 4;
      const dst = ((360 - 24 + y) * 640 + (x + xx)) * 4;
      if (bush.rgba[src + 3] > 0) {
        skyBg.rgba[dst] = bush.rgba[src];
        skyBg.rgba[dst + 1] = bush.rgba[src + 1];
        skyBg.rgba[dst + 2] = bush.rgba[src + 2];
        skyBg.rgba[dst + 3] = bush.rgba[src + 3];
      }
    }
  }
}
savePNG(skyBg, path.join(bgDir, 'background_full.png'));

console.log('\n=== 全部完成 ===');