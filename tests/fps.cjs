// node tests/fps.cjs <原版專案根目錄>
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const dir of [process.argv[2],resolve(__dirname,'..')]) {
      const page=await browser.newPage({viewport:{width:1280,height:900}});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(pathToFileURL(resolve(dir,'01_程式開發/index.html')).href);
      await page.waitForTimeout(800);
      await page.evaluate(()=>GAME.startLevel(0));
      await page.keyboard.down('d');
      const result=await page.evaluate(async()=>{
        const next=()=>new Promise(requestAnimationFrame);
        const start=await next(), x=GAME.player.x;
        let last=start, gaps=[];
        do {
          const now=await next();
          gaps.push(now-last);
          last=now;
        } while(last-start<5000);
        gaps.sort((a,b)=>a-b);
        return {fps:1000*gaps.length/(last-start),p95:gaps[Math.floor(gaps.length*.95)],x0:x,x1:GAME.player.x};
      });
      console.log(dir,result,errors);
      if(errors.length || result.x0===result.x1) throw Error('startup or motion failed');
      await page.close();
    }
  }finally{await browser.close()}
})()
