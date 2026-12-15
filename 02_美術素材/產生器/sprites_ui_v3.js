'use strict';
// UI 素材（v3）：16x16（HUD 以 1:1 顯示）

const heartFull = [
  '................',
  '..KKK....KKK....',
  '.KRRRK..KRRRK...',
  'KRpRRRKKRRRRRK..',
  'KRpRRRRRRRRRRK..',
  'KRRRRRRRRRRRRK..',
  '.KRRRRRRRRRRK...',
  '..KRRRRRRRRK....',
  '...KRRRRRRK.....',
  '....KRRRRK......',
  '.....KRRK.......',
  '......KK........',
  '................',
  '................',
  '................',
  '................',
];

const heartEmpty = [
  '................',
  '..KKK....KKK....',
  '.KkkkK..KkkkK...',
  'Kk...kKKk...kK..',
  'Kk..........kK..',
  'Kk..........kK..',
  '.Kk........kK...',
  '..Kk......kK....',
  '...Kk....kK.....',
  '....Kk..kK......',
  '.....KkK........',
  '......KK........',
  '................',
  '................',
  '................',
  '................',
];

const coinUI = [
  '................',
  '.....KKKKKK.....',
  '....KYYYYYYK....',
  '...KYwwwwwwYK...',
  '...KYwYYYYyYK...',
  '...KYwYYYYyYK...',
  '...KYwYYYYyYK...',
  '...KYwYYYYyYK...',
  '...KYwYYYYyYK...',
  '...KYwYYYYyYK...',
  '...KYwYYYYyYK...',
  '...KYwwwwwwYK...',
  '....KYYYYYYK....',
  '.....KKKKKK.....',
  '................',
  '................',
];

const buttonPlay = [
  '................',
  '.....KKKKKK.....',
  '...KKGGGGGGKK...',
  '..KGGGGGGGGGGK..',
  '.KGGGGGGGGGGGGK.',
  '.KGGGGWWGGGGGGK.',
  'KGGGGGWWWGGGGGGK',
  'KGGGGGWWWWGGGGGK',
  'KGGGGGWWWGGGGGGK',
  '.KGGGGGGGGGGGGK.',
  '.KGGGGGGGGGGGGK.',
  '..KGGGGGGGGGGK..',
  '...KKGGGGGGKK...',
  '.....KKKKKK.....',
  '................',
  '................',
];

module.exports = { heartFull, heartEmpty, coinUI, buttonPlay };
