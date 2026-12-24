'use strict';
// 純 Node 的 PNG 編碼器與像素圖塊點陣化工具（無外部依賴）
const zlib = require('zlib');

// ---------- CRC32 ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

// rgba: Buffer，長度 = width*height*4（RGBA，8-bit）
function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

// ---------- 調色盤 ----------
// 字元 -> [r,g,b,a]；'.' 或不存在 = 透明
function buildPalette(map) {
  const p = {};
  const keys = Object.keys(map);
  for (let i = 0; i < keys.length; i++) {
    const ch = keys[i];
    const v = map[ch];
    if (v === null || v === undefined) { p[ch] = null; continue; }
    const h = v.replace('#', '');
    p[ch] = [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
      255,
    ];
  }
  return p;
}

// rows: 字串陣列（每列一個字串）；palette: buildPalette 結果
// 回傳 { width, height, rgba }
function rasterize(rows, palette) {
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = rows[y];
    for (let x = 0; x < width; x++) {
      const ch = x < row.length ? row[x] : '.';
      const c = palette[ch];
      const off = (y * width + x) * 4;
      if (c) {
        rgba[off] = c[0];
        rgba[off + 1] = c[1];
        rgba[off + 2] = c[2];
        rgba[off + 3] = c[3];
      } // 否則保持 0（透明）
    }
  }
  return { width, height, rgba };
}

// 整數倍放大（最近鄰，保持像素風格）
function scaleImage(img, scale) {
  if (scale === 1) return img;
  const { width, height, rgba } = img;
  const w2 = width * scale;
  const h2 = height * scale;
  const out = Buffer.alloc(w2 * h2 * 4);
  for (let y = 0; y < h2; y++) {
    const sy = Math.floor(y / scale);
    for (let x = 0; x < w2; x++) {
      const sx = Math.floor(x / scale);
      const src = (sy * width + sx) * 4;
      const dst = (y * w2 + x) * 4;
      out[dst] = rgba[src];
      out[dst + 1] = rgba[src + 1];
      out[dst + 2] = rgba[src + 2];
      out[dst + 3] = rgba[src + 3];
    }
  }
  return { width: w2, height: h2, rgba: out };
}

// 將多張圖水平相連成一張圖（用於 spritesheet）
function hcat(images) {
  const height = Math.max(...images.map((i) => i.height));
  const width = images.reduce((s, i) => s + i.width, 0);
  const out = Buffer.alloc(width * height * 4);
  let xoff = 0;
  for (const img of images) {
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const src = (y * img.width + x) * 4;
        const dst = (y * width + (xoff + x)) * 4;
        out[dst] = img.rgba[src];
        out[dst + 1] = img.rgba[src + 1];
        out[dst + 2] = img.rgba[src + 2];
        out[dst + 3] = img.rgba[src + 3];
      }
    }
    xoff += img.width;
  }
  return { width, height, rgba: out };
}

// 將多張圖垂直相連成一張圖
function vcat(images) {
  const width = Math.max(...images.map((i) => i.width));
  const height = images.reduce((s, i) => s + i.height, 0);
  const out = Buffer.alloc(width * height * 4);
  let yoff = 0;
  for (const img of images) {
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const src = (y * img.width + x) * 4;
        const dst = ((yoff + y) * width + x) * 4;
        out[dst] = img.rgba[src];
        out[dst + 1] = img.rgba[src + 1];
        out[dst + 2] = img.rgba[src + 2];
        out[dst + 3] = img.rgba[src + 3];
      }
    }
    yoff += img.height;
  }
  return { width, height, rgba: out };
}

module.exports = { encodePNG, buildPalette, rasterize, scaleImage, hcat, vcat };