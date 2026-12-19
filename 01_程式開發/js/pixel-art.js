// 繪圖時序與碰撞邏輯分開。時間只在物理步進時前進，暫停及冰凍會保留姿勢。
const Motion = {
  landing: 0.16,
  turning: 0.12,
  launch: 0.075,

  advance(actor, dt, oldX, grounded, impact, hero) {
    actor.turnTime = Math.max(0, (actor.turnTime || 0) - dt);
    const sign = Math.sign(actor.vx) || actor.facing || actor.heading;
    if (sign && actor.heading && sign !== actor.heading) actor.turnTime = this.turning;
    actor.heading = sign;
    actor.landTime = Math.max(0, actor.landTime - dt);
    actor.approach = 0;
    actor.phaseDelta = 0;
    if (actor.onGround) {
      actor.takeoff = 0;
      if (!grounded && impact > (hero ? 130 : 95)) {
        actor.landTime = this.landing;
        actor.impact = Math.min(1, impact / (hero ? 660 : 420));
      }
      actor.phaseDelta = Math.abs(actor.x-oldX) / (hero ? 48 : 36);
      actor.walkPhase = (actor.walkPhase + actor.phaseDelta) % 1;
    } else {
      actor.landTime = 0;
      actor.takeoff = grounded && impact < 0 ? this.launch-dt : Math.max(0,(actor.takeoff || 0)-dt);
      if (actor.vy > 0) actor.approach = this.approach(actor);
    }
  },

  // 只看下降路徑上約 0.1 秒內的實心地形，飛越缺口不提前伸腳。
  approach(actor) {
    const w = CONFIG.TILE;
    const bottom = actor.y + actor.h;
    const reach = actor.vy * 0.1 + CONFIG.GRAVITY * 0.005;
    for (let row=Math.ceil(bottom/w); row*w<=bottom+reach; row++) {
      const d = row*w-bottom;
      const t = 2*d / (actor.vy + Math.sqrt(actor.vy*actor.vy + 2*CONFIG.GRAVITY*d));
      const x = actor.x + actor.vx*t;
      const left = Math.floor((x+2)/w), right = Math.floor((x+actor.w-2)/w);
      if (LEVEL.isSolid(left,row) || LEVEL.isSolid(right,row)) return Math.max(0,1-t*10);
    }
    return 0;
  },

  // 相鄰物理步之間取樣。將連續動作量化，讓同造型可以共用繪圖快取。
  sample(actor, alpha, hero) {
    const count = hero ? 48 : 32;
    const phase = (1+actor.walkPhase-(actor.phaseDelta || 0)*(1-alpha))%1;
    const speed = Math.min(1, Math.abs(actor.vx)/(hero ? CONFIG.PLAYER.SPEED : CONFIG.ENEMY.WALK_SPEED));
    const brake = hero && actor.onGround && !actor.sliding && !actor.landTime && speed < 1;
    const yaw = Math.max(brake ? 1-speed : 0, (actor.turnTime || 0)/this.turning, actor.turnAhead || 0);
    const push = actor.takeoff > 0 ? Math.round(actor.takeoff/this.launch*6)/6 : 0;
    return {
      phase: actor.onGround || push ? Math.round(phase*count)%count : 0,
      push,
      speed: Math.round(speed*6)/6,
      turn: Math.round(yaw*8)/8,
      land: actor.landTime > 0 ? Math.round((1-actor.landTime/this.landing)*10) : -1,
      force: actor.landTime > 0 ? Math.max(1, Math.round((actor.impact || 1)*4))/4 : 0,
      reach: Math.round((actor.approach || 0)*6)/6,
      vy: actor.onGround ? 0 : Math.round(actor.vy/25)*25
    };
  }
};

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

  const lerp = (a,b,t) => Math.round(a+(b-a)*t);
  const blend = (a,b,t) => a.map((v,i)=>lerp(v,b[i],t));
  const ease = t => t*t*(3-2*t);

  // 週期曲線穿過原有的關節位置，擺動到端點會自然放慢。
  function cycle(values, phase) {
    const i = Math.floor(phase), t = phase-i, n = values.length;
    const at = k => values[(i+k+n)%n];
    const a=at(-1), b=at(0), c=at(1), d=at(2);
    return b.map((v,j) => Math.round(v + 0.5*t*((c[j]-a[j]) +
      t*((2*a[j]-5*v+4*c[j]-d[j])+t*(3*(v-c[j])+d[j]-a[j])))));
  }

  function mixPose(a,b,t) {
    return pose(lerp(a.dy,b.dy,t),lerp(a.lean,b.lean,t),
      blend(a.rearFoot,b.rearFoot,t),blend(a.frontFoot,b.frontFoot,t),
      blend(a.rearHand,b.rearHand,t),blend(a.frontHand,b.frontHand,t));
  }

  const steady = pose(0,0,[16,88],[36,88],[7,58],[45,58]);
  const plant = pose(1,1,[13,88],[41,88],[1,52],[51,49]);
  const pivot = pose(5,0,[13,88],[39,88],[6,54],[46,54]);
  const arc = [[-660,'launch'],[-435,'rise'],[-200,'tuck'],[0,'apex'],[240,'fall'],[570,'drop']];
  const runBounce = bounce.map(y=>[y]);
  // 腳掌著地後先吸收衝擊，再回到跑步或站姿。低處落下只小幅屈膝。
  const compression = [0,0.33,0.78,1,0.91,0.69,0.43,0.19,0.04,-0.03,0];
  function animatedPose(name, motion, side) {
    if (!motion) return poses[name];
    const {phase,speed,land,force,reach,vy,push} = motion;
    const turn = ease(motion.turn);
    let p = poses[name];
    if (name === 'land' || name === 'recover') {
      const depth = Math.max(0,compression[land])*force;
      p = mixPose(plant,poses.land,depth);
      p = mixPose(p,steady,ease(Math.max(0,land-3)/7));
      p.dy = Math.round(10*force*compression[land]);
    } else if (arc.some(([,key])=>key===name)) {
      const i = arc.findIndex(([v])=>v>=vy);
      if (i<0) p = poses.drop;
      else if (!i) p = poses.launch;
      else {
        const [a,left] = arc[i-1], [b,right] = arc[i];
        p = mixPose(poses[left],poses[right],ease((vy-a)/(b-a)));
      }
      p = mixPose(p,plant,ease(reach));
    } else if (name==='glide' || name==='soar') {
      p = mixPose(p,plant,ease(reach));
    }
    if (!side) return push ? mixPose(p,steady,ease(push)) : p;
    const running = name.startsWith('run') || name==='brake';
    const returning = land>=0 && speed>0 && (name==='land' || name==='recover');
    if (running || returning || push) {
      const step = phase/4;
      const amount = running ? 1 : push ? ease(push) : ease(Math.max(0,land-3)/7);
      const base = running ? steady : p;
      const strength = (0.32+0.68*speed)*amount;
      const dy = cycle(runBounce,step)[0];
      p = {...base, step, strength, dy:lerp(base.dy,dy,strength), lean:lerp(base.lean,5,strength)};
    }
    if (turn && name!=='wall' && name!=='slide') {
      const center = land>=0 || running ? pivot : pose(p.dy,0,[14,80],[38,80],[3,44],[49,44]);
      p = {...mixPose(p,center,turn),turn,step:p.step,strength:(p.strength || 0)*(1-turn)};
    }
    return p;
  }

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
    const turn = p.turn || 0;
    function joints(near) {
      const swing = run ? cycle(stride,p.step+(near ? 0 : 6)) : null;
      if (swing && (p.strength === undefined || p.strength === 1)) return swing;
      // 跑跳時保留收腿、張手、落地及滑翔姿勢，避免離地瞬間轉向鏡頭。
      const [x,bottom] = near ? p.rearFoot : p.frontFoot;
      const [handX,hy] = near ? p.rearHand : p.frontHand;
      const hx = !near && hy < 41 ? Math.min(60,handX+6) : handX;
      const resting = [Math.round((hip+x)/2)+6, Math.min(69+dy,bottom-15),
              x-3,bottom-9,near ? 3 : -1,
              Math.round((shoulder+hx)/2)+(near ? -4 : 3), Math.round((49+dy+hy)/2)+6,hx,hy];
      return swing ? blend(resting,swing,p.strength) : resting;
    }
    function leg(j, near) {
      const [kx,ky,ax,ay,tilt] = j;
      const ramp = near ? suit : shadowRamp(suit);
      segment(hip,59+dy,kx,ky,7,ramp);
      segment(kx,ky,ax,ay,6,ramp);
      boot(brush,ax,ay,lerp(tilt,0,turn),near ? leather : shadowRamp(leather));
    }
    function arm(j, near) {
      const [,,,,,ex,ey,hx,hy] = j;
      const ramp = near ? cap : shadowRamp(cap);
      const anchor = lerp(shoulder+(near ? -2 : 4),near ? 13 : 39,turn);
      segment(anchor,48+dy,ex,ey,6,ramp);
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
    const shift = (side,front) => lerp(side,front,turn);
    dome(shift(4,6),12,shift(36,40),29,leather);
    oval(5,29,13,11,leather[0]);
    oval(shift(9,12),35,14,7,leather[1]);
    if (turn>0.4) dome(40,25,9,11,skin);
    dome(shift(15,9),14,shift(30,34),30,skin,'#512038');
    oval(shift(23,12),19,shift(20,28),18,skin[3]);
    oval(shift(24,13),29,10,6,'#ff8970');
    const ear = shift(11,3);
    dome(ear,24,shift(13,9),13,skin,'#672536');
    oval(ear+3,28,5,6,'#bc5044');
    box(ear+5,31,3,2,skin[2]);
    oval(shift(20,9),17,6,11,leather[1]);
    function eye(x,width) {
      const pupil = x+width-shift(7,6);
      oval(x,20,width,13,'#fffdea');
      oval(pupil,21,shift(7,6),12,'#223261');
      oval(pupil,21,shift(7,6),9,ink);
      box(pupil+2,30,3,2,'#42bff9');
      box(pupil+1,22,3,3,'#fff');
      for (let i=0;i<4;i++) box(x-1+3*i,18+shift(i,1),3,2,leather[0]);
    }
    eye(shift(31,14),shift(11,10));
    if (turn>0.36) eye(shift(42,29),shift(5,10));
    oval(shift(33,20),35,12,7,'#731e36');
    box(shift(35,22),36,7,2,'#fff2cb');
    box(shift(36,23),39,5,2,'#ff7464');
    oval(shift(27,14),32,shift(20,24),6,'#41192c');
    oval(shift(29,16),32,13,2,leather[1]);
    const nose = shift(39,20);
    dome(nose,27,13,10,snow ? gold : skin,'#933e35');
    box(nose+4,28,4,2,'#fff4bf');

    dome(shift(3,6),1,40,20,cap);
    box(9,8,3,2,cap[4]);
    box(13,6,7,2,'#fffae2');
    box(19,5,5,1,'#fffae2');
    oval(shift(4,8),13,36,6,cap[1]);
    oval(shift(26,6),13,shift(27,40),6,ink);
    oval(shift(25,7),12,shift(27,38),5,cap[3]);
    box(shift(32,15),13,15,1,cap[4]);
    if (fly) {
      box(6,9,34,4,leather[0]);
      const lens = x => {
        dome(x,3,15,14,gold);
        dome(x+2,5,11,10,aqua);
        box(x+4,6,4,2,'#fff');
      };
      lens(shift(28,11));
      if (turn>0.44) lens(shift(36,27));
    } else if (snow) {
      for (const x of turn>0.44 ? [shift(30,14),shift(36,30)] : [shift(30,14)]) {
        oval(x,5,8,9,'#fff');
        box(x+4,7,3,5,ink);
      }
      oval(shift(38,19),11,15,6,gold[3]);
    } else {
      const pin = shift(30,21);
      dome(pin,4,10,11,gold);
      oval(pin+3,6,5,7,cap[0]);
      box(pin+5,7,1,5,'#fff');
      box(pin+4,9,3,1,'#fff');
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

  function player(ctx, name, power, blink, poseName, side, motion) {
    const {box, oval, dome} = brushes(ctx);
    const fly = power === 'fly', snow = power === 'penguin';
    const cap = fly ? leather : snow ? teal : power === 'ice' ? aqua : power === 'fire' ? white : red;
    const suit = power === 'fire' ? red : snow ? teal : blue;
    const p = animatedPose(poseName,motion,side);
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

  const patrolBounce = [[0],[-2],[1],[4]];
  function enemy(ctx, name, action, motion) {
    const brush = brushes(ctx);
    const {box, oval, dome, segment} = brush;
    const green = ['#073344','#075749','#09904d','#4dca4b','#b5ef61'];
    const shell = name.startsWith('koopa');
    const walk = action.startsWith('walk');
    const step = walk ? Number(action.slice(4)) : 0;
    const turn = motion ? ease(motion.turn) : 0;
    const phase = motion ? motion.phase/4 : step;
    const land = motion ? motion.land : -1;
    const returning = land>=0 ? ease(Math.max(0,land-3)/7) : 0;
    const planted = action==='touch' ? 1-returning : 0;
    const squash = land>=0 ? Math.round(6*motion.force*compression[land]) : 0;
    const hop = Math.round(cycle(patrolBounce,phase)[0]*(walk ? 1 : returning)*(1-turn)-squash-2*turn);
    const sole = shell ? 79 : 55;
    const hip = shell ? 28 : 26;
    const shift = (side,front) => lerp(side,front,turn);
    function tracks(near) {
      const sign = near ? 1 : -1;
      const plantedFoot = [sign*12,0,0,sign*13,5];
      let limb = cycle(patrol,phase+(near ? 0 : 4));
      if (!walk && !planted && action!=='touch') {
        const rise = motion ? ease(Math.max(0,Math.min(1,0.5-motion.vy/500))) : Number(action==='up');
        limb = blend([sign*11,1,1,sign*14,-9],
                     [sign*14,near ? 6 : 10,near ? -2 : 5,sign*13,-4],rise);
        limb = blend(limb,plantedFoot,ease(motion?.reach || 0));
      }
      limb = blend(limb,plantedFoot,planted);
      if (motion?.push) limb = blend(limb,cycle(patrol,phase+(near ? 0 : 4)),ease(motion.push));
      return blend(limb,[sign*13-3,0,0,sign*20,-2],turn);
    }
    const back = tracks(false), front = tracks(true);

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
      const x = shift(34,30)+dx, y = 48+dy-hop;
      segment(34,36-hop,32+Math.round(dx/2),46-hop,5,ramp);
      segment(32+Math.round(dx/2),46-hop,x,y,5,ramp);
      dome(x-6,y-6,13,13,ramp);
    }
    foot(back,false);
    if (shell && turn<0.5) arm(back,false);
    ctx.save();
    ctx.translate(0,-hop);
    if (shell) {
      // 轉身時先收起四肢，頭部轉向前方，背甲收至身後。
      dome(shift(15,9),23,shift(35,42),39,gold);
      dome(shift(28,12),3,shift(31,36),28,gold);
      dome(shift(42,19),17,22,14,gold);
      box(shift(54,34),22,3,2,leather[0]);
      box(shift(48,25),28,11,2,leather[1]);
      const rim = shift(1,6);
      dome(rim,shift(19,30),shift(37,48),shift(44,35),white);
      dome(rim+1,shift(21,32),shift(31,46),shift(39,30),green);
      dome(shift(6,17),shift(29,35),shift(21,26),23,green,'#134445');
      box(shift(11,16),shift(26,35),7,2,'#efffb5');
      box(shift(7,12),shift(29,38),4,2,'#ddff9c');
      for (const x of turn>0.4 ? [shift(40,16),shift(47,33)] : [shift(40,16)]) {
        oval(x,8,12,13,'#fffee4');
        oval(x+shift(6,3),9,6,11,ink);
        box(x+shift(7,4),10,3,3,'#fff');
        for (let i=0;i<4;i++) box(x-1+3*i,6+(x>30 && turn>0.5 ? 3-i : i),4,3,ink);
      }
    } else {
      dome(shift(2,3),3,50,42,leather);
      oval(6,31,18,10,leather[1]);
      dome(shift(18,9),29,38,19,skin);
      oval(shift(36,19),36,19,6,ink);
      box(shift(46,32),35,4,5,'#fff');
      box(shift(47,33),40,2,2,'#fff');
      box(12,12,5,2,'#fff2aa');
      box(17,10,9,2,'#ffe69b');
      for (const x of turn>0.4 ? [shift(32,12),shift(43,30)] : [shift(32,12)]) {
        oval(x,16,15,16,'#fff9dd');
        oval(x+shift(8,5),18,7,13,ink);
        box(x+shift(9,6),20,3,3,'#fff');
        for (let i=0;i<6;i++) box(x-3+3*i,12+(x>26 && turn>0.5 ? 5-i : i),4,4,ink);
      }
    }
    ctx.restore();
    if (shell && turn>=0.5) arm(back,false);
    foot(front,true);
    if (shell) arm(front,true);
  }

  function sprite(name, power = '', blink = false, poseName = '', side = false, motion = null) {
    const key = [name,power,blink,poseName,side,motion && Object.values(motion)].join('|');
    if (cache.has(key)) {
      const image = cache.get(key);
      cache.delete(key);
      cache.set(key,image);
      return image;
    }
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
    if (hero) player(ctx, name, power, blink, poseName, side, motion);
    else enemy(ctx, name, poseName, motion);
    // 限制形態、速度、落地與轉身的組合數量，淘汰最久未繪製的姿勢。
    if (cache.size >= 320) cache.delete(cache.keys().next().value);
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
