import * as THREE from 'three';
import { mergeParts, box, cyl } from './geom.js';

/* ------------------------------------------------------------------ *
 *  배경 소품 — 아레나를 둘러싼 도시/숲.
 *  베는 대상이 아니라 분위기용 장식이다(충돌·절단 없음).
 * ------------------------------------------------------------------ */

const C = {
  wood: 0xa97c46,
  woodDark: 0x6d4d2a,
  steel: 0x515c72,
  steelDark: 0x2b3242,
  lamp: 0xffdf9e,
  leafA: 0x3f7c4e,
  leafB: 0x2f6340,
  leafC: 0x4d9159,
  trunk: 0x6a4a30,
  rock: 0x69717f,
  rockB: 0x565e6c,
  concrete: 0x3d4760,
  concreteB: 0x4a5672,
  window: 0x9fc4ff,
  windowWarm: 0xffcf8a,
  glass: 0x1d2a3d,
  tower: 0x46587f,
  towerRing: 0xa6c6f2,
  banner: 0x8e2b3a,
};

function crate({ s = 1 } = {}) {
  const parts = [
    { geo: box(0.9 * s, 0.9 * s, 0.9 * s), position: [0, 0.45 * s, 0], color: C.wood, jitter: 0.06 },
    { geo: box(0.96 * s, 0.1 * s, 0.1 * s), position: [0, 0.18 * s, 0.42 * s], color: C.woodDark },
    { geo: box(0.96 * s, 0.1 * s, 0.1 * s), position: [0, 0.72 * s, 0.42 * s], color: C.woodDark },
  ];
  return { geometry: mergeParts(parts), name: '나무상자' };
}

function lamp() {
  const parts = [
    { geo: cyl(0.055, 0.075, 3.4, 8), position: [0, 1.7, 0], color: C.steel },
    { geo: box(0.62, 0.07, 0.07), position: [0.3, 3.36, 0], color: C.steel },
    { geo: box(0.34, 0.16, 0.24), position: [0.58, 3.2, 0], color: C.steelDark },
    { geo: box(0.26, 0.07, 0.16), position: [0.58, 3.09, 0], color: C.lamp },
    { geo: cyl(0.16, 0.2, 0.1, 8), position: [0, 0.05, 0], color: C.steelDark },
  ];
  return { geometry: mergeParts(parts), name: '가로등' };
}

function tree({ scale = 1 } = {}) {
  const parts = [
    { geo: cyl(0.16, 0.24, 2.1, 7), position: [0, 1.05, 0], color: C.trunk },
    { geo: new THREE.IcosahedronGeometry(1.15, 0), position: [0, 2.75, 0], color: C.leafA, jitter: 0.15 },
    { geo: new THREE.IcosahedronGeometry(0.8, 0), position: [0.6, 3.35, 0.2], color: C.leafB, jitter: 0.15 },
    { geo: new THREE.IcosahedronGeometry(0.72, 0), position: [-0.55, 3.25, -0.28], color: C.leafC, jitter: 0.15 },
  ];
  const g = mergeParts(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  return { geometry: g, name: '나무' };
}

function rock({ scale = 1 } = {}) {
  const parts = [
    { geo: new THREE.IcosahedronGeometry(0.9, 0), position: [0, 0.5, 0], scale: [1, 0.76, 1.05], color: C.rock, jitter: 0.12 },
    { geo: new THREE.IcosahedronGeometry(0.45, 0), position: [0.6, 0.3, 0.35], color: C.rockB, jitter: 0.12 },
  ];
  const g = mergeParts(parts);
  if (scale !== 1) g.scale(scale, scale, scale);
  return { geometry: g, name: '바위' };
}

function pillar() {
  const parts = [
    { geo: box(0.85, 0.28, 0.85), position: [0, 0.14, 0], color: C.concrete },
    { geo: cyl(0.28, 0.32, 3.2, 8), position: [0, 1.85, 0], color: C.concreteB },
    { geo: box(0.9, 0.24, 0.9), position: [0, 3.55, 0], color: C.concrete },
    { geo: box(0.5, 0.5, 0.5), position: [0, 3.95, 0], rotation: [0, Math.PI / 4, 0], color: C.towerRing },
  ];
  return { geometry: mergeParts(parts), name: '석주' };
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
    parts.push({ geo: box(w + 0.18, 0.12, d + 0.18), position: [0, (h / floors) * i, 0], color: C.steelDark });
  }
  const cols = Math.max(2, Math.round(w / 1.6));
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      if ((f + c) % 4 === 0) continue;
      const y = (h / floors) * (f + 0.55);
      const x = -w / 2 + (w / cols) * (c + 0.5);
      parts.push({ geo: box((w / cols) * 0.5, 0.9, 0.08), position: [x, y, d / 2 + 0.03], color: (f + c) % 3 === 0 ? C.windowWarm : C.window });
    }
  }
  return { geometry: mergeParts(parts), name: '빌딩' };
}

function gate() {
  const parts = [
    { geo: box(1.6, 6.2, 1.6), position: [-3.2, 3.1, 0], color: C.concreteB, jitter: 0.05 },
    { geo: box(1.6, 6.2, 1.6), position: [3.2, 3.1, 0], color: C.concreteB, jitter: 0.05 },
    { geo: box(8.2, 1.1, 1.9), position: [0, 6.6, 0], color: C.concrete },
    { geo: box(0.5, 3.4, 0.12), position: [-2.4, 4.4, 0.9], color: C.banner },
    { geo: box(0.5, 3.4, 0.12), position: [2.4, 4.4, 0.9], color: C.banner },
    { geo: box(3.6, 0.4, 0.14), position: [0, 5.0, 0.95], color: C.towerRing },
  ];
  return { geometry: mergeParts(parts), name: '관문' };
}

/** 화로 — 아레나를 도는 불빛의 근원 */
function brazier() {
  const parts = [
    { geo: cyl(0.52, 0.66, 0.28, 10), position: [0, 0.14, 0], color: C.steelDark },
    { geo: cyl(0.2, 0.3, 1.25, 8), position: [0, 0.88, 0], color: C.steel },
    { geo: cyl(0.62, 0.34, 0.3, 12), position: [0, 1.6, 0], color: C.steelDark },
    { geo: cyl(0.56, 0.56, 0.1, 12), position: [0, 1.74, 0], color: 0x2a1a12 },
    { geo: new THREE.IcosahedronGeometry(0.4, 0), position: [0, 1.92, 0], scale: [1, 0.72, 1], color: 0xff8a3c, jitter: 0.18 },
    { geo: new THREE.ConeGeometry(0.26, 0.62, 6), position: [0, 2.28, 0], color: 0xffc46a, jitter: 0.14 },
    { geo: box(0.1, 0.9, 0.1), position: [-0.5, 1.3, 0], rotation: [0, 0, 0.5], color: C.steel },
    { geo: box(0.1, 0.9, 0.1), position: [0.5, 1.3, 0], rotation: [0, 0, -0.5], color: C.steel },
  ];
  return { geometry: mergeParts(parts), name: '화로', glow: 0xff8a3c };
}

/** 마력 크리스탈 군집 */
function crystal() {
  const parts = [
    { geo: new THREE.IcosahedronGeometry(0.62, 0), position: [0, 0.42, 0], scale: [1, 0.8, 1], color: C.rock, jitter: 0.12 },
    { geo: new THREE.ConeGeometry(0.26, 1.9, 5), position: [0, 1.5, 0], rotation: [0.06, 0.4, 0.04], color: 0x8fd8ff, jitter: 0.1 },
    { geo: new THREE.ConeGeometry(0.17, 1.25, 5), position: [-0.52, 1.15, 0.16], rotation: [0.12, 0, -0.32], color: 0x6fc8ff },
    { geo: new THREE.ConeGeometry(0.14, 0.95, 5), position: [0.46, 0.98, -0.2], rotation: [-0.15, 0.4, 0.3], color: 0xa8e0ff },
    { geo: new THREE.ConeGeometry(0.1, 0.6, 5), position: [0.1, 0.7, 0.46], rotation: [0.4, 0, 0.15], color: 0x6fc8ff },
  ];
  return { geometry: mergeParts(parts), name: '크리스탈', glow: 0x78c8ff };
}

const BUILDERS = { crate, lamp, tree, rock, pillar, building, gate, brazier, crystal };

export function buildProp(type, params = {}) {
  const b = BUILDERS[type];
  if (!b) throw new Error('unknown prop ' + type);
  return b(params || {});
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

/**
 * 아레나(반지름 24) 바깥을 둘러싼 배경. 플레이어가 실제로 베는 것은 몹뿐이고,
 * 이 소품들은 시야의 깊이와 분위기를 만든다.
 */
export function buildArena() {
  const items = [];

  // 절벽/숲 테두리: 아레나 가장자리를 따라 나무·바위
  const rim = 26;
  for (let i = 0; i < 34; i++) {
    const ang = (i / 34) * Math.PI * 2 + rand(-0.05, 0.05);
    const r = rim + rand(0.4, 6.5);
    const type = Math.random() < 0.62 ? 'tree' : 'rock';
    items.push({
      type,
      params: { scale: type === 'tree' ? rand(0.9, 1.5) : rand(1.0, 2.2) },
      pos: [Math.cos(ang) * r, 0, Math.sin(ang) * r],
      rotY: rand(0, Math.PI * 2),
    });
  }

  // 아레나를 도는 석주와 횃불(가로등)
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const r = 24.6;
    items.push({ type: 'pillar', pos: [Math.cos(ang) * r, 0, Math.sin(ang) * r], rotY: -ang });
    if (i % 2 === 0) {
      items.push({ type: 'lamp', pos: [Math.cos(ang + 0.16) * 25.6, 0, Math.sin(ang + 0.16) * 25.6], rotY: -ang });
    }
  }

  // 도시 스카이라인(멀리)
  const count = 15;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + rand(-0.1, 0.1);
    if (Math.sin(ang) > 0.78) continue; // 스폰 지점 뒤쪽은 비워 둔다
    const r = rand(36, 52);
    items.push({
      type: 'building',
      params: { w: rand(5, 9), d: rand(5, 9), h: rand(10, 30), color: Math.random() < 0.5 ? C.concrete : C.concreteB },
      pos: [Math.cos(ang) * r, 0, Math.sin(ang) * r],
      rotY: rand(0, Math.PI),
    });
  }

  // 화로 4기 — 아레나를 밝히는 불빛
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    items.push({ type: 'brazier', pos: [Math.cos(ang) * 20.5, 0, Math.sin(ang) * 20.5], rotY: -ang });
  }

  // 마력 크리스탈 군집
  for (let i = 0; i < 2; i++) {
    const ang = Math.PI * (0.15 + i * 0.7);
    items.push({ type: 'crystal', pos: [Math.cos(ang) * 22.5, 0, Math.sin(ang) * 22.5], rotY: -ang });
  }

  // 아레나 입구 관문 + 상자 더미
  items.push({ type: 'gate', pos: [0, 0, 31], rotY: Math.PI });
  items.push({ type: 'crate', pos: [-6.2, 0, 28.4], rotY: 0.4 });
  items.push({ type: 'crate', pos: [-5.3, 0, 29.3], rotY: 0.9 });
  items.push({ type: 'crate', pos: [6.6, 0, 28.8], rotY: -0.3 });

  return items;
}
