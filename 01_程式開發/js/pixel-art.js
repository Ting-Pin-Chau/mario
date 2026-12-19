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
    return {box, oval, dome};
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
  // 腳落地後往後推，腳跟抬起、屈膝越過支撐腳，最後向前伸展。
  const feet = [[47,85],[41,88],[32,88],[22,88],[12,88],[5,85],
                [ 4,79],[ 7,76],[13,75],[27,76],[41,76],[47,78]];
  const hands = [[-3,53],[0,58],[6,61],[13,61],[22,58],[29,52],
                 [33,50],[34,48],[30,50],[24,53],[13,50],[3,51]];
  for (let i=0; i<12; i++) {
    const opposite = (i+6)%12;
    const [hx,hy] = hands[opposite];
    poses['run'+i] = pose([-3,0,3,2,0,-2][i%6], 5,
      feet[opposite], feet[i], [Math.max(3,hx+21),hy-4], hands[i]);
  }

  // 每段肢體以像素圓連成，屈膝時保持褲腳、鞋面、手套與衣袖連接。
  function limbs(ctx, p, cap, suit, running) {
    const {box, oval, dome} = brushes(ctx);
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
      const shoulder = near === running ? 12 : 40;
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

  function player(ctx, name, power, blink, poseName) {
    const {box, oval, dome} = brushes(ctx);
    const fly = power === 'fly', snow = power === 'penguin';
    const cap = fly ? leather : snow ? teal : power === 'ice' ? aqua : power === 'fire' ? white : red;
    const suit = power === 'fire' ? red : snow ? teal : blue;
    const p = poses[poseName];
    const jump = name === 'marioJump';
    const run = name.startsWith('marioRun');
    const step = name === 'marioRun1' ? 1 : name === 'marioRun3' ? -1 : 0;
    const stride = jump ? 4 : step ? 3 : 0;

    let frontArm;
    if (p) {
      frontArm = limbs(ctx,p,cap,suit,run);
      ctx.save();
      ctx.translate(Math.round(p.lean/2),p.dy);
    } else {
      // 保留原圖每幀褲腳輪廓，鞋底隨步伐交替抬起。
      ctx.globalCompositeOperation = 'source-atop';
      box(0, 56, 52, 32, ink);
      for (const side of [-1,1]) {
        const x = side < 0 ? 10-stride : 30+stride;
        box(x, 62, 12, 15, suit[1]);
        box(x+1, 64, 8, 10, suit[2]);
        box(x+2, 65, 3, 7, suit[3]);
        box(x, 73, 11, 2, suit[0]);
        box(x+1, 73, 6, 1, suit[4]);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 75, 52, 13);
      for (const side of [-1, 1]) {
        const foot = (side < 0 ? 10-stride : 30+stride) - 3;
        const lift = jump ? (side < 0 ? 5 : 1) : Math.max(0, side*step*4);
        const y = 75-lift;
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
      const y = jump && s > 0 ? 39 : 52 + step*s*4;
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
      box(x+(run ? (x < 25 ? 5 : 0) : 2), y-(run ? 1 : 3), 5, 2, '#502339');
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

  function enemy(ctx, name, action) {
    const {box, oval, dome} = brushes(ctx);
    const green = ['#073344','#075749','#09904d','#4dca4b','#b5ef61'];
    const shell = name.startsWith('koopa');
    const width = shell ? 60 : 56;
    const height = shell ? 80 : 56;
    const step = action.startsWith('walk') ? Number(action.slice(4)) : 0;
    const angle = step * Math.PI / 4;
    const swing = Math.round(7*Math.cos(angle));
    const bounce = Math.abs(Math.sin(angle));
    const airborne = action === 'up' || action === 'down';
    const land = action === 'touch';
    // 每次跨步有短暫的騰空段，兩腳同時離地的幅度最多四個遊戲像素。
    const hop = land || airborne ? 0 : Math.round(bounce*bounce*(shell ? 6 : 8));
    const bob = land ? 5 : -hop;
    const lean = land ? 0 : airborne ? 1 : Math.round(2*Math.cos(angle));
    for (const side of [-1,1]) {
      const stride = airborne ? 4 : land ? 3 : swing*side;
      const foot = Math.round(width/2) + side*(shell ? 16 : 15) + stride;
      const lift = airborne ? (action === 'up' ? 8 : 1) :
        land ? 0 : hop + Math.round(Math.max(0,side*Math.sin(angle))*6);
      const y = height-lift;
      dome(foot-9,y-12,19,12,shell ? gold : leather);
      box(foot-7,y-3,15,2,ink);
      box(foot-4,y-9,6,2,shell ? '#fff7bc' : leather[4]);
    }
    ctx.save();
    ctx.translate(lean,bob);
    if (shell) {
      for (const side of [-1,1]) {
        const hand = 30+side*26;
        const y = airborne ? (action === 'up' ? 25 : 33) : 41-side*swing;
        dome(hand-6,y,13,17,gold);
      }
      dome(9, 3, 42, 29, gold);
      dome(1, 24, 58, 48, white);
      dome(3, 24, 54, 43, green, '#153435');
      dome(15, 31, 30, 30, green, '#134445');
      box(13,32,4,2,'#faffba');
      box(17,30,8,2,'#faffba');
      for (const x of [7,45]) oval(x,43,7,10,green[1]);
    } else {
      dome(1, 3, 54, 47, leather);
      dome(10, 32, 36, 20, skin);
      oval(20,39,16,5,ink);
      box(22,38,3,4,'#fff');
      box(31,38,3,4,'#fff');
      box(12,12,5,2,'#fff2aa');
      box(17,10,9,2,'#ffe69b');
    }
    for (const x of shell ? [16,33] : [11,31]) {
      const y = shell ? 12 : 19;
      oval(x, y, 12, 14, '#fff9dd');
      oval(x+5,y+2,6,11,ink);
      box(x+6,y+3,3,3,'#fff');
      for (let i=0; i<5; i++) box(x-1+3*i, y-2+(x>25 ? 4-i : i), 3, 3, ink);
    }
    ctx.restore();
  }

  function sprite(name, power = '', blink = false, poseName = '') {
    const key = name + power + (blink ? '-' : '') + poseName;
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
    if (hero) player(ctx, name, power, blink, poseName);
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
