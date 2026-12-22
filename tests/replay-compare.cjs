// 讀取兩套獨立遊戲，給定相同輸入與亂數，每個物理步逐項比較。
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
function setup(dir) {
  const read=name=>fs.readFileSync(path.resolve(dir,'01_程式開發',name),'utf8');
  const source=[...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m=>read(m[1])).join('\n');
  let seed=421, saved=null;
  const math=Object.create(Math);
  math.random=()=> (seed=seed*16807%2147483647)/2147483647;
  const env=new Function('window','localStorage','navigator','document','Math',source+
    '\nreturn {g:GAME,i:Input,l:LEVEL,s:SAVE,sound:SOUND,Goomba};')(
    {addEventListener(){}},{getItem:()=>saved,setItem:(_,v)=>saved=v},{},undefined,math);
  env.g.canvas={width:960,height:512};
  env.s.load();
  env.audio=[];
  env.sound.play=id=>env.audio.push(id);
  return env;
}
function snapshot({g,l,s,audio}) {
  return JSON.stringify([g.state,g.currentLevel,g.time,g.lives,g.score,g.camX,g.fxTime,g.transitionTimer,
    g.player,g.enemies,g.flowers,g.mushrooms,g.projectiles,g.debris,g.bumpAnims,g.popItems,g.floatTexts,
    l.coins.map(c=>c.taken),s.data,audio.splice(0)]);
}
if(!process.argv[2]) throw Error('Specify original project directory');
const pair=()=>[setup(process.argv[2]),setup(path.resolve(__dirname,'..'))];
let ticks=0;
for(const route of [0,1]) {
  const games=pair();
  const input=(key,value)=>games.forEach(({i})=>i.set(key,key,value));
  function step() {
    games.forEach(({g})=>g.update(1/60));
    ticks++;
    const [a,b]=games.map(snapshot);
    if(a!==b) {
      let n=0; while(a[n]===b[n]) n++;
      throw Error('step '+ticks+' offset '+n+' '+a.slice(n-55,n+80)+' vs '+b.slice(n-55,n+80));
    }
  }
  function press(key) { input(key,true); step(); input(key,false); }
  if(route) press('down');
  press('accept');
  input('right',true);
  const keys=route?require('./challenge.json'):require('./routes.json');
  const g=games[0].g;
  for(const [index,seq] of keys.entries()) {
    assert.equal(g.currentLevel,index);
    for(const key of seq) {
      input('jump',key==='1'); input('down',key==='D');
      for(let i=0;i<10 && ['playing','transitioning'].includes(g.state);i++) step();
    }
    assert.equal(g.state,'clear');
    if(index<4) for(let j=0;j<185 && g.state==='clear';j++) step();
  }
  press('accept');
  assert.equal(g.state,'menu');
}
console.log(ticks,'matching steps across both full campaigns');
const scores=pair().map(({g,Goomba})=>{
  g.startLevel(0);
  g.player.getSpecial('fly');
  g.player.vy=-300;
  g.enemies=[new Goomba(g.player.x,g.player.y)];
  g.playerEnemyCollision();
  return g.score;
});
console.log('Flying contact scores (original, current)',scores);
assert.equal(scores[1],200);
