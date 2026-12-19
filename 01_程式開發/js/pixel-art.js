// 以原本五張動作圖為底，在雙倍像素格上分層打光。每個姿勢與能力組合只畫一次。
const PixelArt = (() => {
  const cache = new Map();
  const ink = '#1d162f';
  const leather = ['#391c30','#673129','#98472b','#d77b42','#ffbf64'];
  const skin = ['#93394a','#d96347','#fa9968','#ffc28b','#ffe0ab'];
  const gold = ['#87342a','#d76a0d','#ffa519','#ffda42','#fff79a'];
  const white = ['#54416b','#8182af','#aabde3','#e6f6ff','#fff'];
  const red = ['#750e39','#ac1132','#e41b2b','#ff4731','#ff8654'];
  const blue = ['#191448','#2a2785','#2543bf','#2873ea','#63c9ff'];
  const aqua = ['#193773','#0765a6','#079eda','#35def2','#d5fffb'];
  const teal = ['#102237','#184a64','#24658a','#3793a7','#8be0ea'];

  // 用整數掃描線畫橢圓。亮部偏左上，暗部向右下收邊。
  function brushes(ctx) {
    function box(x, y, w, h, c) {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    }
    function oval(x, y, w, h, c) {
      for (let i = 0; i < h; i++) {
        const pad = Math.round(w * (1 - Math.sqrt(1 - ((2*i + 1) / h - 1) ** 2)) / 2);
        box(x + pad, y + i, w - pad * 2, 1, c);
      }
    }
    function dome(x, y, w, h, ramp, rim = ink) {
      oval(x, y, w, h, rim);
      for (let i = 0; i < ramp.length; i++) {
        const k = i / ramp.length;
        oval(x + 1 + Math.round(k*w*0.19), y + 1 + Math.round(k*h*0.12),
          Math.max(1,Math.round((w-2)*(1-k*0.86))), Math.max(1,Math.round((h-2)*(1-k*0.93))), ramp[i]);
      }
    }
    function segment(x, y, endX, endY, r, colors) {
      const n = Math.max(1,Math.ceil(Math.hypot(endX-x,endY-y)/3));
      for (const layer of [0,1,2]) {
        const radius = r-layer;
        for (let i=0; i<=n; i++) {
          const cx = x+Math.round((endX-x)*i/n);
          const cy = y+Math.round((endY-y)*i/n);
          if (layer === 2) oval(cx-r+2,cy-r+1,r+1,r+1,colors[3]);
          else oval(cx-radius,cy-radius,2*radius,2*radius,layer ? colors[1] : ink);
        }
      }
    }
    return {box, oval, dome, segment};
  }

  // 所有姿勢共用 52 × 88 的骨架，腳底在 88。額外留邊給伸出的拳頭與鞋子。
  const padX = 16, padY = 12;
  // 依次是身體起伏、前傾、兩隻鞋底中心、兩隻手套中心。面向左時整體鏡射。
  function pose(dy, lean, rearFoot, frontFoot, rearHand, frontHand) {
    return {dy, lean, rearFoot, frontFoot, rearHand, frontHand};
  }
  const poses = {
    launch:  pose(-3,  4, [10,87], [42,76], [1,61],  [52,35]),
    rise:    pose(-2,  3, [ 7,84], [46,68], [-1,60], [53,22]),
    tuck:    pose( 0,  2, [ 5,78], [48,70], [-3,52], [54,29]),
    apex:    pose( 1,  1, [ 5,75], [47,74], [-6,40], [57,37]),
    fall:    pose( 0, -1, [10,82], [44,85], [-5,32], [56,30]),
    drop:    pose(-2, -1, [16,87], [39,88], [ 0,26], [52,23]),
    land:    pose(10,  4, [ 8,88], [45,88], [-3,66], [55,65]),
    recover: pose( 4,  2, [12,88], [41,88], [ 0,61], [52,60]),
    brake:   pose( 4, -5, [14,88], [50,87], [-6,43], [46,60]),
    wall:    pose( 1, -5, [15,84], [44,73], [ 1,57], [46,33]),
    slide:   pose(11, -5, [28,88], [51,84], [-5,60], [45,65]),
    glide:   pose( 1,  4, [ 5,79], [36,85], [-8,47], [59,45]),
    soar:    pose(-1,  5, [ 6,82], [34,83], [-7,39], [58,38])
  };
  // 側身朝右繪製，左行時共用同一張快取圖並由角色鏡射。
  // 每列依序是膝蓋、踝關節、鞋尖傾斜、肘部、拳頭。前後肢相差半個週期。
  const stride = [
    [35,65,39,79,-2, 10,48,-3,46],
    [35,67,32,79, 0, 10,52, 0,51],
    [32,68,25,79, 0, 13,55,10,58],
    [28,68,18,79, 0, 18,60,24,65],
    [23,68,11,77, 4, 24,60,35,62],
    [18,66, 5,71, 8, 30,58,43,54],
    [16,62, 4,68,10, 35,55,49,49],
    [19,62, 9,65,10, 36,55,50,50],
    [26,64,16,65, 8, 33,58,46,54],
    [34,62,22,64, 6, 26,60,36,61],
    [39,59,32,68, 2, 19,58,22,66],
    [40,60,40,73,-2, 13,52, 6,56]
  ];
  const bounce = [0,2,2,1,-1,-3];
  const shadowRamp = ramp => [ink,ramp[0],ramp[1],ramp[2],ramp[3]];

  // 鞋跟先落地，蹬地時由腳尖支撐。逐欄畫出鞋底斜度，避免旋轉模糊。
  function boot(brush, ankle, y, tilt, colors, floor = 87) {
    const {box, dome} = brush;
    dome(ankle-6,y-6,13,12,colors);
    for (let i=0; i<20; i++) {
      const x = ankle-6+i;
      const sole = Math.min(floor, y+8+Math.round((i-6)*tilt/16));
      const cut = i===0 || i===19 ? 3 : i===1 || i===18 ? 1 : 0;
      const top = sole-10+cut+(i>12 ? 1 : 0);
      box(x,top,1,sole-top+1,ink);
      if (!i || i===19) continue;
      box(x,top+1,1,sole-top-3,colors[1]);
      box(x,top+1,1,3,colors[2]);
      if (i>=9 && i<=16) box(x,top+1,1,2,i<13 ? colors[4] : colors[3]);
      box(x,sole-2,1,1,colors[3]);
    }
  }

  function profile(ctx, p, cap, suit, power) {
    const brush = brushes(ctx);
    const {box,oval,dome,segment} = brush;
    const snow = power === 'penguin';
    const fly = power === 'fly';
    const dy = p.dy;
    const lean = p.lean;
    const hip = 22, shoulder = 22 + Math.round(lean*0.6);
    const run = p.step !== undefined;
    function joints(near) {
      if (run) return stride[(p.step + (near ? 0 : 6)) % 12];
      // 跑跳時保留收腿、張手、落地及滑翔姿勢，避免離地瞬間轉向鏡頭。
      const [x,bottom] = near ? p.rearFoot : p.frontFoot;
      const [handX,hy] = near ? p.rearHand : p.frontHand;
      const hx = !near && hy < 41 ? Math.min(60,handX+6) : handX;
      return [Math.round((hip+x)/2)+6, Math.min(69+dy,bottom-15),
              x-3,bottom-9,near ? 3 : -1,
              Math.round((shoulder+hx)/2)+(near ? -4 : 3), Math.round((49+dy+hy)/2)+6,hx,hy];
    }
    function leg(j, near) {
      const [kx,ky,ax,ay,tilt] = j;
      const ramp = near ? suit : shadowRamp(suit);
      segment(hip,59+dy,kx,ky,7,ramp);
      segment(kx,ky,ax,ay,6,ramp);
      boot(brush,ax,ay,tilt,near ? leather : shadowRamp(leather));
    }
    function arm(j, near) {
      const [,,,,,ex,ey,hx,hy] = j;
      const ramp = near ? cap : shadowRamp(cap);
      segment(shoulder+(near ? -2 : 4),48+dy,ex,ey,6,ramp);
      segment(ex,ey,hx,hy,5,ramp);
      dome(hx-7,hy-7,15,14,near ? white : shadowRamp(white));
      oval(hx-5,hy,6,5,white[near ? 3 : 2]);
      box(hx-2,hy-4,4,2,white[near ? 4 : 3]);
    }
    const far = joints(false), near = joints(true);
    arm(far,false);
    leg(far,false);
    leg(near,true);
    ctx.save();
    ctx.translate(0,dy);
    // 軀幹朝前傾，遠側手臂由肩膀後方擺出。
    dome(shoulder-14,38,30,24,cap);
    dome(8,50,32,17,suit);
    if (snow) dome(27,44,15,20,white);
    else {
      for (let i=0; i<10; i++) {
        box(shoulder+Math.floor(i/2),42+i,8,1,suit[1]);
        box(shoulder+2+Math.floor(i/2),42+i,3,1,suit[3]);
      }
      dome(shoulder+4,49,7,7,gold);
      box(13,56,10,5,suit[1]);
      box(14,56,8,1,suit[4]);
    }
    // 側臉的視線、鼻尖與帽簷指向行進方向。耳朵和後髮落在背光側。
    ctx.translate(lean,0);
    dome(4,12,36,29,leather);
    oval(5,29,13,11,leather[0]);
    oval(9,35,14,7,leather[1]);
    dome(15,14,30,30,skin,'#512038');
    oval(23,19,20,18,skin[3]);
    oval(24,29,10,6,'#ff8970');
    dome(11,24,13,13,skin,'#672536');
    oval(15,28,6,6,'#bc5044');
    box(17,31,4,2,skin[2]);
    oval(20,17,6,11,leather[1]);
    oval(31,20,11,13,'#fffdea');
    oval(35,21,7,12,'#223261');
    oval(35,21,7,9,ink);
    box(37,30,4,2,'#42bff9');
    box(36,22,3,3,'#fff');
    for (let i=0;i<4;i++) box(29+3*i,18+i,4,2,leather[0]);
    oval(33,35,11,7,'#731e36');
    box(35,36,7,2,'#fff2cb');
    box(36,39,5,2,'#ff7464');
    oval(27,32,20,6,'#41192c');
    oval(29,32,13,2,leather[1]);
    dome(39,27,13,10,snow ? gold : skin,'#933e35');
    box(43,28,4,2,'#fff4bf');

    dome(3,1,40,20,cap);
    box(9,8,3,2,cap[4]);
    box(13,6,7,2,'#fffae2');
    box(19,5,5,1,'#fffae2');
    oval(4,13,36,6,cap[1]);
    oval(26,13,27,6,ink);
    oval(25,12,27,5,cap[3]);
    box(32,13,15,1,cap[4]);
    if (fly) {
      box(5,9,34,4,leather[0]);
      dome(28,3,15,14,gold);
      dome(30,5,11,10,aqua);
      box(32,6,4,2,'#fff');
    } else if (snow) {
      oval(30,5,8,9,'#fff');
      box(34,7,3,5,ink);
      oval(38,11,15,6,gold[3]);
    } else {
      dome(30,4,10,11,gold);
      oval(33,6,5,7,cap[0]);
      box(35,7,1,5,'#fff');
      box(34,9,3,1,'#fff');
    }
    ctx.restore();
    arm(near,true);
  }


  for (let step=0; step<stride.length; step++) {
    poses['run'+step] = {step, dy:bounce[step%6], lean:5};
  }

  // 每段肢體以像素圓連成，屈膝時保持褲腳、鞋面、手套與衣袖連接。
  function limbs(ctx, p, cap, suit) {
    const {box, oval, dome, segment} = brushes(ctx);
    function leg([x,bottom], near) {
      const hip = near ? 22 : 30;
      const knee = Math.round((x+hip)/2)+Math.max(2,Math.round((87-bottom)/2));
      const bend = Math.min(70+p.dy, bottom-14);
      segment(hip,60+p.dy,knee,bend,7,suit);
      segment(knee,bend,x-2,bottom-9,6,suit);
      const y = bottom-13;
      dome(x-9,y,19,13,leather);
      box(x-8,y+9,17,3,ink);
      box(x-7,y+9,15,1,leather[4]);
      box(x-3,y+3,6,1,'#ffdb82');
    }
    function arm([x,y], near) {
      const shoulder = near ? 40 : 12;
      const elbow = Math.round((shoulder+x)/2) + (shoulder < 26 ? -4 : 4);
      const bend = Math.round((49+p.dy+y)/2) + (y < 44 ? 3 : 6);
      segment(shoulder,48+p.dy,elbow,bend,6,cap);
      segment(elbow,bend,x,y,5,cap);
      dome(x-7,y-7,15,15,white);
      oval(x-6,y,6,5,white[2]);
      box(x-2,y-4,4,2,white[4]);
    }
    leg(p.rearFoot,false);
    leg(p.frontFoot,true);
    arm(p.rearHand,false);
    return () => arm(p.frontHand,true);
  }

  function player(ctx, name, power, blink, poseName, side) {
    const {box, oval, dome} = brushes(ctx);
    const fly = power === 'fly', snow = power === 'penguin';
    const cap = fly ? leather : snow ? teal : power === 'ice' ? aqua : power === 'fire' ? white : red;
    const suit = power === 'fire' ? red : snow ? teal : blue;
    const p = poses[poseName];
    const jump = name === 'marioJump';
    if (p && (side || p.step !== undefined)) return profile(ctx,p,cap,suit,power);

    let frontArm;
    if (p) {
      frontArm = limbs(ctx,p,cap,suit);
      ctx.save();
      ctx.translate(Math.round(p.lean/2),p.dy);
    } else {
      // 保留原圖每幀褲腳輪廓，鞋底隨步伐交替抬起。
      ctx.globalCompositeOperation = 'source-atop';
      box(0, 56, 52, 32, ink);
      for (const side of [-1,1]) {
        const x = side < 0 ? 10 : 30;
        box(x, 62, 12, 15, suit[1]);
        box(x+1, 64, 8, 10, suit[2]);
        box(x+2, 65, 3, 7, suit[3]);
        box(x, 73, 11, 2, suit[0]);
        box(x+1, 73, 6, 1, suit[4]);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 75, 52, 13);
      for (const side of [-1, 1]) {
        const foot = (side < 0 ? 10 : 30) - 3;
        const y = 75;
        const w = 18;
        box(foot+2,y,w-5,6,ink);
        box(foot+3,y+1,w-7,4,leather[2]);
        oval(foot,y+2,w,11,ink);
        box(foot+1,y+8,w-2,4,ink);
        oval(foot+1,y+2,w-2,8,leather[1]);
        oval(foot+2,y+2,w-5,6,leather[2]);
        oval(foot+3,y+3,9,3,leather[3]);
        box(foot+5,y+3,5,1,leather[4]);
        box(foot+2,y+9,w-4,1,'#f89448');
      }
    }
    // 衣領、袖口與有縫線的背帶。
    dome(6, 40, 40, 24, cap);
    dome(9, 51, 34, 18, suit);
    box(12, 57, 28, 6, suit[2]);
    for (let s of [-1,1]) {
      const x = s === -1 ? 13 : 32;
      box(x-1, 45, 9, 11, suit[0]);
      box(x, 45, 7, 11, suit[2]);
      box(x+1, 45, 2, 9, suit[4]);
      dome(x, 51, 7, 7, gold);
      box(x+2, 52, 2, 2, '#fff');
      if (p) continue;
      const hand = s === -1 ? 1 : 39;
      const y = 52;
      dome(hand+1, y-6, 11, 14, cap);
      dome(hand, y+1, 12, 12, white);
      oval(hand+(s === -1 ? 8 : 0), y+3, 4, 6, '#cde3fa');
    }
    if (snow) dome(16, 48, 20, 20, white);
    else {
      box(19,58,14,5,suit[1]);
      box(20,58,12,4,suit[3]);
      box(19,57,14,1,suit[4]);
      box(22,63,8,1,suit[0]);
    }

    if (p) ctx.translate(p.lean - Math.round(p.lean/2), 0);
    // 頭髮、耳朵、帽簷投影以及臉頰的反光。
    dome(5, 13, 42, 31, leather);
    for (const x of [3,40]) {
      dome(x, 25, 9, 11, skin);
      oval(x+3, 28, 4, 5, '#d25842');
    }
    dome(9, 13, 35, 30, skin, '#552135');
    oval(12, 20, 29, 17, '#ffc08a');
    oval(14, 22, 20, 12, '#ffda9b');
    for (const x of [12,34]) {
      oval(x,31,7,5,'#f67961');
      box(x+1,32,3,1,'#ffb489');
    }
    // 眼白、深色瞳孔、藍色下緣與捕光點。跳起時抬眉，跑步時略微收眉。
    for (const x of [15,30]) {
      const y = ['fall','drop','land'].includes(poseName) ? 24 : jump ? 22 : 23;
      if (blink) {
        box(x, 29, 9, 2, ink);
        box(x+2, 28, 5, 1, ink);
      } else {
        oval(x, y, 9, 10, '#fff9e5');
        oval(x+3, y, 6, 10, '#244270');
        oval(x+3, y, 6, 8, '#17142c');
        box(x+5, y+8, 3, 1, '#53dfff');
        box(x+4, y+1, 3, 3, '#fff');
      }
      box(x, y-2, 9, 2, '#502339');
      box(x+2, y-3, 5, 2, '#502339');
    }
    oval(21, 35, 13, jump ? 8 : 6, '#611c35');
    oval(24, 38, 7, jump ? 4 : 2, '#ff6969');
    box(23, 36, 9, 2, '#fff6d9');
    for (const x of [16,27]) {
      oval(x,33,12,5,'#41192c');
      oval(x+1,33,9,2,'#77382d');
    }
    dome(22, 29, 12, 8, snow ? gold : skin, '#aa4332');
    box(25, 30, 4, 1, '#fff4c7');

    // 帽冠的寬反光和窄亮邊分離，讓布料、金屬與鏡片有不同光澤。
    dome(6, 1, 40, 20, cap);
    box(11, 8, 3, 2, cap[4]);
    box(14, 6, 5, 2, '#fff6d6');
    box(19, 5, 4, 1, '#fff6d6');
    oval(7, 14, 41, 7, '#411933');
    oval(8, 13, 39, 6, cap[1]);
    oval(9, 13, 35, 4, cap[3]);
    box(13,14,13,1, cap[4]);
    if (fly) {
      box(7,9,38,4,leather[0]);
      for (const x of [12,28]) {
        dome(x,4,14,13,gold);
        dome(x+2,6,10,9,aqua);
        box(x+4,7,3,2,'#fff');
      }
    } else if (snow) {
      for (const x of [16,31]) {
        oval(x,6,6,7,'#fff');
        box(x+2,8,3,4,ink);
      }
      oval(21,11,12,5,gold[3]);
    } else {
      dome(22,4,12,12,gold);
      oval(25,6,6,7,cap[0]);
      box(27,7,2,5,'#fff');
      box(26,9,4,1,'#fff');
    }
    if (p) {
      ctx.restore();
      frontArm();
    }
  }

  // 敵人以八相步態巡邏。近腳與遠腳錯開四格，手和同側腳反向。
  const patrol = [
    // 腳踝位置、抬腳高度、鞋尖斜度、手腕位置
    [ 13,0,-1, -14, -3], [  4,0,0, -7, 3],
    [ -5,0, 0,   3,  5], [-14,3,5, 12, 0],
    [-17,9, 8,  15, -6], [ -9,11,7, 9,-3],
    [  3,9, 4,  -1,  3], [ 13,5,0,-10, 1]
  ];

  function enemy(ctx, name, action) {
    const brush = brushes(ctx);
    const {box, oval, dome, segment} = brush;
    const green = ['#073344','#075749','#09904d','#4dca4b','#b5ef61'];
    const shell = name.startsWith('koopa');
    const walk = action.startsWith('walk');
    const step = walk ? Number(action.slice(4)) : 0;
    const hop = walk ? [0,-2,1,4][step%4] : action === 'touch' ? -4 : 0;
    const sole = shell ? 79 : 55;
    const hip = shell ? 28 : 26;
    const back = !walk ? [-12,action === 'up' ? 10 : 0,4,-12,-9] : patrol[(step+4)%8];
    const front = !walk ? [9,action === 'up' ? 5 : 0,-1,14,-5] : patrol[step];

    function foot([dx,lift,angle],near) {
      const colors = shell ? gold : leather;
      const ramp = near ? colors : shadowRamp(colors);
      const x = hip+dx, y = sole-8-lift;
      if (shell) {
        segment(hip,57-hop,hip+Math.round(dx/2)+5,63-hop,6,ramp);
        segment(hip+Math.round(dx/2)+5,63-hop,x,y,5,ramp);
      }
      boot(brush,x,y,angle,ramp,sole);
    }
    function arm([,,,dx,dy],near) {
      const ramp = near ? gold : shadowRamp(gold);
      const x = 34+dx, y = 48+dy-hop;
      segment(34,36-hop,32+Math.round(dx/2),46-hop,5,ramp);
      segment(32+Math.round(dx/2),46-hop,x,y,5,ramp);
      dome(x-6,y-6,13,13,ramp);
    }
    foot(back,false);
    if (shell) arm(back,false);
    ctx.save();
    ctx.translate(0,-hop);
    if (shell) {
      // 背甲在後、胸腹在前，頭部從頸部向前探出。
      dome(15,23,35,39,gold);
      dome(28,3,31,28,gold);
      dome(42,17,22,14,gold);
      box(54,22,3,2,leather[0]);
      box(48,28,11,2,leather[1]);
      dome(1,19,37,44,white);
      dome(2,21,31,39,green);
      dome(6,29,21,23,green,'#134445');
      box(11,26,7,2,'#efffb5');
      box(7,29,4,2,'#ddff9c');
      oval(40,8,12,13,'#fffee4');
      oval(46,9,6,11,ink);
      box(47,10,3,3,'#fff');
      for (let i=0;i<4;i++) box(39+3*i,6+i,4,3,ink);
    } else {
      dome(2,3,50,42,leather);
      oval(6,31,18,10,leather[1]);
      dome(18,29,38,19,skin);
      oval(36,36,19,6,ink);
      box(46,35,4,5,'#fff');
      box(47,40,2,2,'#fff');
      box(12,12,5,2,'#fff2aa');
      box(17,10,9,2,'#ffe69b');
      oval(32,16,15,16,'#fff9dd');
      oval(40,18,7,13,ink);
      box(41,20,3,3,'#fff');
      for (let i=0;i<6;i++) box(29+3*i,12+i,4,4,ink);
    }
    ctx.restore();
    foot(front,true);
    if (shell) arm(front,true);
  }

  function sprite(name, power = '', blink = false, poseName = '', side = false) {
    const key = [name, power, blink, poseName, side].join('|');
    if (cache.has(key)) return cache.get(key);
    const base = ASSETS.get(name);
    if (!base) return null;
    const c = document.createElement('canvas');
    const hero = name.startsWith('mario');
    c.width = base.naturalWidth * 2 + (poseName ? padX*2 : 0);
    c.height = base.naturalHeight * 2 + (poseName ? padY : 0);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (poseName) ctx.translate(padX, padY);
    if (hero && poseName) {
      // 保留原幀的衣料底色，四肢改用關節姿勢繪製。
      ctx.drawImage(base, 8, 24, 10, 6, 16, 48+poses[poseName].dy, 20, 12);
    } else if (hero) ctx.drawImage(base, 0, 0, c.width, c.height);
    if (hero) player(ctx, name, power, blink, poseName, side);
    else enemy(ctx, name, poseName);
    cache.set(key, c);
    return c;
  }

  function shadow(ctx, x, y, w) {
    ctx.fillStyle = '#23132e42';
    ctx.beginPath();
    ctx.ellipse(x+w/2, y, w*0.55, 2.5, 0, 0, Math.PI*2);
    ctx.fill();
  }
  return {sprite, shadow, padX, padY};
})();
