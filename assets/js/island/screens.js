// 島上用 2D canvas 畫的面：反組譯的螢幕、車站的時鐘。
// 每一面自己一張小 canvas，一個點就是畫面上一格像素，所以跟方塊的顆粒一樣大。
import { CanvasTexture, NearestFilter, LinearFilter, SRGBColorSpace, PlaneGeometry, Mesh } from '../../vendor/three/three.webgpu.js';
import { screenMaterial } from './materials.js';

const GLYPHS = {
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'], 3: ['###', '..#', '###', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'],
  5: ['###', '#..', '###', '..#', '###'], 6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '..#', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '###'],
};
/** 用點陣畫數字；k 是一格幾個點 */
function digits(ctx, text, x, y, k, color) {
  ctx.fillStyle = color;
  for (const ch of text) {
    GLYPHS[ch]?.forEach((row, j) => [...row].forEach((c, i) => c === '#' && ctx.fillRect(x + i * k, y + j * k, k, k)));
    x += 4 * k;
  }
}
const box = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

// 右邊的程式：[縮排, 指令, 運算元]，照文章裡的順序：先找進入點，再一步一步走
const ASM = ['push rbp', 'mov rbp, rsp', 'sub rsp, 20h', 'lea rcx, msg', 'call puts', 'cmp eax, 5', 'jne loc_4a', 'xor eax, eax', 'leave', 'ret'];

const DRAW = {
  // 左邊是流程圖，右邊是組合語言，游標一行一行往下走（step into）
  disasm(ctx, W, H, t) {
    box(ctx, 0, 0, W, H, '#10201f');
    box(ctx, 0, 0, W, 9, '#1d3b38');
    [['#ff7b5c', 3], ['#ffd05a', 9], ['#3fc7b8', 15]].forEach(([c, x]) => box(ctx, x, 3, 4, 4, c));
    const now = Math.floor(t * 1.3) % ASM.length;
    // 流程圖
    const nodes = [[18, 15, 24, 14], [6, 42, 20, 14], [36, 42, 20, 14], [18, 70, 24, 14]];
    const on = now < 5 ? 0 : now < 7 ? 1 : now < 8 ? 2 : 3;
    ctx.fillStyle = '#4b7f78';
    for (const [x, y, w, h] of [[29, 29, 2, 6], [16, 35, 31, 2], [16, 35, 2, 7], [45, 35, 2, 7], [16, 56, 2, 7], [45, 56, 2, 7], [16, 63, 31, 2], [29, 63, 2, 7]]) ctx.fillRect(x, y, w, h);
    nodes.forEach(([x, y, w, h], i) => {
      box(ctx, x, y, w, h, i === on ? '#ffd05a' : '#4b7f78');
      box(ctx, x + 1, y + 1, w - 2, h - 2, i === on ? '#3a3a22' : '#16302e');
      for (let k = 0; k < 3; k++) box(ctx, x + 3, y + 3 + k * 3, [w - 8, w - 11, w - 6][(k + i) % 3], 1, i === on ? '#ffe9a8' : '#7fc4ba');
    });
    // 組合語言
    ctx.font = '12px "Cubic 11"';
    ctx.textBaseline = 'top';
    ASM.slice(0, 7).forEach((_, k) => {
      const i = (Math.max(0, Math.min(ASM.length - 7, now - 3)) + k);
      const y = 12 + k * 12;
      if (i === now) box(ctx, 64, y - 1, W - 66, 12, '#7a3a2c');
      const [op, ...rest] = ASM[i].split(' ');
      ctx.fillStyle = i === now ? '#ffffff' : '#ffb59f';
      ctx.fillText(op, 68, y);
      ctx.fillStyle = i === now ? '#ffffff' : '#9fe6d8';
      ctx.fillText(rest.join(' '), 98, y);
    });
  },
  // 月台：真的台灣時間
  clock(ctx, W, H, t, s) {
    box(ctx, 0, 0, W, H, '#1b2230');
    box(ctx, 0, H - 4, W, 4, '#2f7fb8');
    const m = Math.floor((s.hours % 1) * 60);
    digits(ctx, String(Math.floor(s.hours) % 24).padStart(2, '0'), 9, 7, 2, '#ffd05a');
    digits(ctx, String(m).padStart(2, '0'), 31, 7, 2, '#ffd05a');
    if (Math.floor(t * 2) % 2) { box(ctx, 26, 9, 2, 2, '#ffd05a'); box(ctx, 26, 13, 2, 2, '#ffd05a'); }
  },
};

/** [名字, canvas 寬高, 左下角 x y z, 寬, 高, 在哪個地方, 一秒畫幾次, 在哪一站附近才畫] */
const SCREENS = [
  ['disasm', 168, 98, [-34, 5, -14.95], 29, 17, 'lab', 6, 'reverse'],
  ['clock', 56, 24, [53, 13, 20.05], 15, 6, 'station', 2, 'work'],
];

export function makeScreens(scene, parts) {
  const list = SCREENS.map(([name, w, h, at, sw, sh, site, fps, stop]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const map = new CanvasTexture(canvas);
    Object.assign(map, { minFilter: LinearFilter, magFilter: NearestFilter, colorSpace: SRGBColorSpace, generateMipmaps: false });
    const mesh = new Mesh(new PlaneGeometry(sw, sh), screenMaterial(map));
    mesh.position.set(at[0] + sw / 2, at[1] + sh / 2, at[2]);
    scene.add(mesh);
    parts.push([site, mesh]);
    return { name, ctx: canvas.getContext('2d'), w, h, map, fps, stop, last: -1 };
  });
  return (t, state, near) => {
    for (const s of list) {
      const frame = Math.floor(t * (near(s.stop) ? s.fps : 0.5));
      if (frame === s.last) continue;
      s.last = frame;
      DRAW[s.name](s.ctx, s.w, s.h, t, state);
      s.map.needsUpdate = true;
    }
  };
}
