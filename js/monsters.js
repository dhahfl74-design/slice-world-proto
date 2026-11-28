import * as THREE from 'three';
import { mergeParts, box, cyl } from './geom.js';

/* ------------------------------------------------------------------ *
 *  몬스터 — 아레나에서 몰려오는 3D 몹들
 *  · 모든 몹은 병합된 단일 메쉬(버텍스 컬러)라 그은 각도 그대로 잘린다
 *  · 소형(슬라임·임프) → 중형(고블린·스켈레톤) → 대형(오크·골렘) → 보스(데몬)
 * ------------------------------------------------------------------ */

const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const cone = (r, h, seg = 6) => new THREE.ConeGeometry(r, h, seg);

const C = {
  slime: 0x46cf76,
  slimeHi: 0x8bf5ab,
  slimeDark: 0x1f8a45,
  imp: 0x9a52d6,
  impDark: 0x5d2a86,
  horn: 0xeadfc4,
  bone: 0xe8e2cd,
  boneDark: 0x9a9280,
  metal: 0x9fb2cc,
  metalDark: 0x4a5468,
  gob: 0x74ab4c,
  gobDark: 0x3f6a2c,
  leather: 0x6b4a2e,
  orc: 0x5f8a45,
  orcDark: 0x33502a,
  armor: 0x4d4638,
  tusk: 0xf2ecd8,
  rock: 0x6d7480,
  rockDark: 0x3b4150,
  core: 0x6ff2ff,
  demon: 0x8e2b3a,
  demonDark: 0x4a1220,
  demonHorn: 0x241a20,
  ember: 0xffb648,
  eye: 0xffe066,
  eyeRed: 0xff5c4a,
};

/* ---------------- 몹별 메쉬 ---------------- */

function slimeParts() {
  return [
    { geo: ico(0.62, 1), position: [0, 0.5, 0], scale: [1.06, 0.8, 1.06], color: C.slime, jitter: 0.12 },
    { geo: ico(0.3, 0), position: [0, 0.92, 0], scale: [1, 0.62, 1], color: C.slimeHi, jitter: 0.1 },
    { geo: box(0.15, 0.17, 0.07), position: [-0.22, 0.6, 0.6], color: 0xf2fff6 },
    { geo: box(0.15, 0.17, 0.07), position: [0.22, 0.6, 0.6], color: 0xf2fff6 },
    { geo: box(0.07, 0.1, 0.04), position: [-0.22, 0.58, 0.65], color: 0x123018 },
    { geo: box(0.07, 0.1, 0.04), position: [0.22, 0.58, 0.65], color: 0x123018 },
    { geo: box(0.22, 0.05, 0.05), position: [0, 0.42, 0.62], color: C.slimeDark },
  ];
}

function impParts() {
  const parts = [
    { geo: ico(0.38, 0), position: [0, 0.88, 0], scale: [1, 1.15, 0.9], color: C.imp, jitter: 0.1 },
    { geo: ico(0.27, 0), position: [0, 1.34, 0.02], color: C.imp, jitter: 0.08 },
    { geo: cone(0.06, 0.3, 5), position: [-0.16, 1.55, 0], rotation: [0, 0, 0.42], color: C.horn },
    { geo: cone(0.06, 0.3, 5), position: [0.16, 1.55, 0], rotation: [0, 0, -0.42], color: C.horn },
    { geo: box(0.13, 0.4, 0.13), position: [-0.17, 0.22, 0], color: C.impDark },
    { geo: box(0.13, 0.4, 0.13), position: [0.17, 0.22, 0], color: C.impDark },
    { geo: box(0.11, 0.36, 0.11), position: [-0.42, 0.92, 0], rotation: [0, 0, 0.25], color: C.impDark },
    { geo: box(0.11, 0.36, 0.11), position: [0.42, 0.92, 0], rotation: [0, 0, -0.25], color: C.impDark },
    { geo: box(0.5, 0.02, 0.32), position: [-0.5, 1.08, -0.14], rotation: [0.2, 0.5, 0.35], color: C.impDark },
    { geo: box(0.5, 0.02, 0.32), position: [0.5, 1.08, -0.14], rotation: [0.2, -0.5, -0.35], color: C.impDark },
    { geo: box(0.07, 0.09, 0.05), position: [-0.1, 1.36, 0.25], color: C.eye },
    { geo: box(0.07, 0.09, 0.05), position: [0.1, 1.36, 0.25], color: C.eye },
    { geo: cone(0.05, 0.34, 4), position: [0, 0.7, -0.36], rotation: [-2.2, 0, 0], color: C.impDark },
  ];
  return parts;
}

function goblinParts() {
  return [
    { geo: box(0.6, 0.78, 0.42), position: [0, 1.0, 0], color: C.gob, jitter: 0.07 },
    { geo: box(0.46, 0.4, 0.44), position: [0, 1.62, 0.02], color: C.gob },
    { geo: cone(0.11, 0.36, 4), position: [-0.3, 1.68, 0.02], rotation: [0, 0, 1.25], color: C.gob },
    { geo: cone(0.11, 0.36, 4), position: [0.3, 1.68, 0.02], rotation: [0, 0, -1.25], color: C.gob },
    { geo: box(0.1, 0.08, 0.05), position: [-0.11, 1.66, 0.24], color: C.eyeRed },
    { geo: box(0.1, 0.08, 0.05), position: [0.11, 1.66, 0.24], color: C.eyeRed },
    { geo: box(0.16, 0.06, 0.06), position: [0, 1.48, 0.23], color: C.gobDark },
    { geo: box(0.18, 0.55, 0.18), position: [-0.17, 0.28, 0], color: C.gobDark },
    { geo: box(0.18, 0.55, 0.18), position: [0.17, 0.28, 0], color: C.gobDark },
    { geo: box(0.15, 0.5, 0.15), position: [-0.4, 1.02, 0], rotation: [0, 0, 0.2], color: C.gob },
    { geo: box(0.15, 0.5, 0.15), position: [0.4, 1.02, 0], rotation: [0, 0, -0.2], color: C.gob },
    { geo: box(0.5, 0.28, 0.34), position: [0, 1.28, -0.24], color: C.leather },
    { geo: cyl(0.05, 0.06, 0.86, 5), position: [0.56, 1.24, 0.1], rotation: [0, 0, -0.4], color: C.leather },
    { geo: box(0.26, 0.26, 0.26), position: [0.74, 1.62, 0.1], rotation: [0, 0.4, 0], color: C.metalDark },
  ];
}

function skeletonParts() {
  return [
    { geo: box(0.42, 0.18, 0.26), position: [0, 1.12, 0], color: C.bone },
    { geo: cyl(0.06, 0.07, 0.62, 5), position: [0, 1.5, 0], color: C.boneDark },
    { geo: box(0.5, 0.07, 0.28), position: [0, 1.38, 0], color: C.bone },
    { geo: box(0.54, 0.07, 0.3), position: [0, 1.54, 0], color: C.bone },
    { geo: box(0.46, 0.07, 0.27), position: [0, 1.7, 0], color: C.bone },
    { geo: box(0.36, 0.34, 0.36), position: [0, 2.0, 0.01], color: C.bone },
    { geo: box(0.3, 0.09, 0.3), position: [0.02, 1.82, 0.03], color: C.boneDark },
    { geo: box(0.08, 0.08, 0.05), position: [-0.09, 2.03, 0.19], color: 0x2a2018 },
    { geo: box(0.08, 0.08, 0.05), position: [0.09, 2.03, 0.19], color: 0x2a2018 },
    { geo: cyl(0.055, 0.06, 0.92, 5), position: [-0.16, 0.5, 0], color: C.boneDark },
    { geo: cyl(0.055, 0.06, 0.92, 5), position: [0.16, 0.5, 0], color: C.boneDark },
    { geo: box(0.16, 0.09, 0.26), position: [-0.16, 0.05, 0.05], color: C.bone },
    { geo: box(0.16, 0.09, 0.26), position: [0.16, 0.05, 0.05], color: C.bone },
    { geo: cyl(0.045, 0.05, 0.8, 5), position: [-0.36, 1.5, 0], rotation: [0, 0, 0.18], color: C.boneDark },
    { geo: cyl(0.045, 0.05, 0.8, 5), position: [0.4, 1.52, 0], rotation: [0, 0, -0.35], color: C.boneDark },
    { geo: box(0.06, 0.95, 0.02), position: [0.52, 1.75, 0.12], rotation: [0, 0, -0.3], color: C.metal },
    { geo: box(0.06, 0.06, 0.2), position: [0.35, 1.3, 0.08], color: C.leather },
    { geo: box(0.3, 0.24, 0.1), position: [-0.42, 1.14, 0.1], rotation: [0, 0, 0.2], color: C.leather },
  ];
}

function orcParts() {
  return [
    { geo: box(1.1, 1.15, 0.82), position: [0, 1.75, 0], color: C.orc, jitter: 0.06 },
    { geo: box(0.66, 0.5, 0.1), position: [0, 1.5, 0.44], color: C.orcDark },
    { geo: box(0.6, 0.58, 0.58), position: [0, 2.62, 0.04], color: C.orc },
    { geo: box(0.52, 0.14, 0.1), position: [0, 2.45, 0.32], color: C.orcDark },
    { geo: cone(0.07, 0.26, 4), position: [-0.16, 2.42, 0.3], rotation: [2.9, 0, 0], color: C.tusk },
    { geo: cone(0.07, 0.26, 4), position: [0.16, 2.42, 0.3], rotation: [2.9, 0, 0], color: C.tusk },
    { geo: box(0.12, 0.08, 0.06), position: [-0.14, 2.68, 0.31], color: C.eyeRed },
    { geo: box(0.12, 0.08, 0.06), position: [0.14, 2.68, 0.31], color: C.eyeRed },
    { geo: box(0.48, 0.32, 0.66), position: [-0.76, 2.35, 0], color: C.armor },
    { geo: box(0.48, 0.32, 0.66), position: [0.76, 2.35, 0], color: C.armor },
    { geo: box(0.3, 0.95, 0.32), position: [-0.82, 1.62, 0], rotation: [0, 0, 0.08], color: C.orc },
    { geo: box(0.3, 0.95, 0.32), position: [0.82, 1.62, 0], rotation: [0, 0, -0.08], color: C.orc },
    { geo: box(0.38, 0.3, 0.42), position: [-0.84, 1.04, 0.05], color: C.orcDark },
    { geo: box(0.38, 0.3, 0.42), position: [0.84, 1.04, 0.05], color: C.orcDark },
    { geo: box(0.34, 0.95, 0.42), position: [-0.3, 0.5, 0], color: C.orcDark },
    { geo: box(0.34, 0.95, 0.42), position: [0.3, 0.5, 0], color: C.orcDark },
    { geo: cyl(0.05, 0.06, 1.5, 5), position: [1.05, 1.9, 0.1], rotation: [0.2, 0, -0.5], color: C.leather },
    { geo: box(0.62, 0.54, 0.1), position: [1.35, 2.45, 0.16], rotation: [0.2, 0, -0.5], color: C.metalDark },
    { geo: box(0.16, 0.7, 0.16), position: [0, 2.95, 0], color: C.armor },
  ];
}

function golemParts() {
  return [
    { geo: box(1.35, 1.25, 0.95), position: [0, 1.9, 0], color: C.rock, jitter: 0.1 },
    { geo: box(0.55, 0.5, 0.55), position: [0, 2.78, 0.04], color: C.rock, jitter: 0.08 },
    { geo: box(0.34, 0.3, 0.08), position: [0, 1.98, 0.52], color: C.core },
    { geo: box(0.2, 0.09, 0.06), position: [-0.14, 2.82, 0.29], color: C.core },
    { geo: box(0.2, 0.09, 0.06), position: [0.14, 2.82, 0.29], color: C.core },
    { geo: ico(0.4, 0), position: [-0.78, 2.42, 0], scale: [1, 0.8, 1], color: C.rockDark, jitter: 0.12 },
    { geo: ico(0.4, 0), position: [0.78, 2.42, 0], scale: [1, 0.8, 1], color: C.rockDark, jitter: 0.12 },
    { geo: box(0.42, 1.25, 0.48), position: [-0.92, 1.55, 0], rotation: [0, 0, 0.06], color: C.rock, jitter: 0.1 },
    { geo: box(0.42, 1.25, 0.48), position: [0.92, 1.55, 0], rotation: [0, 0, -0.06], color: C.rock, jitter: 0.1 },
    { geo: box(0.56, 0.5, 0.56), position: [-0.95, 0.86, 0.02], color: C.rockDark, jitter: 0.1 },
    { geo: box(0.56, 0.5, 0.56), position: [0.95, 0.86, 0.02], color: C.rockDark, jitter: 0.1 },
    { geo: box(0.46, 1.0, 0.52), position: [-0.34, 0.5, 0], color: C.rockDark, jitter: 0.1 },
    { geo: box(0.46, 1.0, 0.52), position: [0.34, 0.5, 0], color: C.rockDark, jitter: 0.1 },
    { geo: ico(0.3, 0), position: [-0.5, 2.7, -0.2], color: C.rock, jitter: 0.15 },
    { geo: ico(0.26, 0), position: [0.46, 2.66, -0.26], color: C.rock, jitter: 0.15 },
  ];
}

function demonParts() {
  return [
    { geo: box(0.72, 1.9, 0.82), position: [-0.62, 0.95, 0], color: C.demonDark },
    { geo: box(0.72, 1.9, 0.82), position: [0.62, 0.95, 0], color: C.demonDark },
    { geo: box(0.9, 0.36, 1.0), position: [-0.62, 0.18, 0.14], color: 0x1c1016 },
    { geo: box(0.9, 0.36, 1.0), position: [0.62, 0.18, 0.14], color: 0x1c1016 },
    { geo: box(2.2, 2.35, 1.25), position: [0, 3.25, 0], color: C.demon, jitter: 0.07 },
    { geo: box(1.5, 1.1, 0.22), position: [0, 3.5, 0.68], color: C.demonDark },
    { geo: box(0.5, 0.5, 0.16), position: [0, 3.62, 0.78], color: C.ember },
    { geo: box(1.05, 0.95, 0.95), position: [0, 5.05, 0.06], color: C.demon },
    { geo: cone(0.2, 1.25, 5), position: [-0.42, 5.95, -0.05], rotation: [0.25, 0, 0.5], color: C.demonHorn },
    { geo: cone(0.2, 1.25, 5), position: [0.42, 5.95, -0.05], rotation: [0.25, 0, -0.5], color: C.demonHorn },
    { geo: box(0.22, 0.1, 0.06), position: [-0.28, 5.12, 0.52], color: C.eye },
    { geo: box(0.22, 0.1, 0.06), position: [0.28, 5.12, 0.52], color: C.eye },
    { geo: box(0.5, 0.12, 0.08), position: [0, 4.78, 0.5], color: 0x1c0c10 },
    { geo: box(0.55, 2.0, 0.6), position: [-1.45, 3.35, 0], rotation: [0, 0, 0.12], color: C.demon },
    { geo: box(0.55, 2.0, 0.6), position: [1.45, 3.35, 0], rotation: [0, 0, -0.12], color: C.demon },
    { geo: box(0.8, 0.72, 0.8), position: [-1.55, 2.2, 0.06], color: C.demonDark },
    { geo: box(0.8, 0.72, 0.8), position: [1.55, 2.2, 0.06], color: C.demonDark },
    { geo: box(1.7, 0.1, 1.1), position: [-1.5, 4.3, -0.55], rotation: [0.2, 0.45, 0.5], color: 0x2a1218 },
    { geo: box(1.7, 0.1, 1.1), position: [1.5, 4.3, -0.55], rotation: [0.2, -0.45, -0.5], color: 0x2a1218 },
    { geo: cyl(0.09, 0.11, 2.4, 5), position: [1.9, 2.7, 0.15], rotation: [0.1, 0, -0.35], color: 0x2a1218 },
    { geo: box(0.28, 2.9, 0.14), position: [2.3, 3.9, 0.2], rotation: [0.1, 0, -0.35], color: C.ember },
    { geo: box(0.55, 0.3, 0.55), position: [0, 6.15, 0.02], color: C.demonHorn },
  ];
}

export const MONSTER_TYPES = {
  slime: {
    name: '슬라임', rank: 'small', xp: 12, score: 120, speed: 2.7, radius: 0.72, height: 1.1,
    attackRange: 1.9, windup: 0.5, bobAmp: 0.13, bobFreq: 3.4, build: slimeParts, boss: false,
  },
  imp: {
    name: '임프', rank: 'small', xp: 16, score: 170, speed: 3.7, radius: 0.8, height: 1.65,
    attackRange: 2.0, windup: 0.42, bobAmp: 0.1, bobFreq: 5.0, build: impParts, boss: false,
  },
  goblin: {
    name: '고블린', rank: 'medium', xp: 24, score: 260, speed: 3.1, radius: 0.95, height: 1.95,
    attackRange: 2.1, windup: 0.5, bobAmp: 0.07, bobFreq: 4.4, build: goblinParts, boss: false,
  },
  skeleton: {
    name: '스켈레톤 전사', rank: 'medium', xp: 28, score: 310, speed: 2.8, radius: 0.95, height: 2.2,
    attackRange: 2.2, windup: 0.55, bobAmp: 0.07, bobFreq: 3.9, build: skeletonParts, boss: false,
  },
  orc: {
    name: '오크', rank: 'large', xp: 48, score: 560, speed: 2.5, radius: 1.35, height: 3.1,
    attackRange: 2.6, windup: 0.62, bobAmp: 0.06, bobFreq: 3.2, build: orcParts, boss: false,
  },
  golem: {
    name: '미니 골렘', rank: 'large', xp: 64, score: 760, speed: 1.9, radius: 1.35, height: 3.15,
    attackRange: 2.7, windup: 0.75, bobAmp: 0.05, bobFreq: 2.6, build: golemParts, boss: false,
  },
  demon: {
    name: '거대 데몬', rank: 'boss', xp: 240, score: 2400, speed: 1.7, radius: 2.6, height: 6.4,
    attackRange: 4.2, windup: 0.85, bobAmp: 0.06, bobFreq: 2.0, build: demonParts, boss: true,
  },
};

const GEO_CACHE = {};

/** Shared per-type geometry (never disposed — monsters are cut through copies). */
export function monsterGeometry(type) {
  if (!GEO_CACHE[type]) {
    GEO_CACHE[type] = mergeParts(MONSTER_TYPES[type].build());
  }
  return GEO_CACHE[type];
}

/* ---------------- AI ---------------- */

const tmp = new THREE.Vector3();

export function updateMonsters(world, dt, playerPos) {
  const list = world.monsters;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (!m.alive) continue;
    const gp = m.group.position;
    m.t += dt;

    const dx = playerPos.x - gp.x;
    const dz = playerPos.z - gp.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    m.dist = dist;

    const face = Math.atan2(dx, dz);
    const diff = ((face - m.group.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const turn = m.state === 'windup' || m.state === 'lunge' ? 1.2 : 6.5;
    m.group.rotation.y += diff * Math.min(1, dt * turn);

    if (m.state === 'spawn') {
      m.spawnT += dt;
      const k = Math.min(1, m.spawnT / 0.5);
      const e = 1 - Math.pow(1 - k, 3);
      gp.y = -m.def.height * 0.9 * (1 - e);
      if (k < 1) continue;
      gp.y = 0;
      m.state = 'chase';
      world.effects.ring(gp.clone().setY(0.12), new THREE.Vector3(0, 1, 0), 0xff7a3c, 2.2 + m.def.radius, 0.4);
      continue;
    }

    // idle bob (whole-body, geometry untouched so slicing stays exact)
    gp.y = Math.sin(m.t * m.def.bobFreq + m.phase) * m.def.bobAmp;

    if (m.state === 'chase') {
      m.group.rotation.x *= 0.9;
      m.group.rotation.z = Math.sin(m.t * m.def.bobFreq * 0.5 + m.phase) * 0.06;
      if (dist > m.def.attackRange) {
        const sway = Math.sin(m.t * 1.6 + m.phase) * 0.3 * m.strafe;
        const cs = Math.cos(sway), sn = Math.sin(sway);
        const mx = dx / dist, mz = dz / dist;
        gp.x += (mx * cs - mz * sn) * m.def.speed * dt;
        gp.z += (mz * cs + mx * sn) * m.def.speed * dt;
      } else {
        m.state = 'windup';
        m.windT = m.def.windup;
        m.hitDone = false;
      }
    } else if (m.state === 'windup') {
      m.windT -= dt;
      const k = 1 - Math.max(0, m.windT) / m.def.windup;
      m.group.rotation.x = -0.35 * k;
      m.group.rotation.z = Math.sin(m.t * 26) * 0.04 * k;
      if (m.windT <= 0) {
        m.state = 'lunge';
        m.lungeT = 0.3;
        m.lungeDir = { x: dx / dist, z: dz / dist };
        m.group.rotation.x = 0.25;
      }
    } else if (m.state === 'lunge') {
      m.lungeT -= dt;
      gp.x += m.lungeDir.x * 10 * dt;
      gp.z += m.lungeDir.z * 10 * dt;
      const d2 = Math.hypot(playerPos.x - gp.x, playerPos.z - gp.z);
      if (!m.hitDone && d2 < m.def.attackRange + 0.9) {
        m.hitDone = true;
        world.hitPlayer(m);
      }
      if (m.lungeT <= 0) {
        m.state = 'recover';
        m.recoverT = 0.75;
        m.group.rotation.x = 0;
      }
    } else if (m.state === 'recover') {
      m.recoverT -= dt;
      if (m.recoverT <= 0) {
        m.state = 'chase';
        m.t = 0;
      }
    }

    const r = Math.hypot(gp.x, gp.z);
    if (r > 25.4) {
      gp.x *= 25.4 / r;
      gp.z *= 25.4 / r;
    }
  }

  // gentle separation so the mob does not become one single blob
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!b.alive) continue;
      const dx = b.group.position.x - a.group.position.x;
      const dz = b.group.position.z - a.group.position.z;
      const min = a.def.radius + b.def.radius + 0.35;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5;
        const nx = dx / d, nz = dz / d;
        a.group.position.x -= nx * push;
        a.group.position.z -= nz * push;
        b.group.position.x += nx * push;
        b.group.position.z += nz * push;
      }
    }
  }
}

/* ---------------- 웨이브 ---------------- */

const WAVE_TABLE = {
  1: [['slime', 5]],
  2: [['slime', 5], ['imp', 2]],
  3: [['imp', 4], ['goblin', 3]],
  4: [['goblin', 4], ['skeleton', 3]],
  5: [['skeleton', 3], ['orc', 2], ['demon', 1]],
  6: [['imp', 4], ['goblin', 4], ['orc', 2]],
  7: [['skeleton', 4], ['orc', 3], ['golem', 1]],
  8: [['goblin', 4], ['skeleton', 4], ['orc', 2], ['golem', 2]],
  9: [['imp', 5], ['orc', 2], ['golem', 2]],
  10: [['demon', 1], ['golem', 2], ['skeleton', 4]],
};

function waveComp(n) {  if (WAVE_TABLE[n]) return WAVE_TABLE[n];
  // 끝없이 이어지는 사냥: 웨이브가 오를수록 대형이 섞인다
  const tier = Math.min(4, Math.floor((n - 11) / 4));
  const big = ['orc', 'golem'][tier % 2];
  return [
    ['skeleton', 3],
    ['orc', 2 + tier],
    [big, 1 + Math.floor(tier / 2)],
    ...(n % 5 === 0 ? [['demon', 1]] : []),
  ];
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class WaveDirector {
  constructor(world) {
    this.world = world;
    this.reset();
  }

  reset() {
    this.wave = 0;
    this.queue = [];
    this.spawnT = 0;
    this.waveT = 0;
    this.nextT = 0.6;
    this.cleared = true;
    this.running = false;
  }

  aliveCount() {
    let n = 0;
    for (const m of this.world.monsters) if (m.alive) n++;
    return n;
  }

  update(dt) {
    if (!this.running) return;
    this.waveT += dt;

    if (this.queue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const type = this.queue.shift();
        if (this.aliveCount() < 24) this.world.spawnMonster(type);
        this.spawnT = type === 'demon' ? 1.1 : 0.34;
      }
      return;
    }

    if (this.aliveCount() > 0) {
      this.cleared = false;
      if (this.waveT > 45) this.startWave(this.wave + 1); // 안전장치: 오래 걸리면 다음 웨이브
      return;
    }

    if (!this.cleared) {
      this.cleared = true;
      this.nextT = 1.5;
    }
    this.nextT -= dt;
    if (this.nextT <= 0) this.startWave(this.wave + 1);
  }

  startWave(n) {
    this.wave = n;
    this.waveT = 0;
    this.cleared = false;
    const comp = waveComp(n);
    this.queue = [];
    for (const [type, count] of comp) {
      for (let i = 0; i < count; i++) this.queue.push(type);
    }
    shuffle(this.queue);
    this.spawnT = 0.1;
    this.world.onWave?.(n, comp);
  }

  /** boss가 살아 있는지 (HUD 표시용) */
  bossAlive() {
    return this.world.monsters.some((m) => m.alive && m.def.boss);
  }

  /** 디버그/테스트: 현재 웨이브를 즉시 정리 */
  clear() {
    for (const m of this.world.monsters) {
      if (m.alive) this.world.killSilently(m);
    }
    this.queue = [];
  }
}

export { tmp };
