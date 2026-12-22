// node tests/compare.cjs <原版專案根目錄>，需安裝 playwright 及 Chrome
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { sep } = require('node:path');
const assert = require('node:assert/strict');

async function run(browser, dir) {
  const page = await browser.newPage({viewport:{width:1280,height:900}});
  const errors = [];
  page.on('pageerror',e => errors.push(e.message));
  await page.addInitScript(() => {
    let seed = 57;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    window.requestAnimationFrame = fn => { window.nextFrame = fn; return 1; };
    performance.now = () => 1000;
  });
  const root = resolve(dir,'01_程式開發');
  await page.route('http://localhost/**',route=>{
    const path = resolve(root,decodeURIComponent(new URL(route.request().url()).pathname.slice(1)));
    if(!path.startsWith(root+sep) || !require('node:fs').existsSync(path)) return route.abort();
    return route.fulfill({path});
  });
  await page.goto('http://localhost/index.html');
  assert.deepEqual(errors,[]);
  await page.waitForFunction(() => !!window.nextFrame,null,{polling:50,timeout:8000});
  const result = await page.evaluate(() => {
    const frames = [], states = [], g = GAME;
    const capture = () => frames.push(g.canvas.toDataURL());
    capture();
    let now = 1000;
    for(let n=0;n<10;n++) {
      const stage=n%5;
      LEVEL.selectCampaign(Math.floor(n/5));
      Input.down = {}; Input.buffer = {}; Input.sources.clear();
      SAVE.data.unlocked=5;
      g.startLevel(stage);
      if(LEVEL.currentIndex!==stage || g.state!=="playing") throw Error("stage load "+n);
      if(stage) g.player.getFlower(['small','fire','ice','penguin','fly'][stage]);
      for(let i=0;i<180;i++) {
        for(const [key,on] of Object.entries({
          right:i<145, left:i>=145, jump:i%55<20, down:i%60>45, fire:i%30===5,
          pause:i===75||i===85
        })) Input.set(key,key,on);
        now += [16,17,12,22][i%4];
        window.nextFrame(now);
        const p=g.player;
        states.push([stage,i,g.state,g.score,g.time,p.x,p.y,p.vx,p.vy,p.power,
                     p.onGround,p.sliding,p.wallSliding,p.flyBoostUsed,g.projectiles.length]);
        if([0,40,80,120,179].includes(i)) capture();
      }
    }
    return {frames,states};
  });
  assert.deepEqual(errors,[]);
  await page.close();
  return result;
}
(async () => {
  if(!process.argv[2]) throw Error('Specify the original project directory');
  const browser = await chromium.launch({channel:'chrome',args:['--disable-accelerated-2d-canvas','--disable-gpu']});
  try {
    const a = await run(browser,process.argv[2]);
    const b = await run(browser,resolve(__dirname,'..'));
    a.states.forEach((s,i)=>assert.deepEqual(b.states[i],s,'state '+i));
    a.frames.forEach((f,i)=>assert.ok(f===b.frames[i],'canvas '+i));
    console.log(a.states.length,'states and',a.frames.length,'canvas samples matched');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
