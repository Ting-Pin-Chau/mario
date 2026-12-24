// WebAssembly 與瀏覽器之間的介面。編譯成品已內嵌，file:// 也能開啟。
const Core = (() => {
  let actor, controls;
  const keys=['menu','pause','confirm','left','right','down'];
  const states=['menu','shop','playing','paused','transitioning','clear','gameover'];
  const env = {
    key: id => id===2 ? Input.confirm() : Input.consume(keys[id]),
    enterMenu: () => GAME.enterMenu(),
    pauseGame: () => GAME.pause(),
    resumeGame: () => GAME.resumeGame(),
    advance: () => GAME.advance(),
    retry: () => GAME.startLevel(GAME.currentLevel),
    pausedEffects: dt => GAME.pausedEffects(dt),
    menuStep: dt => GAME.updateMenu(dt),
    shopStep: dt => GAME.updateShop(dt),
    pipeStep: dt => GAME.pipeStep(dt),
    setDelay: delay => { GAME.clearDelay=delay; },
    setTime: time => { GAME.time=time; },
    grant(score,coins) {
      GAME.score=score;
      if (coins) SAVE.addCoins(coins);
    },
    breakBrick(col,row) {
      if(LEVEL.tileAt(col,row).type==='brick') GAME.onBrickBump(col,row,true);
    },
    spawn(type,x,y) {
      if(type===0) LEVEL.spawns.player={x,y};
      if(type===1) LEVEL.coins.push({x,y,w:24,h:24,taken:false});
      if(type===2 || type===3) LEVEL.spawns.enemies.push({type:type===2?'goomba':'koopa',x,y});
      if(type===4 && !LEVEL.flag) LEVEL.flag={col:x,row:y};
    },
    gameOver: () => GAME.gameOver(),
    respawn: () => GAME.respawn(),
    finish: (score,lives) => GAME.finish(score,lives),
    playing: () => GAME.state === 'playing',
    needsFrame: () => !!GAME.needsFrame(),
    snapshot: () => GAME.snapshotMotion(),
    tick: dt => GAME.update(dt),
    draw: alpha => GAME.render(alpha),
    solid: (col,row) => !!LEVEL.isSolid(col,row),
    consumeJump: () => !!controls.consumeJump(),
    startSlide: () => !!(actor.onSnow() && controls.consume('down')),
    sound: id => SOUND.play(['slide','walljump','jump'][id]),
    lose: () => GAME.loseLife(),
    prepareWorld: dt => GAME.prepareWorld(dt),
    movePlayer(dt) {
      GAME.player.update(dt, Input);
      if (GAME.player.y <= LEVEL.height * CONFIG.TILE + 60) return 0;
      GAME.player.invincible = 0;
      return 1;
    },
    firePressed: () => !!Input.consumeFire(),
    useSkill: () => GAME.useSkill(),
    updateObjects: dt => GAME.updateObjects(dt),
    hitEnemies: () => GAME.playerEnemyCollision(),
    coins: () => GAME.coinCollision(),
    flag: () => GAME.flagCollision(),
    pipe: () => GAME.checkPipe(),
    effects: dt => GAME.effects(dt)
  };
  const module = new WebAssembly.Module(gameBinary);
  const api = new WebAssembly.Instance(module, {env}).exports;
  const data = new Float64Array(api.memory.buffer, api.playerData(), 33);
  const P = CONFIG.PLAYER;
  data.set([CONFIG.TILE,P.ACCEL,P.AIR_ACCEL,P.SPEED,P.FRICTION,
    CONFIG.PENGUIN.SLIDE_SPEED,P.WALL_JUMP_Y,P.WALL_JUMP_X,P.WALL_JUMP_LOCK,
    P.JUMP_VELOCITY,CONFIG.GRAVITY,CONFIG.FAST_FALL,CONFIG.MAX_FALL,
    P.WALL_SLIDE_MAX,CONFIG.FLY.GLIDE_FALL_MAX],18);

  function move(p, input, dt) {
    actor = p;
    controls = input;
    data[0]=p.x; data[1]=p.y; data[2]=p.w; data[3]=p.h;
    data[4]=p.vx; data[5]=p.vy; data[6]=p.facing; data[7]=p.onGround;
    data[8]=p.coyote; data[9]=p.invincible; data[10]=p.wallJumpLock;
    data[11]=p.fireCooldown; data[12]=p.starTimer; data[13]=p.sliding;
    data[14]=p.flyBoostUsed;
    const dir = api.direction(!!input.isDown('left'),!!input.isDown('right'));
    api.physics(dt,dir,!!LEVELS[LEVEL.currentIndex].ice,p.power==='penguin',
      p.power==='fly',!!input.isDown('jump'),!!input.isDown('down'));
    p.vx=data[4]; p.vy=data[5]; p.facing=data[6]; p.onGround=!!data[7];
    p.coyote=data[8]; p.invincible=data[9]; p.wallJumpLock=data[10];
    p.fireCooldown=data[11]; p.starTimer=data[12]; p.sliding=!!data[13];
    p.pivot=!!data[15]; p.wallDir=data[16]; p.wallSliding=!!data[17];
  }
  const enemy = new Float64Array(api.memory.buffer,api.enemyData(),9);
  function walk(e,dt) {
    enemy[0]=e.x; enemy[1]=e.y; enemy[2]=e.w; enemy[3]=e.h;
    enemy[4]=e.vx; enemy[5]=e.vy;
    api.walk(dt);
    e.x=enemy[0]; e.y=enemy[1]; e.vx=enemy[4]; e.vy=enemy[5];
    e.onGround=!!enemy[6]; e.turnAhead=enemy[7];
    return enemy[8];
  }
  const items=['small','mushroom','fire','ice','life','charm','clock','penguin','fly','star'];
  // 運動函式同步執行，同一塊記憶體可依序供不同物件使用。
  const body = new Float64Array(api.memory.buffer,api.bodyData(),8);
  function load(b) {
    body[0]=b.x; body[1]=b.y; body[2]=b.w; body[3]=b.h;
    body[4]=b.vx; body[5]=b.vy;
  }
  function store(b) {
    b.x=body[0]; b.y=body[1]; b.vx=body[4]; b.vy=body[5];
  }
  const motion=new Float64Array(api.memory.buffer,api.motionData(),7);
  const effect=new Float64Array(api.memory.buffer,api.effectData(),5);
  const points=new Float64Array(api.memory.buffer,api.rewards(),10);
  points.set([CONFIG.COIN_SCORE,CONFIG.QUESTION_SCORE,CONFIG.BRICK.BREAK_SCORE,
    CONFIG.FLOWER.SCORE,CONFIG.ITEM.MUSHROOM_SCORE,CONFIG.ENEMY.FREEZE_SCORE,
    CONFIG.ENEMY.PROJECTILE_KILL_SCORE,CONFIG.STAR.KILL_SCORE,
    CONFIG.PENGUIN.SLIDE_KILL_SCORE,CONFIG.FLY.FLY_KILL_SCORE]);
  function particle(obj,dt,coin) {
    effect[0]=obj.x; effect[1]=obj.y; effect[2]=coin?0:obj.vx;
    effect[3]=obj.vy; effect[4]=coin?obj.timer:obj.life;
    const done=api.particle(dt,coin);
    obj.x=effect[0]; obj.y=effect[1]; obj.vy=effect[3];
    if(coin) obj.timer=effect[4]; else obj.life=effect[4];
    return done;
  }
  return {api,move,walk,body,load,store,motion,states,particle,item:kind=>items.indexOf(kind)};
})();
