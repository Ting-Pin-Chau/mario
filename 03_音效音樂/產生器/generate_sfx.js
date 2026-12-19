'use strict';
// 音效產生器：跳躍、金幣、踩踏、強化、遊戲結束＋撞擊類（頂塊／受傷／蹬牆跳／龜殼／投射物命中）＋道具使用類（發射／起飛／滑行）
const fs = require('fs');
const path = require('path');
const { SAMPLE_RATE, encodeWAV, makeSamples, sine, square, triangle, saw, lerp, expDecay, adsr } = require('./wav.js');

const OUT = path.join(__dirname, '..');

// 固定種子的假隨機數（mulberry32）：確保每次執行產生完全相同的 WAV，重跑不會產生假差異
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
  const rand = mulberry32(101);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    // 噪音（固定種子）+ 低音三角波
    const noise = (rand() * 2 - 1) * 0.3;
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

// ---------- 頂塊音效（頭頂問號塊／brick）----------
// 低頻悶響（0.12秒）：頻率快速下墜＋噪音撞擊感
function sfxBump() {
  const dur = 0.12;
  const s = makeSamples(dur);
  const rand = mulberry32(202);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const p = t / dur;
    const freq = lerp(180, 80, p);              // 低頻下墜＝悶響
    const tone = triangle(t, freq) * 0.6;
    const noise = (rand() * 2 - 1) * 0.25;
    const env = expDecay(t, 25) * 0.6;
    s[i] = (tone + noise) * env;
  }
  return s;
}

// ---------- 受傷音效（被敵人撞到）----------
// 下降「UGH」聲（0.3秒）：方波由高頻快速滑落，模擬吃痛
function sfxHurt() {
  const dur = 0.3;
  const s = makeSamples(dur);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const p = Math.min(1, t / (dur * 0.8));
    const freq = lerp(520, 130, p);
    const env = expDecay(t, 5) * 0.45;
    s[i] = square(t, freq) * env;
  }
  return s;
}

// ---------- 蹬牆跳音效 ----------
// 上升 whoosh（0.18秒）：噪音風切聲（隨時間減弱）＋上升方波，與一般跳躍區隔
function sfxWallJump() {
  const dur = 0.18;
  const s = makeSamples(dur);
  const rand = mulberry32(303);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const p = t / dur;
    const freq = lerp(260, 720, p);
    const tone = square(t, freq) * 0.3;
    const noise = (rand() * 2 - 1) * 0.35 * (1 - p); // 風切聲漸弱
    const env = expDecay(t, 10) * 0.5;
    s[i] = (tone + noise) * env;
  }
  return s;
}

// ---------- 龜殼撞擊音效 ----------
// 清脆「叩」撞擊（0.12秒）：噪音撞擊＋中頻鐘聲感，極快衰減
function sfxShell() {
  const dur = 0.12;
  const s = makeSamples(dur);
  const rand = mulberry32(404);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const noise = (rand() * 2 - 1) * 0.5;
    const tone = square(t, 240) * 0.3 + triangle(t, 480) * 0.2;
    const env = expDecay(t, 30) * 0.55;
    s[i] = (noise + tone) * env;
  }
  return s;
}

// ---------- 發射音效（火球／冰球）----------
// 短促「咻」聲（0.15秒）：方波快速下降＋少量噪音
function sfxShoot() {
  const dur = 0.15;
  const s = makeSamples(dur);
  const rand = mulberry32(505);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const p = t / dur;
    const freq = lerp(880, 280, p);
    const tone = square(t, freq) * 0.35;
    const noise = (rand() * 2 - 1) * 0.15;
    const env = expDecay(t, 12) * 0.45;
    s[i] = (tone + noise) * env;
  }
  return s;
}

// ---------- 飛行帽起飛音效 ----------
// 上升 whoosh（0.35秒）：正弦上升＋噪音，ADSR 包絡模擬起飛拉升
function sfxFly() {
  const dur = 0.35;
  const s = makeSamples(dur);
  const rand = mulberry32(606);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const p = t / dur;
    const freq = lerp(200, 760, p);
    const tone = sine(t, freq) * 0.4;
    const noise = (rand() * 2 - 1) * 0.2;
    const env = adsr(t, dur, 0.15, 0.3, 0.6, 0.25) * 0.5;
    s[i] = (tone + noise) * env;
  }
  return s;
}

// ---------- 企鵝滑行音效 ----------
// 雪面「沙」聲（0.3秒）：噪音為主＋低頻滾動，ADSR 包絡
function sfxSlide() {
  const dur = 0.3;
  const s = makeSamples(dur);
  const rand = mulberry32(707);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const noise = (rand() * 2 - 1) * 0.5;
    const rumble = triangle(t, 90) * 0.2;
    const env = adsr(t, dur, 0.08, 0.2, 0.75, 0.2) * 0.5;
    s[i] = (noise + rumble) * env;
  }
  return s;
}

// ---------- 投射物命中音效（火球／冰球打到敵人）----------
// 清脆「啪」聲（0.09秒）：快衰減噪音＋中高音，比頂塊悶響更 Sharp
function sfxHit() {
  const dur = 0.09;
  const s = makeSamples(dur);
  const rand = mulberry32(808);
  for (let i = 0; i < s.length; i++) {
    const t = i / SAMPLE_RATE;
    const p = t / dur;
    const freq = lerp(660, 330, p);           // 中高音下墜
    const tone = square(t, freq) * 0.25 + triangle(t, freq * 2) * 0.15;
    const noise = (rand() * 2 - 1) * 0.4;
    const env = expDecay(t, 35) * 0.5;        // 極快衰減＝清脆
    s[i] = (tone + noise) * env;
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
saveWAV(sfxBump(), path.join(OUT, 'bump.wav'));
saveWAV(sfxHurt(), path.join(OUT, 'hurt.wav'));
saveWAV(sfxWallJump(), path.join(OUT, 'walljump.wav'));
saveWAV(sfxShell(), path.join(OUT, 'shell.wav'));
saveWAV(sfxShoot(), path.join(OUT, 'shoot.wav'));
saveWAV(sfxFly(), path.join(OUT, 'fly.wav'));
saveWAV(sfxSlide(), path.join(OUT, 'slide.wav'));
saveWAV(sfxHit(), path.join(OUT, 'hit.wav'));
console.log('\n=== 音效完成 ===');