const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
const {once}=require('node:events');
const assert=require('node:assert/strict');
(async()=>{
 const server=spawn(process.argv[2]||'python',['-I',resolve(__dirname,'../01_程式開發/serve.py'),'--no-browser']);
 let browser;
 try {
   const [data]=await once(server.stdout,'data');
   const url=data.toString().trim();
   browser=await chromium.launch({channel:'chrome'});
   const page=await browser.newPage();
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url);
   await page.waitForFunction(()=>SOUND.ready);
   await page.keyboard.press('Enter');
   await page.waitForFunction(()=>GAME.state==='playing' && SOUND.ctx.state==='running');
   const summary=await page.evaluate(()=>[Object.keys(SOUND.buffers).length,SOUND.total,!!SOUND.bgmSource]);
   console.log('Decoded/total, BGM source',summary);
   assert.equal(summary[0],summary[1]);
   assert.ok(summary[0]>0 && summary[2]);
   await page.goto(new URL('motion.html',url).href);
   await page.waitForTimeout(400);
   console.log('Motion preview canvases',await page.locator('canvas').count());
   assert.deepEqual(errors,[]);
 }finally{server.kill();await browser?.close()}
})().catch(e=>{ console.error(e); process.exitCode=1; });
