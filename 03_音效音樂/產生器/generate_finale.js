'use strict';
const { encodeWAV } = require('./wav');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

// 八小節，每小節十六個音，交錯高音分解和弦、低音與鼓聲。
const rate = 22050;
const beat = Math.round(rate * 0.1125);
const chords = [
  [48, 55, 64, 67], [45, 52, 60, 64], [41, 48, 57, 60], [43, 50, 59, 62],
  [45, 52, 60, 64], [40, 47, 55, 59], [41, 48, 57, 60], [43, 50, 59, 62]
];
const order = [0, 2, 3, 2, 1, 2, 3, 1, 2, 3, 1, 2, 3, 2, 1, 2];
const sine = (n, t) => Math.sin(2 * Math.PI * 440 * 2 ** ((n - 69) / 12) * t);
const samples = new Float32Array(chords.length * 16 * beat);
for (const [k, chord] of chords.entries()) {
  for (let n = 0; n < 16; n++) {
    const pitch = chord[order[(n + 2 * k) % 16]] + 12;
    for (let i = 0; i < beat; i++) {
      const t = i / rate;
      const u = (i + n % 4 * beat) / rate;
      const lead = (sine(pitch, t) + 0.18 * sine(pitch + 12, t)) *
        Math.min(t * 180, 1) * Math.exp(-32 * t) * (1 - i / beat);
      const bass = sine(chord[0] + (n >= 8 && n < 12 ? 7 : 0), u) *
        Math.exp(-5 * u) * Math.min(u * 90, 1) * (1 - u / 0.45);
      const kick = Math.sin(2 * Math.PI * (100 * u - 95 * u * u)) * Math.exp(-24 * u);
      samples[(k * 16 + n) * beat + i] = 0.16 * lead + 0.17 * bass + 0.12 * kick;
    }
  }
}
const wav = encodeWAV(samples);
for (const dir of ['..', '../../01_程式開發/assets/音效']) {
  writeFileSync(join(__dirname, dir, 'finale.wav'), wav);
}
