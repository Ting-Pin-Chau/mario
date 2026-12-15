'use strict';
// 道具素材（v3）：金幣以程式化橢圓繪製（24x24），其他道具 32x32

// 產生旋轉金幣：rx/ry 為半軸長
function makeCoin(rx, ry) {
  const size = 24;
  const cx = 11.5;
  const cy = 11.5;
  const rows = [];
  for (let y = 0; y < size; y++) {
    let line = '';
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d > 1) {
        line += '.';
      } else if (d > 0.72) {
        line += 'K';
      } else if (x < cx - rx * 0.45) {
        line += 'w';
      } else if (x < cx - rx * 0.2) {
        line += 'Y';
      } else if (x > cx + rx * 0.3) {
        line += 'y';
      } else {
        line += 'Y';
      }
    }
    rows.push(line);
  }
  return rows;
}

const coin1 = makeCoin(9.5, 10.5);
const coin2 = makeCoin(6.5, 10.5);
const coin3 = makeCoin(2.6, 9.5);
const coin4 = makeCoin(6.5, 10.5);

// 大蘑菇 32x32
const mushroom = [
  '................................',
  '................................',
  '..........KKKKKKKKKK............',
  '........KKRRRRRRRRRRKK..........',
  '.......KRRRRRRRRRRRRRRK.........',
  '......KRRppRRRRRRppRRRRK........',
  '.....KRRppppRRRRppppRRRRK.......',
  '.....KRRppppRRRRppppRRRRK.......',
  '....KRRRppRRRRRRRRppRRRRRK......',
  '....KRRRRRRRRRRRRRRRRRRRRK......',
  '....KRRRRRRRRRRRRRRRRRRRRK......',
  '....KRRRRRRRRRRRRRRRRRRRRK......',
  '.....KRRRRRRRRRRRRRRRRRRK.......',
  '.....KKKKKKKKKKKKKKKKKKKK.......',
  '.......KSSSSSSSSSSSSSSK.........',
  '.......KSSWWKSSSSKWWSSK.........',
  '.......KSSWWKSSSSKWWSSK.........',
  '.......KSSSSSSSSSSSSSSK.........',
  '.......KSSSSSSSSSSSSSSK.........',
  '........KSSSSSSSSSSSSK..........',
  '........KSSSSSSSSSSSSK..........',
  '.........KSSSSSSSSSSK...........',
  '.........KSSSSSSSSSSK...........',
  '..........KSSSSSSSSK............',
  '..........KKKKKKKKKK............',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// 超級花 32x32
const flower = [
  '................................',
  '................................',
  '.........KKKKKKKKKK.............',
  '........KYYYYYYYYYYK............',
  '.......KYYppYYYYppYYK...........',
  '......KYYppppYYppppYYK..........',
  '......KYYppppYYppppYYK..........',
  '.......KYYppYYYYppYYK...........',
  '........KYYYYYYYYYYK............',
  '.........KKKKKKKKKK.............',
  '............KGGK................',
  '..........KKGGGGKK..............',
  '.........KGGGGGGGGK.............',
  '.........KGGLLGGGGK.............',
  '.........KGGGGGGGGK.............',
  '..........KKGGGGKK..............',
  '............KGGK................',
  '............KGGK................',
  '............KGGK................',
  '............KGGK................',
  '............KGGK................',
  '............KGGK................',
  '............KGGK................',
  '............KGGK................',
  '............KGGK................',
  '............KGGK................',
  '............KKKK................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// 星星 32x32
const star = [
  '................................',
  '................................',
  '..............KK................',
  '.............KYYK...............',
  '.............KYYK...............',
  '............KYYYYK..............',
  '............KYYYYK..............',
  '...........KYYYYYYK.............',
  'KKKKKKKKKKKKYYYYYYKKKKKKKKKKKKKK',
  'KYYYYYYYYYYYYYYYYYYYYYYYYYYYYYYK',
  '.KYYYYYYYYYYYYYYYYYYYYYYYYYYYYK.',
  '..KYYYYYYYYYYYYYYYYYYYYYYYYYYK..',
  '...KYYYYYYYYYYYYYYYYYYYYYYYYK...',
  '....KYYYYYYYYYYYYYYYYYYYYYYK....',
  '.....KYYYYYYYYYYYYYYYYYYYYK.....',
  '......KYYYYYYYYYYYYYYYYYYK......',
  '......KYYYYYYYYYYYYYYYYYYK......',
  '.......KYYYYYYYYYYYYYYYYK.......',
  '.......KYYYYKKYYYYKKYYYYK.......',
  '......KYYYYYKKYYYYKKYYYYYK......',
  '......KYYYYYYYYYYYYYYYYYYK......',
  '.....KYYYYYYYKKKKYYYYYYYK.......',
  '.....KYYYYYYK....KYYYYYYK.......',
  '....KYYYYYYK......KYYYYYYK......',
  '....KYYYYYK........KYYYYYK......',
  '...KYYYYYK..........KYYYYYK.....',
  '...KKKKKK............KKKKKK.....',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

module.exports = { coin1, coin2, coin3, coin4, mushroom, flower, star };
