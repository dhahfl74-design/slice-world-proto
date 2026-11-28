import * as THREE from 'three';
import { mergeParts, box, cyl } from './geom.js';

export const TIER_INFO = {
  0: { name: '소품', need: 0 },
  1: { name: '차량', need: 30 },
  2: { name: '빌딩', need: 60 },
  3: { name: '거신', need: 100 },
};

const C = {
  wood: 0xa97c46,
  woodDark: 0x6d4d2a,
  steel: 0x515c72,
  steelDark: 0x2b3242,
  lamp: 0xffdf9e,
  leafA: 0x3f7c4e,
  leafB: 0x2f6340,
  trunk: 0x6a4a30,
  rock: 0x69717f,
  concrete: 0x4d5870,
  concreteB: 0x5b6884,
  window: 0x9fc4ff,
  carRed: 0xd8544a,
  carBlue: 0x4a7bd8,
  carYellow: 0xe0b44a,
  carGreen: 0x4fae86,
  glass: 0x1d2a3d,
  tower: 0x46587f,
  towerRing: 0xa6c6f2,
  towerCore: 0x8fe8ff,
};

function crate({ s = 1 } = {}) {
  const parts = [
    { geo: box(0.9 * s, 0.9 * s, 0.9 * s), position: [0, 0.45 * s, 0], color: C.wood, jitter: 0.06 },
    { geo: box(0.96 * s, 0.1 * s, 0.1 * s), position: [0, 0.18 * s, 0.42 * s], color: C.woodDark },
    { geo: box(0.96 * s, 0.1 * s, 0.1 * s), position: [0, 0.72 * s, 0.42 * s], color: C.woodDark },
    { geo: box(0.1 * s, 0.1 * s, 0.96 * s), position: [0.42 * s, 0.45 * s, 0], color: C.woodDark },
  ];
  return { geometry: mergeParts(parts), tier: 0, power: 6, name: '나무상자' };
}

function lamp() {
  const parts = [
    { geo: cyl(0.055, 0.075, 3.4, 8), position: [0, 1.7, 0], color: C.steel },
    { geo: box(0.62, 0.07, 0.07), position: [0.3, 3.36, 0], color: C.steel },
    { geo: box(0.34, 0.16, 0.24), position: [0.58, 3.2, 0], color: C.steelDark },
    { geo: box(0.26, 0.07, 0.16), position: [0.58, 3.09, 0], color: C.lamp },
    { geo: cyl(0.16, 0.2, 0.1, 8), position: [0, 0.05, 0], color: C.steelDark },
  ];
  return { geometry: mergeParts(parts), tier: 0, power: 6, name: '가로등' };
}

function tree({ scale = 1 } = {}) {
  const parts = [
    { geo: cyl(0.13, 0.2, 1.9, 7), position: [0, 0.95, 0], color: C.trunk },
    { geo: new THREE.IcosahedronGeometry(1.1, 0), position: [0, 2.55, 0], color: C.leafA, jitter: 0.15 },
    { geo: new THREE.IcosahedronGeometry(0.78, 0), position: [0.55, 3.15, 0.2], color: C.leafB, jitter: 0.15 },
    { geo: new THREE.IcosahedronGeometry(0.7, 0), position: [-0.5, 3.05, -0.25], color: C.leafB, jitter: 0.15 },
  ];
  const g = mergeParts(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  return { geometry: g, tier: 0, power: 6, name: '나무' };
}

function rock({ scale = 1 } = {}) {
  const parts = [
    {
      geo: new THREE.IcosahedronGeometry(0.85, 0),
      position: [0, 0.5, 0],
      scale: [1, 0.78, 1.05],
      color: C.rock,
      jitter: 0.12,
    },
    {
      geo: new THREE.IcosahedronGeometry(0.42, 0),
      position: [0.55, 0.28, 0.35],
      color: C.rock,
      jitter: 0.12,
    },
  ];
  const g = mergeParts(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  return { geometry: g, tier: 0, power: 6, name: '바위' };
}

function pillar() {
  const parts = [
    { geo: box(0.75, 0.25, 0.75), position: [0, 0.125, 0], color: C.concrete },
    { geo: cyl(0.26, 0.3, 3.0, 8), position: [0, 1.75, 0], color: C.concreteB },
    { geo: box(0.8, 0.22, 0.8), position: [0, 3.35, 0], color: C.concrete },
  ];
  return { geometry: mergeParts(parts), tier: 0, power: 6, name: '석주' };
}

function car({ color = C.carRed } = {}) {
  const parts = [
    { geo: box(2.05, 0.52, 0.98), position: [0, 0.62, 0], color, jitter: 0.04 },
    { geo: box(1.15, 0.46, 0.86), position: [-0.1, 1.08, 0], color, jitter: 0.04 },
    { geo: box(1.0, 0.3, 0.88), position: [-0.12, 1.1, 0], color: C.glass },
    { geo: box(0.28, 0.14, 0.9), position: [1.0, 0.72, 0], color: 0xfff0c0 },
    { geo: box(0.14, 0.12, 0.7), position: [-1.04, 0.66, 0], color: 0xff5f4a },
  ];
  for (const x of [-0.66, 0.68]) {
    for (const z of [-0.48, 0.48]) {
      parts.push({
        geo: cyl(0.25, 0.25, 0.16, 10),
        position: [x, 0.26, z],
        rotation: [Math.PI / 2, 0, 0],
        color: 0x1a1f28,
      });
    }
  }
  return { geometry: mergeParts(parts), tier: 1, power: 9, name: '차량' };
}

function building({ w = 5, h = 10, d = 5, color = C.concrete } = {}) {
  const parts = [
    { geo: box(w, h, d), position: [0, h / 2, 0], color, jitter: 0.05 },
    { geo: box(w + 0.5, 0.6, d + 0.5), position: [0, 0.3, 0], color: C.steelDark },
    { geo: box(w * 0.5, 1.2, d * 0.5), position: [0, h + 0.6, 0], color: C.steelDark },
    { geo: cyl(0.05, 0.05, 2.6, 5), position: [w * 0.16, h + 2.2, 0], color: C.steel },
  ];
  const floors = Math.max(2, Math.floor(h / 3.2));
  for (let i = 1; i < floors; i++) {
    const y = (h / floors) * i;
    parts.push({ geo: box(w + 0.18, 0.12, d + 0.18), position: [0, y, 0], color: C.steelDark });
  }
  const cols = Math.max(2, Math.round(w / 1.6));
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      if ((f + c) % 3 === 0) continue;
      const y = (h / floors) * (f + 0.55);
      const x = -w / 2 + (w / cols) * (c + 0.5);
      parts.push({ geo: box((w / cols) * 0.5, 0.9, 0.08), position: [x, y, d / 2 + 0.03], color: C.window });
    }
  }
  for (let f = 0; f < floors; f++) {
    const y = (h / floors) * (f + 0.55);
    parts.push({ geo: box(0.08, 0.9, d * 0.3), position: [w / 2 + 0.03, y, d * 0.15], color: C.window });
    parts.push({ geo: box(0.08, 0.9, d * 0.3), position: [-w / 2 - 0.03, y, -d * 0.15], color: C.window });
  }
  return { geometry: mergeParts(parts), tier: 2, power: 13, name: '빌딩' };
}

function boss() {
  const H = 46;
  const parts = [
    { geo: cyl(2.0, 3.2, H, 4), position: [0, H / 2, 0], rotation: [0, Math.PI / 4, 0], color: C.tower, jitter: 0.05 },
    { geo: cyl(0.6, 2.6, 6, 4), position: [0, H + 3, 0], rotation: [0, Math.PI / 4, 0], color: C.towerRing },
    { geo: box(8.5, 1.2, 8.5), position: [0, 0.6, 0], color: C.steelDark },
    { geo: box(0.9, H * 0.82, 0.9), position: [0, H * 0.52, 0], color: C.towerCore },
  ];
  for (let i = 1; i <= 5; i++) {
    const y = (H / 6) * i;
    const s = 4.4 - i * 0.32;
    parts.push({ geo: box(s, 0.45, s), position: [0, y, 0], rotation: [0, Math.PI / 4, 0], color: C.towerRing });
  }
  parts.push({ geo: box(2.4, 2.4, 2.4), position: [0, H + 7.2, 0], rotation: [0, Math.PI / 4, 0], color: 0xeafdff });
  parts.push({ geo: cyl(0.05, 1.5, 3.0, 4), position: [0, H + 9.8, 0], rotation: [0, Math.PI / 4, 0], color: 0xbdf0ff });
  return { geometry: mergeParts(parts), tier: 3, power: 30, name: '거신' };
}

const BUILDERS = { crate, lamp, tree, rock, pillar, car, building, boss };

export function buildProp(type, params = {}) {
  const b = BUILDERS[type];
  if (!b) throw new Error('unknown prop ' + type);
  return b(params || {});
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

const CAR_COLORS = [C.carRed, C.carBlue, C.carYellow, C.carGreen];

/** City layout around the spawn point. Player spawns at (0, 0, 27) facing -Z. */
export function buildLayout() {
  const items = [];
  items.push({ type: 'boss', pos: [0, 0, -2], rotY: Math.PI / 4, key: 'boss' });

  // Ring of sliceable buildings
  const count = 13;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + rand(-0.08, 0.08);
    // keep the view corridor from the spawn point (player at +Z, facing the boss) open
    if (Math.sin(ang) > 0.72) continue;
    const r = rand(19, 31);
    const w = rand(4.2, 6.4);
    const d = rand(4.2, 6.4);
    const h = rand(8, 21);
    items.push({
      type: 'building',
      params: { w, h, d, color: Math.random() < 0.5 ? C.concrete : C.concreteB },
      pos: [Math.cos(ang) * r, 0, Math.sin(ang) * r - 2],
      rotY: rand(0, Math.PI),
    });
  }

  // Street props near the spawn plaza
  const propSpots = [
    ['crate', -3.4, 18.5], ['crate', -2.6, 19.4], ['crate', 4.2, 17.2],
    ['crate', 10.5, 9.0], ['crate', -11.2, 6.5], ['crate', 7.8, -8.5],
    ['lamp', -6.5, 14.0], ['lamp', 6.5, 14.0], ['lamp', -11.5, 0.5],
    ['lamp', 11.5, 0.5], ['lamp', -7.0, -12.0], ['lamp', 7.0, -12.0],
    ['tree', -14.5, 14.0], ['tree', 14.5, 14.0], ['tree', -16.0, -3.0],
    ['tree', 16.0, -3.0], ['tree', -9.5, -15.5], ['tree', 9.5, -15.5],
    ['tree', 2.5, 20.0], ['tree', -4.5, 3.0],
    ['rock', 12.5, 7.5], ['rock', -3.0, -10.0], ['rock', 18.0, -9.0],
    ['pillar', -8.6, 20.0], ['pillar', 8.6, 20.0], ['pillar', -6.0, -18.0],
    ['car', 13.0, 20.5, Math.PI / 2], ['car', -13.0, 21.0, Math.PI / 2],
    ['car', 18.5, 3.0, 0.2], ['car', -18.5, -6.0, -0.3],
    ['car', 3.0, -14.0, Math.PI * 0.5],
  ];
  let carIndex = 0;
  for (const [type, x, z, rot] of propSpots) {
    const jitter = type === 'car' ? 0 : 0.25;
    const params = {};
    if (type === 'car') params.color = CAR_COLORS[carIndex++ % CAR_COLORS.length];
    if (type === 'tree') params.scale = rand(0.85, 1.25);
    if (type === 'rock') params.scale = rand(0.8, 1.4);
    items.push({
      type,
      params,
      pos: [x + rand(-jitter, jitter), 0, z + rand(-jitter, jitter)],
      rotY: rot !== undefined ? rot : rand(0, Math.PI * 2),
    });
  }

  return items;
}
