const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const core = new WebAssembly.Module(readFileSync(join(__dirname, '../01_程式開發/game.wasm')));

// 各案例使用獨立記憶體。未明確允許的瀏覽器回呼一律視為錯誤。
function fixture(callbacks = {}) {
  const env = {};
  for (const { name, module, kind } of WebAssembly.Module.imports(core)) {
    assert.equal(module, 'env');
    assert.equal(kind, 'function');
    env[name] = callbacks[name] ?? (() => assert.fail('未預期的回呼 ' + name));
  }
  return new WebAssembly.Instance(core, { env }).exports;
}

test('商店剛好付清與餘額不足', () => {
  const { purchase } = fixture();
  assert.equal(purchase(1, 20, 20), 0);
  assert.equal(purchase(1, 19, 20), -1);
  assert.equal(purchase(0, 30, 20), -1);
});

test('商店拒絕非正整數及超出安全範圍的售價', () => {
  const { purchase } = fixture();
  for (const price of [-1, 0, 1.5, NaN, Infinity, 2 ** 53]) {
    assert.equal(purchase(1, 2 ** 53, price), -1, String(price));
  }
});

test('逐關解鎖，重玩與最後一關不額外解鎖', () => {
  const { unlocked, unlockNext } = fixture();
  for (let n = 1; n <= 5; n++) {
    for (let i = -1; i <= 5; i++) assert.equal(unlocked(i, 5, n), Number(i >= 0 && i < n));
    assert.equal(unlockNext(n, 5, n), Math.min(n + 1, 5));
    assert.equal(unlockNext(n - 1, 5, n), n);
  }
});

test('旗桿僅邊界接觸不過關，進入一像素才結算，秒數捨去小數', () => {
  const events = [];
  const { checkGoal } = fixture({ finish: (...args) => events.push(args) });
  // 第 10 欄的旗桿左緣為 332，角色寬 20。
  for (const x of [312, 313]) checkGoal(x, 300, 20, 30, 10, 12, 32, 0, 3, 1, 350, 9.99, 10);
  assert.deepEqual(events, [[440, 0]]);
});

test('旗頂獎勵只能領一次', () => {
  const events = [];
  const { checkGoal } = fixture({ finish: (...args) => events.push(args) });
  for (const given of [0, 1]) checkGoal(330, 160, 20, 30, 10, 12, 32, given, 3, 1, 0, 1, 10);
  assert.deepEqual(events, [[10, 1], [10, 0]]);
});

test('掉命後只觸發一次復活或結束事件', () => {
  const events = [];
  const { death } = fixture({ respawn: () => events.push('respawn'), gameOver: () => events.push('end') });
  death(1);
  death(0);
  assert.deepEqual(events, ['respawn', 'end']);
});

test('同時碰敵時依星星、滑行、飛行順序判定，速度為零不算上升', () => {
  const { contact } = fixture();
  const hit = (vy, star, slide) => contact(vy, 110, 100, 30, star, slide, 1, 0, 0);
  assert.equal(hit(-1, 1, 1), 1);
  assert.equal(hit(-1, 0, 1), 2);
  assert.equal(hit(-1, 0, 0), 3);
  assert.equal(hit(0, 0, 0), 0);
});

test('時間耗盡優先扣命，傳送開始後不再移動或碰撞', () => {
  const events = [];
  const { play } = fixture({
    lose: () => events.push('lose'),
    prepareWorld: () => { events.push('pipe'); return 1; }
  });
  play(1 / 60, 0);
  play(1 / 60, 1);
  assert.deepEqual(events, ['lose', 'pipe']);
});
