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
  moss: 0x5d7a44,
  rust: 0x8a5a34,
  cloth: 0x3b2f52,
  boneHi: 0xf6f1dd,
  shadow: 0x1a1520,
  gold: 0xd9a43c,
  ice: 0x9fd8ff,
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
    { geo: ico(0.13, 0), position: [-0.3, 0.78, 0.28], color: C.slimeHi, jitter: 0.1 },
    { geo: ico(0.09, 0), position: [0.34, 0.62, 0.34], color: C.slimeHi, jitter: 0.1 },
    { geo: ico(0.07, 0), position: [0.12, 1.05, -0.1], color: C.slimeHi, jitter: 0.1 },
    { geo: box(0.1, 0.16, 0.04), position: [-0.42, 0.44, 0.4], rotation: [0, -0.5, 0], color: C.slimeDark },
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
    { geo: box(0.22, 0.06, 0.06), position: [0, 1.56, 0.12], color: C.gold },
    { geo: cone(0.05, 0.2, 4), position: [0, 1.62, 0.02], color: C.gold },
    { geo: ico(0.08, 0), position: [0, 1.02, 0.3], color: C.ember, jitter: 0.1 },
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
    { geo: cyl(0.26, 0.26, 0.06, 8), position: [-0.42, 1.2, 0.02], rotation: [0, 0, Math.PI / 2], color: C.rust },
    { geo: box(0.34, 0.34, 0.08), position: [-0.42, 1.2, 0.06], color: C.leather },
    { geo: cone(0.09, 0.22, 4), position: [-0.2, 1.9, 0], rotation: [0, 0, 0.5], color: C.bone },
    { geo: box(0.14, 0.1, 0.05), position: [0, 1.32, 0.4], color: C.gold },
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
    { geo: cyl(0.36, 0.36, 0.07, 10), position: [-0.44, 1.16, 0.02], rotation: [0, 0, Math.PI / 2], color: C.leather },
    { geo: box(0.46, 0.07, 0.08), position: [-0.44, 1.16, 0.06], color: C.metal },
    { geo: box(0.4, 0.4, 0.08), position: [-0.44, 1.16, 0.03], color: 0x6b6a5c },
    { geo: ico(0.1, 0), position: [0.02, 1.72, 0.16], color: C.ice, jitter: 0.15 },
    { geo: box(0.16, 0.02, 0.16), position: [0.14, 1.9, 0], rotation: [0, 0.4, 0], color: C.gold },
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
    { geo: cone(0.12, 0.42, 4), position: [-0.68, 2.62, 0], rotation: [0, 0, -0.35], color: C.bone },
    { geo: cone(0.12, 0.42, 4), position: [0.68, 2.62, 0], rotation: [0, 0, 0.35], color: C.bone },
    { geo: cone(0.1, 0.34, 4), position: [-0.6, 2.5, -0.3], rotation: [0.5, 0, -0.4], color: C.bone },
    { geo: box(0.1, 1.1, 0.1), position: [-1.12, 2.2, 0.1], color: C.rust },
    { geo: box(0.34, 0.18, 0.34), position: [0, 2.9, 0.02], color: C.rust },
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
    { geo: ico(0.22, 0), position: [-0.4, 1.36, 0.42], color: C.moss, jitter: 0.2 },
    { geo: ico(0.18, 0), position: [0.52, 1.86, 0.4], color: C.moss, jitter: 0.2 },
    { geo: cone(0.16, 0.6, 4), position: [-0.72, 2.66, 0], rotation: [0, 0, -0.3], color: C.ice },
    { geo: cone(0.12, 0.44, 4), position: [0.74, 2.72, 0.1], rotation: [0, 0, 0.35], color: C.ice },
    { geo: ico(0.13, 0), position: [0.3, 2.2, 0.46], color: C.core, jitter: 0.1 },
    { geo: ico(0.1, 0), position: [-0.26, 1.7, 0.5], color: C.core, jitter: 0.1 },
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
    { geo: cone(0.18, 0.9, 4), position: [-1.0, 4.5, -0.2], rotation: [0.3, 0, -0.6], color: C.demonHorn },
    { geo: cone(0.18, 0.9, 4), position: [1.0, 4.5, -0.2], rotation: [0.3, 0, 0.6], color: C.demonHorn },
    { geo: box(0.3, 0.3, 0.3), position: [0, 3.9, 0.72], color: 0x2a1218 },
    { geo: ico(0.16, 0), position: [0, 3.9, 0.78], color: C.ember, jitter: 0.1 },
  ];
}

export const MONSTER_TYPES = {
  slime: {
    name: '슬라임', rank: 'small', xp: 9, score: 120, speed: 2.7, radius: 0.72, height: 1.1,
    attackRange: 1.9, windup: 0.55, bobAmp: 0.13, bobFreq: 3.4, build: slimeParts, boss: false,
    hp: 20, power: 44, attack: 6, gold: 6,
  },
  imp: {
    name: '임프', rank: 'small', xp: 11, score: 170, speed: 3.7, radius: 0.8, height: 1.65,
    attackRange: 2.0, windup: 0.5, bobAmp: 0.1, bobFreq: 5.0, build: impParts, boss: false,
    hp: 26, power: 70, attack: 8, gold: 8,
  },
  goblin: {
    name: '고블린', rank: 'medium', xp: 15, score: 260, speed: 3.1, radius: 0.95, height: 1.95,
    attackRange: 2.1, windup: 0.68, bobAmp: 0.07, bobFreq: 4.4, build: goblinParts, boss: false,
    hp: 46, power: 118, attack: 11, gold: 13,
  },
  skeleton: {
    name: '스켈레톤 전사', rank: 'medium', xp: 18, score: 310, speed: 2.8, radius: 0.95, height: 2.2,
    attackRange: 2.2, windup: 0.72, bobAmp: 0.07, bobFreq: 3.9, build: skeletonParts, boss: false,
    hp: 58, power: 150, attack: 12, gold: 15,
  },
  orc: {
    name: '오크', rank: 'large', xp: 26, score: 560, speed: 2.5, radius: 1.35, height: 3.1,
    attackRange: 2.6, windup: 0.86, bobAmp: 0.06, bobFreq: 3.2, build: orcParts, boss: false,
    hp: 130, power: 250, attack: 18, gold: 24,
  },
  golem: {
    name: '미니 골렘', rank: 'large', xp: 32, score: 760, speed: 1.9, radius: 1.35, height: 3.15,
    attackRange: 2.7, windup: 0.95, bobAmp: 0.05, bobFreq: 2.6, build: golemParts, boss: false,
    hp: 165, power: 330, attack: 20, gold: 30,
  },
  demon: {
    name: '거대 데몬', rank: 'boss', xp: 90, score: 2400, speed: 1.7, radius: 2.6, height: 6.4,
    attackRange: 4.4, windup: 1.15, bobAmp: 0.06, bobFreq: 2.0, build: demonParts, boss: true,
    hp: 520, power: 1000, attack: 36, gold: 130, souls: 12,
  },
};

/** 발광 코어 · 눈 — 실루엣 위에 얹혀 어두운 아레나에서도 몹이 또렷하게 읽힌다 */
export const MONSTER_GLOW = {
  slime: [{ p: [0, 0.62, 0.5], r: 0.1, c: 0xa8ffc0 }, { p: [0, 0.95, 0.1], r: 0.07, c: 0xd8ffe4 }],
  imp: [
    { p: [-0.1, 1.36, 0.24], r: 0.055, c: 0xffe066 }, { p: [0.1, 1.36, 0.24], r: 0.055, c: 0xffe066 },
    { p: [0, 1.02, 0.3], r: 0.09, c: 0xffc04a },
  ],
  goblin: [
    { p: [-0.11, 1.66, 0.23], r: 0.05, c: 0xff6a4a }, { p: [0.11, 1.66, 0.23], r: 0.05, c: 0xff6a4a },
    { p: [0.74, 1.62, 0.1], r: 0.08, c: 0xffa040 },
  ],
  skeleton: [
    { p: [-0.09, 2.03, 0.18], r: 0.055, c: 0x9fe8ff }, { p: [0.09, 2.03, 0.18], r: 0.055, c: 0x9fe8ff },
    { p: [0.02, 1.72, 0.16], r: 0.085, c: 0x6fd8ff },
  ],
  orc: [
    { p: [-0.14, 2.68, 0.3], r: 0.07, c: 0xff5a3a }, { p: [0.14, 2.68, 0.3], r: 0.07, c: 0xff5a3a },
    { p: [1.35, 2.45, 0.16], r: 0.1, c: 0xffb048 },
  ],
  golem: [
    { p: [0, 1.98, 0.52], r: 0.14, c: 0x8ff6ff }, { p: [-0.14, 2.82, 0.29], r: 0.06, c: 0x8ff6ff },
    { p: [0.14, 2.82, 0.29], r: 0.06, c: 0x8ff6ff }, { p: [0.3, 2.2, 0.46], r: 0.07, c: 0x6fe0ff },
  ],
  demon: [
    { p: [-0.28, 5.12, 0.5], r: 0.12, c: 0xffe066 }, { p: [0.28, 5.12, 0.5], r: 0.12, c: 0xffe066 },
    { p: [0, 3.62, 0.78], r: 0.2, c: 0xff8a3c }, { p: [0, 3.9, 0.78], r: 0.1, c: 0xffd45e },
    { p: [2.3, 3.9, 0.2], r: 0.14, c: 0xff7a2b },
  ],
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

    // 넉백 · 피격 연출 타이머
    if (m.knock) {
      gp.addScaledVector(m.knock, dt);
      m.knock.multiplyScalar(Math.pow(0.015, dt));
      if (m.knock.lengthSq() < 0.02) m.knock = null;
    }
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
    if (m.hitPulse > 0) m.hitPulse = Math.max(0, m.hitPulse - dt * 6);
    if (m.staggerCd > 0) m.staggerCd = Math.max(0, m.staggerCd - dt);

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

    // 경직 — 베인 몹은 잠깐 움찔하고 멈춘다
    if (m.state === 'stagger') {
      m.staggerT -= dt;
      gp.y = Math.sin(m.t * m.def.bobFreq + m.phase) * m.def.bobAmp;
      m.group.rotation.x = -0.18 * Math.max(0, m.staggerT / 0.3);
      m.group.rotation.z = Math.sin(m.t * 46) * 0.1 * Math.max(0, m.staggerT / 0.3);
      if (m.staggerT <= 0) {
        m.state = 'chase';
        m.group.rotation.x = 0;
        m.group.rotation.z = 0;
      }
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
        // 공격 예고 — 바닥에 붉은 장판이 차오르고, 가득 차면 타격이다
        m.state = 'windup';
        m.windT = m.def.windup;
        m.hitDone = false;
        world.telegraphs?.attach(m, { tx: playerPos.x, tz: playerPos.z, dur: m.def.windup });
        if (dist < 26) world.effects?.ring(gp.clone().setY(0.05), new THREE.Vector3(0, 1, 0), 0xff5a3a, 0.9 + m.def.radius, 0.22);
      }
    } else if (m.state === 'windup') {
      m.windT -= dt;
      const k = 1 - Math.max(0, m.windT) / m.def.windup;
      m.group.rotation.x = -0.35 * k;
      m.group.rotation.z = Math.sin(m.t * 26) * 0.04 * k;
      if (m.windT <= 0) {
        world.telegraphs?.forMonster(m, 'strike');
        m.state = 'lunge';
        m.lungeT = 0.3;
        m.lungeDir = { x: dx / dist, z: dz / dist };
        m.group.rotation.x = 0.25;
        world.effects.ring(gp.clone().setY(0.1), new THREE.Vector3(0, 1, 0), 0xff5a3c, 1.2 + m.def.radius, 0.25);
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

export const WAVE_TABLE = {
  1: [['slime', 4]],
  2: [['slime', 4], ['imp', 2]],
  3: [['imp', 3], ['slime', 3]],
  4: [['goblin', 2], ['imp', 3]],
  5: [['skeleton', 2], ['goblin', 2]],
  6: [['imp', 3], ['goblin', 3], ['skeleton', 2]],
  7: [['orc', 1], ['skeleton', 2], ['goblin', 2]],
  8: [['demon', 1], ['goblin', 2]],
  9: [['orc', 2], ['golem', 1], ['skeleton', 2]],
  10: [['golem', 2], ['orc', 2], ['imp', 3]],
  15: [['demon', 1], ['orc', 2], ['golem', 1]],
  20: [['demon', 2], ['golem', 2], ['orc', 3]],
};

function waveComp(n, trial = false) {
  let comp;
  if (WAVE_TABLE[n]) {
    comp = WAVE_TABLE[n].map(([t, c]) => [t, c]);
  } else {
    // 끝없이 이어지는 사냥: 웨이브가 오를수록 대형이 섞인다
    const tier = Math.min(5, Math.floor((n - 11) / 3));
    const big = ['orc', 'golem'][tier % 2];
    comp = [
      ['skeleton', 3],
      ['orc', 2 + tier],
      [big, 1 + Math.floor(tier / 2)],
      ...(n % 5 === 0 ? [['demon', 1 + Math.floor(tier / 4)]] : []),
    ];
  }
  if (trial) comp = comp.map(([t, c]) => [t, Math.max(1, Math.round(c * 1.35))]);
  return comp;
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
    this.mode = 'hunt';
    this.hpMul = 1;
    this.rewardMul = 1;
  }

  configure({ mode = 'hunt' } = {}) {
    this.mode = mode;
    this.hpMul = mode === 'trial' ? 1.3 : 1;
    this.rewardMul = mode === 'trial' ? 1.6 : 1;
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
        if (this.aliveCount() < 26) this.world.spawnMonster(type);
        this.spawnT = type === 'demon' ? 1.1 : 0.32;
      }
      return;
    }

    if (this.aliveCount() > 0) {
      this.cleared = false;
      if (this.waveT > 70) this.startWave(this.wave + 1); // 안전장치: 오래 걸리면 다음 웨이브
      return;
    }

    if (!this.cleared) {
      this.cleared = true;
      this.world.onWaveClear?.(this.wave);
      this.nextT = 1.8;
    }
    this.nextT -= dt;
    if (this.nextT <= 0) this.startWave(this.wave + 1);
  }

  startWave(n) {
    this.wave = n;
    this.world.currentWave = n;
    this.waveT = 0;
    this.cleared = false;
    const comp = waveComp(n, this.mode === 'trial');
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
