'use strict';
// 純 Node 的 WAV 編碼器（16-bit PCM，單聲道）
// 取樣率 22050Hz

const SAMPLE_RATE = 22050;

// ---------- WAV 編碼 ----------
function encodeWAV(samples) {
  // samples: Float32Array，範圍 -1.0 ~ 1.0
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = SAMPLE_RATE * numChannels * bitsPerSample / 8;
  const blockAlign = numChannels * bitsPerSample / 8;
  const dataSize = samples.length * blockAlign;

  const header = Buffer.alloc(44);
  // RIFF
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  // fmt
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);       // fmt chunk size
  header.writeUInt16LE(1, 20);        // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  // data
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  const pcm = Buffer.alloc(dataSize);
  for (let i = 0; i < samples.length; i++) {
    let s = Math.max(-1, Math.min(1, samples[i]));
    pcm.writeInt16LE(Math.round(s * 32767), i * 2);
  }
  return Buffer.concat([header, pcm]);
}

// ---------- 合成工具 ----------
// 產生長度為 duration 秒的取樣陣列
function makeSamples(duration) {
  return new Float32Array(Math.floor(SAMPLE_RATE * duration));
}

// 正弦波
function sine(t, freq) {
  return Math.sin(2 * Math.PI * freq * t);
}

// 方波
function square(t, freq) {
  return sine(t, freq) >= 0 ? 1 : -1;
}

// 三角波
function triangle(t, freq) {
  const p = (t * freq) % 1;
  return 4 * Math.abs(p - 0.5) - 1;
}

// 鋸齒波
function saw(t, freq) {
  return 2 * ((t * freq) % 1) - 1;
}

// 線性插值
function lerp(a, b, t) {
  return a + (b - a) * t;
}

// 指數衰減包絡
function expDecay(t, rate) {
  return Math.exp(-rate * t);
}

//  Attack-Decay-Sustain-Release 包絡
function adsr(t, duration, a, d, s, r) {
  const attackEnd = duration * a;
  const decayEnd = attackEnd + duration * d;
  const releaseStart = duration * (1 - r);
  if (t < attackEnd) return t / attackEnd;
  if (t < decayEnd) return lerp(1, s, (t - attackEnd) / (decayEnd - attackEnd));
  if (t < releaseStart) return s;
  return lerp(s, 0, (t - releaseStart) / (duration * r));
}

module.exports = {
  SAMPLE_RATE,
  encodeWAV,
  makeSamples,
  sine,
  square,
  triangle,
  saw,
  lerp,
  expDecay,
  adsr,
};