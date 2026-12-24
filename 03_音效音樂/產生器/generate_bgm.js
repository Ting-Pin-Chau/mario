'use strict';
// BGM 產生器：簡易 8 小節循環旋律（方波旋律 + 三角波低音）
const fs = require('fs');
const path = require('path');
const { SAMPLE_RATE, encodeWAV, makeSamples, sine, square, triangle, lerp, expDecay } = require('./wav.js');

const OUT = path.join(__dirname, '..');

// 音符頻率表（八度 3-6）
const NOTES = {
  'C3': 131, 'D3': 147, 'E3': 165, 'F3': 175, 'G3': 196, 'A3': 220, 'B3': 247,
  'C4': 262, 'D4': 294, 'E4': 330, 'F4': 349, 'G4': 392, 'A4': 440, 'B4': 494,
  'C5': 523, 'D5': 587, 'E5': 659, 'F5': 698, 'G5': 784, 'A5': 880, 'B5': 988,
  'C6': 1047, 'D6': 1175, 'E6': 1319, 'F6': 1397, 'G6': 1568, 'A6': 1760,
  'R': 0, // 休止
};

// 旋律（8小節，每小節4拍，每拍0.2秒 = 1.6秒/小節，總計12.8秒）
// 使用簡易原創旋律，避免直接複製瑪利歐主題
const MELODY = [
  // 小節 1
  'E5', 'E5', 'R', 'E5',
  // 小節 2
  'R', 'C5', 'E5', 'R',
  // 小節 3
  'G5', 'R', 'R', 'R',
  // 小節 4
  'G4', 'R', 'R', 'R',
  // 小節 5
  'C5', 'R', 'R', 'G4',
  // 小節 6
  'R', 'R', 'E4', 'R',
  // 小節 7
  'R', 'A4', 'B4', 'R',
  // 小節 8
  'A4', 'G4', 'E5', 'G5',
];

// 低音（8小節，每小節4拍）
const BASS = [
  // 小節 1-2
  'C3', 'R', 'C3', 'R', 'C3', 'R', 'C3', 'R',
  // 小節 3-4
  'G3', 'R', 'G3', 'R', 'G3', 'R', 'G3', 'R',
  // 小節 5-6
  'C3', 'R', 'C3', 'R', 'E3', 'R', 'E3', 'R',
  // 小節 7-8
  'A3', 'R', 'A3', 'R', 'G3', 'R', 'G3', 'R',
];

function generateBGM() {
  const beatDur = 0.2; // 每拍 0.2 秒
  const totalBeats = MELODY.length;
  const dur = totalBeats * beatDur;
  const s = makeSamples(dur);

  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const beat = Math.floor(t / beatDur);
    const beatT = t - beat * beatDur; // 當前拍內時間

    // 旋律（方波）
    const melNote = MELODY[beat % MELODY.length];
    const melFreq = NOTES[melNote] || 0;
    let mel = 0;
    if (melFreq > 0) {
      const env = expDecay(beatT, 4) * 0.25;
      mel = square(t, melFreq) * env;
    }

    // 低音（三角波）
    const bassNote = BASS[beat % BASS.length];
    const bassFreq = NOTES[bassNote] || 0;
    let bass = 0;
    if (bassFreq > 0) {
      const env = expDecay(beatT, 3) * 0.2;
      bass = triangle(t, bassFreq) * env;
    }

    s[i] = mel + bass;
  }

  return s;
}

// ---------- 執行 ----------
console.log('=== BGM 產生器 ===\n');
const bgm = generateBGM();
const buf = encodeWAV(bgm);
fs.writeFileSync(path.join(OUT, 'bgm_main.wav'), buf);
console.log('  ✓ bgm_main.wav', `(${(bgm.length / SAMPLE_RATE).toFixed(2)}s, ${(buf.length / 1024).toFixed(1)}KB)`);
console.log('\n=== BGM 完成 ===');