// 島本體：地形、水、每個地方的建築、樹和小東西，全部用程式蓋出來。只算資料，在 worker 裡跑。
// 每個地方的位置在 places.js；要加新的地方，在那裡加一筆，再到這裡寫一個 build 函式。
import { Grid, Pen, KIND, material, random, hash, noise, fbm, smooth, clamp } from './kit.js';
import { GLASS, WATER, newMesh, meshGrid, finishMesh, groupQuads, propFromBoxes, bakeLight } from './mesh.js';
import { GRID, SITES, WALK, weirStones } from './places.js';

const { GRASS, LEAF, PINE, LAMP, GLOW, WINDOW, BARE, AWARD, SIGN } = KIND;

/* ── 材質 ─────────────────────────────────────────────────────────────────────────── */
const leaf = (tone, species) => material('#' + [tone * 255, species * 127, 0].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''), LEAF);
export const M = {
  grass: material('#94663f', GRASS),
  dirt: material('#8f623f'), dirt2: material('#7c5335'), dirt3: material('#a0734c'),
  rock: material('#70748a'), rock2: material('#5c6076'), rock3: material('#868a9c'),
  stone: material('#a6a8b2'), stone2: material('#878a98'), stone3: material('#c2c3ca'),
  basalt: material('#4d4f5e'), basalt2: material('#3f414f'), basalt3: material('#5d6070'),
  coral: material('#d9d2c2'), coral2: material('#c6bca8'), coral3: material('#e9e4d8'),
  sand: material('#ecd9a8', BARE), sand2: material('#e2cb95', BARE),
  path: material('#d8c9aa', BARE), path2: material('#c8b692', BARE), path3: material('#e6dac0', BARE),
  wood: material('#b67f4f'), wood2: material('#96623c'), wood3: material('#6a4530'), plank: material('#c2905f', BARE), plank2: material('#ad7c4e', BARE),
  bark: material('#6f4c3a'), bark2: material('#5d3f32'), twig: material('#7d5a45'),
  white: material('#faf6ee'), cream: material('#f6efe0'), black: material('#262530'), char: material('#3a3c4a'), char2: material('#2e303c'),
  red: material('#e2553d'), red2: material('#bf3f2b'), gold: material('#efb93a'), gold2: material('#c98f24'), brick: material('#b84c33'), brick3: material('#c65c40'),
  tile: material('#a93d2b'), tile2: material('#93321f'), slate2: material('#394459'),
  green: material('#1f7f52'), leafy: material('#5da650'), leafy2: material('#7cc065'), orange: material('#ef8a2d'), orange2: material('#d8701e'),
  pink: material('#f29ab5'), purple: material('#8f7ad1'), purple2: material('#735fb3'),
  box: material('#cf9f63'), box2: material('#e2ba84'), box3: material('#a9793f'), boxIn: material('#5e4126'),
  blue: material('#2f7fb8'), blue2: material('#24638f'), teal: material('#25a79b'), teal2: material('#1c857b'), metal: material('#8693a4'), metal2: material('#6b7788'),
  pcb: material('#1f6b57', BARE), pcb2: material('#185646', BARE), trace: material('#e0b64c', BARE),
  skin: material('#e9ba95'), hair: material('#1f1b20'), gown: material('#2b2a35'), gown2: material('#22212b'), hood: material('#b9aee0'),
  signA: material('#ff7b5c', SIGN), signB: material('#ffd05a', SIGN), signC: material('#3fc7b8', SIGN), signD: material('#efe3c8', SIGN), signE: material('#5aa7ff', SIGN), signF: material('#a88bff', SIGN),
  lamp: material('#ffc977', LAMP), lampRed: material('#ff7a4d', LAMP), window: material('#ffc36a', WINDOW),
  lattice: material('#54e6e0', GLOW), ember: material('#ffb347', GLOW), beacon: material('#fff0b8', GLOW), ledG: material('#7dff9a', GLOW),
  glass: material('#cfeaf0', GLASS), water: material('#3aa3c4', WATER),
  pine: material('#2f7355', PINE), pine2: material('#3c8662', PINE), bush: material('#4d9457', PINE), bush2: material('#5fa964', PINE),
};
const LEAVES = [0, 1, 2].map((sp) => [0.25, 0.5, 0.75, 1].map((t) => leaf(t, sp)));

const pick = (...list) => (x, y, z) => list[Math.floor(hash(x, y, z) * list.length)];
const rocky = pick(M.rock, M.rock, M.rock2, M.rock3);
const earthy = pick(M.dirt, M.dirt, M.dirt2, M.dirt3);
const paving = pick(M.path, M.path, M.path2, M.path3);
const stony = pick(M.stone, M.stone, M.stone2, M.stone3);
const sandy = pick(M.sand, M.sand, M.sand2);
const basalt = pick(M.basalt, M.basalt, M.basalt2, M.basalt3);
/** 咾咕石：澎湖老房子的牆，珊瑚石一塊一塊疊起來 */
const coral = (x, y, z) => [M.coral, M.coral2, M.coral3, M.coral][Math.floor(hash(Math.floor((x + z + (y & 1)) / 2), y, 9) * 4)];

/** 3 × 5 的小字，招牌用 */
const FONT = {
  A: ['###', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'], D: ['##.', '#.#', '#.#', '#.#', '##.'], E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['###', '#..', '#.#', '#.#', '###'], H: ['#.#', '#.#', '###', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'], P: ['###', '#.#', '###', '#..', '#..'], S: ['###', '#..', '###', '..#', '###'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'], U: ['#.#', '#.#', '#.#', '#.#', '###'], V: ['#.#', '#.#', '#.#', '.#.', '.#.'], 3: ['###', '..#', '###', '..#', '###'],
};
const word = (text) => [0, 1, 2, 3, 4].map((r) => [...text].map((c) => FONT[c][r]).join('.'));

/* ── 地形 ─────────────────────────────────────────────────────────────────────────── */
const A = 100;
const B = 74;

/** 離島中心多遠：小於 1 在島上，1 是岸邊 */
export function rim(x, z) {
  const a = Math.atan2(z / B, x / A);
  const wobble = 1 + 0.05 * Math.sin(3 * a + 0.7) + 0.035 * Math.sin(5 * a + 2.1) + 0.02 * Math.sin(9 * a + 4) + (noise(x * 0.09, z * 0.09, 5) - 0.5) * 0.08;
  return Math.hypot(x / A, z / B) / wobble;
}

const STREAM = [[22, 8], [30, 20], [33, 36], [36, 52], [39, 66], [41, 84]];
function streamDistance(x, z) {
  let best = Infinity;
  for (let i = 0; i < STREAM.length - 1; i++) {
    const [ax, az] = STREAM[i];
    const [bx, bz] = STREAM[i + 1];
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return best;
}
/** 離池塘和小溪多遠：小於 0 是水裡 */
function shore(x, z) {
  const pond = (Math.hypot((x - 12) / 17, (z - 1) / 10.5) - 1) * 11 + (noise(x * 0.16, z * 0.16, 8) - 0.5) * 3;
  const stream = streamDistance(x, z) - 2.7 + (noise(x * 0.2, z * 0.2, 11) - 0.5) * 1.2;
  return Math.min(pond, stream);
}

/** 草皮頂面的高度（整數）。靠近岸邊慢慢變成沙灘，再走下海 */
function groundHeight(x, z) {
  const d = rim(x, z);
  let h = fbm(x * 0.05 + 9, z * 0.05, 3) * 3.4 - 1.1;
  h += 8 * smooth(26, 10, Math.hypot(x + 44, z + 46)); // 燈塔的小山
  h += 6.5 * smooth(-40, -56, z); //                     後面的山脊，大字站在上面
  for (const { x: sx, z: sz, flat } of SITES) {
    const [rx, rz, fh] = flat;
    const k = Math.max(Math.abs(x - sx) / rx, Math.abs(z - sz) / rz);
    h += (fh - h) * smooth(1.5, 1, k);
  }
  h += -h * smooth(7, 2, shore(x, z));
  h += (-3.4 - h) * smooth(0.93, 1.0, d); // 沙灘
  return Math.round(h);
}

function buildTerrain(g) {
  const height = new Int8Array(g.nx * g.nz).fill(-128);
  for (let z = -g.oz; z < g.nz - g.oz; z++) {
    for (let x = -g.ox; x < g.nx - g.ox; x++) {
      const d = rim(x, z);
      if (d >= 1.02) continue;
      const wet = shore(x, z);
      const h = groundHeight(x, z);
      height[(z + g.oz) * g.nx + x + g.ox] = wet < 0 ? -1 : h;
      for (let y = -7; y < h; y++) {
        const depth = h - 1 - y;
        let m;
        if (wet < 0) {
          if (y > -2) continue;
          m = y === -2 && d < 0.985 ? M.water : y > -5 ? M.sand : rocky(x, y, z);
        } else if (depth === 0) m = wet < 1.1 && h <= 0 ? M.sand : d > 0.925 && h < 1 ? sandy(x, y, z) : M.grass;
        else if (d > 0.9 && h < 1) m = sandy(x, y, z);
        else if (depth < 4 + hash(x, z) * 2) m = earthy(x, y, z);
        else m = rocky(x, y, z);
        g.set(x, y, z, m);
      }
    }
  }
  return height;
}

/** 海面上每個點離岸多遠（一格 1 個方塊，最多 255）：海的顏色和白沫照這個畫 */
export const COAST = 512;
function coastline(height, g) {
  const n = COAST;
  const dist = new Float32Array(n * n).fill(1e4);
  for (let z = 0; z < g.nz; z++) for (let x = 0; x < g.nx; x++) if (height[z * g.nx + x] >= -1) dist[(z - g.oz + n / 2) * n + x - g.ox + n / 2] = 0;
  for (const [x, z] of weirStones()) dist[(z + n / 2) * n + x + n / 2] = 1.2;
  const relax = (i, j, w) => { if (dist[j] + w < dist[i]) dist[i] = dist[j] + w; };
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; relax(i, i - 1, 1); relax(i, i - n, 1); relax(i, i - n - 1, 1.414); relax(i, i - n + 1, 1.414); }
  for (let y = n - 2; y > 0; y--) for (let x = n - 2; x > 0; x--) { const i = y * n + x; relax(i, i + 1, 1); relax(i, i + n, 1); relax(i, i + n + 1, 1.414); relax(i, i + n - 1, 1.414); }
  return Uint8Array.from(dist, (v) => Math.min(255, v * 4)); // 存 4 倍，白沫的邊才細
}

/* ── 小東西（1 格 = 0.25 個方塊，跟刺蝟的像素一樣大） ───────────────────────────────── */
const GAILLARDIA = [M.red, M.gold]; // 天人菊：紅心黃邊，澎湖的縣花
const PROPS = {
  tuft: () => propFromBoxes([[0, 0, 0, 1, 3, 1, M.leafy], [2, 0, 1, 1, 2, 1, M.leafy2], [-2, 0, 0, 1, 2, 1, M.leafy2], [1, 0, -2, 1, 4, 1, M.leafy]]),
  flower: () => propFromBoxes([[0, 0, 0, 1, 4, 1, M.leafy], [-1, 4, -1, 3, 1, 3, GAILLARDIA[0]], [-2, 4, 0, 1, 1, 1, GAILLARDIA[1]], [2, 4, 0, 1, 1, 1, GAILLARDIA[1]], [0, 4, -2, 1, 1, 1, GAILLARDIA[1]], [0, 4, 2, 1, 1, 1, GAILLARDIA[1]], [0, 5, 0, 1, 1, 1, M.tile]]),
  pot: () => propFromBoxes([[-5, 0, -5, 10, 7, 10, M.brick3], [-6, 7, -6, 12, 2, 12, M.brick], [-4, 9, -4, 8, 6, 8, M.bush], [-6, 11, -3, 12, 5, 6, M.bush2], [-3, 11, -6, 6, 5, 12, M.bush], [-3, 16, -3, 6, 3, 6, M.bush2]]),
  bench: () => propFromBoxes([[-14, 6, -4, 28, 2, 9, M.wood], [-12, 0, -3, 2, 6, 7, M.wood3], [10, 0, -3, 2, 6, 7, M.wood3], [-14, 10, -5, 28, 5, 1, M.wood], [-12, 8, -5, 2, 3, 1, M.wood3], [10, 8, -5, 2, 3, 1, M.wood3]]),
  parcel: (tape = M.teal) => propFromBoxes([[-7, 0, -7, 14, 11, 14, M.box], [-7, 11, -7, 14, 1, 14, M.box2], [-1, 12, -7, 3, 1, 14, tape], [-1, 5, 7, 3, 6, 1, tape], [-6, 2, 7, 4, 3, 1, M.white]]),
  // 晶片：逆向工程的桌上拆下來的
  chip: () => propFromBoxes([[-8, 1, -8, 16, 3, 16, M.char2], [-6, 4, -6, 2, 1, 2, M.metal], [-3, 4, 2, 8, 1, 1, M.metal2], [-3, 4, 4, 5, 1, 1, M.metal2], ...[-6, -2, 2, 6].flatMap((k) => [[k - 1, 0, -10, 2, 2, 2, M.metal], [k - 1, 0, 8, 2, 2, 2, M.metal], [-10, 0, k - 1, 2, 2, 2, M.metal], [8, 0, k - 1, 2, 2, 2, M.metal]])]),
  magnifier: () => {
    const g = new Grid(44, 80, 6, 22, 0, 3);
    const p = new Pen(g);
    for (let x = -21; x < 21; x++) for (let y = 34; y < 78; y++) {
      const d = Math.hypot(x + 0.5, y + 0.5 - 56);
      if (d < 20.5 && d > 16) p.box(x, y, -2, x, y, 1, d > 19 ? M.gold2 : M.gold);
      else if (d <= 16) p.set(x, y, 0, M.glass);
    }
    p.box(-2, 28, -2, 1, 36, 1, M.metal).box(-3, 0, -3, 2, 28, 2, M.wood3).box(-3, 26, -3, 2, 28, 2, M.gold2).box(-3, 0, -3, 2, 2, 2, M.gold2);
    return g;
  },
  desk: () => propFromBoxes([[-24, 14, -9, 48, 2, 18, M.wood], [-22, 0, -8, 2, 14, 16, M.wood3], [20, 0, -8, 2, 14, 16, M.wood3], [6, 4, -7, 14, 10, 14, M.wood2], [8, 10, 7, 10, 1, 1, M.gold], [8, 6, 7, 10, 1, 1, M.gold], [-14, 16, -1, 18, 1, 7, M.char], [-13, 17, 0, 16, 1, 5, M.metal], [8, 16, 1, 3, 2, 4, M.white], [-20, 16, 0, 4, 5, 4, M.red], [-20, 21, 0, 4, 1, 4, M.boxIn]]),
  tent: (m, m2) => {
    const g = new Grid(44, 26, 40, 22, 0, 20);
    const p = new Pen(g);
    for (let y = 0; y < 24; y++) { const w = Math.round(20 - y * 0.8); p.box(-w, y, -18, -w + 1, y, 17, y % 6 < 2 ? m2 : m).box(w - 1, y, -18, w, y, 17, y % 6 < 2 ? m2 : m).box(-w, y, -18, w, y, -18, m2); if (y > 15) p.box(-w, y, 16, w, y, 16, m2); }
    p.box(-1, 0, 15, 0, 24, 16, M.wood3).box(-20, 0, -17, 19, 0, 15, M.wood2);
    return g;
  },
  campfire: () => propFromBoxes([[-5, 0, -1, 10, 2, 2, M.wood3], [-1, 0, -5, 2, 2, 10, M.wood3], [-2, 2, -2, 4, 3, 4, M.lampRed], [-1, 5, -1, 2, 3, 2, M.ember], [-7, 0, -3, 2, 2, 2, M.stone2], [5, 0, 1, 2, 2, 2, M.stone2], [-3, 0, 5, 2, 2, 2, M.stone], [2, 0, -7, 2, 2, 2, M.stone]]),
  rack: () => {
    const boxes = [[-7, 0, -6, 14, 34, 12, M.char2]];
    for (let y = 2; y < 32; y += 4) boxes.push([-6, y, 6, 12, 3, 1, M.char], [-5, y + 1, 7, 1, 1, 1, M.ledG], [-3, y + 1, 7, 1, 1, 1, y % 8 ? M.lattice : M.ledG], [1, y + 1, 7, 4, 1, 1, M.metal2]);
    return propFromBoxes(boxes);
  },
  crate: (m, m2) => propFromBoxes([[-8, 0, -8, 16, 14, 16, m], [-9, 0, -9, 18, 2, 18, m2], [-9, 13, -9, 18, 2, 18, m2]]),
  buoy: () => propFromBoxes([[-5, -3, -5, 10, 7, 10, M.red], [-5, 0, -5, 10, 2, 10, M.white], [-1, 4, -1, 2, 10, 2, M.metal], [-2, 12, -2, 4, 3, 4, M.lampRed]]),
  // 大頭照裡的樣子：學士服、淡紫色的領巾、眼鏡
  me: () => propFromBoxes([
    [-6, 0, -3, 5, 3, 8, M.black], [1, 0, -3, 5, 3, 8, M.black],
    [-7, 3, -4, 14, 14, 8, M.gown], [-8, 3, -3, 16, 9, 6, M.gown2], [-7, 17, -4, 14, 14, 8, M.gown],
    [-12, 14, -3, 5, 16, 6, M.gown], [7, 14, -3, 5, 16, 6, M.gown], [-13, 13, -4, 6, 4, 8, M.gown2], [7, 13, -4, 6, 4, 8, M.gown2], [-10, 11, -1, 3, 3, 3, M.skin], [7, 11, -1, 3, 3, 3, M.skin],
    [-6, 28, 4, 3, 3, 1, M.hood], [3, 28, 4, 3, 3, 1, M.hood], [-5, 25, 4, 3, 3, 1, M.hood], [2, 25, 4, 3, 3, 1, M.hood], [-3, 22, 4, 6, 3, 1, M.hood], [-1, 20, 4, 2, 2, 1, M.hood], [-6, 30, -5, 12, 2, 9, M.hood], [-2, 28, 4, 4, 3, 1, M.white],
    [-2, 31, -2, 4, 2, 4, M.skin], [-4, 33, -3, 8, 9, 7, M.skin], [-5, 36, -1, 1, 3, 2, M.skin], [4, 36, -1, 1, 3, 2, M.skin],
    [-5, 40, -4, 10, 5, 8, M.hair], [-4, 36, -4, 8, 6, 2, M.hair], [-4, 45, -3, 8, 1, 6, M.hair], [-4, 40, 4, 6, 2, 1, M.hair],
    [-4, 37, 4, 3, 2, 1, M.char], [1, 37, 4, 3, 2, 1, M.char], [-1, 38, 4, 2, 1, 1, M.char],
  ]),
};

/* ── 常用的組件 ───────────────────────────────────────────────────────────────────── */
const WARM = [1, 0.56, 0.2];

function world() {
  const g = new Grid(GRID.nx, GRID.ny, GRID.nz, GRID.ox, GRID.oy, GRID.oz);
  const height = buildTerrain(g);
  const coast = coastline(height, g);
  // 每棟建築、每棵樹一個編號：鏡頭被擋住的時候，著色器可以讓整個東西一塊一塊散掉
  g.owner = new Uint8Array(g.data.length);
  const objects = [];
  const own = (site, draw) => {
    objects.push({ site });
    g.tag = objects.length;
    draw();
    g.tag = 0;
  };
  const emitters = [];
  const props = [];
  const pen = new Pen(g);
  const ground = (x, z) => height[(Math.round(z) + g.oz) * g.nx + Math.round(x) + g.ox];

  const light = (p, x, y, z, power = 2.2, radius = 18, rgb = WARM, order) => {
    const [wx, wy, wz] = p.world(x, y, z);
    emitters.push({ x: wx + 0.5, y: wy + 0.5, z: wz + 0.5, rgb, power, radius, order });
  };
  /** 把小東西擺到 p 的 (x, y, z)；yaw 是弧度 */
  const put = (p, grid, x, y, z, yaw = 0, scale = 0.25, snow = true) => {
    const [ox, oy, oz] = p.o;
    props.push({ grid, snow, tag: g.tag, place: { scale, x: ox + x, y: oy + y, z: oz + z, yaw } });
  };

  const stoneLantern = (p, m = M.lamp, order) => {
    p.box(-1, 0, -1, 1, 0, 1, M.stone2).box(0, 1, 0, 0, 3, 0, M.stone).box(-1, 4, -1, 1, 4, 1, M.stone);
    p.box(-1, 5, -1, 1, 6, 1, M.stone2).box(0, 5, -1, 0, 6, 1, m).box(-1, 5, 0, 1, 6, 0, m);
    p.box(-2, 7, -1, 2, 7, 1, M.stone2).box(-1, 7, -2, 1, 7, 2, M.stone2).box(-1, 8, -1, 1, 8, 1, M.stone).set(0, 9, 0, M.stone3);
    light(p, 0, 5.5, 0, order === undefined ? 2.4 : 3.2, order === undefined ? 17 : 19, WARM, order);
  };
  const paperLantern = (p, side = 1) => {
    p.box(0, 0, 0, 0, 9, 0, M.wood3).box(0, 9, 0, 2 * side, 9, 0, M.wood3).set(2 * side, 8, 0, M.black);
    p.box(2 * side - 1, 5, -1, 2 * side + 1, 7, 1, M.lampRed).set(2 * side, 4, 0, M.gold);
    light(p, 2 * side, 6, 0, 2.2, 17, [1, 0.42, 0.16]);
  };

  /** 斜坡上樹幹底下補到地面 */
  const root = (p) => {
    for (const y of [-1, -2]) for (const x of [0, 1]) for (const z of [0, 1]) if (!p.get(x, y, z)) p.set(x, y, z, M.bark2);
  };
  const tree = (x, z, { species = 0, size = 1, seed = 1 } = {}) => {
    const r = random(seed * 977 + 13);
    const p = pen.at(Math.round(x), ground(x, z), Math.round(z));
    const h = Math.round((6 + r() * 3) * size);
    const R = (4.6 + r() * 1.2) * size;
    root(p);
    p.box(0, 0, 0, 1, h, 1, (a, b, c) => (hash(a, b, c + seed) < 0.4 ? M.bark2 : M.bark));
    p.box(-1, 0, 0, 2, 0, 1, M.bark2).box(0, 0, -1, 1, 0, 2, M.bark2);
    const tones = LEAVES[species];
    const paint = (a, b, c) => tones[clamp(Math.floor((b - h) / (R * 0.55) + hash(a, b, c + seed) * 1.6), 0, 3)];
    const blobs = [[0, h + R * 0.75, 0, R], [R * 0.75, h + R * 0.25, R * 0.3, R * 0.68], [-R * 0.7, h + R * 0.4, -R * 0.25, R * 0.72], [R * 0.05, h + R * 0.15, -R * 0.75, R * 0.62], [-R * 0.15, h + R * 0.2, R * 0.75, R * 0.64]];
    for (const [bx, by, bz, br] of blobs) {
      const reach = Math.hypot(bx, bz);
      if (reach > 1) p.line([[0, h - 2, 0], [Math.round(bx * 0.8), Math.round(by), Math.round(bz * 0.8)]], M.twig);
      p.ball(bx + 1, by, bz + 1, br, br * 0.82, br, paint, 0.34, seed);
    }
  };
  const pine = (x, z, size = 1, seed = 1) => {
    const p = pen.at(Math.round(x), ground(x, z), Math.round(z));
    const H = Math.round((17 + (seed % 4) * 2) * size);
    root(p);
    p.box(0, 0, 0, 1, 5, 1, M.bark2);
    for (let y = 4; y <= H; y++) {
      const t = (y - 4) / (H - 4);
      const r = (1 - t) * 5.6 * size * (0.72 + 0.4 * (1 - ((y - 4) % 4) / 4)) + 0.6;
      p.cylinder(1, 1, r, y, y, (a, b, c) => (hash(a, b, c + seed) < 0.45 ? M.pine2 : M.pine));
    }
  };
  const bush = (x, z, r = 2, seed = 1) => pen.at(Math.round(x), ground(x, z), Math.round(z)).ball(0.5, r * 0.45, 0.5, r, r * 0.8, r, (a, b, c) => (hash(a, b, c + seed) < 0.4 ? M.bush2 : M.bush), 0.3, seed);
  const boulder = (x, z, r = 2, seed = 1) => pen.at(Math.round(x), ground(x, z), Math.round(z)).ball(0.5, r * 0.3, 0.5, r, r * 0.75, r * 0.85, stony, 0.35, seed);

  /* ── 每個地方 ───────────────────────────────────────────────────────────────────── */
  const site = Object.fromEntries(SITES.map((s) => [s.id, s]));
  const at = (id) => pen.at(site[id].x, site[id].flat[2], site[id].z);

  const build = {
    // 山脊上的大字：J03Y
    letters(p) {
      const glyphs = [
        [['..####', '..####', '...##.', '...##.', '...##.', '##.##.', '##.##.', '#####.', '.###..'], M.signA],
        [['.####.', '######', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '.####.'], M.signB],
        [['#####.', '######', '....##', '..####', '..###.', '....##', '....##', '######', '#####.'], M.signC],
        [['##..##', '##..##', '##..##', '######', '.####.', '..##..', '..##..', '..##..', '..##..'], M.signD],
      ];
      glyphs.forEach(([rows, m], i) => p.at(-41 + i * 21, 0, -2).bitmap(rows, { '#': m }, 3, 4));
      for (const x of [-32, -11, 10, 31]) {
        p.box(x - 1, 0, 5, x + 1, 0, 6, M.black).box(x - 1, 1, 5, x + 1, 1, 5, M.lamp);
        light(p, x, 7, 5, 3, 30);
      }
    },

    // uv 和 pip：同一批包裹，左邊蝸牛慢慢背，右邊火箭載走（蝸牛、火箭、輸送帶上的包裹在 actors.js）
    depot(p) {
      // 倉庫
      p.box(-17, 0, -12, 1, 0, -3, M.stone2).walls(-16, 1, -11, 0, 9, -4, (x, y) => (y % 3 === 0 ? M.wood2 : M.wood)).box(-15, 0, -10, -1, 0, -5, M.plank);
      p.box(-11, 1, -4, -4, 7, -4, 0).box(-12, 8, -4, -3, 8, -4, M.wood3);
      for (let k = 0; k <= 4; k++) p.box(-18 + k, 10 + k, -13 + k, 2 - k, 10 + k, -2 - k, (x) => (x & 1 ? M.teal : M.teal2));
      p.box(-14, 1, -10, -13, 5, -6, M.box).box(-12, 1, -10, -8, 4, -8, M.box2).box(-3, 1, -10, -2, 6, -7, M.box);
      for (let z = -3; z <= 0; z++) p.box(-13, 9 - Math.floor((z + 3) / 2), z, -2, 9 - Math.floor((z + 3) / 2), z, (x) => ((x + 60) % 4 < 2 ? M.teal : M.white));
      light(p, -8, 6, -2, 2.6, 18);
      // 輸送帶：從倉庫門口到火箭
      p.box(-7, 0, -4, -5, 0, 2, M.char).box(-7, 0, 2, 5, 0, 4, M.char).box(-7, 1, -4, -5, 1, 2, M.metal2).box(-7, 1, 2, 5, 1, 4, M.metal2);
      for (let x = -6; x <= 4; x += 3) p.box(x, 0, 5, x, 0, 5, M.gold);
      // 發射台
      p.cylinder(12.5, 2.5, 8, -1, -1, M.stone2).cylinder(12.5, 2.5, 7, 0, 0, (x, y, z) => (Math.hypot(x - 12, z - 2) > 5.4 ? ((Math.floor(Math.atan2(z - 2, x - 12) * 3.82) & 1) ? M.gold : M.char) : M.stone));
      p.box(19, 0, -4, 20, 18, -3, (x, y) => (y % 4 === 3 ? M.white : M.red)).box(16, 13, -3, 19, 13, -3, M.red).set(19, 19, -4, M.lampRed).set(20, 19, -3, M.lampRed);
      light(p, 18, 17, -2, 2, 16, [1, 0.3, 0.15]);
      light(p, 12, 4, 10, 2, 16);
      // 兩塊招牌
      for (const [x, z, t, m] of [[-19, 6, 'PIP', M.signB], [5, 11, 'UV', M.signF]]) {
        const w = t.length * 4 + 1;
        p.box(x + 1, 0, z, x + 1, 3, z, M.wood3).box(x + w - 2, 0, z, x + w - 2, 3, z, M.wood3).box(x, 4, z, x + w - 1, 10, z, M.slate2);
        p.at(x + 1, 5, z + 1).bitmap(word(t), { '#': m });
        light(p, x + w / 2, 7, z + 4, 1.4, 11);
      }
      // 蝸牛走的小路
      p.box(-20, -1, 11, 2, -1, 14, paving);
      for (const [x, z, s, y] of [[-15, 1, 0.3, 0], [-11.5, 2, 0.24, 0], [-14.6, 1.2, 0.24, 3.6], [18, 9, 0.28, 0], [20.6, 7.4, 0.24, 0]]) put(p, PROPS.parcel(hash(x * 9, z) < 0.5 ? M.teal : M.red), x, y, z, x * 1.7, s);
    },

    // Git：一棵用分支長出來的樹。每顆亮的球是一個 commit，分出去、再合回來（跑的光點在 actors.js）
    graph(p) {
      p.cylinder(0.5, 0.5, 13, -1, -1, stony).cylinder(0.5, 0.5, 8, 0, 0, M.stone2).cylinder(0.5, 0.5, 6.6, 0, 0, M.grass);
      const tones = LEAVES[2];
      const crown = (x, y, z, r, s) => p.ball(x, y, z, r, r * 0.8, r, (a, b, c) => tones[clamp(Math.floor((b - y) / (r * 0.6) + 1.4 + hash(a, b, c + s) * 1.5), 0, 3)], 0.34, s);
      crown(1, 36, -4, 7, 1);
      crown(-5, 34, -5, 5, 2);
      crown(7, 35, -5, 5.4, 3);
      crown(15, 31, -3, 4.6, 4);
      crown(-13, 27, -4, 4, 5);
      GRAPH.forEach(({ points, color }, i) => {
        const m = [M.signD, M.signC, M.signA, M.signF][i];
        p.line(points.map(([x, y]) => [x, y, 0]), m, 2);
        if (i === 0) p.box(-1, 0, -1, 2, 3, 2, M.bark).box(-2, 0, 0, 3, 1, 1, M.bark2).box(0, 0, -2, 1, 1, 3, M.bark2);
        light(p, points[1][0], points[1][1] + 2, 5, 1.6, 15, color);
      });
      for (const [x, y, i] of COMMITS) {
        p.ball(x + 1, y + 1, 1, 2.6, 2.6, 2.6, [M.ember, M.lattice, M.lampRed, M.signF][i]);
        light(p, x, y, 5, 1.5, 12, GRAPH[i].color);
      }
      // HEAD 的牌子掛在最新的 commit 旁邊
      p.box(4, 29, 2, 20, 35, 2, M.slate2).box(2, 32, 2, 4, 32, 2, M.gold).at(5, 30, 3).bitmap(word('HEAD'), { '#': M.signB });
      for (const [x, z] of [[-9, 7], [10, 7]]) stoneLantern(p.at(x, 0, z));
      put(p, PROPS.bench(), 0, 0, 10.5, Math.PI, 0.3);
    },

    // 燈塔：晚上會轉的光在 actors.js
    lighthouse(p) {
      p.cylinder(0.5, 0.5, 8.5, -2, 0, basalt).cylinder(0.5, 0.5, 7.4, 1, 1, M.stone3);
      p.cylinder(0.5, 0.5, (y) => 5.6 - y * 0.055, 2, 30, (x, y) => (y % 14 > 10 ? M.red : M.white));
      for (const y of [8, 17, 25]) p.box(0, y, 5, 1, y + 2, 5, M.window).box(0, y, 4, 1, y + 2, 4, M.window);
      p.box(-1, 2, 5, 2, 6, 6, M.wood3);
      p.cylinder(0.5, 0.5, 6.4, 31, 31, M.black).cylinder(0.5, 0.5, 6.4, 33, 33, M.black, 1);
      for (let a = 0; a < 12; a++) p.box(Math.round(Math.cos((a * Math.PI) / 6) * 5.6), 32, Math.round(Math.sin((a * Math.PI) / 6) * 5.6), Math.round(Math.cos((a * Math.PI) / 6) * 5.6), 32, Math.round(Math.sin((a * Math.PI) / 6) * 5.6), M.black);
      p.cylinder(0.5, 0.5, 3.4, 32, 37, M.glass, 1).cylinder(0.5, 0.5, 1.8, 32, 36, M.beacon);
      p.cylinder(0.5, 0.5, (y) => 4.6 - (y - 38) * 1.1, 38, 41, M.red2).box(0, 42, 0, 0, 44, 0, M.black);
      light(p, 0, 35, 0, 7, 32, [1, 0.8, 0.45]);
      p.walls(8, 0, -3, 15, 5, 4, M.white).box(8, 6, -4, 16, 6, 5, M.red2).box(9, 7, -3, 15, 7, 4, M.red).box(11, 0, 4, 12, 3, 4, M.blue2).box(14, 2, 4, 14, 3, 4, M.window);
    },

    // 逆向工程：一大台反組譯的螢幕，桌上是拆開的東西，地板是電路板
    lab(p) {
      p.box(-15, -1, -9, 15, -1, 12, (x, y, z) => {
        const t = (x + 60) % 7 === 0 || (z + 60) % 6 === 0;
        return t && hash(Math.floor(x / 7), Math.floor(z / 6), 4) < 0.62 ? M.trace : (x + z) & 1 ? M.pcb : M.pcb2;
      });
      p.box(-5, 0, -9, 5, 0, -5, M.char).box(-1, 1, -8, 1, 4, -7, M.char);
      p.box(-15, 4, -8, 15, 22, -6, M.char).box(-14, 5, -6, 14, 21, -6, M.black);
      light(p, 0, 12, -1, 2.6, 22, [0.35, 0.85, 0.7]);
      put(p, PROPS.desk(), 0, 0, 1.5, 0, 0.27, false);
      put(p, PROPS.magnifier(), 11.5, 0, 5, -0.35, 0.21, false);
      put(p, PROPS.chip(), -10.5, 0, 6.5, 0.4, 0.3, false);
      put(p, PROPS.chip(), -6.2, 0, 9.4, -0.3, 0.2, false);
      put(p, PROPS.crate(M.purple, M.purple2), -12, 0, 0, 0.25, 0.27);
      put(p, PROPS.crate(M.blue, M.blue2), -12.3, 4, 0.2, -0.2, 0.2);
      paperLantern(p.at(-16, 0, 10), 1);
    },

    // 資安營地：玄武岩柱山頂插著一面旗，要自己爬上去拿（旗子在 actors.js）
    camp(p) {
      for (let i = -7; i <= 7; i++) for (let j = -5; j <= 4; j++) {
        const x = i * 2 + (j & 1);
        const z = j * 2 - 1;
        const d = Math.hypot((x - 1) / 12.5, (z + 1) / 9);
        if (d > 1) continue;
        const h = Math.round((1 - d ** 1.6) * 14 + hash(i, j, 3) * 3);
        p.box(x, -1, z, x + 1, h, z + 1, (a, b, c) => (b === h ? M.basalt3 : basalt(i * 5, b >> 2, j * 5)));
      }
      p.box(1, 14, -2, 1, 24, -2, M.white).set(1, 25, -2, M.gold);
      light(p, 1, 21, 2, 2.6, 18, [1, 0.6, 0.35]);
      [[-7, 6], [-3, 9], [4, 12]].forEach(([x, y], i) => { p.box(x, y, 6 - i * 2, x, y + 5, 6 - i * 2, M.wood3).box(x + 1, y + 3, 6 - i * 2, x + 3, y + 5, 6 - i * 2, [M.signB, M.signC, M.signF][i]); });
      put(p, PROPS.tent(M.orange, M.orange2), -12.5, 0, 8.5, 0.35, 0.26);
      put(p, PROPS.tent(M.teal, M.teal2), 13.5, 0, 8.5, -0.35, 0.26);
      put(p, PROPS.campfire(), 0.5, 0, 10, 0, 0.27, false);
      light(p, 0, 2, 11, 3.4, 20, [1, 0.45, 0.14]);
    },

    // Hyperledger Fabric：貨櫃碼頭，起重機把新的區塊接到鏈上（吊著的那塊和船在 actors.js）
    port(p) {
      p.box(-20, -1, -16, 30, -1, 15, (x, y, z) => (x > 27 ? M.wood3 : (x + 40) % 10 === 0 || (z + 40) % 10 === 0 ? M.stone2 : stony(x >> 1, 0, z >> 1)));
      for (let x = 22; x <= 30; x += 4) for (const z of [-15, -5, 5, 14]) p.box(x, -7, z, x + 1, -2, z + 1, M.wood3);
      for (const z of [-13, -3, 7]) p.box(29, 0, z, 30, 1, z + 1, M.black);
      const container = (x, y, z, m, m2) => { p.box(x, y, z, x + 11, y + 4, z + 4, (a) => ((a - x) % 2 ? m : m2)).box(x, y, z, x + 11, y, z + 4, m2).box(x + 5, y + 2, z + 4, x + 6, y + 2, z + 4, M.white); };
      const [r, b, t, o, u] = [[M.red, M.red2], [M.blue, M.blue2], [M.teal, M.teal2], [M.orange, M.orange2], [M.purple, M.purple2]];
      [[-18, 0, -14, b], [-5, 0, -14, o], [8, 0, -14, t], [-18, 5, -14, t], [-5, 5, -14, r], [-12, 10, -14, u], [8, 5, -14, b], [-18, 0, -8, r], [-5, 0, -8, u], [-18, 5, -8, o]].forEach(([x, y, z, c]) => container(x, y, z, ...c));
      // 鏈：三塊已經上鏈的，第四塊的位置留給起重機
      for (let i = 0; i < 3; i++) {
        const c = p.at(-17 + i * 9, 0, 5);
        c.box(0, 0, 0, 5, 5, 5, M.char).box(0, 1, 1, 5, 4, 4, M.lattice).box(1, 1, 0, 4, 4, 5, M.lattice).box(1, 0, 1, 4, 5, 4, M.lattice).box(1, 1, 1, 4, 4, 4, M.char);
        c.box(6, 2, 2, 8, 3, 3, M.gold2).box(6, 3, 2, 6, 3, 3, M.gold).box(8, 3, 2, 8, 3, 3, M.gold);
        light(c, 3, 3, 9, 1.8, 13, [0.15, 0.8, 0.8]);
      }
      p.box(10, 0, 5, 15, 0, 10, (x, y, z) => ((x + z) & 1 ? M.gold : M.char));
      // 起重機
      for (const x of [7, 18]) for (const z of [2, 13]) p.box(x, 0, z, x + 1, 21, z + 1, (a, y) => (y % 5 === 4 ? M.white : M.red));
      for (const z of [2, 13]) p.box(7, 22, z, 30, 23, z + 1, M.red);
      for (const x of [7, 18, 29]) p.box(x, 22, 2, x + 1, 23, 14, M.red2);
      for (const z of [2, 13]) p.line([[7, 24, z], [13, 29, z], [29, 24, z]], M.red2);
      p.box(8, 17, 14, 11, 20, 16, M.white).box(8, 18, 16, 11, 19, 16, M.window);
      p.set(18, 24, 2, M.lampRed).set(18, 24, 14, M.lampRed);
      light(p, 13, 18, 8, 3, 22);
      light(p, -8, 8, 0, 2.2, 20);
    },

    // 工作經歷：高架站，電車來回開；下面是機房（電車在 actors.js）
    station(p) {
      for (const x of [-22, -8, 6, 20]) p.box(x, 0, -1, x + 2, 7, 1, M.stone2).box(x - 1, 7, -3, x + 3, 7, 3, M.stone);
      p.box(-24, 8, -4, 38, 8, 4, M.stone3).box(-24, 9, -4, 38, 9, -4, M.stone2).box(-24, 9, 4, 38, 9, 4, M.stone2);
      for (const z of [-2, 1]) p.box(-24, 9, z, 38, 9, z, M.metal2);
      for (const x of [30, 36]) p.box(x, -7, -1, x + 1, 7, 1, M.stone2);
      for (const x of [-24, 38]) p.box(x, 9, -3, x, 11, 2, (a, y) => (y & 1 ? M.red : M.white));
      // 月台和屋頂
      p.box(-14, 8, -9, 10, 9, -5, M.stone).box(-14, 9, -5, 10, 9, -5, M.gold);
      for (const x of [-12, -2, 8]) p.box(x, 10, -8, x, 19, -8, M.metal);
      p.box(-16, 20, -10, 12, 20, 0, M.blue2).box(-16, 21, -9, 12, 21, -2, M.blue);
      p.box(-9, 13, -8, 5, 18, -8, M.slate2);
      light(p, -8, 17, -5, 2.4, 18, [1, 0.85, 0.62]);
      light(p, 4, 17, -5, 2.4, 18, [1, 0.85, 0.62]);
      for (let k = 0; k < 9; k++) p.box(-24 + k, 0, -8, -24 + k, k, -6, M.stone2);
      p.box(-15, 8, -9, -14, 8, -5, M.stone2);
      // 機房
      p.box(-6, -1, 2, 5, -1, 8, M.char);
      for (const x of [-4, 0, 4]) put(p, PROPS.rack(), x + 0.3, 0, 4.6, 0, 0.2, false);
      light(p, 0, 4, 8, 1.6, 12, [0.3, 0.9, 0.75]);
    },

    // 咾咕石厝：珊瑚石的牆、紅瓦、藍色的門窗
    home(p) {
      p.box(-15, -1, -1, 15, -1, 11, (x, y, z) => ((x + z) & 1 ? M.path2 : pick(M.path, M.path3)(x, y, z)));
      p.box(-13, 0, -10, 13, 1, -1, basalt).box(-13, 2, -10, 13, 9, -1, coral);
      p.box(-2, 1, -1, 2, 7, -1, M.white).box(-1, 1, -1, 1, 6, -1, M.blue2).box(0, 1, -1, 0, 6, -1, M.blue).set(1, 4, 0, M.gold);
      for (const x of [-9, 9]) p.box(x - 2, 4, -1, x + 2, 7, -1, M.white).box(x - 1, 4, -1, x + 1, 7, -1, M.window).box(x, 4, -1, x, 7, -1, M.blue2).box(x - 3, 4, 0, x - 3, 7, 0, M.blue).box(x + 3, 4, 0, x + 3, 7, 0, M.blue);
      for (let k = 0; k <= 5; k++) {
        const tiles = (x) => (x & 1 ? M.tile : M.tile2);
        p.box(-14, 10 + k, -12 + k, 14, 10 + k, -12 + k, tiles).box(-14, 10 + k, 1 - k, 14, 10 + k, 1 - k, tiles).box(-14, 10 + k, -11 + k, 14, 10 + k, -k, tiles);
        for (const x of [-13, 13]) p.box(x, 10 + k, -10 + k, x, 10 + k, -1 - k, coral);
      }
      p.box(-14, 16, -6, 14, 16, -5, M.white);
      for (const x of [-14, 14]) p.box(x, 10, -12, x, 10, 1, M.white).line([[x, 11, 1], [x, 16, -4]], M.white).line([[x, 11, -12], [x, 16, -7]], M.white);
      for (const x of [-4, 4]) { p.box(x, 7, 0, x, 8, 0, M.lamp); light(p, x, 6, 2, 2.6, 17); }
      light(p, -9, 5, 3, 1.8, 14);
      light(p, 9, 5, 3, 1.8, 14);
      // 院子的矮牆
      for (const s of [-1, 1]) p.box(s * 16, 0, 0, s * 16, 1, 11, coral).box(s * 16, 0, 11, s * 6, 1, 11, coral);
      put(p, PROPS.pot(), -13.4, 0, 2, 0, 0.3);
      put(p, PROPS.pot(), 13.6, 0, 2, 1, 0.3);
      put(p, PROPS.bench(), 10.5, 0, 6.5, -0.4, 0.27);
      for (let i = 0; i < 9; i++) put(p, PROPS.flower(), -13 + (i % 5) * 1.9, 0, 8 + (i % 3), i, 0.28);
    },

    // 伸到海上的碼頭
    pier(p) {
      p.box(-15, -1, -6, 12, -1, 6, (x, y, z) => (z % 3 === 0 ? M.plank2 : M.plank));
      for (let x = -15; x <= 9; x += 6) for (const z of [-6, 6]) p.box(x, -7, z, x, 3, z, M.wood3);
      for (const z of [-6, 6]) p.box(-15, 3, z, 9, 3, z, M.wood2);
      for (const z of [-6, 6]) {
        p.box(-15, 0, z, -15, 5, z, M.wood3).box(-16, 6, z - 1, -14, 8, z + 1, M.lamp).box(-16, 9, z - 1, -14, 9, z + 1, M.wood3);
        light(p, -15, 7, z, 2.8, 20);
      }
      put(p, PROPS.me(), -11.5, 0, 0.6, -Math.PI / 2, 0.22);
    },
  };
  for (const id of Object.keys(build)) own(id, () => build[id](at(id)));

  /* ── 步道、拱橋、獎項石燈籠 ─────────────────────────────────────────────────────── */
  const marks = [];
  const route = smoothRoute(marks);
  for (const [x, z] of route) {
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      const cx = Math.round(x) + dx;
      const cz = Math.round(z) + dz;
      if (Math.hypot(cx - x, cz - z) > 1.7 + noise(cx * 0.4, cz * 0.4, 17) * 1.1) continue;
      const h = ground(cx, cz);
      if (g.get(cx, h - 1, cz) === M.grass) g.set(cx, h - 1, cz, hash(cx, cz, 3) < 0.09 ? M.grass : paving(cx, h, cz));
    }
  }
  own('bridge', () => { for (let x = 28; x <= 45; x++) {
    const t = (x - 28) / 17;
    const y = Math.round(Math.sin(t * Math.PI) * 3.2);
    const z0 = Math.round(promenade(x)) - 2;
    pen.box(x, y - 1, z0, x, y - 1, z0 + 4, x % 2 ? M.plank : M.plank2);
    for (const z of [z0 - 1, z0 + 5]) {
      pen.box(x, y - 1, z, x, y, z, M.teal2).set(x, y + 3, z, M.teal);
      if (x % 4 === 0) pen.box(x, y, z, x, y + 4, z, M.teal).set(x, y + 5, z, M.gold);
    }
  } });
  AWARD_SPOTS.forEach(([x, z], i) => own('awards', () => stoneLantern(pen.at(x, ground(x, z), z), AWARDS[i], i)));

  /* ── 雙心石滬 ───────────────────────────────────────────────────────────────────── */
  for (const [x, z] of weirStones()) {
    const h = 2 + (hash(x, z, 8) < 0.4 ? 1 : 0);
    props.push({ grid: PEBBLES[Math.floor(hash(x, z) * 3)], snow: true, tag: 0, place: { scale: 0.5, x: x + 0.5, y: -2 + h * 0.12, z: z + 0.5, yaw: hash(z, x) * 1.2 } });
  }
  put(pen, PROPS.buoy(), 116, -1, 52, 0.4, 0.3);
  put(pen, PROPS.buoy(), -118, -1, -26, 0.1, 0.3);

  /* ── 樹、草叢、花 ───────────────────────────────────────────────────────────────── */
  TREES.forEach(([x, z, species, size], i) => own('tree', () => tree(x, z, { species, size, seed: i + 1 })));
  PINES.forEach(([x, z, size], i) => own('tree', () => pine(x, z, size, i + 1)));
  const r = random(20250811);
  const free = (x, z, room = 1) => {
    if (rim(x, z) > 0.92 || shore(x, z) < 1.5) return false;
    const h = ground(x, z);
    for (let dx = -room; dx <= room; dx++) for (let dz = -room; dz <= room; dz++) {
      if (ground(x + dx, z + dz) !== h || g.get(x + dx, h - 1, z + dz) !== M.grass || g.get(x + dx, h, z + dz)) return false;
    }
    return true;
  };
  for (let i = 0; i < 1000; i++) {
    const x = Math.round((r() - 0.5) * 196);
    const z = Math.round((r() - 0.5) * 146);
    const kind = r();
    if (kind < 0.05 && free(x, z, 2)) bush(x, z, 1.8 + r() * 1.2, i);
    else if (kind < 0.09 && free(x, z, 2)) boulder(x, z, 1.4 + r() * 1.6, i);
    else if (kind < 0.85 && free(x, z)) props.push({ grid: kind < 0.5 ? TUFT : FLOWER, snow: false, place: { scale: kind < 0.5 ? 0.25 : 0.3, x: x + r(), y: ground(x, z), z: z + r(), yaw: r() * 6 } });
  }

  // 每個東西的範圍：[x0, x1, y0, y1, z0, z1]
  objects.forEach((o) => (o.box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]));
  for (let i = 0; i < g.data.length; i++) {
    const o = objects[g.owner[i] - 1];
    if (!o) continue;
    const c = i % g.layer;
    [(c % g.nx) - g.ox, Math.floor(i / g.layer) - g.oy, Math.floor(c / g.nx) - g.oz].forEach((v, k) => {
      o.box[k * 2] = Math.min(o.box[k * 2], v);
      o.box[k * 2 + 1] = Math.max(o.box[k * 2 + 1], v + 1);
    });
  }
  return { grid: g, emitters, props, route, marks, objects, coast };
}
const TUFT = PROPS.tuft();
const FLOWER = PROPS.flower();
const PEBBLES = [M.basalt, M.basalt2, M.basalt3].map((m, i) => propFromBoxes([[-1, 0, -1, 3, 2 + (i & 1), 2, m], [-1, 0, 0, 2, 3, 1, M.basalt3]]));

/* ── 位置表 ───────────────────────────────────────────────────────────────────────── */
/** Git 樹的四條線，[x, y]（自己的座標）；actors.js 的光點也照這個跑。第一條是 main */
export const GRAPH = [
  { points: [[0, 0], [0, 16], [0, 34]], color: [1, 0.85, 0.55] },
  { points: [[0, 6], [-6, 11], [-13, 14], [-13, 20], [-6, 25], [0, 28]], color: [0.2, 0.85, 0.75] },
  { points: [[0, 10], [7, 15], [14, 18], [14, 28]], color: [1, 0.4, 0.25] },
  { points: [[-13, 16], [-18, 19], [-18, 25]], color: [0.6, 0.45, 1] },
];
const COMMITS = [[0, 5, 0], [0, 12, 0], [0, 20, 0], [0, 27, 0], [0, 33, 0], [-9, 12, 1], [-13, 18, 1], [-6, 24, 1], [8, 15, 2], [14, 21, 2], [14, 27, 2], [-18, 24, 3]];

/** 前面那條燈籠步道：z 跟著島的邊緣彎 */
export const promenade = (x) => 57 - ((x - 4) / 62) ** 2 * 11;
/** 幾個獎就幾盞燈：要跟 index.html 的 <ol class="awards"> 一樣多 */
export const AWARD_COUNT = 10;
const AWARDS = Array.from({ length: AWARD_COUNT }, (_, i) => material('#ffd08a', AWARD, i));
const AWARD_SPOTS = AWARDS.map((_, i) => {
  let x = Math.round(60 - i * 10.4);
  if (x > 26 && x < 47) x += x > 36 ? 5 : -4; // 避開拱橋
  return [x, Math.round(promenade(x)) + 4];
});
/** 會變色的樹：[x, z, 樹種, 大小] */
const TREES = [
  [-40, 11, 0, 1.05], [-84, 16, 2, 0.9], [-6, -26, 0, 0.9], [44, 12, 0, 0.9], [26, 28, 2, 1], [90, 14, 2, 0.8],
  [-80, 34, 1, 0.9], [-34, 24, 1, 0.85], [48, -46, 1, 0.7], [14, 44, 1, 0.85], [-52, 56, 1, 0.85],
  [-84, -34, 2, 0.95], [-62, -40, 2, 1], [-32, 40, 2, 0.75], [-22, -34, 2, 0.8], [66, -36, 2, 0.9], [38, 40, 0, 0.8],
];
const PINES = [[-70, -48, 0.9], [-24, -44, 0.85], [58, -46, 0.8], [-88, -4, 0.9], [-70, 52, 0.8], [48, -22, 0.75], [84, 34, 0.8], [-34, -26, 0.8]];

/** 刺蝟走的路：照 WALK 的點繞成平滑的曲線，每半格取一點 */
export function smoothRoute(marks = []) {
  const out = [];
  const P = WALK.points;
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 2));
    marks.push(out.length);
    for (let s = 0; s < n; s++) {
      const t = s / n;
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
  }
  marks.push(out.length);
  out.push(P[P.length - 1].slice(0, 2));
  return out;
}

/** 蓋好整座島，回傳可以直接丟給顯示卡的資料 */
export function buildWorld() {
  const w = world();
  const g = w.grid;
  const out = newMesh(90000);
  meshGrid(g, out);
  for (const { grid, place, snow, tag } of w.props) meshGrid(grid, out, place, snow, tag);

  // 路上每一點的高度：找最接近前一點的地面，再稍微磨平
  let y = 0;
  const solid = (x, h, z) => {
    const m = g.get(x, h, z);
    return m !== 0 && m !== M.water;
  };
  const heights = w.route.map(([x, z]) => {
    const [ix, iz] = [Math.floor(x), Math.floor(z)];
    let best = null;
    for (let h = Math.round(y) + 3; h >= y - 4; h--) {
      if (!solid(ix, h, iz) && solid(ix, h - 1, iz)) {
        best = h;
        break;
      }
    }
    return (y = best ?? y);
  });
  const route = new Float32Array(w.route.length * 3);
  w.route.forEach(([x, z], i) => {
    let sum = 0;
    let n = 0;
    for (let k = Math.max(0, i - 2); k <= Math.min(heights.length - 1, i + 2); k++) {
      sum += heights[k];
      n++;
    }
    route.set([x, sum / n, z], i * 3);
  });

  const mesh = finishMesh(out);
  return { mesh, groups: groupQuads(mesh.solid), light: bakeLight(g, w.emitters), route, marks: w.marks, objects: w.objects, coast: w.coast };
}
