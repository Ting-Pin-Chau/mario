// 遠景以 2×2 像素繪製。各層在關卡切換時生成一次，捲動時只搬移快取。
const Scenery = (() => {
  const period = 720, height = 256;
  let current;

  function surface(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  }

  // 裝飾使用固定種子，不干擾敵人、道具或粒子系統的隨機數。
  function random(seed) {
    return n => {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return Math.floor(seed/4294967296*n);
    };
  }

  function brushes(ctx) {
    function rect(c,x,y,w,h) {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
    }
    function oval(c,x,y,w,h) {
      for (let i=-h+1;i<h;i++) {
        const dx = Math.round(w*Math.sqrt(1-(i/h)**2));
        rect(c,x-dx,y+i,2*dx+1,1);
      }
    }
    // 掃描線填色，斜坡、屋頂和樹冠都保留像素階梯。
    function poly(c,...pts) {
      const ys = pts.filter((_,i)=>i%2);
      const end = Math.max(...ys);
      for (let y=Math.min(...ys);y<end;y++) {
        const xs = [];
        for (let i=0,j=pts.length-2;i<pts.length;j=i,i+=2) {
          const a=pts[i+1], b=pts[j+1];
          if ((a>y)!==(b>y)) xs.push(Math.round(pts[i]+(pts[j]-pts[i])*(y-a)/(b-a)));
        }
        xs.sort((a,b)=>a-b);
        for (let i=0;i<xs.length;i+=2) rect(c,xs[i],y,xs[i+1]-xs[i]+1,1);
      }
    }
    return {rect,oval,poly};
  }

  function sky(index,challenge) {
    const ctx = surface(480,height);
    const {rect,oval} = brushes(ctx);
    const rand = random(273+index);
    const night = index===4;
    let [zenith,mid,horizon,disc] = [
      ['#358aff','#7ddcff','#fff7bd','#fffedd'],
      ['#ed764d','#ffbd72','#fff1b9','#fff9c6'],
      ['#3261b8','#69d7ed','#ffeadf','#efffff'],
      ['#6453c2','#cd9be9','#ffddaa','#fff5cd'],
      ['#221d4a','#763565','#ff9462','#ffda91']
    ][index];
    // 冰原路線 B＝極光夜：整片天空換成深藍紫夜色，與路線 A 的蒼白白日陽明顯對照。
    if (index===2 && challenge) [zenith,mid,horizon] = ['#151242','#2c2f74','#544a8e'];
    const bg=ctx.createLinearGradient(0,15,0,night ? 222 : 165);
    bg.addColorStop(0,zenith);
    bg.addColorStop(0.56,mid);
    bg.addColorStop(1,horizon);
    rect(bg,0,0,480,height);
    // 路線色調：A 偏清晨暖金、B 偏黃昏冷紫，讓同一主題兩條路線光照明顯不同。
    // 冰原路線 B 的夜空本身已是冷紫調，不再疊色，避免干擾彎月咬合的配色。
    if (challenge) { if (index!==2) rect('#7a4fa03d',0,0,480,height); }
    else rect('#ffd98a26',0,0,480,height);
    if (index===2) {
      // 高空薄薄的極光帶
      for (let x=0;x<480;x++) {
        const y=36+11*Math.sin(x/67)+5*Math.cos(x/25);
        const h=34+rand(3)+7*Math.sin(x/16);
        for (let i=0;i<6;i++) rect(['#71ffec12','#71ffed17','#71ffed1c','#71ffed20','#71ffed30','#adffda40'][i],x,y+h*i/6,1,h/6+1);
      }
    }
    if (index>=2) for (let i=0;i<85;i++) {
      const x=rand(480),y=25+rand(night ? 122 : 80);
      rect('#fff7e598',x,y,1,1);
      if (i%11===0) {
        rect('#fff7ed82',x-1,y,3,1);
        rect('#fff7ed82',x,y-2,1,5);
      }
    }
    // 天體：每主題、每路線不同位置／大小／色溫，避免五關同款太陽。
    // 草原 A＝清晨高陽、B＝秋日低陽；冰原 A＝蒼白白日陽、B＝極光夜月。
    const dx=[136,119,162,138,150][index], dy=[69,77,62,79,89][index];
    const dr=[18,29,16,24,24][index];
    const x=challenge ? dx+46 : dx-24;
    const y=challenge ? dy+34 : dy-16;
    const r=challenge ? dr+4 : dr-2;
    const discColor=night ? '#ffda91'
      : index===2 ? (challenge ? '#eef4ff' : '#fffbe8')
      : index===1 ? (challenge ? '#ffcf7a' : '#fff3c0')
      : index===0 ? (challenge ? '#ffe9a8' : '#fffbe0')
      : disc;
    const glowColor=night ? '#ff9a51aa'
      : index===2 ? (challenge ? '#bcd6ff66' : '#fffbc3dc')
      : index===1 ? '#ffcf8ab0'
      : '#fffbc3dc';
    // 冰原路線 B 的月亮改用緊鄰的光暈半徑，讓周圍夜空維持純色，彎月咬合才乾淨。
    const glowR=(index===2 && challenge) ? r*1.5 : r*3.9;
    const glow=ctx.createRadialGradient(x,y,r-1,x,y,glowR);
    glow.addColorStop(0,glowColor);
    glow.addColorStop(1,'#ffdfad00');
    rect(glow,0,0,480,height);
    oval('#fff4cf22',x,y,r+8,r+8);
    oval('#fffbe839',x,y,r+3,r+3);
    oval(discColor,x,y,r,r);
    if (night) {
      for (const [dx2,dy2,s] of [[-11,8,5],[-4,14,3],[12,-8,4],[7,-13,2]]) oval('#ec916c55',x+dx2,y+dy2,s,s);
    }
    // 冰原路線 B＝極光夜：掛一輪彎月，與路線 A 的白日陽對照。咬合色貼近該高度夜空。
    if (index===2 && challenge) {
      oval('#f4f8ff',x,y,r,r);
      oval('#2c2f74',x+r*0.42,y-r*0.28,r*0.86,r*0.86);
    }
    for (let i=0;i<23;i++) {
      const a=rand(480), b=73+rand(72);
      rect(night?'#ffb0b522':'#fffafa42',a,b,rand(55)+5,1+rand(2));
    }
    return ctx.canvas;
  }

  // 讓越過畫布兩側的物件在另一端接續。
  function repeat(x,radius,draw) {
    draw(x);
    if (x-radius<0) draw(x+period);
    if (x+radius>=period) draw(x-period);
  }

  function cloud(b,x,y,s,palette) {
    const {rect,oval}=b;
    const puffs=[[-19,0,9,4],[-11,-3,8,7],[0,-6,11,10],[10,-2,9,7],[20,0,8,4]];
    for (const [k,c] of palette.entries()) {
      const dy = [2,0,-2][k];
      for (const [dx,py,w,h] of puffs) {
        oval(c,x+Math.round((dx-k)*s),y+Math.round((py+dy)*s),
          Math.round((w-k)*s),Math.max(1,Math.round((h-k)*s)));
      }
      rect(c,x-23*s,y+(dy+1)*s,47*s,Math.max(1,3*s));
    }
    rect(palette[1],x+18*s,y+7*s,14*s,1);
    rect(palette[2],x-32*s,y+3*s,10*s,1);
  }

  function skyLayer(b,index,challenge) {
    const palette=[
      ['#91c8f0','#d2efff','#fffef1'],['#ffb073','#ffd691','#ffedc4'],
      ['#a5daf3','#d9f6ff','#fff8f3'],['#c292d9','#ffc8d4','#fff0d5'],
      ['#74315b','#934264','#ad5269']
    ][index];
    for (const [x,y,s] of [[15,79,1.24],[78,109,0.62],[202,57,0.82],[288,97,1.4],
      [390,65,0.69],[475,102,1.05],[552,46,0.57],[617,80,1.42]]) {
      const scale=index===1 ? s*0.72 : s;
      repeat(x,60,a=>cloud(b,a,y+(index===4?30:0),scale,palette));
    }
  }

  function ridgeHeight(x,y,h,n,offset) {
    const t=2*Math.PI*x/period;
    return Math.round(y+h*(Math.sin(n*t+offset)+0.37*Math.cos((n+2)*t-offset)));
  }

  function ridge(b,c,y,h,n,offset,foundations=[]) {
    for (let x=0;x<period;x++) {
      let top=ridgeHeight(x,y,h,n,offset);
      // 塔底整段貼齊草坡，兩側再逐漸接回原坡度。
      for (const [center,base] of foundations) {
        const d=Math.abs(x-center);
        if (d<34) top=base+Math.round((top-base)*Math.max(0,d-16)/18);
      }
      b.rect(c,x,top,1,height-top);
    }
  }

  // 候鳥剪影：兩筆短翅，置於高空即可讀成鳥群。
  function bird(b,x,y,c) {
    const {rect}=b;
    rect(c,x-2,y,2,1);
    rect(c,x+1,y,2,1);
    rect(c,x-1,y+1,1,1);
    rect(c,x+1,y+1,1,1);
  }

  // 棕櫚樹：微傾主干＋向外下垂的放射葉。
  function palm(b,x,y,leaf,trunk) {
    const {rect}=b;
    for(let i=0;i<9;i++) rect(trunk,x+(i>5?1:0),y-1-i,2,1);
    const ty=y-10;
    rect(leaf,x-2,ty-2,2,1);
    rect(leaf,x-5,ty-2,3,1);
    rect(leaf,x-7,ty-1,2,1);
    rect(leaf,x-6,ty,2,1);
    rect(leaf,x+1,ty-2,3,1);
    rect(leaf,x+4,ty-1,2,1);
    rect(leaf,x+5,ty,2,1);
    rect(leaf,x-1,ty-4,2,1);
    rect(leaf,x-3,ty-4,2,1);
    rect(leaf,x+2,ty-4,2,1);
  }
  // 枯灌木：幾根分岔乾枝，用於路線 B 的乾河床。
  function deadShrub(b,x,y,c) {
    const {rect}=b;
    rect(c,x,y-4,1,4);
    rect(c,x-2,y-3,1,2);
    rect(c,x-3,y-4,1,1);
    rect(c,x+2,y-3,1,2);
    rect(c,x+3,y-4,1,1);
    rect(c,x-1,y-5,1,1);
    rect(c,x+1,y-5,1,1);
  }

  function tree(b,x,y,s,colors) {
    const {rect,oval}=b;
    const [shadow,leaf,light] = colors;
    rect(shadow,x-1,y-s*2,3,s*2);
    for (const [u,v] of [[-0.65,0],[0.72,0],[0,-0.86]]) {
      const a=x+Math.round(u*s), d=y-s*2+Math.round(v*s);
      oval(shadow,a,d,s,s);
      oval(leaf,a-1,d-2,s-1,s-1);
      oval(light,a-s*0.38,d-s*0.61,Math.ceil(s*0.55),Math.ceil(s*0.4));
    }
  }

  const millHill = [175,7,4,0];
  const mills = [347,620].map(x=>[x,ridgeHeight(x,...millHill)-2]);
  function mill(b,x,y,haze) {
    const {rect,poly,oval}=b;
    oval('#7ab96d',x+2,y+1,17,2);
    poly('#78aead',x-9,y-35,x+8,y-35,x+14,y,x-14,y);
    poly('#ffefbe',x-9,y-35,x+2,y-35,x+5,y,x-14,y);
    // 接地陰影＋腳座融合：兩層半透明深色橢圓柔化塔腳與草坡的硬邊，風車坐實不懸浮。
    oval('#3a6b5240',x+1,y+2,18,3);
    oval('#2c4a3a55',x,y+1,13,2);
    rect('#81bec4',x-6,y-17,4,6);
    rect('#7196a4',x-3,y-7,6,7);
    poly('#b57576',x-14,y-32,x,y-46,x+14,y-32);
    poly('#ed9774',x-14,y-32,x,y-46,x+4,y-32);
    // 中景霧化：半透明淡色重疊塔身與屋頂，降低彩度/對比，與前景拉開層次。
    if (haze) {
      poly(haze,x-9,y-35,x+8,y-35,x+14,y,x-14,y);
      poly(haze,x-14,y-32,x,y-46,x+14,y-32);
    }
  }

  // 四葉風車旋轉 90 度就會回到原樣，僅保留四分之一圈。
  const sails = [];
  function rotor(frame) {
    if (sails[frame]) return sails[frame];
    const ctx = surface(68,68);
    const {poly,oval} = brushes(ctx);
    const x=34, y=34;
    for(let i=0;i<4;i++) {
      const angle=(i+frame/32)*Math.PI/2;
      const point=(u,v)=>[x+Math.round(u*Math.cos(angle)-v*Math.sin(angle)),y+Math.round(u*Math.sin(angle)+v*Math.cos(angle))];
      poly('#788da0',...point(0,-1),...point(31,-1),...point(31,1),...point(0,1));
      poly('#fff8d5',...point(9,-1),...point(11,-5),...point(31,-7),...point(31,-1));
    }
    oval('#866777',x,y,3,3);
    oval('#ffdc8a',x-1,y-1,2,2);
    sails[frame]=ctx.canvas;
    return ctx.canvas;
  }

  function meadow(b,near,lights,challenge) {
    if (!near) {
      ridge(b,'#8cccda',154,18,5,1);
      ridge(b,'#67b6ba',168,22,4,3);
      ridge(b,'#61a8ac',174,16,6,1);
      // 中景點綴：路線 A 是翠綠田園＋樹叢＋鳥群；路線 B 轉為金黄秋原＋圓灌木。
      const fr=random(challenge?91:77);
      const field=challenge?['#e8c476','#f2d98e','#d8a85e']:['#a8d488','#c9e69c','#8cc47d'];
      const edge=challenge?'#c99a55':'#6fae68';
      for (let i=0;i<9;i++) {
        const x=fr(period), w=24+fr(15);
        repeat(x,w+2,a=>{
          for(let k=0;k<w;k++) {
            const y=ridgeHeight(a+k,174,16,6,1)+2;
            const h=Math.round(7*Math.sin(Math.PI*k/w));
            if(h<1) continue;
            b.rect(field[i%3],a+k,y,1,h);
            if(k%5===1) b.rect(field[2],a+k,y,1,h);
            b.rect(edge,a+k,y+h,1,1);
          }
        });
      }
      if (challenge) {
        for (const x of [96,250,430,560,668]) {
          const y=ridgeHeight(x,...millHill)+3;
          repeat(x,12,a=>{
            for (const [dx,s] of [[-6,4],[0,5],[6,4]]) {
              b.oval('#5f9e63',a+dx,y-s,s,s);
              b.oval('#8cc47f',a+dx-1,y-s-1,s-1,s-1);
            }
          });
        }
      } else {
        for (const x of [90,260,430,520,660]) {
          const y=ridgeHeight(x,...millHill)+3;
          repeat(x,12,a=>{
            for (const [dx,s] of [[-6,4],[0,5],[6,4]]) tree(b,a+dx,y,s,['#5aa76f','#7cc47f','#a8dd8f']);
          });
        }
      }
      const flocks=challenge?[[200,70],[520,64]]:[[120,84],[320,76],[560,90]];
      for (const [x,y] of flocks) {
        repeat(x,18,a=>{
          for (const [dx,dy] of [[0,0],[8,3],[16,1]]) bird(b,a+dx,y+dy,'#4a6b52');
        });
      }
      ridge(b,'#b7e68a',...millHill,mills);
      for(const [x,y] of mills) mill(b,x,y,'#cde4da4d');
      ridge(b,'#86cf84',183,10,4,0.6);
      ridge(b,'#68bbb1',191,7,4,1);
      return;
    }
    const rand=random(49);
    const leaves=['#408e86','#61b985','#98d879'];
    for (const [x,y,s] of [[48,206,10],[72,205,6],[203,216,8],[398,208,12],[423,214,8],[531,211,11],[617,201,7]]) tree(b,x,y,s,leaves);
    ridge(b,'#6bbb80',201,6,5,3);
    ridge(b,'#3a9884',209,7,5,4);
    for (let i=0;i<58;i++) {
      const x=rand(period), y=204+rand(15), r=6+rand(7);
      repeat(x,r+2,a=>{
        b.oval('#429e77',a,y,r,r);
        b.oval('#75c671',a-1,y-3,r-1,r-2);
        b.oval('#aade79',a-2,y-r+1,r-4,2);
      });
    }
    ridge(b,'#429782',214,4,6,2);
    ridge(b,'#357e79',233,5,7,2);
    for (let i=0;i<40;i++) b.rect(i%3?'#e5eda3':'#ffced0',rand(period),204+rand(8),2,1);
  }

  function desert(b,near,lights,challenge) {
    const {rect,poly,oval}=b;
    if (!near) {
      ridge(b,'#efaa75',154,13,5,1.2);
      for (const [x,y,w] of [[27,116,21],[63,132,10],[382,86,19],[416,118,9],[596,127,36]]) {
        poly('#d88765',x-w-14,178,x-w,y+29,x-w+3,y,x+w-3,y,x+w,y+37,x+w+16,178);
        poly('#f5ac70',x-w-14,178,x-w,y+29,x-w+3,y,x+3,y,x-1,y+46,x+4,178);
        rect('#ffcc83',x-w+3,y,2*w-5,3);
        rect('#bc646147',x-w+2,y+10,w*2-3,4);
        rect('#bc646147',x-w+1,y+24,w*2-1,2);
        rect('#ffdc9d66',x-w+4,y+6,3,25);
        // 岩層刻線：沿岩壁加細蝕刻紋，強化沉積岩質感。
        for (let s=0;s<4;s++) {
          const sy=y+8+s*8;
          rect('#a15f5c33',x-w+2,sy,w*2-3,1);
          rect('#ffdc9d33',x-w+5,sy+3,w-6,1);
        }
      }
      for (const [x,y,h] of [[253,129,62],[165,96,95],[533,111,80]]) {
        poly('#d38461',x-h,y+h,x,y,x+h,y+h);
        poly('#ffce82',x-h,y+h,x,y,x-h*0.21,y+h);
        poly('#ffedb0',x-11,y+11,x,y,x+11,y+11);
        for (let i=16;i<h;i+=8) rect('#a142482c',x-i,y+i,i*2,1);
      }
      ridge(b,'#f6b060',172,10,4,0);
      ridge(b,'#de8151',179,11,4,0.5);
      // 遠景地標：路線 A 是綠洲棕櫚＋水塘；路線 B 是乾河床＋枯灌木。
      if (challenge) {
        const dr=random(311);
        for (let i=0;i<3;i++) {
          const x=140+i*220, y=176;
          repeat(x,60,a=>{
            poly('#c98a5a',a,y+3,a+60,y+3,a+56,y+7,a+4,y+7);
            for (let k=0;k<8;k++) rect('#b0713f',a+dr(56),y+4+dr(2),3,1);
          });
        }
        for (const [x,y] of [[120,175],[300,174],[470,176],[640,175]]) {
          repeat(x,10,a=>deadShrub(b,a,y,'#9c6b45'));
        }
      } else {
        for (const [x,y] of [[110,174],[300,173],[470,175],[640,174]]) {
          repeat(x,16,a=>{
            oval('#5fb0c4',a+6,y+2,10,3);
            oval('#8fd0dd',a+6,y+1,8,2);
            palm(b,a,y,'#4f9e5a','#a9743f');
          });
        }
      }
      return;
    }
    ridge(b,'#ffd887',187,11,3,3);
    ridge(b,'#e99555',189,11,3,3.35);
    ridge(b,'#d8784d',196,10,3,3.65);
    for (const [x,h] of [[46,36],[60,19],[306,42],[421,23],[550,31],[614,25]]) {
      const y=212-h;
      rect('#a15f5c',x-3,y,7,h);
      rect('#d28058',x-2,y,3,h);
      oval('#b86a58',x,y,3,3);
      for (const d of [-1,1]) {
        const top=y+Math.floor(h/5)+d*3;
        rect('#a15f5c',x+d*8-2,top,5,10);
        rect('#a15f5c',d<0?x-8:x,top+7,9,4);
        rect('#e2945e',x+d*8-1,top,1,6);
      }
    }
    ridge(b,'#ffc067',208,7,5,3);
    ridge(b,'#dc7348',213,7,5,3.5);
    ridge(b,'#b55748',231,10,6,3);
    const rand=random(580);
    for (let i=0;i<52;i++) rect('#ffd0878a',rand(period),208+rand(19),3+rand(9),1);
  }

  function alpine(b,near,lights,challenge) {
    const {rect,poly,oval}=b;
    if (!near) {
      ridge(b,'#abcfea',146,19,5,1);
      // 稜線：在主峰後方補一道更遠的雪山稜，增加層次與透視。
      const far=challenge?'#8fb4d6':'#bcd8ef';
      const farSnow=challenge?'#cfe0ee':'#e8f4ff';
      for (const [x,y,h] of [[70,120,60],[250,116,72],[430,122,58],[600,118,66]]) {
        repeat(x,h,a=>{
          poly(far,a-h,y+h,a,y,a+h,y+h);
          poly(farSnow,a-h*0.5,y+h*0.5,a,y,a+h*0.5,y+h*0.5);
        });
      }
      for (const [x,y,h] of [[32,119,80],[187,106,102],[301,122,80],[399,124,90],[636,111,94],[113,82,126],[346,90,111],[551,78,128]]) {
        repeat(x,h,a=>{
          const p=(c,...pairs)=>poly(c,...pairs.map((v,i)=>Math.round((i%2?y:a)+h*v/100)));
          p('#6698cf',-95,100,-34,33,-23,29,0,0,19,21,30,25,94,100);
          p('#97d6ec',-95,100,-34,33,-23,29,0,0,-7,37,-38,73,-29,71,-48,100);
          p('#5686bf',0,0,19,21,30,25,94,100,52,85,19,41,30,71,-7,37);
          p('#d0ecff',-51,52,-34,33,-23,29,0,0,19,21,30,25,49,47,24,32,28,43,3,22,-3,38,-17,30);
          p('#fffafa',-51,52,-34,33,-23,29,0,0,-3,17,-19,41,-17,30);
          p('#ecffff',-58,77,-26,50,-39,68);
        });
      }
      ridge(b,'#9bd5e9',178,8,4,2);
      return;
    }
    const rand=random(68);
    for (let layer=0;layer<2;layer++) {
      const step=layer ? 42 : 16;
      for (let x=12;x<period;x+=step) {
        const y=layer ? 217 : 201;
        const h=layer ? 16+rand(41) : 10+rand(23);
        repeat(x,25,a=>{
          rect('#547bab',a-1,y-h,3,h);
          for (let k=0;k<3;k++) {
            const w=Math.ceil(h*(0.12+k*0.075)), top=y-h+Math.round(h*k/5), bottom=top+Math.floor(h*0.45);
            poly(layer?'#4185a8':'#71abc7',a-w,bottom,a,top,a+w,bottom);
            if (layer) {
              poly('#9bd7e2',a-w,bottom,a,top,a+2,bottom-5);
              poly('#e3faff',a-w+2,bottom-5,a,top-2,a+w-2,bottom-6,a,bottom-10);
              if(w>7) rect('#bee6f5',a-3,top+6,4,2);
            }
          }
        });
      }
      ridge(b,layer?'#d1f1fd':'#8ac5dd',layer?213:195,5,7,layer*2);
    }
    ridge(b,'#91d0e7',219,4,6,2);
    // 地面地標：路線 A 放雪人，路線 B 放冰晶簇。
    if (challenge) {
      for (const [x,y] of [[120,214],[360,216],[560,214]]) {
        repeat(x,20,a=>{
          for (const [dx,h] of [[-6,16],[0,22],[6,14]]) {
            poly('#bfe6f5',a+dx-3,y,a+dx,y-h,a+dx+3,y);
            poly('#e8faff',a+dx-1,y,a+dx,y-h,a+dx+1,y);
          }
        });
      }
    } else {
      for (const [x,y] of [[140,214],[420,216],[600,214]]) {
        repeat(x,18,a=>{
          oval('#eef8ff',a,y-5,6,5);
          oval('#f7fcff',a,y-12,4,4);
          rect('#3a4a5a',a-2,y-13,1,1);
          rect('#3a4a5a',a+1,y-13,1,1);
          rect('#ef8f3a',a,y-12,3,1);
        });
      }
    }
    ridge(b,'#689dca',232,5,5,2);
  }

  function islands(b,near,lights,challenge) {
    const {oval,rect,poly}=b;
    if (!near) {
      for (const [x,y,r] of [[97,101,14],[378,86,9],[624,112,18]]) {
        rect('#966696',x-3,y+r,1,7);
        rect('#966696',x+3,y+r,1,7);
        rect('#ac7084',x-3,y+r+6,7,5);
        rect('#f4b685',x-3,y+r+6,7,1);
        oval('#c67292',x,y,r,r+2);
        oval('#ffbd99',x-2,y,r-3,r+2);
        oval('#ed8391',x-2,y,r-6,r+2);
        oval('#ffdfae',x-r/2,y-r/2,2,3);
        rect('#ad698f',x-3,y+r,7,3);
      }
      for (const [x,y,w] of [[48,165,36],[217,132,41],[322,159,22],[504,137,38],[563,168,17],[672,155,20]]) {
        poly('#997abe',x-w,y,x+w,y,x+w*0.6,y+15,x+5,y+29,x-6,y+36,x-11,y+18,x-w*0.6,y+11);
        poly('#b789bf',x-w,y,x,y,x-6,y+36,x-11,y+18,x-w*0.6,y+11);
        for(let k=-1;k<=1;k++) rect('#9382c5',x+10*k,y+5,2,24+k*8);
        tree(b,x+5,y-1,7,['#9079be','#d28ec4','#ffbdcb']);
        tree(b,x-8,y,4,['#9079be','#d28ec4','#ffbdcb']);
        oval('#ab83c3',x,y,w,5);
        oval('#ffc7d3',x-2,y-2,w-1,4);
        oval('#ffe6d3',x-5,y-3,w-8,2);
      }
      // 懸浮島細節：垂落瀑布＋懸掛藤蔓＋飛鳥，強化空中群島的生命感。
      for (const [x,y,w] of [[217,132,41],[504,137,38]]) {
        const fy=y+14;
        repeat(x,12,a=>{
          rect('#bfe9f5',a-3,fy,7,26);
          rect('#e6fbff',a-2,fy,3,26);
          rect('#9fd8ea',a+1,fy,2,22);
          for (let d=0;d<4;d++) rect('#ffffff',a-3+d,fy+24+d*2,7-d*2,2);
        });
      }
      for (const [x,y] of [[48,165],[322,159],[672,155]]) {
        repeat(x,10,a=>{
          for (const [dx,len] of [[-6,14],[2,20],[8,11]]) {
            rect('#5aa76f',a+dx,y+14,1,len);
            for (let v=0;v<len;v+=4) rect('#7cc47f',a+dx-1,y+16+v,3,2);
          }
        });
      }
      const flock=challenge?[[240,60],[520,54]]:[[140,70],[360,62],[580,76]];
      for (const [x,y] of flock) {
        repeat(x,18,a=>{
          for (const [dx,dy] of [[0,0],[8,3],[16,1]]) bird(b,a+dx,y+dy,challenge?'#6b5a8a':'#7a5f96');
        });
      }
    }
    const colors=near ? ['#9983cd','#d1a8e8','#ffdae3'] : ['#e6b5d4','#ffceca','#ffe7ce'];
    const y=near ? 217 : 190;
    for (let i=0;i<12;i++) {
      const x=i*60, off=Math.round(10*Math.sin(i*2*Math.PI/6));
      repeat(x,100,a=>cloud(b,a,y+off,1.5+(i%3)*0.34,colors));
    }
    ridge(b,colors[0],y+3,7,6,1);
    if (near) ridge(b,'#8976be',230,8,4,2);
  }

  function citadel(b,near,lights,challenge) {
    const {rect,poly}=b;
    const shade=near?'#302043':'#62345d', wall=near?'#493056':'#854463';
    const trim=near?'#885169':'#b8636d', glass=near?'#ffad69':'#ffb07e';
    function tower(x,y,w,roof) {
      rect(shade,x-w,y,2*w,height-y);
      rect(wall,x-w,y,w+3,height-y);
      rect(trim,x-w,y,2,95);
      rect(shade,x-w-2,y-4,w*2+4,8);
      rect(trim,x-w-2,y-4,w*2+4,2);
      if (roof) {
        poly(shade,x-w-4,y-4,x,y-w*2-15,x+w+4,y-4);
        poly(wall,x-w-4,y-4,x,y-w*2-15,x-3,y-4);
        rect(trim,x,y-w*2-21,1,9);
        poly('#cb5b63',x,y-w*2-21,x+13,y-w*2-18,x,y-w*2-15);
      } else {
        for(let i=-w;i<w;i+=6) rect(shade,x+i,y-9,4,6);
      }
      for(let j=0;j<3;j++) {
        const top=y+11+j*26;
        for(let k=-1;k<=1;k++) {
          const a=x+k*Math.floor(w*0.56);
          rect(shade,a-2,top-1,5,11);
          // 拱窗：窗頂加半圓拱心石，讓窗戶讀成拱形而非方孔。
          poly(shade,a-3,top,a-2,top-3,a,top-4,a+2,top-3,a+3,top);
          if ((x+j+k)%3===0) continue;
          if (near && a>=0 && a<period) lights.push([a,top]);
          rect(glass,a-1,top,3,8);
          rect('#ffe39a',a,top-1,1,5);
          rect('#ffa05921',a-3,top-2,7,12);
        }
        rect(shade,x-w,top+14,w*2,3);
        rect(trim,x-w,top+14,w+3,1);
      }
    }
    if (!near) {
      ridge(b,'#b35b71',165,16,6,2);
      ridge(b,'#85416a',183,19,7,1);
      for (const x of [43,315,569]) {
        tower(x-34,151,11,true);
        tower(x+36,142,13,true);
        tower(x-2,119,19,true);
        tower(x-22,159,18,false);
        tower(x+16,162,18,false);
      }
      ridge(b,'#754264',188,11,4,1);
      return;
    }
    // 石橋以拱洞透出後方的晚霞。
    for(let x=0;x<period;x+=90) {
      rect(wall,x,181,90,12);
      rect(trim,x,181,90,2);
      // 橋面磚縫：水平磚線＋錯開的直縫，呈現砌石質感。
      for(let row=0;row<3;row++) {
        const by=184+row*3;
        rect(shade,x,by,90,1);
        for(let j=(row%2)*5;j<90;j+=10) rect(shade,x+j,by,1,3);
      }
      for(let j=0;j<90;j+=6) rect(wall,x+j,176,4,6);
      // 城垛旗：每段橋置一面三角小旗，隨風向一側飄。
      for(let j=12;j<90;j+=24) {
        const fx=x+j, fy=176;
        rect(shade,fx,fy-12,1,12);
        poly(challenge?'#c95b6b':'#cb5b63',fx+1,fy-12,fx+11,fy-9,fx+1,fy-6);
        poly('#ffd98a',fx+1,fy-11,fx+6,fy-9,fx+1,fy-7);
      }
      for(let j=0;j<90;j++) {
        const depth=39-Math.sqrt(Math.max(0,39**2-(j-45)**2));
        rect(shade,x+j,188,1,16+depth);
        rect(trim,x+j,204+depth,1,2);
        if(j<7 || j>83) rect(shade,x+j,206,1,50);
      }
    }
    for(const x of [0,180,450,630]) repeat(x,22,a=>tower(a,157+(x%4)*4,16,x!==180));
    ridge(b,'#432243',235,6,6,0);
    ridge(b,'#311d3a',244,7,5,4);
  }

  function build(index) {
    const scene=[meadow,desert,alpine,islands,citadel][index];
    const stage=LEVELS[index];
    const challenge=LEVELS===CHALLENGE;
    const layers=[], lights=[];
    for (const [y,speed,paint] of [[28,0.105,b=>skyLayer(b,index,challenge)],
                                  [42,0.23,b=>scene(b,false,lights,challenge)],[94,0.46,b=>scene(b,true,lights,challenge)]]) {
      const ctx=surface(period,height-y);
      ctx.translate(0,-y);
      paint(brushes(ctx));
      // 地平線附近降低反差，讓跳台與敵人有清楚的外輪廓。
      // 中景加一層更淡的霧，與近景霧拉出遠近透視；城堡夜空維持高對比。
      if ((y===94 || y===42) && index!==4 && !(index===0 && y===42)) {
        const top = y===94 ? 142 : 96;
        const haze=ctx.createLinearGradient(0,top,0,222);
        haze.addColorStop(0,'#fff9e800');
        const tint=['#a7e6ae54','#ffe3904a','#b7e8ff72','#ffe6f13d'][index];
        haze.addColorStop(1, y===94 ? tint : tint.slice(0,7)+'20');
        ctx.globalCompositeOperation='source-atop';
        ctx.fillStyle=haze;
        ctx.fillRect(0,top,period,222-top);
      }
      layers.push({canvas:ctx.canvas,y:y*2,speed});
    }
    return {sky:sky(index,challenge),stage,layers,lights};
  }

  return {
    draw(ctx,index,camera,scale=1,time=0) {
      if (current?.stage!==LEVELS[index]) current=build(index);
      ctx.save();
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(current.sky,0,0,960,512);
      for(const [i,{canvas,y,speed}] of current.layers.entries()) {
        const w=canvas.width*2;
        const distance=camera*speed+(i===0 ? time*3 : 0);
        const offset=Math.round((distance%w)*scale)/scale;
        ctx.drawImage(canvas,-offset,y,w,canvas.height*2);
        if (offset+960>w) ctx.drawImage(canvas,w-offset,y,w,canvas.height*2);
        if (index===0 && i===1) {
          for (const [x,base] of mills) {
            const center=(x*2-offset+w+68)%w-68;
            if(center<1028) {
              const frame=Math.floor(time*13+x)%32;
              ctx.drawImage(rotor(frame),center-68,(base-33)*2-68,136,136);
            }
          }
        }
        if (index===4 && i===2) {
          ctx.fillStyle='#ffeb9b';
          for(const [x,top] of current.lights) {
            const px=(x*2-offset+w+6)%w-6;
            if (px<-6 || px>966) continue;
            ctx.globalAlpha=0.22+0.18*Math.sin(time*1.3+x+top);
            ctx.fillRect(px-4,top*2-2,10,20);
          }
          ctx.globalAlpha=1;
        }
      }
      // 冰原飄雪：稀疏雪片以 time 驅動斜向飄落，越前層越快。
      if (index===2) {
        ctx.fillStyle='#ffffff';
        for (let i=0;i<40;i++) {
          const seed=i*97;
          const speed=18+(i%5)*6;
          const x=((seed*13+time*speed*(1+(i%3)*0.3))%(960+40))-20;
          const y=((seed*29+time*(30+(i%4)*10))%(512+20))-10;
          const sway=Math.sin(time*1.5+i)*6;
          ctx.globalAlpha=0.35+0.3*((i%3)/2);
          ctx.fillRect(Math.round(x+sway),Math.round(y),i%4===0?2:1,i%4===0?2:1);
        }
        ctx.globalAlpha=1;
      }
      ctx.restore();
    }
  };
})();
