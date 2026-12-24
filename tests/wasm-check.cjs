const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const dir = join(__dirname, '../01_程式開發');
const wasm = readFileSync(join(dir, 'game.wasm'));
const js = readFileSync(join(dir, 'js/binary.js'), 'utf8');
const embedded = js.match(/atob\('([A-Za-z0-9+/=]+)'\)/);
assert.ok(embedded, '找不到內嵌的 WebAssembly');
assert.ok(WebAssembly.validate(wasm), 'game.wasm 格式錯誤');
assert.ok(wasm.equals(Buffer.from(embedded[1], 'base64')), 'binary.js 與 game.wasm 不一致');
console.log('WebAssembly valid and embedded bytes match');

// 地圖解析器在 C 端配置 16 × 256 個格子。檢查兩條路線的所有列，避免越界或截斷。
const moduleWasm = new WebAssembly.Module(wasm);
const imports = {};
for (const entry of WebAssembly.Module.imports(moduleWasm)) {
  assert.equal(entry.kind, 'function');
  imports[entry.module] ??= {};
  imports[entry.module][entry.name] = () => {
    if (entry.name !== 'spawn') throw Error('Unexpected map callback: ' + entry.name);
  };
}
const api = new WebAssembly.Instance(moduleWasm, imports).exports;
const memory = new Uint8Array(api.memory.buffer);
for (let id=0; id<10; id++) {
  const width = api.mapWidth(id);
  assert.ok(width>0 && width<=256, 'Invalid width for stage '+id);
  for (let row=0; row<16; row++) {
    const address = api.mapRow(id,row);
    const end = memory.indexOf(0,address);
    assert.ok(address>0 && end>=address && end-address<=width, 'Invalid map row '+id+'/'+row);
  }
  const grid = api.loadMap(id,32,30);
  assert.ok(grid>0 && grid%4===0 && grid+width*16*4<=memory.length);
  assert.ok(new Int32Array(memory.buffer,grid,width*16).every(t=>t>=0 && t<=8));
}
console.log('10 maps: row lengths, grid bounds and tile codes passed');

// 直接測試主迴圈，確保分頁暫停後最多只追六步，負時間差不會倒退。
let ticks=0;
const clockImports={...imports.env,playing:()=>0,needsFrame:()=>0,draw:()=>{},
  tick:dt=>{ assert.equal(dt,1/60); ticks++; }};
const clock=new WebAssembly.Instance(moduleWasm,{env:clockImports}).exports;
clock.start(1000);
clock.frame(1008);
assert.equal(ticks,0);
clock.frame(1017);
assert.equal(ticks,1);
clock.frame(2017);
assert.equal(ticks,7);
clock.frame(2016);
assert.equal(ticks,7);
console.log('Fixed-step clock and 100 ms cap passed');
