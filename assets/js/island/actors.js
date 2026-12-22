// 島上會動的東西：帶路的刺蝟、火箭、蝸牛、commit 的光點、起重機、旗子、電車、燈塔、船和海鷗。
import {
  BufferGeometry, BufferAttribute, Mesh, Group, CylinderGeometry, Color, Vector3,
} from '../../vendor/three/three.webgpu.js';
import { uniform } from '../../vendor/three/three.tsl.js';
import { U, blockMaterial, beamMaterial } from './materials.js';
import { makeScreens } from './screens.js';
import { STOPS, WALK } from './places.js';
import { GRAPH } from './world.js';

export function geometry(d) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(d.position, 3));
  g.setAttribute('normal', new BufferAttribute(d.normal, 4, true));
  g.setAttribute('color', new BufferAttribute(d.color, 4, true));
  g.setAttribute('info', new BufferAttribute(d.info, 4, true));
  g.setIndex(new BufferAttribute(d.index, 1));
  return g;
}

const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);
const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export function makeActors({ scene, cast, volume, route, marks }) {
  const parts = []; // [屬於哪個地方, 物件]：建築散掉的時候，上面的東西也要藏起來
  const material = blockMaterial(volume, { moving: true });
  const geo = (d) => (d.geo ??= geometry(d));
  const make = (d, site = null, parent = scene) => {
    const m = new Mesh(geo(d), material);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    if (site) parts.push([site, m]);
    return m;
  };
  /** 可以隱藏、又不會跟「散掉」打架的東西：包一層 */
  const wrapped = (site, ...list) => {
    const g = new Group();
    scene.add(g);
    parts.push([site, g]);
    return [g, ...list.map((d) => make(d, null, g))];
  };
  const at = (m, x, y, z, yaw = 0) => {
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    return m;
  };
  const updates = []; // [在哪一站附近才需要動, 函式(t, dt)]

  /* ── 帶路的刺蝟：好幾個姿勢疊在一起，一次只顯示一個 ─────────────────────────────── */
  const makeHedgehog = (x = 0, y = 0, z = 0, yaw = 0) => {
    const group = at(new Group(), x, y, z, yaw);
    const poses = [...cast.guide.walk, ...cast.guide.sit, cast.guide.ball].map((d) => make(d, null, group));
    const show = (i) => poses.forEach((p, k) => (p.visible = k === i));
    show(4);
    scene.add(group);
    return { group, show };
  };
  const WALKING = 0;
  const SITTING = 4;
  const BALL = 6;
  const lead = makeHedgehog();
  const N = route.length / 3;
  const stopMark = STOPS.map((s) => marks[WALK.at[s.id]]);
  const point = (s, out) => {
    const i = Math.min(N - 2, Math.max(0, Math.floor(s)));
    const f = clamp(s - i);
    return out.set(...[0, 1, 2].map((k) => route[i * 3 + k] + (route[i * 3 + 3 + k] - route[i * 3 + k]) * f));
  };
  const walk = { s: stopMark[0], yaw: -0.5, moved: 0, rest: 1, hop: 0 };
  const here = new Vector3();
  const ahead = new Vector3();
  const updateLead = (t, dt, view, camera) => {
    const i = Math.min(STOPS.length - 1, Math.floor(view));
    const j = Math.min(STOPS.length - 1, i + 1);
    const goal = stopMark[i] + (stopMark[j] - stopMark[i]) * ease(view - i);
    let gap = goal - walk.s;
    if (Math.abs(gap) > 260) {
      walk.s = goal - Math.sign(gap) * 90; // 一口氣捲太遠就抄近路
      gap = goal - walk.s;
    }
    const step = Math.sign(gap) * Math.min(Math.abs(gap), Math.min(150, 16 + Math.abs(gap) * 1.6) * dt);
    walk.s += step;
    point(walk.s, here);
    lead.group.position.copy(here);
    const moving = Math.abs(gap) > 0.6;
    walk.rest = moving ? 0 : walk.rest + dt;
    const fast = Math.abs(gap) > 60; // 落後太多就縮成球滾過去
    if (moving) {
      point(walk.s + Math.sign(gap) * 3, ahead);
      if (ahead.distanceToSquared(here) > 0.01) walk.yaw = turnTo(walk.yaw, Math.atan2(-(ahead.z - here.z), ahead.x - here.x), Math.min(1, dt * 10));
      walk.moved += Math.abs(step);
      lead.show(fast ? BALL : WALKING + (Math.floor(walk.moved / 2) % 4));
    } else {
      // 停下來就看著你
      const face = Math.atan2(-(camera.position.z - here.z), camera.position.x - here.x);
      walk.yaw = turnTo(walk.yaw, face, Math.min(1, dt * 4));
      if (walk.rest > 0.25) lead.show(SITTING + (Math.sin(t * 1.9) > 0.985 || Math.sin(t * 0.7) > 0.998 ? 1 : 0));
    }
    walk.hop = Math.max(0, walk.hop - dt * 0.9);
    if (walk.hop > 0) lead.show(BALL); // 被摸了：縮成一顆球，過一下才打開
    lead.group.position.y += Math.abs(Math.sin(clamp((walk.hop - 0.55) / 0.45) * Math.PI)) * 3;
    lead.group.rotation.set(0, walk.yaw, 0);
  };

  /* ── uv 的火箭、pip 的蝸牛、輸送帶 ──────────────────────────────────────────────── */
  const [ship] = wrapped('depot');
  make(cast.rocket, null, ship);
  const flames = cast.flame.map((d) => make(d, null, ship));
  const pad = [-45.5, 1, 36.5];
  updates.push([null, (t) => {
    const k = t % 18; // 0–11 停在台上、11–14.5 升空、之後從天上慢慢降回來
    const up = k < 11 ? 0 : k < 14.5 ? ((k - 11) / 3.5) ** 2.4 * 130 : (1 - ease((k - 14.5) / 3.5)) * 130;
    const shake = k > 10 && k < 12 ? Math.sin(t * 60) * 0.12 : 0;
    ship.position.set(pad[0] + shake, pad[1] + 1 + up, pad[2]);
    const f = Math.floor(t * 12) % 2;
    flames.forEach((m, i) => (m.visible = k > 10.3 && i === f));
  }]);
  const [slow, ...snails] = wrapped('depot', ...cast.snail);
  updates.push(['uv', (t) => {
    const w = 18;
    const s = (t * 0.55) % (w * 2);
    const right = s < w;
    at(slow, -77 + (right ? s : w * 2 - s), 0, 47, right ? 0 : Math.PI);
    snails.forEach((m, i) => (m.visible = i === Math.floor(t * 1.4) % 2));
  }]);
  const boxes = [0, 1, 2, 3].map(() => make(cast.parcel, 'depot'));
  updates.push(['uv', (t) => boxes.forEach((m, i) => {
    const s = ((t * 2.4 + i * 4.6) % 18.4);
    if (s < 7) at(m, -63.5, 2, 31 + s, 0);
    else at(m, -63.5 + (s - 7), 2, 38, 0);
    m.scale.setScalar(Math.min(1, s * 2, (18.4 - s) * 1.2) + 0.001);
  })]);

  /* ── Git 樹：光點沿著每條分支往上跑 ─────────────────────────────────────────────── */
  const paths = GRAPH.map(({ points }) => {
    const len = [0];
    for (let i = 1; i < points.length; i++) len.push(len[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    return { points, len };
  });
  const sparks = paths.map((p) => ({ ...p, m: make(cast.spark, 'graph') }));
  updates.push(['git', (t) => sparks.forEach(({ points, len, m }, k) => {
    const s = (t * 7 + k * 9) % (len.at(-1) + 6);
    let i = 1;
    while (i < len.length - 1 && len[i] < s) i++;
    const f = clamp((s - len[i - 1]) / (len[i] - len[i - 1]));
    const [a, b] = [points[i - 1], points[i]];
    m.position.set(-65 + a[0] + (b[0] - a[0]) * f, 1 + a[1] + (b[1] - a[1]) * f, -11.6);
    m.rotation.z = t * 3;
    m.scale.setScalar(s > len.at(-1) ? 0.001 : 1);
  })]);

  /* ── 螢幕前面的瓢蟲：放大鏡底下有 bug ───────────────────────────────────────────── */
  const bug = make(cast.bug, 'lab');
  updates.push(['reverse', (t) => at(bug, -9 + Math.cos(t * 0.5) * 3.4, 0.05, -1 + Math.sin(t * 0.5) * 1.7, -t * 0.5 - Math.PI / 2)]);

  /* ── 起重機：吊一塊新的區塊過來，接在鏈的尾巴 ───────────────────────────────────── */
  const block = make(cast.block, 'port');
  const cable = make(cast.cable, 'port');
  const trolley = make(cast.trolley, 'port');
  updates.push([null, (t) => {
    const k = (t % 12) / 12;
    const go = ease(clamp((k - 0.08) / 0.3)); // 從船那邊移過來
    const down = ease(clamp((k - 0.4) / 0.2));
    const x = 98 - go * 13;
    const y = 13 - down * 13;
    const back = k > 0.92 ? ease((k - 0.92) / 0.08) : 0;
    at(block, x - 3, y, -3);
    block.scale.setScalar(Math.max(0.001, k < 0.06 ? k / 0.06 : 1 - back));
    const hook = k < 0.66 ? y + 6 : 6 + ease(clamp((k - 0.66) / 0.2)) * 13;
    at(trolley, x, 21, 0);
    at(cable, x, hook, 0);
    cable.scale.set(1, Math.max(0.01, (21 - hook) / 4), 1);
  }]);
  const freighter = make(cast.ship);
  updates.push([null, (t) => { at(freighter, 124, -0.6 + Math.sin(t * 0.8) * 0.35, 2, -Math.PI / 2 + 0.06); freighter.rotation.z = Math.sin(t * 0.6) * 0.012; }]);

  /* ── 山頂的旗子 ─────────────────────────────────────────────────────────────────── */
  const flag = cast.flag.map((d) => make(d, 'camp'));
  updates.push([null, (t) => flag.forEach((m, i) => m.position.set(26 + i * 1.32, 18.2 + Math.sin(t * 2.6 - i * 0.62) * i * 0.07, -34.7 + Math.sin(t * 3 - i * 0.75) * (0.2 + i * 0.13)))]);

  /* ── 電車：到站停一下，再開走 ───────────────────────────────────────────────────── */
  const cars = [make(cast.train[0], 'station'), make(cast.train[1], 'station'), make(cast.train[0], 'station')];
  cars[2].rotation.y = Math.PI;
  updates.push([null, (t) => {
    const k = (t % 22) / 22; // 停站 → 往東 → 停 → 回來
    const x = k < 0.35 ? 0 : k < 0.5 ? ease((k - 0.35) / 0.15) : k < 0.72 ? 1 : k < 0.87 ? 1 - ease((k - 0.72) / 0.15) : 0;
    cars.forEach((m, i) => m.position.set(71 + x * 9 - i * 13.4, 10, 27));
  }]);

  /* ── 燈塔的光 ───────────────────────────────────────────────────────────────────── */
  const beams = [0, 1].map((i) => {
    const g = new CylinderGeometry(0.8, 8, 76, 14, 1, true);
    g.translate(0, -38, 0);
    g.rotateZ(Math.PI / 2 + (i ? Math.PI : 0));
    const m = new Mesh(g, beamMaterial(uniform(new Color('#ffe6a8'))));
    m.position.set(-43.5, 43, -45.5);
    m.renderOrder = 1e4 + 3;
    scene.add(m);
    parts.push(['lighthouse', m]);
    return m;
  });
  updates.push([null, (t) => beams.forEach((m) => (m.rotation.y = t * 0.45))]);

  /* ── 海鷗、沙灘上的螃蟹 ─────────────────────────────────────────────────────────── */
  const gulls = [[84, 40, 26, 22, 0.16, 0], [90, 46, 30, 26, 0.13, 2.1], [-98, 26, 12, 14, 0.24, 1], [-60, 52, -30, 24, 0.17, 4], [30, 58, 40, 40, 0.1, 3]].map(([x, y, z, r, v, a]) => ({ x, y, z, r, v, a, m: cast.gull.map((d) => make(d)) }));
  updates.push([null, (t) => gulls.forEach((b, k) => {
    const a = b.a + t * b.v;
    const flap = Math.sin(t * 0.7 + k * 2) > 0 ? Math.floor(t * 5 + k) % 2 : 1; // 拍幾下，再滑一段
    b.m.forEach((m, i) => { at(m, b.x + Math.cos(a) * b.r, b.y + Math.sin(t * 0.8 + k) * 1.5, b.z + Math.sin(a) * b.r, -a - Math.PI / 2); m.rotation.order = 'YXZ'; m.rotation.x = 0.25; m.visible = i === flap; });
  })]);
  const crabs = cast.crab.map((d) => make(d));
  updates.push([null, (t) => {
    const f = Math.floor(t * 5) % 2;
    crabs.forEach((m, i) => { at(m, -93 + Math.sin(t * 0.4) * 2.4, 0, 23.5, -0.5); m.visible = i === f; });
  }]);

  const screens = makeScreens(scene, parts);

  /* ── 摸刺蝟 ─────────────────────────────────────────────────────────────────────── */
  const pet = () => { walk.hop = 1; };

  let ran = false;
  /** gone(site)：那個地方是不是散掉了 */
  const update = (t, dt, view, camera, sky, gone) => {
    // 開場：地都長好了，會動的東西才蹦出來（稍微超過一點再彈回來）
    const k = clamp((U.build.value - 0.8) / 0.2) - 1;
    U.pop.value = Math.max(0.001, 1 + 2.7 * k ** 3 + 1.7 * k * k);
    const ready = k > -1;
    const near = (id) => id === null || Math.abs(STOPS.findIndex((s) => s.id === id) - view) < 1.1 || view < 0.6;
    for (const [id, fn] of updates) if (!ran || near(id)) fn(t, dt);
    for (const [site, m] of parts) m.visible = ready && !gone(site);
    updateLead(t, dt, view, camera);
    screens(t, sky, near);
    ran = true;
  };
  /** 刺蝟直接到位，不用走過去 */
  const settle = (view) => {
    const i = Math.min(STOPS.length - 1, Math.floor(view));
    walk.s = stopMark[i] + (stopMark[Math.min(STOPS.length - 1, i + 1)] - stopMark[i]) * ease(view - i);
    walk.rest = 1;
  };
  return { update, pet, settle, guide: lead.group };
}
