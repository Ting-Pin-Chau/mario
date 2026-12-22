'use strict';
// ============================================================
// 煙霧測試（smoke test）：不需要瀏覽器，用 Node 直接做靜態檢查
// 執行方式（在專案根目錄）：node "05_測試與文件/smoke_test.js"
// 檢查內容：
//   1. 所有 JS 檔語法檢查（node --check）
//   2. 關卡資料結構（出生點／旗幟／合法字元／items 對位／水管欄位）
//   3. 音效引用（SOUND.play('x') 的 x 必須在 sound.js 註冊且檔案存在）
//   4. 素材引用（assets.js 的每個路徑檔案必須存在）
//   5. 商店價格（game.js 引用的 CONFIG.SHOP.* 必須存在）
// 全部通過 → 結束代碼 0；任何一項失敗 → 列出失敗原因並回 1
// ============================================================
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const JS_DIR = path.join(ROOT, '01_程式開發', 'js');
const GAME_DIR = path.join(ROOT, '01_程式開發');

const failures = [];
const passes = [];
function ok(msg) { passes.push(msg); }
function fail(msg) { failures.push(msg); }

// ---------- 1. JS 語法檢查 ----------
const jsFiles = fs.readdirSync(JS_DIR).filter(f => f.endsWith('.js'));
for (const f of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', path.join(JS_DIR, f)], { stdio: 'pipe' });
    ok(`語法檢查：${f}`);
  } catch (e) {
    fail(`語法檢查：${f}\n${e.stderr ? e.stderr.toString() : e.message}`);
  }
}

// ---------- 2. 載入無 DOM 依賴的模組（config／level／sound／assets） ----------
const sandbox = { console, atob, TextDecoder };
vm.createContext(sandbox);
function loadIntoSandbox(file) {
  const src = fs.readFileSync(path.join(JS_DIR, file), 'utf8');
  vm.runInContext(src, sandbox, { filename: file });
}
loadIntoSandbox('config.js');
loadIntoSandbox('binary.js');
loadIntoSandbox('bridge.js');
loadIntoSandbox('level.js');
loadIntoSandbox('sound.js');
loadIntoSandbox('assets.js');
const CONFIG = vm.runInContext('CONFIG', sandbox);
const LEVELS = vm.runInContext('LEVELS', sandbox);
const SOUND = vm.runInContext('SOUND', sandbox);
const ASSETS = vm.runInContext('ASSETS', sandbox);

// ---------- 2a. 關卡資料 ----------
const LEGAL_CHARS = new Set(['#', 'B', 's', '?', 'X', 'f', 'i', 'n', 'o', 'P', 'S', 'G', 'T', 'F', ' ']);
const VALID_KINDS = ['mushroom', 'special'];

LEVELS.forEach((L, i) => {
  const label = `關卡 ${i + 1}「${L.name}」`;
  if (!Array.isArray(L.map) || L.map.length !== 16) {
    fail(`${label}：地圖應為 16 列（實際 ${L.map ? L.map.length : '非陣列'}）`);
    return;
  }
  const width = Math.max(...L.map.map(r => r.length));

  // 字元合法性
  let badChars = new Set();
  let pCount = 0;
  let fCount = 0;
  L.map.forEach((row, r) => {
    if (typeof row !== 'string') { fail(`${label}：第 ${r} 列不是字串`); return; }
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (!LEGAL_CHARS.has(ch)) badChars.add(ch);
      if (ch === 'P' || ch === 'S') pCount++;
      if (ch === 'F') fCount++;
    }
  });
  if (badChars.size) fail(`${label}：地圖含未定義字元「${[...badChars].join(' ')}」`);
  else ok(`${label}：字元合法`);

  if (pCount !== 1) fail(`${label}：玩家出生點（P/S）應恰為 1 個（實際 ${pCount}）`);
  else ok(`${label}：出生點正確`);
  if (fCount < 1) fail(`${label}：缺少終點旗幟（F）`);
  else ok(`${label}：旗幟存在`);

  // items 必須對位到 '?'
  (L.items || []).forEach((it, j) => {
    if (!VALID_KINDS.includes(it.kind)) {
      fail(`${label}：items[${j}] 的 kind「${it.kind}」不合法（限定 mushroom／special）`);
      return;
    }
    const row = L.map[it.row];
    const ch = row ? row[it.col] : undefined;
    if (ch !== '?') {
      fail(`${label}：items[${j}]（${it.kind}）位置 (${it.col},${it.row}) 不是問號塊（實際「${ch === undefined ? '越界' : ch}」）`);
    }
  });
  if ((L.items || []).every((it, j) => {
    const ch = L.map[it.row] ? L.map[it.row][it.col] : undefined;
    return ch === '?' && VALID_KINDS.includes(it.kind);
  })) ok(`${label}：items 全部對位到問號塊`);

  // special 合法性
  if (!['fire', 'ice', 'penguin', 'fly', 'star'].includes(L.special)) {
    fail(`${label}：special「${L.special}」不合法`);
  }

  // 水管欄位
  (L.pipes || []).forEach((p, j) => {
    const isEntry = p.targetCol !== undefined;
    if (isEntry) {
      if (p.dir !== 'down') fail(`${label}：pipes[${j}] 入口水管 dir 應為 'down'`);
    }
    if (p.col === undefined || p.row === undefined) {
      fail(`${label}：pipes[${j}] 缺少 col／row`);
    }
  });
  ok(`${label}：資料結構檢查完成`);
});

// ---------- 3. 音效引用 ----------
const soundKeys = new Set(Object.keys(SOUND.paths));
// sound.js 註冊的路徑檔案必須存在
for (const [key, rel] of Object.entries(SOUND.paths)) {
  const file = path.join(GAME_DIR, rel);
  if (!fs.existsSync(file)) fail(`音效檔案不存在：${rel}（key: ${key}）`);
}
ok(`音效註冊：${soundKeys.size} 個 key，檔案存在性已檢查`);

// 各 JS 檔的 SOUND.play('x') 呼叫必須有註冊
const playRe = /SOUND\.play\(\s*'([a-zA-Z]+)'\s*\)/g;
let playCount = 0;
for (const f of jsFiles) {
  if (f === 'sound.js') continue;
  const src = fs.readFileSync(path.join(JS_DIR, f), 'utf8');
  let m;
  while ((m = playRe.exec(src)) !== null) {
    playCount++;
    if (!soundKeys.has(m[1])) fail(`${f}：SOUND.play('${m[1]}') 未在 sound.js 的 paths 註冊`);
  }
}
ok(`音效呼叫點：${playCount} 處 SOUND.play() 全部有註冊`);

// ---------- 4. 素材引用 ----------
let missing = 0;
for (const [key, rel] of Object.entries(ASSETS.paths)) {
  const file = path.join(GAME_DIR, rel);
  if (!fs.existsSync(file)) { fail(`素材檔案不存在：${rel}（key: ${key}）`); missing++; }
}
if (!missing) ok(`素材引用：${Object.keys(ASSETS.paths).length} 個檔案全部存在`);

// ---------- 5. 商店價格 ----------
const shopSrc = fs.readFileSync(path.join(JS_DIR, 'game.js'), 'utf8');
const priceRe = /CONFIG\.SHOP\.([A-Z_]+)/g;
let pm;
const referenced = new Set();
while ((pm = priceRe.exec(shopSrc)) !== null) referenced.add(pm[1]);
for (const key of referenced) {
  if (typeof CONFIG.SHOP[key] !== 'number') fail(`game.js 引用的 CONFIG.SHOP.${key} 不存在`);
}
if (referenced.size) ok(`商店價格：game.js 引用的 ${referenced.size} 個價格全部存在`);

// ---------- 結果 ----------
console.log(`\n=== 煙霧測試結果 ===`);
console.log(`通過：${passes.length} 項`);
for (const p of passes) console.log('  ✓', p);
if (failures.length) {
  console.log(`\n失敗：${failures.length} 項`);
  for (const f of failures) console.log('  ✗', f);
  process.exit(1);
} else {
  console.log('\n全部通過 ✔');
  process.exit(0);
}