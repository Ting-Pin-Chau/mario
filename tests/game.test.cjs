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
const create = new Function('window', 'localStorage', 'navigator', 'document', source +
  '\nreturn { GAME, LEVEL, LEVELS, CAMPAIGNS, SAVE, Input, Player, Koopa, Goomba, SOUND, ASSETS, CONFIG, PixelArt, Motion, Scenery, Terrain };');

function setup(saved = null, document) {
  const storage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
  const nav = {};
  const api = create({ addEventListener() {} }, storage, nav, document);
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

// 每位代表十個 1/60 秒步進。右移、跳躍與按下進入管道，不改座標、不移除敵人。
function replay(campaign, keysByStage) {
  const { g, input, save, tick, press } = setup();
  if (campaign === 1) press('down');
  assert.equal(save.data.campaign, campaign);
  press('accept');
  input.set('d', 'right', true);
  for (const [index, keys] of keysByStage.entries()) {
    assert.equal(g.currentLevel, index);
    const lives = g.lives;
    for (const key of keys) {
      input.set('w', 'jump', key === '1');
      input.set('s', 'down', key === 'D');
      for (let i = 0; i < 10 && ['playing', 'transitioning'].includes(g.state); i++) tick();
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
  const coins = save.data.coins;
  press('down');
  assert.equal(save.data.unlocked, 1);
  assert.equal(g.menuCursor, 0);
  assert.equal(save.data.best, 0);
  assert.equal(save.data.coins, coins);
  save.load();
  press('down');
  assert.equal(save.data.best, g.score);
  assert.equal(save.data.finished, true);
}

test('冒險五關連闖、重新讀取與切換路線', () => replay(0, routes));
test('挑戰五關連闖、重新讀取與切換路線', () => replay(1, require('./challenge.json')));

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

test('商店九種效果、扣款、替換確認、取消、重新裝備與復活', () => {
  const { g, save, press } = setup();
  g.enterShop();
  const items = g.getShopItems();
  assert.equal(items.length, 9);
  g.buyShopItem(items[0]);
  assert.equal(save.data.equipped, 'small');
  save.addCoins(300);
  let balance = 300;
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
    if (item.kind === 'charm') assert.equal(g.player.invincible, 10);
    if (item.kind === 'star') assert.equal(g.player.starTimer, 5);
    if (item.kind === 'penguin') assert.equal(g.player.tryFire().kind, 'ice');
    if (item.kind === 'fly') assert.equal(g.player.power, 'fly');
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

test('舊存檔依原版識別護符與星星，保留進度與空白鍵配置', () => {
  for (const team of [false, true]) {
    const owned = team ? { penguin: true, fly: false } : { life: false, clock: true };
    const { save, g, press } = setup(JSON.stringify({
      owned: { ...owned, star: true }, coins: 81, equipped: 'star', unlocked: 4
    }));
    for (let n = 0; n < 2; n++) {
      assert.equal(save.data.campaign, Number(team));
      assert.equal(save.data.spaceSkill, team);
      assert.equal(save.data.equipped, team ? 'star' : 'charm');
      assert.equal(save.data.owned.star, team);
      assert.equal(save.data.owned.charm, !team);
      assert.equal(save.data.unlocked, 4);
      assert.equal(save.data.coins, 81);
      press('down');
      assert.equal(save.data.unlocked, 1);
      press('down');
      save.load();
    }
    g.startLevel(3);
    assert.equal(g.player.starTimer, team ? 5 : 0);
    assert.equal(g.player.invincible, team ? 0 : 10);
  }
});

function challenge(stage) {
  const api = setup();
  api.press('down');
  api.save.data.unlocked = 5;
  api.g.startLevel(stage);
  return api;
}

test('挑戰各關特殊道具與場景設定符合地圖', () => {
  for (const [i, special] of ['fire', 'ice', 'penguin', 'fly', 'star'].entries()) {
    const { g, LEVEL: l, CAMPAIGNS } = challenge(i);
    assert.equal(g.isCastleLevel(), i === 4);
    const stage = CAMPAIGNS[1][i];
    for (const item of stage.items) {
      const { col, row } = item;
      const kind = item.kind === 'special' ? special : 'mushroom';
      assert.equal(l.tileAt(col, row).item, kind);
      assert.equal(l.bumpBlock(col, row), 'question');
      g.onQuestionBlock(col, row);
      if (kind === 'mushroom') continue;
      const f = g.flowers[0];
      g.player.x = f.x;
      g.player.y = f.targetY;
      g.updateFlowers(0.5);
      if (kind === 'star') assert.equal(g.player.starTimer, 5);
      else assert.equal(g.player.power, kind);
    }
  }
});

test('沙漠高管依照木牌方向啟動，傳送後保留本關進度，不會跳去下一關', () => {
  const { g, tick, press, LEVEL: l, CAMPAIGNS } = challenge(1);
  assert.equal(l.tileAt(48, 10).item, 'ice');
  assert.equal(l.tileAt(49, 10).type, 'empty');
  const [entry, exit] = CAMPAIGNS[1][1].pipes;
  assert.equal(entry.dir, 'down');
  assert.equal(g.pipeDestination(exit), null);
  assert.equal(l.tileAt(69, 12).type, 'pipe');
  g.player.x = 53 * 32;
  g.player.y = 320 - g.player.h;
  tick(12);
  assert.equal(g.state, 'playing');
  assert.ok(g.floatTexts.some(t => t.text.includes('↓')));
  press('left');
  assert.equal(g.state, 'playing');
  const grid = l.grid;
  l.coins[0].taken = true;
  g.score = 450;
  press('down');
  assert.equal(g.transitionPhase, 'fadeout');
  const timer = g.time;
  const lives = g.lives;
  for (let i = 0; i < 30 && g.transitionPhase === 'fadeout'; i++) tick();
  assert.equal(g.transitionPhase, 'fadein');
  assert.equal(g.player.x + g.player.w / 2, 70 * 32);
  assert.ok(Math.abs(g.player.y + g.player.h - 384) < 0.02);
  assert.equal(g.player.vx, 0);
  assert.equal(g.player.vy, 0);
  assert.ok(g.player.onGround);
  for (let i = 0; i < 30 && g.state === 'transitioning'; i++) tick();
  assert.equal(g.time, timer);
  assert.equal(g.lives, lives);
  assert.equal(g.score, 450);
  assert.equal(l.grid, grid);
  assert.ok(l.coins[0].taken);
  tick(40);
  press('down');
  assert.equal(g.state, 'playing');
  assert.equal(g.currentLevel, 1);
});

test('左右與向上水管按正確方向進入，木牌與按鍵一致', () => {
  for (const [dir, key, arrow] of [['left','left','←'], ['right','right','→'], ['up','jump','↑']]) {
    const { g, tick, press, LEVEL: l } = challenge(1);
    l.pipes[0].dir = dir;
    g.player.x = 53 * 32 + 12;
    g.player.y = 320 - g.player.h;
    tick();
    assert.ok(g.floatTexts.some(t => t.text.includes(arrow)));
    press('down');
    assert.equal(g.state, 'playing');
    press(key);
    assert.equal(g.state, 'transitioning');
  }
});

test('九格道具說明與空白鍵對應，冰球描述為冰凍', () => {
  const { g, save } = setup();
  for (const skill of [false, true]) {
    save.data.spaceSkill = skill;
    const items = g.getShopItems();
    assert.equal(items.length, 9);
    for (const item of items) assert.ok(item.detail?.length > 8);
    for (const item of items.filter(i => ['fire','ice','fly','penguin'].includes(i.kind))) {
      assert.equal(item.detail.includes('空白鍵'), skill);
      assert.ok(item.detail.includes('J'));
    }
    assert.ok(items.find(i => i.kind === 'ice').detail.includes('凍住'));
  }
});

test('城堡星星位置、敵群與平台下方通道', () => {
  const { LEVEL: l, g } = challenge(4);
  assert.equal(l.tileAt(50, 8).item, 'star');
  assert.equal(l.tileAt(178, 10).item, 'star');
  assert.equal(l.tileAt(210, 6).type, 'empty');
  assert.equal(g.enemies.length, 30);
  for (const x of [45, 74, 193, 224]) assert.ok(g.enemies.some(e => e.x === x * 32));
  for (let x = 48; x <= 64; x++) {
    assert.ok(!l.isSolid(x, 12) && !l.isSolid(x, 13));
  }
});

test('企鵝滑行撞敵、冰球、碎磚後保持速度，跳躍結束滑行', () => {
  const { g, input, tick, press, LEVEL: l, Goomba } = challenge(2);
  const p = g.player;
  p.getSpecial('penguin');
  p.x = 103 * 32;
  p.y = 13 * 32 - p.h;
  tick();
  input.set('d', 'right', true);
  press('down');
  assert.ok(p.sliding);
  assert.equal(p.tryFire().kind, 'ice');
  const enemy = new Goomba(p.x, p.y);
  g.enemies.push(enemy);
  g.playerEnemyCollision();
  assert.equal(enemy.alive, false);
  tick(10);
  assert.equal(l.tileAt(104, 12).type, 'empty');
  assert.equal(l.tileAt(105, 12).type, 'empty');
  assert.equal(g.debris.length, 16);
  assert.equal(p.vx, 260);
  assert.ok(p.sliding);
  press('jump');
  assert.ok(!p.sliding);
});

test('小形態頂磚只晃動，大形態可擊碎，碎片會消失', () => {
  const { g, LEVEL: l, tick } = challenge(1);
  const p = g.player;
  p.x = 110 * 32;
  for (const big of [false, true]) {
    if (big) p.grow();
    p.y = 352.5;
    p.moveY(-2);
    assert.equal(l.tileAt(110, 10).type, big ? 'empty' : 'bumping');
    tick(40);
    assert.equal(l.tileAt(110, 10).type, big ? 'empty' : 'brick');
    assert.equal(g.debris.length, 0);
  }
});

test('飛行助推每次落地重設，滑翔限速且上升能撞敵', () => {
  const { g, press, tick, Goomba } = challenge(3);
  const p = g.player;
  p.getSpecial('fly');
  tick();
  press('fire');
  assert.equal(p.vy, -520);
  const enemy = new Goomba(p.x, p.y);
  g.enemies.push(enemy);
  g.playerEnemyCollision();
  assert.ok(!enemy.alive);
  tick(10);
  press('fire');
  assert.ok(p.vy > -520 && p.vy < 0);
  tick(18);
  assert.equal(p.vy, 160);
  tick(45);
  assert.ok(p.onGround && !p.flyBoostUsed);
});

test('城堡火星、星星倒數、撞敵得分、暫停與恢復', () => {
  const { g, press, tick, Goomba } = challenge(4);
  const p = g.player;
  p.getSpecial('star');
  const enemy = new Goomba(p.x, p.y);
  g.enemies.push(enemy);
  tick();
  assert.equal(g.score, 200);
  assert.ok(!enemy.alive && g.castleParticles.length);
  const before = [p.starTimer, g.fxTime];
  press('pause');
  tick(60);
  assert.deepEqual([p.starTimer, g.fxTime], before);
  press('pause');
  tick(300);
  assert.equal(p.starTimer, 0);
});

test('高刷新率下角色連續移動，不改寫物理位置，瞬移直接落在目的地', () => {
  const {g} = setup();
  g.startLevel(0);
  const p = g.player;
  g.viewX = 0;
  const seen = [];
  let offset = 0;
  const ctx = { translate(x, y) { offset += y; } };
  p.draw = (_, camera) => seen.push([p.x-camera, p.y+offset]);
  g.snapshotMotion();
  const {x,y} = p;
  p.x += 3;
  p.y -= 8;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) g.drawActor(ctx,p,t);
  assert.deepEqual(seen, [[x,y],[x+0.75,y-2],[x+1.5,y-4],[x+2.25,y-6],[x+3,y-8]]);
  assert.deepEqual([p.x,p.y,offset], [x+3,y-8,0]);
  p.x += 200;
  g.drawActor(ctx,p,0.5);
  assert.deepEqual(seen.at(-1), [p.x,p.y]);
  p.x += 1200;
  g.drawActor(ctx,p,1);
  assert.equal(seen.length,6);
});

test('高解析度畫布不改變可視範圍，鏡頭停在實際地圖邊界', () => {
  const {g,LEVEL,CONFIG} = setup();
  g.startLevel(0);
  g.canvas.getBoundingClientRect = () => ({width:2300});
  let transform;
  g.ctx = {setTransform(...args) { transform = args; }};
  g.fitCanvas();
  assert.deepEqual(transform,[2,0,0,2,0,0]);
  assert.deepEqual([g.canvas.width,g.canvas.height],[1920,1024]);
  g.player.x = LEVEL.width * CONFIG.TILE - 40;
  g.updateCamera();
  assert.equal(g.camX,LEVEL.width * CONFIG.TILE - 960);
  g.canvas.getBoundingClientRect = () => ({width:500});
  g.fitCanvas();
  g.updateCamera();
  assert.equal(g.camX,LEVEL.width * CONFIG.TILE - 960);
  assert.deepEqual([g.canvas.width,g.canvas.height],[960,512]);
});

test('靜態選單只在內容改變時重繪，裝備切換、確認框與暫停重畫正常', () => {
  const {g,save} = setup();
  assert.ok(g.needsFrame());
  assert.equal(g.needsFrame(),false);
  g.enterShop();
  assert.ok(g.needsFrame());
  assert.equal(g.needsFrame(),false);
  save.data.spaceSkill = !save.data.spaceSkill;
  assert.ok(g.needsFrame());
  g.shopConfirm = {choice:1};
  assert.ok(g.needsFrame());
  g.shopConfirm.choice = 0;
  assert.ok(g.needsFrame());
  g.startLevel(0);
  assert.ok(g.needsFrame());
  g.pause();
  assert.ok(g.needsFrame());
  g.drawPause = false;
  assert.equal(g.needsFrame(),false);
});

test('地形快取限制範圍，畫面外區塊可回收，互動方塊逐幀更新', () => {
  const {g,LEVEL} = setup();
  g.startLevel(0);
  g.pixelScale = 1;
  let built = 0;
  const types = [];
  g.buildChunk = start => {
    built++;
    return {canvas:{},objects:start === 16 ? [{col:26,row:10}] : []};
  };
  g.renderBlock = (_,col,row) => types.push(LEVEL.tileAt(col,row).type);
  const ctx = {drawImage() {}};
  g.viewX = 0;
  g.renderTiles(ctx);
  const count = built;
  LEVEL.bumpBlock(26,10);
  g.renderTiles(ctx);
  assert.equal(built,count);
  assert.deepEqual(types,['question','used']);
  for (g.viewX = 0; g.viewX < 4800; g.viewX += 70) g.renderTiles(ctx);
  assert.ok(g.terrain.chunks.size <= 6);
  assert.equal(g.terrain.chunks.has(0),false);
  g.startLevel(0);
  assert.equal(g.terrain,null);
});

test('六種主角外觀雙向跑步、跳躍分段、落地回彈與停止', () => {
  for (const kind of ['small','big','fire','ice','penguin','fly']) {
    for (const dir of [-1,1]) {
      const {g, tick, input} = setup();
      g.startLevel(0);
      const p = g.player;
      if (kind === 'big') p.grow();
      if (kind !== 'small' && kind !== 'big') p.getFlower(kind);
      p.x = 160;
      tick(10);
      input.set('move',dir === 1 ? 'right' : 'left',true);
      const running = new Set();
      for (let i=0; i<25; i++) {
        tick();
        if (p.motionPose().startsWith('run')) running.add(p.motionPose());
      }
      assert.equal(p.facing,dir);
      assert.equal(running.size,12,kind);
      input.set('move',dir === 1 ? 'right' : 'left',false);
      tick(10);
      assert.equal(p.motionPose(),'');
      input.set('w','jump',true);
      const sequence = new Set();
      for (let i=0; i<75; i++) {
        tick();
        sequence.add(p.motionPose());
        if (p.vy >= 0) input.set('w','jump',false);
      }
      assert.deepEqual([...sequence],['launch','rise','tuck','apex','fall','drop','land','recover','']);
    }
  }
});

test('急停、滑行、蹬牆與飛行帽姿勢分開，暫停不推進步伐', () => {
  const {g,press,input,tick} = setup();
  g.startLevel(0);
  const p = g.player;
  input.set('d','right',true);
  tick(12);
  press('pause');
  const before = [p.x,p.y,p.walkPhase,p.blinkClock,p.motionPose()];
  tick(75);
  assert.deepEqual([p.x,p.y,p.walkPhase,p.blinkClock,p.motionPose()],before);
  p.facing = -1;
  assert.equal(p.motionPose(),'brake');
  p.sliding = true;
  assert.equal(p.motionPose(),'slide');
  p.onGround = false;
  p.wallDir = 1;
  p.wallSliding = true;
  p.vy = 30;
  assert.equal(p.motionPose(),'wall');
  p.wallSliding = false;
  p.getFlower('fly');
  p.flyTakeoff();
  p.vy = 100;
  assert.ok(['glide','soar'].includes(p.motionPose()));
});

test('兩種敵人各有八幀步伐、騰空、落地與冰凍停格，龜殼按移動方向旋轉', () => {
  const {g,Goomba,Koopa} = setup();
  g.startLevel(0);
  const dt = 1/60;
  for (const Type of [Goomba,Koopa]) {
    const e = new Type(160,330);
    e.vy = -80;
    e.update(dt);
    assert.equal(e.motionPose(),'up');
    const poses = new Set();
    for (let i=0; i<80; i++) {
      e.update(dt);
      poses.add(e.motionPose());
    }
    assert.ok(poses.has('down') && poses.has('touch'));
    assert.equal([...poses].filter(name=>name.startsWith('walk')).length,8);
    e.freeze();
    const phase = e.walkPhase;
    e.update(dt);
    assert.equal(phase,e.walkPhase);
  }
  const shell = new Koopa(160,408);
  shell.stomped();
  shell.kickShell(1);
  shell.update(dt);
  assert.ok(shell.spin > 0);
  shell.kickShell(-1);
  shell.update(dt);
  assert.equal(shell.spin,0);
});

test('動作預覽共用正式程式並可離線載入', () => {
  const preview = read('motion.html');
  for (const [,file] of preview.matchAll(/<script src="([^"]+)"/g)) assert.ok(files.includes(file));
  for (const [,code] of preview.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Script(code);
  assert.doesNotMatch(preview,/localStorage|https?:\/\//);
});

// 擷取實際 draw 的方向和姿勢，確認煞車時不會先轉身往後滑。
function observeMotion(api) {
  let result;
  api.PixelArt.shadow = () => {};
  api.PixelArt.sprite = (name, power, blink, pose, side) => {
    result = {name, power, pose, side};
    return {width: 84, height: 100};
  };
  const ctx = {
    save() {}, restore() {}, translate() {}, drawImage() {},
    scale(x,y) { result.mirror = [x,y]; }
  };
  return actor => {
    result = null;
    actor.draw(ctx,0);
    assert.ok(result);
    return result;
  };
}

test('六種造型由右跑急停再左跑，畫面跟隨速度，瞄準方向仍跟隨輸入', () => {
  for (const kind of ['small','big','fire','ice','penguin','fly']) {
    const api = setup();
    const {g, input, tick} = api;
    const observe = observeMotion(api);
    g.startLevel(0);
    const p = g.player;
    if (kind === 'big') p.grow();
    else if (kind !== 'small') p.getFlower(kind);
    tick(10);
    assert.equal(observe(p).side,false);
    input.set('d','right',true);
    tick(12);
    input.set('d','right',false);
    input.set('a','left',true);
    const poses = new Set();
    for (let i=0;i<18;i++) {
      const image = observe(p);
      assert.deepEqual(image.mirror,[Math.sign(p.vx),1]);
      assert.equal(image.side,true,kind);
      assert.equal(image.power,p.power);
      if (image.pose === 'brake') assert.equal(p.facing,-1);
      poses.add(image.pose === 'brake' ? 'brake' : Math.sign(p.vx));
      tick();
    }
    assert.deepEqual([...poses],[1,'brake',-1]);
    input.set('w','jump',true);
    tick(3);
    assert.equal(observe(p).side,true);
    assert.deepEqual(observe(p).mirror,[-1,1]);
  }
});

test('原地跳保持正面，兩種敵人左右巡邏的八幀皆沿行進方向繪製', () => {
  const api = setup();
  const observe = observeMotion(api);
  const p = new api.Player(0,0);
  p.vy = -400;
  assert.equal(observe(p).side,false);
  for (const Type of [api.Goomba,api.Koopa]) {
    const e = new Type(0,0);
    e.onGround = true;
    for (let frame=0;frame<8;frame++) {
      e.walkPhase = frame/8;
      for (const sign of [-1,1]) {
        e.vx = sign*60;
        const image = observe(e);
        assert.equal(image.pose,'walk'+frame);
        assert.deepEqual(image.mirror,[sign,1]);
      }
    }
  }
});

test('起步立即反向時，零速的轉身幀仍然側身', () => {
  const api = setup();
  const {g, input, tick} = api;
  const observe = observeMotion(api);
  g.startLevel(0);
  tick(10);
  input.set('d','right',true);
  tick();
  input.set('d','right',false);
  input.set('a','left',true);
  tick();
  assert.equal(g.player.vx,0);
  assert.equal(observe(g.player).side,true);
  assert.deepEqual(observe(g.player).mirror,[-1,1]);
  tick();
  assert.ok(g.player.vx < 0);
  assert.match(g.player.motionPose(),/^run/);
});

test('步伐跨週期仍順向補幀，起跳保留蹬地步伐直到騰空', () => {
  const {Player, Motion} = setup();
  const p = new Player(4,0);
  p.walkPhase = 46/48;
  p.vx = 240;
  p.onGround = true;
  Motion.advance(p,1/60,0,true,0,true);
  const sample = alpha => Motion.sample(p,alpha,true);
  assert.deepEqual([0,0.25,0.5,0.75,1].map(t=>sample(t).phase),[46,47,0,1,2]);
  p.onGround = false;
  p.vy = -600;
  Motion.advance(p,1/60,4,true,p.vy,true);
  assert.equal(sample(1).phase,2);
  assert.ok(sample(1).push>0 && sample(1).push<1);
  for (let i=0;i<5;i++) Motion.advance(p,1/60,4,false,p.vy,true);
  assert.equal(sample(1).push,0);
});

test('主角急轉時逐步收身，換向後再展開步伐', () => {
  const {g, input, tick, Motion} = setup();
  g.startLevel(0);
  tick(10);
  input.set('d','right',true);
  tick(12);
  input.set('d','right',false);
  input.set('a','left',true);
  const turns = [];
  for (let i=0;i<22;i++) {
    turns.push(Motion.sample(g.player,1,true).turn);
    tick();
  }
  const pivot = turns.indexOf(1);
  assert.equal(turns[0],0);
  assert.ok(pivot>0 && turns.slice(0,pivot).some(t=>t>0 && t<1));
  assert.ok(turns.slice(pivot+1).some(t=>t>0 && t<1));
  assert.equal(turns.at(-1),0);
  assert.ok(g.player.vx<0);
});

test('下降只在地面附近伸腳，重落地比輕落地屈膝更深，連跳立即解除緩衝', () => {
  const {g, Motion, LEVEL, CONFIG} = setup();
  g.startLevel(0);
  const p = g.player;
  const sample = () => Motion.sample(p,1,true);
  const gap = firstGroundGap(LEVEL);
  p.y = 14*CONFIG.TILE-p.h-18;
  p.vy = 300;
  p.onGround = false;
  assert.ok(Motion.approach(p)>0);
  p.x = gap*CONFIG.TILE;
  assert.equal(Motion.approach(p),0);
  p.x = 96;
  p.onGround = true;
  Motion.advance(p,1/60,p.x,false,160,true);
  const light = sample().force;
  Motion.advance(p,1/60,p.x,false,660,true);
  assert.ok(light>0 && light<sample().force);
  assert.equal(sample().land,0);
  for (let i=0;i<4;i++) Motion.advance(p,1/60,p.x,true,0,true);
  assert.ok(sample().land>0 && sample().land<10);
  p.onGround = false;
  p.vy = -600;
  Motion.advance(p,1/60,p.x,true,p.vy,true);
  assert.equal(sample().land,-1);
  assert.equal(sample().force,0);
});

function firstGroundGap(level) {
  for (let col=4;col<level.width;col++) if (!level.isSolid(col,14)) return col;
  assert.fail('第一關需要有缺口');
}

test('兩種敵人在平台邊緣先收步再折返，冰凍時轉身與步伐計時停止', () => {
  const {g, Goomba, Koopa, Motion, LEVEL, CONFIG} = setup();
  g.startLevel(0);
  const edge = firstGroundGap(LEVEL)*CONFIG.TILE;
  for (const Type of [Goomba,Koopa]) {
    const e = new Type(0,0);
    e.x = edge-e.w-8;
    e.y = 14*CONFIG.TILE-e.h-0.01;
    e.vx = 60;
    const turn = () => Motion.sample(e,1,false).turn;
    e.update(1/60);
    assert.ok(e.vx>0 && turn()>0 && turn()<1);
    for (let i=0;i<10 && e.vx>0;i++) e.update(1/60);
    assert.ok(e.vx<0);
    assert.equal(turn(),1);
    e.freeze();
    const frozen = [e.walkPhase,e.turnTime];
    e.update(1/60);
    assert.deepEqual([e.walkPhase,e.turnTime],frozen);
    e.thaw();
    for (let i=0;i<10;i++) e.update(1/60);
    assert.equal(turn(),0);
  }
});

// 離線畫布只記錄貼圖與填色，測試不依賴瀏覽器或第三方套件。
function sceneryCanvas() {
  const ctx = {
    canvas: {}, save() {}, restore() {}, translate() {}, fillRect() {},
    createLinearGradient: () => ({addColorStop() {}}),
    createRadialGradient: () => ({addColorStop() {}})
  };
  ctx.canvas.getContext = () => ctx;
  return ctx.canvas;
}

test('遠景按關卡快取，跨過捲動接縫時三層皆覆蓋整個視窗', () => {
  const {Scenery,LEVEL} = setup(null,{createElement:sceneryCanvas});
  function frames(camera) {
    const images=[];
    Scenery.draw({save() {}, restore() {}, drawImage(...args) { images.push(args); }},1,camera,1.5);
    return images;
  }
  const original=frames(0);
  assert.equal(original.length,4);
  for (const camera of [1043.5,2100,3130.75,4850]) {
    const shots=frames(camera);
    for (const [layer] of original) {
      const parts=shots.filter(([img])=>img===layer);
      assert.ok(parts.length>=1 && parts.length<=2);
      let right=0;
      for (const [,x,,width] of parts) {
        assert.ok(x<=right+1e-6);
        right=x+width;
      }
      assert.ok(right>=960);
    }
  }
  LEVEL.selectCampaign(1);
  assert.notEqual(frames(0)[0][0],original[0][0]);
});

test('十關靜態地形只畫在格內，跨區塊的相鄰地面沒有多餘側框', () => {
  const {g,LEVEL,Terrain,CONFIG}=setup(null,{createElement:sceneryCanvas});
  const W=CONFIG.TILE;
  const draw=Terrain.draw;
  let seams=0;
  Terrain.draw=(_,index,x,y,col,row,edges,snow)=>{
    if (col>0 && col%16===0 && LEVEL.tileAt(col-1,row).type==='solid') {
      assert.equal(edges.left,false);
      seams++;
    }
    const ctx={fillRect(a,b,w,h) {
      if (a<x || a+w>x+W || b<y-4 || b+h>y+W || w<0 || h<0) {
        assert.fail(JSON.stringify({index,col,row,x,y,a,b,w,h}));
      }
    }};
    draw(ctx,index,x,y,col,row,edges,snow);
  };
  for (const route of [0,1]) {
    LEVEL.selectCampaign(route);
    for(let i=0;i<5;i++) {
      LEVEL.load(i);
      g.currentLevel=i;
      for (let col=0;col<LEVEL.width;col+=16) g.buildChunk(col,16*W);
    }
  }
  assert.ok(seams>0);
});

test('十關選配小跳台：階梯可達（首跳升3格、次級升1格、間隔1欄）、金幣成弧、旗幟與道具保留', () => {
  const { LEVEL: l, CAMPAIGNS } = setup();
  const roads = [[30, 14, 1], [116, 12, 1], [76, 11, 2], [35, 14, 1], [90, 14, 1],
                 [30, 14, 1], [135, 14, 2], [92, 13, 2], [40, 10, 1], [65, 14, 1]];
  CAMPAIGNS.forEach((route, ci) => route.forEach((stage, li) => {
    const [c, surf, steps] = roads[ci * 5 + li];
    l.selectCampaign(ci);
    l.load(li);
    const platforms = steps > 1 ? [[0, -3, 2], [3, -4, 2]] : [[0, -3, 2]];
    let prevRow = surf;
    for (const [dx, dy, len] of platforms) {
      assert.ok(prevRow - (surf + dy) >= 1 && prevRow - (surf + dy) <= 3, `路線${ci}第${li}關階梯上升不合`);
      for (let i = 0; i < len; i++) assert.ok(l.isSolid(c + dx + i, surf + dy), `路線${ci}第${li}關跳台 ${c + dx + i},${surf + dy}`);
      prevRow = surf + dy;
    }
    const arcCoins = l.coins.filter(m =>
      m.x >= (c - 1) * 32 && m.x < (c + 8) * 32 && m.y >= (surf - 5) * 32 && m.y < (surf - 1) * 32);
    assert.ok(arcCoins.length >= (steps > 1 ? 7 : 4), `路線${ci}第${li}關金幣弧只有 ${arcCoins.length} 枚`);
    assert.ok(l.flag && stage.items.length === 4 && stage.map[13].includes('P'));
  }));
  l.selectCampaign(0);
});

test('雲層、風車與窗火在暫停時保持原相位，重新開關卡時重設', () => {
  const {g,save,tick}=setup();
  save.data.unlocked=5;
  for (let i=0;i<5;i++) {
    g.startLevel(i);
    assert.equal(g.fxTime,0);
    tick(6);
    const t=g.fxTime;
    assert.ok(t>0);
    g.pause();
    tick(12);
    assert.equal(g.fxTime,t);
  }
});

test('草原兩座風車的塔底整段緊貼同一層草坡', () => {
  const grass=new Map(), base=new Map();
  const {Scenery}=setup(null,{createElement() {
    const canvas=sceneryCanvas();
    canvas.getContext().fillRect=function(x,y,w) {
      const color=this.fillStyle;
      if (color==='#b7e68a') grass.set(x,y);
      if (color==='#78aead' || color==='#ffefbe') {
        for(let i=x;i<x+w;i++) base.set(i,Math.max(base.get(i) ?? 0,y+1));
      }
    };
    return canvas;
  }});
  Scenery.draw({save() {}, restore() {}, drawImage() {}},0,0);
  assert.equal([...base.keys()].filter(x=>!base.has(x-1)).length,2);
  for (const [x,bottom] of base) assert.equal(bottom,grass.get(x),`第 ${x} 欄塔底離地`);
});

// 迴歸：兩條路線、全部關卡的遠景都必須能完整繪製。
// 先前 alpine 函式漏了解構 oval，路線 A 的雪人會拋出 ReferenceError。
test('迴歸：兩條路線各關遠景皆可繪製，高山地面地標正確', () => {
  const fills = new Map();
  const {Scenery, LEVEL} = setup(null, {createElement() {
    const canvas = sceneryCanvas();
    const colors = new Set();
    fills.set(canvas, colors);
    canvas.getContext().fillRect = function() { colors.add(this.fillStyle); };
    return canvas;
  }});
  for (const route of [0, 1]) {
    LEVEL.selectCampaign(route);
    for (let index = 0; index < 5; index++) {
      fills.clear();
      let images = 0;
      Scenery.draw({
        save() {}, restore() {},
        drawImage() { images++; },
        fillRect() {}
      }, index, 0, 1, 1);
      assert.ok(images >= 4, `路線 ${route} 第 ${index} 關只有 ${images} 次 drawImage`);
      if (index === 2) {
        const all = new Set();
        for (const colors of fills.values()) for (const c of colors) all.add(c);
        const expected = route === 0
          ? ['#eef8ff', '#f7fcff', '#3a4a5a', '#ef8f3a']  // 雪人：雪球、眼睛、蘿蔔鼻
          : ['#bfe6f5', '#e8faff'];                        // 冰晶簇
        for (const c of expected) assert.ok(all.has(c), `路線 ${route} 高山缺少地標顏色 ${c}`);
      }
    }
  }
});

test('飛行帽上升撞敵每次加 200 分，提示正確且不重複計分', () => {
  const {g, Goomba} = setup();
  g.startLevel(0);
  g.score = 350;
  g.player.getSpecial('fly');
  g.player.vy = -300;
  for (const expected of [550,750]) {
    g.enemies = [new Goomba(g.player.x,g.player.y)];
    g.playerEnemyCollision();
    assert.equal(g.score,expected);
    assert.equal(g.floatTexts.at(-1).text,'飛行撞飛!+200');
    g.playerEnemyCollision();
    assert.equal(g.score,expected);
  }
});
