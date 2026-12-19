// 取用實際關卡配置，將水管與額外敵人標在字元地圖後匯出。
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const js = join(__dirname, '../01_程式開發/js');
const code = ['config.js', 'level.js'].map(f => readFileSync(join(js, f), 'utf8')).join('\n');
const { LEVEL, CAMPAIGNS } = new Function(code + '\nreturn {LEVEL, CAMPAIGNS}')();
const originalLegend = 'P 起點　F 終點　# 地形　? 道具　o 金幣　G 蘑菇怪　T 烏龜　n 水管';
const colors = { P: '#059668', F: '#027f55', '!': '#ac3945', '#': '#314662', '?': '#e78c27',
  o: '#f3bd22', G: '#c95155', T: '#9454ba', n: '#188f88', B: '#b84935', s: '#318bc8' };
const names = { fire: '火焰花', ice: '冰凍花', penguin: '企鵝', fly: '飛行帽', star: '無敵星星' };
for (const [campaign, stages] of CAMPAIGNS.entries()) {
  LEVEL.selectCampaign(campaign);
  stages.forEach((stage, n) => exportMap(stage, n, campaign));
}

function exportMap(stage, n, campaign) {
  LEVEL.load(n);
  const title = `${campaign ? "挑戰_" : ""}第${'一二三四五'[n]}關_${stage.name}`;
  const rows = stage.map.map((line, y) => [...line.padEnd(LEVEL.width)].map((c, x) =>
    LEVEL.tileAt(x, y).type === 'pipe' ? 'n' : c).join(''));
  let sharedFlag = false;
  for (const { row, col, type } of stage.enemies || []) {
    const line = rows[row];
    const flag = line[col] === 'F';
    if (flag) sharedFlag = true;
    const mark = flag ? '!' : type === 'koopa' ? 'T' : 'G';
    rows[row] = line.slice(0, col) + mark + line.slice(col + 1);
  }
  const legend = originalLegend + (campaign ? '　B 紅磚　s 雪地' : '') +
    (sharedFlag ? '　! 終點與敵人同格' : '');
  const items = stage.items.map(i => `${i.col} 欄 ${i.kind === 'mushroom' ? '長大菇' : names[stage.special]}`);
  const output = [title, legend, items.join('　'), '每格 32 px，欄與列從 0 開始。'];
  const half = Math.ceil(LEVEL.width / 2);
  const width = 64 + half * 16;
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="720" viewBox="0 0 ${width} 720">`,
    '<rect width="100%" height="100%" fill="#f2f6fb"/>',
    '<g font-family="Microsoft JhengHei,sans-serif" fill="#142342">',
    `<text x="36" y="45" font-size="28" font-weight="bold">${title.replace('_', '　')}</text>`,
    `<text x="410" y="43" font-size="19">${legend}</text>`,
    `<text x="36" y="82" font-size="18">${items.join('　')}</text>`];
  for (const [part, start] of [0, half].entries()) {
    const top = 138 + 292 * part;
    const end = Math.min(start + half, LEVEL.width);
    output.push('', '    ' + Array.from({length: end - start}, (_, i) => (start + i) % 10).join(''));
    for (let x = start; x < end; x++) {
      if (x === start || (x % 5 === 0 && x - start > 2)) svg.push(`<text x="${45 + (x - start) * 16}" y="${top-10}" font-size="13">${x}</text>`);
    }
    for (const [y, line] of rows.entries()) {
      output.push(`${String(y).padStart(2,'0')} |${line.slice(start, end)}|`);
      svg.push(`<text x="12" y="${top + y * 16 + 12}" font-size="12">${y}</text>`);
      for (let col = start; col < end; col++) {
        const tile = line[col];
        if (!colors[tile]) continue;
        const x = 44 + (col - start) * 16, ty = top + y * 16;
        if (tile === 'o') svg.push(`<circle cx="${x+8}" cy="${ty+8}" r="5" fill="${colors.o}"/>`);
        else {
          svg.push(`<rect x="${x}" y="${ty}" width="15" height="15" fill="${colors[tile]}"/>`);
          if (tile !== '#') svg.push(`<text x="${x+3}" y="${ty+12}" fill="white" font-size="12">${tile}</text>`);
        }
      }
    }
  }
  svg.push('</g></svg>');
  writeFileSync(join(__dirname, title + '_地圖.txt'), output.join('\n') + '\n');
  writeFileSync(join(__dirname, title + '_草圖.svg'), svg.join('\n') + '\n');
  console.log(title, LEVEL.coins.length, LEVEL.spawns.enemies.length, items.join(' '));
}
