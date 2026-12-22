// 會動的東西：帶路的刺蝟、火箭、蝸牛、電車、貨船、海鷗……只做形狀，怎麼動在 actors.js。
import { Grid, Pen, KIND, material, hash } from './kit.js';
import { meshProp, propFromBoxes } from './mesh.js';
import { M } from './world.js';

/* ── 刺蝟：臉朝 +x ────────────────────────────────────────────────────────────────── */
const H = {
  spike: material('#6d4c3d'), spike2: material('#543a30'), spike3: material('#8a6450'), tip: material('#e3cfae'),
  face: material('#f5e3c8'), face2: material('#e6cda9'), foot: material('#e2a48f'), ear: material('#c98a78'), blush: material('#f0988f'), eye: material('#201d26'), shine: material('#ffffff'),
};
const spiky = (x, y, z) => (hash(x * 3, y * 5, z * 7) < 0.2 ? H.tip : [H.spike, H.spike2, H.spike3, H.spike][Math.floor(hash(x, y, z) * 4)]);

/** 圓滾滾的背，再往外長一根一根的刺 */
function quills(p, cx, cy, cz, rx, ry, rz, keep = () => true) {
  p.ball(cx, cy, cz, rx, ry, rz, spiky);
  for (let i = 0; i < 260; i++) {
    const a = hash(i, 1) * Math.PI * 2;
    const u = hash(i, 2) * 2 - 1;
    const s = Math.sqrt(1 - u * u);
    const [x, y, z] = [cx + Math.cos(a) * s * (rx + 0.7), cy + u * (ry + 0.7), cz + Math.sin(a) * s * (rz + 0.7)];
    if (!keep(x, y, z)) continue;
    p.set(Math.floor(x), Math.floor(y), Math.floor(z), hash(i, 3) < 0.55 ? H.tip : H.spike2);
  }
}

function hedgehog({ step = 0, lift = 0, shut = false, look = 0 }) {
  const g = new Grid(40, 26, 24, 18, 1, 12);
  const p = new Pen(g);
  const y = lift;
  quills(p, -2, 8 + y, 0, 9, 7.4, 7.6, (x, yy) => yy > 4 + y && x < 5);
  p.box(-7, 2 + y, -4, 4, 3 + y, 3, H.face2); // 肚子
  const f = y + look;
  p.ball(6, 7 + f, 0, 4.6, 4.8, 5.4, H.face); // 臉
  p.ball(3, 9.4 + f, 0, 4.6, 5.2, 6.4, (x, yy, z) => (x > 4 && yy < 12 + f ? H.face : spiky(x, yy, z)));
  p.box(10, 4 + f, -2, 11, 7 + f, 1, H.face).box(12, 5 + f, -1, 12, 6 + f, 0, H.face).box(13, 5 + f, -1, 13, 6 + f, 0, H.eye); // 鼻子
  for (const s of [-1, 1]) {
    const z = (v) => (s > 0 ? v - 1 : -v);
    p.box(5, 11 + f, z(5), 6, 13 + f, z(5), H.ear).set(6, 12 + f, z(5), H.blush);
    // 眼睛貼在臉的最外面一層：找到那一格再畫
    for (let yy = 7; yy <= 9; yy++) for (const zz of [3, 4]) {
      let x = 12;
      while (x > 4 && !p.get(x, yy + f, z(zz))) x--;
      if (!shut || yy === 7) p.set(x + 1, yy + f, z(zz), !shut && yy === 9 && zz === 3 ? H.shine : H.eye);
    }
    p.set(9, 5 + f, z(4), H.blush).set(9, 5 + f, z(5), H.blush);
    p.box(-6 - step * s, 0, z(5), -4 - step * s, 2 + y, z(3), H.foot).box(3 + step * s, 0, z(5), 5 + step * s, 2 + y, z(3), H.foot);
  }
  return g;
}
/** 縮成一顆球，只露出鼻子 */
function curled() {
  const g = new Grid(30, 26, 26, 14, 1, 13);
  const p = new Pen(g);
  quills(p, 0, 8, 0, 9, 8, 8.6, (x, y) => y > 0);
  p.ball(6.5, 5, 0, 3, 3, 3.4, H.face).box(9, 4, -1, 9, 5, 0, H.eye);
  return g;
}

/* ── 其他 ─────────────────────────────────────────────────────────────────────────── */
/** uv 的火箭 */
function rocket() {
  const g = new Grid(30, 66, 30, 15, 0, 15);
  const p = new Pen(g);
  p.cylinder(0, 0, 4.5, 0, 3, M.metal2).cylinder(0, 0, (y) => 8 - (y - 4) * 0.02, 4, 44, (x, y, z) => (y > 12 && y < 17 ? M.purple : (y > 40 ? M.purple2 : M.white)));
  p.cylinder(0, 0, (y) => 8 * Math.sqrt(Math.max(0, 1 - ((y - 44) / 19) ** 2)), 45, 62, M.purple);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 0; k < 6; k++) p.box(dx * (8 + k) - (dx ? 0 : 1), 2 + k * 0, dz * (8 + k) - (dz ? 0 : 1), dx * (8 + k), 16 - k * 2, dz * (8 + k), M.purple2);
  for (let x = -5; x < 5; x++) for (let y = 26; y < 36; y++) { const d = Math.hypot(x + 0.5, y + 0.5 - 31); if (d < 5) p.box(x, y, 5, x, y, 8, d > 3.6 ? M.gold : M.lattice); }
  return g;
}
const flame = (f) => propFromBoxes([[-3, -8 - f * 3, -3, 6, 8 + f * 3, 6, M.ember], [-4, -4, -4, 8, 4, 8, M.beacon], [-2, -13 - f * 3, -2, 4, 6, 4, M.lampRed]]);

/** 背著包裹的蝸牛 */
const snail = (f) => propFromBoxes([
  [-11 - f, 0, -3, 22 + f, 3, 6, M.gold], [-13 - f, 0, -2, 3, 2, 4, M.gold], [8, 3, -3, 5, 7, 6, M.gold], [9, 10, -3, 1, 4, 1, M.gold], [9, 10, 2, 1, 4, 1, M.gold], [9, 14, -3, 1, 1, 1, M.black], [9, 14, 2, 1, 1, 1, M.black],
  [13, 7, -2, 1, 1, 1, M.black], [13, 7, 1, 1, 1, 1, M.black], [13, 4, -1, 1, 1, 2, M.orange2],
  [-8, 3, -4, 13, 11, 8, M.brick3], [-6, 14, -4, 9, 2, 8, M.brick3], [-10, 5, -4, 2, 7, 8, M.brick3], [-6, 5, -5, 9, 7, 10, M.brick], [-4, 7, -6, 5, 3, 12, M.cream],
  [-7, 16, -5, 10, 8, 10, M.box], [-7, 24, -5, 10, 1, 10, M.box2], [-3, 16, 5, 2, 9, 1, M.gold2],
]);

/** 電車一節 */
function car(front) {
  const g = new Grid(66, 30, 24, 33, 0, 12);
  const p = new Pen(g);
  p.box(-32, 3, -10, 31, 25, 9, M.white).box(-32, 3, -10, 31, 6, 9, M.metal).box(-32, 8, -10, 31, 10, 9, M.blue).box(-31, 26, -8, 30, 27, 7, M.metal);
  for (let x = -28; x < 28; x += 11) p.box(x, 13, 9, x + 7, 21, 9, M.window).box(x, 13, -10, x + 7, 21, -10, M.window);
  for (const x of [-18, 15]) p.box(x, 4, 9, x + 4, 22, 9, M.metal).box(x + 2, 4, 9, x + 2, 22, 9, M.metal2);
  for (const x of [-24, 18]) p.box(x, 0, -8, x + 8, 2, 7, M.black);
  if (front) p.box(31, 12, -8, 31, 22, 7, M.window).box(31, 7, -8, 31, 9, -6, M.beacon).box(31, 7, 5, 31, 9, 7, M.beacon);
  return g;
}

/** 貨船 */
function ship() {
  const g = new Grid(130, 60, 40, 65, 4, 20);
  const p = new Pen(g);
  for (let y = -4; y < 10; y++) for (let x = -58; x < 60; x++) {
    const bow = x > 40 ? (x - 40) * (0.9 - (y + 4) * 0.02) : 0;
    const w = Math.round(17 - bow);
    if (w > 0) p.box(x, y, -w, x, y, w - 1, y < 0 ? M.red2 : y > 8 ? M.white : M.slate2);
  }
  const cs = [[M.teal, M.teal2], [M.orange, M.orange2], [M.blue, M.blue2], [M.red, M.red2]];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < (i === 3 ? 1 : 2 + (i % 2)); k++) {
    const [a, b] = cs[(i * 3 + j + k * 2) % 4];
    p.box(-28 + i * 18, 10 + k * 8, -15 + j * 16, -12 + i * 18, 17 + k * 8, -2 + j * 16, (x) => (x & 2 ? a : b));
  }
  p.box(-54, 10, -14, -36, 28, 13, M.white).box(-52, 29, -12, -38, 36, 11, M.white).box(-37, 31, -10, -37, 34, 9, M.window).box(-52, 31, 11, -39, 34, 11, M.window).box(-54, 16, 13, -37, 18, 13, M.window);
  p.box(-50, 37, -4, -44, 47, 3, M.red).box(-50, 44, -4, -44, 47, 3, M.black);
  return g;
}

/** 做好所有會動的東西 */
export function buildCast() {
  const small = (grid, s) => meshProp(grid, s);
  const bug = material('#d8402f');
  return {
    guide: {
      walk: [[0, 0], [2, 1], [0, 0], [-2, 1]].map(([step, lift]) => small(hedgehog({ step, lift }), 0.26)),
      sit: [small(hedgehog({ look: 1 }), 0.26), small(hedgehog({ look: 1, shut: true }), 0.26)],
      ball: small(curled(), 0.26),
    },
    rocket: small(rocket(), 0.27),
    flame: [0, 1].map((f) => small(flame(f), 0.3)),
    snail: [0, 1].map((f) => small(snail(f), 0.2)),
    parcel: small(propFromBoxes([[-7, 0, -7, 14, 11, 14, M.box], [-7, 11, -7, 14, 1, 14, M.box2], [-1, 12, -7, 3, 1, 14, M.teal], [-1, 5, 7, 3, 6, 1, M.teal]]), 0.16),
    train: [small(car(true), 0.2), small(car(false), 0.2)],
    ship: small(ship(), 0.3),
    block: small(propFromBoxes([[0, 0, 0, 12, 12, 12, M.char], [0, 2, 2, 12, 8, 8, M.lattice], [2, 0, 2, 8, 12, 8, M.lattice], [2, 2, 0, 8, 8, 12, M.lattice], [2, 2, 2, 8, 8, 8, M.char]]), 0.5),
    cable: small(propFromBoxes([[-1, 0, -1, 2, 40, 2, M.black]]), 0.1),
    trolley: small(propFromBoxes([[-7, 0, -7, 14, 4, 14, M.gold]]), 0.25),
    flag: Array.from({ length: 9 }, (_, i) => small(propFromBoxes([[0, 0, 0, 4, 20, 2, i === 0 ? M.white : M.red], ...(i > 1 && i < 7 ? [[0, 8, -1, 4, 4, 4, M.signB]] : [])]), 0.33)),
    gull: [0, 1].map((f) => small(propFromBoxes([[-5, 0, -1, 10, 2, 3, M.white], [5, 1, -1, 3, 3, 3, M.white], [8, 2, 0, 2, 1, 1, M.orange], [7, 3, -1, 1, 1, 1, M.black], [7, 3, 1, 1, 1, 1, M.black], [-8, 0, 0, 3, 1, 1, M.stone3], ...[-1, 1].flatMap((s) => [[-2, 1 + f, s > 0 ? 2 : -7, 5, 1, 6, M.white], [-2, 1 + f * 4, s > 0 ? 8 : -12, 4, 1, 5, M.stone2]])]), 0.22)),
    bug: small(propFromBoxes([[-5, 1, -4, 9, 5, 8, bug], [-4, 6, -3, 7, 1, 6, bug], [4, 1, -3, 3, 4, 6, M.black], [-5, 2, 0, 9, 5, 1, M.black], [-3, 5, -4, 2, 1, 2, M.black], [1, 5, 2, 2, 1, 2, M.black], [-3, 5, 2, 2, 1, 2, M.black], [1, 5, -4, 2, 1, 2, M.black], [7, 4, -2, 2, 1, 1, M.black], [7, 4, 1, 2, 1, 1, M.black]]), 0.16),
    crab: [0, 1].map((leg) => small(propFromBoxes([[-7, 3, -4, 14, 5, 8, M.red], [-5, 8, -3, 10, 1, 6, M.red], [-4, 9, 1, 2, 3, 1, M.white], [2, 9, 1, 2, 3, 1, M.white], [-4, 11, 2, 1, 1, 1, M.black], [3, 11, 2, 1, 1, 1, M.black], ...[-1, 1].flatMap((s) => [-3, 0, 3].map((z, i) => [s > 0 ? 7 : -10, (i + leg) % 2, z - 1, 3, 3, 2, M.red2])), [-12, 6 + leg, 2, 5, 4, 4, M.red], [7, 7 - leg, 2, 5, 4, 4, M.red]]), 0.15)),
    spark: small(propFromBoxes([[-1, -1, -1, 2, 2, 2, material('#fffbe6', KIND.GLOW)]]), 0.75),
  };
}

/** 收集所有 ArrayBuffer，丟給主執行緒時不用複製 */
export function transferables(value, out = []) {
  if (ArrayBuffer.isView(value)) out.push(value.buffer);
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => transferables(v, out));
  return out;
}
