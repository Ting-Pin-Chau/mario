const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');
const { Script } = require('node:vm');
const routes = require('./routes.json');
const root = join(__dirname, '../01_程式開發');
const read = name => readFileSync(join(root, name), 'utf8');
const html = read('index.html');
const files = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const source = files.map(read).join('\n');
const create = new Function('window', 'localStorage', 'navigator', source +
  '\nreturn { GAME, LEVEL, LEVELS, SAVE, Input, Player, Koopa, Goomba, SOUND, ASSETS, CONFIG };');

function setup(saved = null) {
  const storage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
  const nav = {};
  const api = create({ addEventListener() {} }, storage, nav);
  const { GAME: g, Input: input, SAVE: save } = api;
  g.canvas = { width: 960, height: 512 };
  save.load();
  const tick = (count = 1) => {
    for (let k = 0; k < count; k++) g.update(1 / 60);
  };
  function press(action) {
    input.set(action, action, true);
    tick();
    input.set(action, action, false);
  }
  return { ...api, g, input, save, tick, press, nav };
}

test('靜態檢查：載入順序、語法、素材與樣式路徑', () => {
  const { ASSETS, SOUND } = setup();
  for (const file of files) {
    new Script(read(file), { filename: file });
    assert.doesNotMatch(read(file), /^(?:<<<<<<<|=======|>>>>>>>|\s*debugger\b)/m);
  }
  for (const path of [...Object.values(ASSETS.paths), ...Object.values(SOUND.paths), 'css/style.css']) {
    assert.ok(statSync(join(root, path)).size > 0, path);
  }
});

test('地圖座標、出生點、旗桿、四個道具與水管落點', () => {
  const { LEVELS, LEVEL: l } = setup();
  assert.equal(LEVELS.length, 5);
  LEVELS.forEach((stage, n) => {
    l.load(n);
    assert.equal(l.width, 185);
    assert.equal(l.height, 16);
    assert.equal(l.spawns.player.x, 96);
    assert.equal(l.flag.col, 178);
    assert.equal(stage.items.length, 4);
    for (const { col, row } of stage.items) assert.ok(l.tileAt(col, row).item);
    for (const pipe of stage.pipes) {
      for (const x of [pipe.col, pipe.col + 1]) {
        assert.equal(l.tileAt(x, 12).type, 'pipe');
        assert.ok(l.isSolid(x, 14));
        assert.ok(!l.isSolid(x, 11) && !l.isSolid(x, 10));
        assert.equal(stage.map[13][x], ' ');
      }
    }
  });
});

// 每位代表十個 1/60 秒步進。只按右移與跳躍，不改座標、不移除敵人。
test('新存檔連闖五關，保留分數和生命，重新讀取仍為全通', () => {
  const { g, input, save, tick, press } = setup();
  press('accept');
  input.set('d', 'right', true);
  for (const [index, keys] of routes.entries()) {
    assert.equal(g.currentLevel, index);
    const lives = g.lives;
    for (const key of keys) {
      input.set('w', 'jump', key === '1');
      for (let i = 0; i < 10 && g.state === 'playing'; i++) tick();
      assert.ok(g.lives >= lives);
    }
    assert.equal(g.state, 'clear', `第 ${index + 1} 關${g.player.x / 32} 欄`);
    assert.equal(save.data.unlocked, Math.min(index + 2, 5));
    const before = [g.score, g.lives];
    if (index < 4) {
      for (let i = 0; i < 185 && g.state === 'clear'; i++) tick();
      assert.equal(g.state, 'playing');
      assert.deepEqual([g.score, g.lives], before);
    }
  }
  press('accept');
  assert.equal(g.state, 'menu');
  save.load();
  assert.ok(save.data.finished && save.data.best === g.score && save.data.coins > 0);
});

test('快速落下比自由落體快，牆面仍限速', () => {
  const { g, input, tick, CONFIG } = setup();
  const fall = fast => {
    g.startLevel(0);
    g.player.y = 100;
    input.set('s', 'down', fast);
    tick(10);
    return g.player.y;
  };
  assert.ok(fall(true) > fall(false));
  const p = g.player;
  p.x = 70 * 32 - p.w;
  p.y = 180;
  p.vy = 250;
  input.set('d', 'right', true);
  tick();
  assert.equal(p.vy, CONFIG.PLAYER.WALL_SLIDE_MAX);
});

test('旗頂只加一次生命，HUD 可顯示四條命', () => {
  const { g, LEVEL: l, tick } = setup();
  g.startLevel(0);
  g.player.x = l.flag.col * 32;
  g.player.y = 220;
  tick(5);
  assert.equal(g.lives, 4);
  const labels = [];
  g.renderHUD({ fillRect() {}, fillText: v => labels.push(v) });
  assert.ok(labels.some(v => v.includes('×4')));
});

test('移動龜殼凍結無傷害，解凍恢復正負速度，靜止殼維持靜止', () => {
  const { Koopa, Goomba, CONFIG } = setup();
  for (const dir of [-1, 0, 1]) {
    const shell = new Koopa(0, 0);
    shell.stomped();
    if (dir) shell.kickShell(dir);
    shell.freeze();
    assert.equal(shell.shellHitCheck([new Goomba(0, 14)]), 0);
    assert.equal(shell.isHarmful(), false);
    shell.update(CONFIG.ICE.FREEZE_DURATION);
    assert.equal(shell.vx, dir * CONFIG.ENEMY.SHELL_SPEED);
    assert.equal(shell.isHarmful(), !!dir);
  }
});

test('商店六種效果、扣款、替換確認、取消、重新裝備與復活', () => {
  const { g, save, press } = setup();
  g.enterShop();
  const items = g.getShopItems();
  assert.equal(items.length, 6);
  g.buyShopItem(items[0]);
  assert.equal(save.data.equipped, 'small');
  save.addCoins(200);
  let balance = 200;
  for (const item of items) {
    g.enterShop();
    g.buyShopItem(item);
    if (g.shopConfirm) {
      press('jump');
      assert.equal(save.data.coins, balance);
      g.buyShopItem(item);
      press('left');
      press('jump');
    }
    balance -= item.price;
    save.load();
    assert.equal(save.data.equipped, item.kind);
    assert.equal(save.data.coins, balance);
    g.buyShopItem(item);
    assert.equal(save.data.equipped, 'small');
    g.buyShopItem(item);
    assert.equal(save.data.coins, balance);
    g.startLevel(0);
    assert.equal(g.lives, item.kind === 'life' ? 4 : 3);
    assert.equal(g.time, item.kind === 'clock' ? 330 : 300);
    if (item.kind === 'star') assert.equal(g.player.invincible, 10);
    if (item.kind === 'mushroom') assert.equal(g.player.form, 'big');
    if (['fire', 'ice'].includes(item.kind)) assert.equal(g.player.tryFire().kind, item.kind);
    g.loseLife();
    assert.equal(g.lives, item.kind === 'life' ? 3 : 2);
  }
});

test('捷徑保留時間，暫停凍結轉場，出口不跳過未解鎖關卡', () => {
  const { g, LEVEL: l, save, tick, press } = setup();
  for (let n = 1; n < 5; n++) {
    save.data.unlocked = n + 1;
    g.startLevel(n);
    const pipe = l.pipes[0];
    g.player.x = pipe.col * 32;
    g.player.y = 384 - g.player.h;
    press('down');
    assert.equal(g.state, 'transitioning');
    const before = [g.time, g.transitionTimer, g.player.x];
    press('pause');
    tick(100);
    assert.deepEqual([g.time, g.transitionTimer, g.player.x], before);
    press('pause');
    tick(50);
    assert.equal(g.state, 'playing');
    assert.equal(g.player.x + g.player.w / 2, (pipe.exit + 1) * 32);
    press('down');
    assert.equal(g.state, 'playing');
    if (n < 4) {
      save.data.unlocked++;
      press('down');
      tick(50);
      assert.equal(g.currentLevel, n + 1);
    }
  }
});

test('舊存檔相容、損毀存檔回復預設、禁止選擇鎖定關卡', () => {
  const old = setup(JSON.stringify({ coins: 66, unlocked: 2, owned: { ice: true }, equipped: 'ice' }));
  assert.equal(old.save.data.equipped, 'ice');
  assert.equal(old.save.data.owned.star, false);
  assert.equal(old.save.data.coins, 66);
  const { save, g, press } = setup('{');
  assert.equal(save.data.unlocked, 1);
  press('right');
  press('jump');
  assert.equal(g.state, 'menu');
  assert.match(g.menuMsg, /先通過/);
});

test('問號塊頂出道具，取得花後可發射，受傷逐級退化', () => {
  const { g, tick, press, input, LEVELS } = setup();
  g.startLevel(0);
  const block = LEVELS[0].items[1];
  g.player.x = block.col * 32;
  tick();
  input.set('w', 'jump', true);
  tick(10);
  input.set('w', 'jump', false);
  const { player: p } = g;
  assert.equal(g.flowers.length, 1);
  p.y = 290;
  p.vy = 0;
  tick(26);
  assert.equal(p.power, 'fire');
  press('fire');
  assert.equal(g.projectiles.length, 1);
  g.playerDamaged();
  assert.equal(p.power, 'small');
  assert.equal(p.form, 'big');
  p.invincible = 0;
  g.playerDamaged();
  assert.equal(p.form, 'small');
});

test('手把按鍵、失去連線、遊戲結束與重試', () => {
  const { g, input, nav, tick, press } = setup();
  nav.getGamepads = () => [{ buttons: [{ pressed: true }], axes: [0, 0] }];
  tick();
  assert.equal(g.state, 'playing');
  assert.ok(input.isDown('jump'));
  nav.getGamepads = () => [{ buttons: [], axes: [1, 0] }];
  tick();
  assert.ok(input.isDown('right'));
  nav.getGamepads = () => [];
  tick();
  assert.ok(!input.isDown('jump') && !input.isDown('right'));
  g.lives = 1;
  g.time = 0;
  tick();
  assert.equal(g.state, 'gameover');
  press('accept');
  assert.equal(g.state, 'playing');
  assert.equal(g.lives, 3);
});
