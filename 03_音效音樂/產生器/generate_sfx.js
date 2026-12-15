'use strict';
// 音效產生器：跳躍、金幣、踩踏、強化、遊戲結束
const fs = require('fs');
const path = require('path');
const { SAMPLE_RATE, encodeWAV, makeSamples, sine, square, triangle, saw, lerp, expDecay } = require('./wav.js');

const OUT = path.join(__dirname, '..');

function saveWAV(samples, file) {
  const buf = encodeWAV(samples);
  fs.writeFileSync(file, buf);
  console.log('  ✓', path.basename(file), `(${(samples.length / SAMPLE_RATE).toFixed(2)}s, ${(buf.length / 1024).toFixed(1)}KB)`);
}

// ---------- 跳躍音效 ----------
// 快速上升的音調（0.15秒）
function sfxJump() {
  const dur = 0.15;
  const s = makeSamples(dur);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const p = t / dur;
    // 頻率從 200Hz 線性上升到 600Hz
    const freq = lerp(200, 600, p);
    // 方波 + 指數衰減
    const env = expDecay(t, 8) * 0.5;
    s[i] = square(t, freq) * env;
  }
  return s;
}

// ---------- 金幣音效 ----------
// 經典雙音（B5 -> E6，0.3秒）
function sfxCoin() {
  const dur = 0.3;
  const s = makeSamples(dur);
  const note1 = 988;  // B5
  const note2 = 1319; // E6
  const split = 0.06;
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    let freq, env;
    if (t < split) {
      freq = note1;
      env = 0.4;
    } else {
      freq = note2;
      env = expDecay(t - split, 6) * 0.4;
    }
    s[i] = sine(t, freq) * env;
  }
  return s;
}

// ---------- 踩踏音效 ----------
// 短促的噪音+低音（0.1秒）
function sfxStomp() {
  const dur = 0.1;
  const s = makeSamples(dur);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    // 噪音（隨機）+ 低音三角波
    const noise = (Math.random() * 2 - 1) * 0.3;
    const tone = triangle(t, 100) * 0.4;
    const env = expDecay(t, 20) * 0.5;
    s[i] = (noise + tone) * env;
  }
  return s;
}

// ---------- 強化音效 ----------
// 上升琶音（C5-E5-G5-C6，0.4秒）
function sfxPowerUp() {
  const dur = 0.4;
  const s = makeSamples(dur);
  const notes = [523, 659, 784, 1047]; // C5, E5, G5, C6
  const noteDur = dur / notes.length;
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const idx = Math.min(Math.floor(t / noteDur), notes.length - 1);
    const freq = notes[idx];
    const env = expDecay(t - idx * noteDur, 4) * 0.35;
    s[i] = sine(t, freq) * env;
  }
  return s;
}

// ---------- 遊戲結束音效 ----------
// 下降旋律（0.8秒）
function sfxGameOver() {
  const dur = 0.8;
  const s = makeSamples(dur);
  // 簡單下降：C5 -> G4 -> E4 -> C4
  const notes = [523, 392, 330, 262];
  const noteDur = dur / notes.length;
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const idx = Math.min(Math.floor(t / noteDur), notes.length - 1);
    const freq = notes[idx];
    const env = expDecay(t - idx * noteDur, 3) * 0.35;
    s[i] = triangle(t, freq) * env;
  }
  return s;
}

// ---------- 執行 ----------
console.log('=== 音效產生器 ===\n');
saveWAV(sfxJump(), path.join(OUT, 'jump.wav'));
saveWAV(sfxCoin(), path.join(OUT, 'coin.wav'));
saveWAV(sfxStomp(), path.join(OUT, 'stomp.wav'));
saveWAV(sfxPowerUp(), path.join(OUT, 'powerup.wav'));
saveWAV(sfxGameOver(), path.join(OUT, 'gameover.wav'));
console.log('\n=== 音效完成 ===');