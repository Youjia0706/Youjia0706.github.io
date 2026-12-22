// 島的地圖：每個地方在哪裡、鏡頭怎麼看、刺蝟怎麼走。蓋房子（world.js）和鏡頭（index.js）都讀這裡。

/** 方塊空間有多大，還有世界座標 (0, 0, 0) 在裡面的位置 */
export const GRID = { nx: 244, ny: 92, nz: 176, ox: 124, oy: 14, oz: 88 };

/** 海面的高度 */
export const SEA = -1.15;

/** 地方：中心 (x, z)；flat = [x 半徑, z 半徑, 高度]，這一塊地會整平 */
export const SITES = [
  { id: 'letters', x: 10, z: -57, flat: [44, 4, 10] },
  { id: 'depot', x: -58, z: 34, flat: [21, 15, 0] },
  { id: 'graph', x: -66, z: -14, flat: [18, 16, 0] },
  { id: 'lighthouse', x: -44, z: -46, flat: [10, 10, 8] },
  { id: 'lab', x: -20, z: -10, flat: [17, 13, 0] },
  { id: 'camp', x: 24, z: -33, flat: [19, 12, 1] },
  { id: 'port', x: 72, z: -8, flat: [22, 17, 0] },
  { id: 'station', x: 62, z: 27, flat: [24, 7, 0] },
  { id: 'home', x: -10, z: 33, flat: [18, 13, 0] },
  { id: 'pier', x: -99, z: 14, flat: [14, 8, 0] },
];

/**
 * 停靠點，照捲動的順序。id 對應 HTML 裡的 data-stop。
 * site：這一站的主角是哪些地方（不能散掉）。clear：一定要讓開的地方。look：鏡頭看的點。r：要放進畫面的半徑。az：鏡頭在哪一邊（度，0 = 正南，正的往東）。el：俯角
 */
export const STOPS = [
  { id: 'hero', look: [2, 5, 2], rx: 112, ry: 62, az: -14, el: 25, orb: [0.88, 0.12, 0.055] },
  { id: 'uv', look: [-57, 9, 33], r: 20, az: 18, el: 20, site: ['depot'], clear: ['awards'] },
  { id: 'git', look: [-66, 17, -14], r: 23, az: 14, el: 12, site: ['graph'] },
  { id: 'reverse', look: [-20, 9, -8], r: 17, az: -12, el: 19, site: ['lab'] },
  { id: 'fabric', look: [74, 9, -6], r: 23, az: -20, el: 20, site: ['port'] },
  { id: 'camp', look: [24, 12, -32], r: 20, az: -14, el: 14, site: ['camp'], clear: ['lab'] },
  { id: 'work', look: [62, 9, 26], r: 21, az: -20, el: 15, site: ['station'], clear: ['awards'] },
  { id: 'awards', look: [52, 4, 50], r: 24, az: -26, el: 19, site: ['awards', 'bridge'] },
  { id: 'awardsEnd', look: [-26, 4, 56], r: 24, az: -20, el: 19, site: ['awards'] },
  { id: 'about', look: [-10, 7, 32], r: 19, az: -14, el: 16, site: ['home'], clear: ['awards'] },
  { id: 'contact', look: [-112, 6, 14], r: 17, az: 104, el: 9, site: ['pier'], orb: [0.7, 0.24, 0.09] },
];

/** 刺蝟的路線。[停靠點, x, z]：走到哪一個點算到了第幾個停靠點（照 STOPS 的順序） */
const path = [
  ['hero', -14, 47], [null, -30, 48], ['uv', -44, 44], [null, -37, 30], [null, -40, 16], ['git', -54, 4], [null, -42, -4], [null, -34, 6], ['reverse', -10, 4],
  [null, -4, -10], [null, 2, -20], [null, 24, -18], [null, 44, -20], [null, 50, -4], ['fabric', 62, 7], [null, 48, 0], [null, 42, -18], ['camp', 24, -19],
  [null, 44, -16], [null, 48, 4], [null, 40, 18], ['work', 50, 35], [null, 56, 42], ['awards', 58, 48], [null, 40, 53.3], [null, 20, 56.3], [null, 0, 57], [null, -18, 55.6], ['awardsEnd', -34, 52], [null, -28, 47],
  ['about', -8, 44], [null, -28, 47], [null, -36, 30], [null, -40, 18], [null, -62, 13], [null, -84, 13], ['contact', -108, 17.6],
];
export const WALK = {
  points: path.map(([, x, z]) => [x, z]),
  at: Object.fromEntries(path.map(([id], i) => [id, i]).filter(([id]) => id)),
};

/** 地圖模式的標籤釘在哪裡 */
export const LABELS = [
  ['uv', -58, 22, 28], ['git', -66, 42, -14], ['reverse', -20, 25, -16], ['fabric', 74, 30, -12], ['camp', 24, 38, -34],
  ['work', 62, 22, 26], ['awards', 6, 13, 60], ['about', -10, 21, 28], ['contact', -108, 14, 14],
];

/** 雙心石滬：海裡用石頭圍的兩顆心，退潮時把魚留在裡面。[中心 x, z] */
export const WEIR = [24, 90];
/** 石滬的石頭排在哪裡（世界座標）；海浪也要知道，才會在旁邊起白沫 */
export function weirStones() {
  const out = [];
  const [cx, cz] = WEIR;
  const heart = (ox, oz, s, turn) => {
    for (let i = 0; i < 150; i++) {
      const a = (i / 150) * Math.PI * 2;
      const hx = 16 * Math.sin(a) ** 3;
      const hz = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
      const x = (hx * s) / 16;
      const z = (hz * s) / 16;
      out.push([Math.round(cx + ox + x * Math.cos(turn) - z * Math.sin(turn)), Math.round(cz + oz + x * Math.sin(turn) + z * Math.cos(turn))]);
    }
  };
  heart(-9, 3, 10, -0.5);
  heart(10, -4, 12.5, 0.45);
  for (let i = 0; i <= 26; i++) out.push([Math.round(cx + 20 + i * 0.75), Math.round(cz + 5 - i * 0.7)]); // 往岸邊的長堤
  return [...new Map(out.map((p) => [p.join(), p])).values()];
}
