// 一次只保留目前關卡的遠景，天空、雲、遠山、近山以不同速度捲動。
const Scenery = (() => {
  let current;
  const palettes = [
    ['#fffbcc','#8adacc','#5499ac','#9cda7c','#279381'],
    ['#fff0b8','#f6ba83','#c67d62','#ffc667','#d46c41'],
    ['#ebffff','#c8ecfa','#90aed5','#b6e7f9','#588fce'],
    ['#ffdfd7','#e3bde2','#988ac5','#bc94d6','#6d6ba7'],
    ['#ff997c','#78436a','#512f59','#473263','#291c42']
  ];
  function surface(width,height) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c.getContext('2d');
  }
  function build(index, skyColor) {
    const colors = palettes[index];
    const sky = surface(960,512);
    const bg = sky.createLinearGradient(0,0,0,442);
    bg.addColorStop(0, skyColor);
    bg.addColorStop(0.66, ['#9ce4ff','#ffce88','#c2ebff','#edc3ff','#ae526d'][index]);
    bg.addColorStop(1, colors[0]);
    sky.fillStyle = bg;
    sky.fillRect(0,0,960,512);
    const light = sky.createRadialGradient(798,127,22,798,127,184);
    light.addColorStop(0,'#fffedc');
    light.addColorStop(0.2,'#fff0ab88');
    light.addColorStop(1,'#fff8c600');
    sky.fillStyle = light;
    sky.fillRect(600,0,360,320);
    for (const r of [64,52,39]) {
      sky.fillStyle = r === 39 ? '#fffbd6' : '#fffde72e';
      sky.beginPath();
      sky.arc(798,127,r,0,Math.PI*2);
      sky.fill();
    }

    const clouds = surface(960,206);
    if (index === 4) {
      clouds.fillStyle = '#ffd590';
      for (let i=1; i<59; i++) clouds.fillRect((i*179)%960,(i*89)%198,2,2);
    } else {
      for (const [x,y,size] of [[18,81,0.8],[206,26,1],[401,138,0.72],[548,43,0.56],[771,125,0.95]]) {
        clouds.save();
        clouds.translate(x,y);
        clouds.scale(size,size);
        for (const [top,color] of [[7,'#5581c143'],[4,'#cdeaff'],[0,'#fffefa']]) {
          clouds.fillStyle = color;
          clouds.beginPath();
          clouds.roundRect(0,top+25,166,21,11);
          clouds.roundRect(14,top+11,66,32,16);
          clouds.roundRect(52,top-5,61,48,24);
          clouds.roundRect(95,top+14,54,31,15);
          clouds.fill();
        }
        clouds.fillStyle = '#e2f5ff';
        clouds.fillRect(35,41,87,5);
        clouds.fillRect(67,36,35,6);
        clouds.fillRect(149,54,27,3);
        clouds.restore();
      }
    }
    const layers = [{canvas:clouds.canvas,y:60,speed:0.14}];
    for (let layer=0;layer<2;layer++) {
      const height = layer ? 180 : 284;
      const ctx = surface(960,height);
      const tint = ctx.createLinearGradient(0,0,0,height);
      tint.addColorStop(0,colors[1+layer*2]);
      tint.addColorStop(1,colors[2+layer*2]);
      const spacing = layer ? 160 : 240;
      const count = 960/spacing;
      for (let i=-1; i<=count; i++) {
        const n = (i+count)%count;
        const x = i*spacing+44+layer*39;
        const y = 12 + ((n*37+11)%65);
        ctx.fillStyle = tint;
        if (index === 4) {
          ctx.fillRect(x-62,y,124,height-y);
          for (let j=-2; j<=2; j++) ctx.fillRect(x+j*26-10,y-12,20,16);
          ctx.fillStyle = '#ffd87888';
          for (let j=-1; j<=1; j++) ctx.fillRect(x+j*26,y+22,6,17);
          continue;
        }
        const radius = spacing*0.84;
        ctx.beginPath();
        ctx.moveTo(x-radius,height);
        if (index === 2) {
          ctx.lineTo(x,y);
          ctx.lineTo(x+radius,height);
        } else {
          ctx.bezierCurveTo(x-radius*0.55,height*0.8,x-radius*0.43,y,x,y);
          ctx.bezierCurveTo(x+radius*0.43,y,x+radius*0.55,height*0.8,x+radius,height);
        }
        ctx.closePath();
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = index === 2 ? '#edfbff' : '#fff9bc40';
        ctx.beginPath();
        ctx.moveTo(x-radius,0);
        ctx.lineTo(x+radius,0);
        ctx.lineTo(x+radius,y+height*0.5);
        ctx.lineTo(x+radius*0.18,y+height*0.12);
        ctx.lineTo(x,y+height*0.23);
        ctx.lineTo(x-radius*0.1,y+height*0.16);
        ctx.lineTo(x-radius,y+height*0.5);
        ctx.fill();
        ctx.fillStyle = '#3058881c';
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.quadraticCurveTo(x-radius*0.32,y+height*0.45,x+radius*0.1,height);
        ctx.lineTo(x-radius,height);
        ctx.lineTo(x-radius,y);
        ctx.fill();
        ctx.restore();
      }
      layers.push({canvas:ctx.canvas,y:512-height,speed:layer ? 0.38 : 0.21});
    }
    return {sky:sky.canvas,index,skyColor,layers};
  }
  return {
    draw(ctx,index,camera,scale=1) {
      const color = LEVELS[index].skyColor;
      if (current?.index !== index || current.skyColor !== color) current = build(index,color);
      ctx.drawImage(current.sky,0,0);
      for (const {canvas,y,speed} of current.layers) {
        const offset = Math.round((camera*speed)%960 * scale) / scale;
        ctx.drawImage(canvas,-offset,y);
        if (offset) ctx.drawImage(canvas,960-offset,y);
      }
    }
  };
})();
