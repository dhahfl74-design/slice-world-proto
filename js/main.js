import * as THREE from 'three';
import { World } from './world.js';
import { Katana, BLADE_LEVELS, waveConfigFor } from './sword.js';
import { Sfx } from './audio.js';
import { UI } from './ui.js';
import { MONSTER_TYPES } from './monsters.js';
import { Forge } from './forge.js';
import {
  loadSave, writeSave, computeStats, addXp, xpNeed, xpProgress, recommendedCp,
  weaponCost, statCost, weaponTier, BOSS_TIERS, SKILL_DEFS, SENS_DEFS, fmt,
} from './progress.js';

/** 빌드 표식 — 라이브 배포 확인에 쓴다 */
const BUILD = 'v3-charge-sens-2026-11-29';

/* ------------------------------------------------------------------ *
 *  일도양단 — 투력 · 체력 · 대장간이 붙은 1인칭 3D 몬스터 사냥
 *  · 스와이프한 각도 그대로 HP를 깎고, 마지막 일격에 메쉬가 두 동강
 *  · 왼쪽 조이스틱을 밀면 시점도 그쪽으로 따라 돌아간다
 *  · 골드/영혼석 → 대장간 강화 → 투력 상승 → 더 센 웨이브
 * ------------------------------------------------------------------ */

window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message || e)));
window.addEventListener('unhandledrejection', (e) => window.__errors.push('promise: ' + String(e.reason)));

const clamp = THREE.MathUtils.clamp;
const $ = (id) => document.getElementById(id);
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* ---------------- renderer / scene ---------------- */
const canvasEl = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
const IS_TOUCH = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
const MAX_DPR = IS_TOUCH ? 1.5 : 2;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x151a2e, 0.0105);

function fovFor(w, h) {
  const aspect = w / h;
  return aspect > 1.9 ? 66 : 74;
}

const camera = new THREE.PerspectiveCamera(fovFor(window.innerWidth, window.innerHeight), window.innerWidth / window.innerHeight, 0.05, 1000);
camera.rotation.order = 'YXZ';
scene.add(camera);

const world = new World(scene, renderer, IS_TOUCH ? 'mid' : 'high');

const QUALITY_PARAM = new URLSearchParams(location.search).get('quality');
const perf = { acc: 0, n: 0, level: IS_TOUCH ? 'mid' : 'high', done: !!QUALITY_PARAM };
if (QUALITY_PARAM) {
  perf.level = QUALITY_PARAM;
  world.setQuality(QUALITY_PARAM);
  renderer.shadowMap.enabled = QUALITY_PARAM !== 'low';
}

function adaptQuality(raw) {
  // 시작 화면에서만 한 번 판단한다 — 게임 중 셰이더 재컴파일 히치를 만들지 않는다
  if (perf.done || G.mode !== 'menu') return;
  perf.acc += Math.max(0.008, raw);
  perf.n += 1;
  if (perf.acc < 3.5) return;
  const avg = perf.acc / perf.n;
  perf.acc = 0;
  perf.n = 0;
  if (avg < 0.04) { perf.done = true; return; }
  if (perf.level === 'high') {
    perf.level = 'mid';
    world.setQuality('mid');
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  } else if (perf.level === 'mid') {
    perf.level = 'low';
    world.setQuality('low');
    renderer.shadowMap.enabled = false;
    renderer.setPixelRatio(1);
    scene.environment = null;
    perf.done = true;
  } else {
    perf.done = true;
  }
}
const katana = new Katana(camera);
const sfx = new Sfx();
const ui = new UI();

/* ---------------- 저장 / 성장 ---------------- */
let save = loadSave();
let stats = computeStats(save);

const player = {
  pos: new THREE.Vector3(0, 0, 20),
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: -0.04,
  eye: 1.68,
  walk: 0,
  stagger: 0,
  hp: stats.maxHp,
  maxHp: stats.maxHp,
  iframe: 0,
  hitFlash: 0,
};

const G = {
  mode: 'menu',
  paused: false,
  runMode: 'hunt',
  runOpts: {},
  time: 0,
  kills: 0,
  combo: 0,
  comboT: 0,
  maxCombo: 0,
  score: 0,
  bossCuts: 0,
  wave: 1,
  gold: 0,
  souls: 0,
  levels: 0,
  overwhelms: 0,
  hits: 0,
  waveCd: 0,
  skillCd: { spin: 0, dash: 0 },
  startedAt: 0,
  lastCuts: [],
  lastKills: [],
  over: false,
};

let shake = 0;
let hitStop = 0;
let slowMo = 0;
let lookSwayX = 0;
let lookSwayY = 0;
let hintTimer = 0;
let saveTimer = 0;
let prevMode = 'menu';

const keys = new Set();
const drag = {
  active: false, id: null, lastX: 0, lastY: 0, dx: 0, dy: 0, dist: 0, points: [], t0: 0,
};
const lookDrag = { active: false, id: null, lastX: 0, lastY: 0, touch: false, dx: 0, dy: 0, dist: 0, points: [], t0: 0 };
const joy = {
  active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, mag: 0,
  heading: 0, lastAng: 0, hasGoal: false, auto: true,
};

const raycaster = new THREE.Raycaster();
raycaster.near = 0.1;
const ndc = new THREE.Vector2();

/* ---------------- helpers ---------------- */
function projectPoint(v3) {
  const p = v3.clone().project(camera);
  if (p.z > 1 || p.z < -1) return null;
  return {
    x: (p.x * 0.5 + 0.5) * window.innerWidth,
    y: (-p.y * 0.5 + 0.5) * window.innerHeight,
    front: p.z < 1,
  };
}

function distToSegment(p, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const wx = p.x - a.x;
  const wy = p.y - a.y;
  const len2 = vx * vx + vy * vy;
  let t = len2 > 0 ? (wx * vx + wy * vy) / len2 : 0;
  t = clamp(t, 0, 1);
  const dx = p.x - (a.x + vx * t);
  const dy = p.y - (a.y + vy * t);
  return Math.hypot(dx, dy);
}

function distToPolyline(p, pts) {
  let best = Infinity;
  if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const d = distToSegment(p, pts[i - 1], pts[i]);
    if (d < best) best = d;
  }
  return best;
}

function samplePoints(points, n) {
  if (points.length <= n) return points.slice();
  const out = [];
  for (let i = 0; i < n; i++) out.push(points[Math.round((i / (n - 1)) * (points.length - 1))]);
  return out;
}

function screenToNDC(x, y) {
  return ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
}

function queueSave(delay = 700) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => writeSave(save), delay);
}

/* ---------------- 감도 설정 ---------------- */
// 100% = 2026-11-28 이전의 기본 감도. 기본값은 45%로 낮춰 두었다.
function sens(key) {
  const v = save.settings && save.settings[key];
  const def = SENS_DEFS[key] ? SENS_DEFS[key].def : 45;
  return (typeof v === 'number' ? v : def) / 100;
}

function setSensitivity(key, value) {
  const d = SENS_DEFS[key];
  if (!d) return null;
  let v = Number(value);
  if (!Number.isFinite(v)) return null;
  v = Math.max(d.min, Math.min(d.max, Math.round(v / d.step) * d.step));
  save.settings[key] = v;
  writeSave(save);
  return v;
}

function resetSensitivity() {
  save.settings.look = SENS_DEFS.look.def;
  save.settings.joy = SENS_DEFS.joy.def;
  writeSave(save);
  return { ok: true, msg: `감도를 기본값(시점 ${SENS_DEFS.look.def}% · 조이스틱 ${SENS_DEFS.joy.def}%)으로 되돌렸다` };
}

/* ---------------- 검기 차지 (발도 일섬) ----------------
 * 예전의 '무기 +5 → 매 공격마다 자동 검기'는 없앴다.
 * 대장간 스킬에서 배운 뒤, 공격을 0.35초 이상 꾹 누르면 검이 빛나며 차지되고
 * 손을 떼는 순간 전방으로 관통 검기가 날아간다. 짧은 스와이프·탭은 그대로 일반 베기.
 */
const CHARGE_START = 0.35;   // 꾹 누르기 판정
const CHARGE_FULL = 1.0;     // 가득 차는 데 걸리는 추가 시간
const charge = {
  armed: false, active: false, t: 0, pct: 0, stage: 0, source: null, hintShown: false,
};

const _fwdTmp = new THREE.Vector3();
function cameraForward() {
  camera.getWorldDirection(_fwdTmp);
  return _fwdTmp;
}

function hasChargeSkill() {
  return !!(save.skills && save.skills.charge);
}

function beginHold(source) {
  if (G.mode !== 'play' || G.paused) return false;
  if (charge.armed || charge.active) return false;
  charge.armed = true;
  charge.active = false;
  charge.t = 0;
  charge.pct = 0;
  charge.stage = 0;
  charge.source = source;
  return true;
}

function clearCharge() {
  charge.armed = false;
  charge.active = false;
  charge.t = 0;
  charge.pct = 0;
  charge.stage = 0;
  charge.source = null;
  katana.setCharge(0, 0);
  ui.setCharge(0, 0);
}

function chargeTick(raw) {
  if (!charge.armed) return;
  charge.t += raw;
  if (!charge.active) {
    if (charge.t < CHARGE_START) return;
    if (!hasChargeSkill()) {
      if (!charge.hintShown) {
        charge.hintShown = true;
        ui.toast('꾹 누르기 검기 차지는 대장간 → 스킬에서 배운다', 1900);
      }
      return;
    }
    charge.active = true;
    charge.stage = 1;
    const p = camera.position.clone().addScaledVector(cameraForward(), 1.5);
    p.y = 1.15;
    world.effects.ring(p, new THREE.Vector3(0, 1, 0), stats.tier.aura, 1.5, 0.35);
    sfx.chargeStart(stats.tier.tier);
  }

  const pct = Math.min(1, (charge.t - CHARGE_START) / CHARGE_FULL);
  charge.pct = pct;
  const stage = pct >= 0.999 ? 3 : pct >= 0.55 ? 2 : 1;
  if (stage !== charge.stage) {
    charge.stage = stage;
    const p = camera.position.clone().addScaledVector(cameraForward(), 1.3 + stage * 0.35);
    p.y = 1.2;
    world.effects.ring(p, new THREE.Vector3(0, 1, 0), stage >= 3 ? 0xfff2c8 : stats.tier.aura, 1.2 + stage * 0.55, 0.3);
    sfx.chargeStep(stage);
    shake = Math.max(shake, 0.06 * stage);
  }
  katana.setCharge(pct, charge.stage);
  ui.setCharge(pct, charge.stage);
}

/** 손을 뗐을 때 — 차지 중이었으면 발사하고 true, 아니면 false(호출부가 일반 베기를 한다) */
function releaseHold(source) {
  if (!charge.armed || charge.source !== source) return false;
  const active = charge.active;
  const stage = charge.stage;
  clearCharge();
  if (active) {
    fireChargedWave(stage);
    return true;
  }
  return false;
}

/** 차지 단계(1~3)에 따라 커지고 세지는 관통 검기 */
function fireChargedWave(stage = 1) {
  if (!hasChargeSkill() || G.mode !== 'play') return null;
  const base = waveConfigFor(stats.tier.tier);
  const cfg = {
    ...base,
    radius: base.radius * (1.15 + 0.26 * (stage - 1)),
    range: stats.waveRange * (0.95 + 0.2 * (stage - 1)),
    pierce: stage >= 3 ? 99 : stage === 2 ? 9 : Math.max(4, base.pierce),
    powerMul: [1, 1, 1.6, 2.2][stage] || 1,
    sizeMul: 1.0 + 0.16 * (stage - 1),
    spawnDist: 5.4 + 0.6 * stage,
    color: stage >= 3 ? 0xfff2c8 : stage === 2 ? 0xffc04a : base.color,
    stage,
  };
  G.waveCd = 0.5;

  const origin = camera.position.clone();
  const fwd = cameraForward().clone();
  const dir = fwd.clone();
  let best = null;
  let bestScore = -1;
  for (const m of world.monsters) {
    if (!m.alive) continue;
    const c = m.group.position.clone();
    c.y += m.def.height * 0.5;
    const v = c.clone().sub(origin);
    const dist = v.length();
    if (dist > cfg.range + 6) continue;
    const dot = v.clone().normalize().dot(fwd);
    if (dot < Math.cos(THREE.MathUtils.degToRad(20))) continue;
    const score = dot - dist * 0.004;
    if (score > bestScore) {
      bestScore = score;
      best = v.normalize();
    }
  }
  if (best) dir.lerp(best, 0.5).normalize();

  // 발도 — 수평으로 그은 절단면
  const cutNormal = new THREE.Vector3(0, 1, 0);
  world.waveField.fire({
    origin, dir, quaternion: camera.quaternion.clone(), angle: 0, cfg, cutNormal,
  });

  const muzzle = origin.clone().addScaledVector(dir, cfg.spawnDist + 0.6);
  world.effects.ring(muzzle, dir, cfg.color, 1.1 + stage * 0.4, 0.42);
  world.effects.burst(muzzle, dir, 8 + stage * 5, 6 + stage * 2, 3);
  sfx.wave(cfg.color);
  sfx.chargeRelease(stage);
  katana.chargeRelease(1.8 + stage * 0.6);
  ui.flashScreen(0.16 + stage * 0.12);
  shake = Math.max(shake, 0.35 + stage * 0.35);
  hitStop = Math.max(hitStop, 0.03);
  if (stage >= 3) {
    ui.banner('발도 일섬', 'gold');
    slowMo = Math.max(slowMo, 0.16);
  }
  return cfg;
}

/* ---------------- 성장 UI 동기화 ---------------- */
function applyStats(fill = false) {
  stats = computeStats(save);
  player.maxHp = stats.maxHp;
  if (fill) player.hp = stats.maxHp;
  player.hp = Math.min(player.hp, player.maxHp);
  katana.setLevel(stats.tier.tier, true);
  katana.trail.setColor(stats.tier.trail);
  ui.setCp(stats.cp);
  ui.setPurse(save.gold, save.souls);
  ui.setLevel(save.level, stats.tier.name + ' +' + save.weapon);
  ui.setTrailColor(katana.trailColor);
  const xp = xpProgress(save);
  ui.setXp(xp.pct, Math.round(xp.pct) + '%', save.level >= 99 ? '최대 레벨' : `LV.${save.level + 1}까지 ${fmt(xp.need - save.xp)}`);
  ui.setHp(player.hp, player.maxHp);
  ui.setSkill('spin', { owned: save.skills.spin, cd: G.skillCd.spin, cdMax: SKILL_DEFS.spin.cd });
  ui.setSkill('dash', { owned: save.skills.dash, cd: G.skillCd.dash, cdMax: SKILL_DEFS.dash.cd });
  ui.setTitleSummary(save, stats);
}

function gainXpUi(amount) {
  const before = save.level;
  const ups = addXp(save, amount);
  if (ups > 0) {
    const oldHp = player.maxHp;
    applyStats(false);
    const gain = player.maxHp - oldHp;
    player.hp = Math.min(player.maxHp, player.hp + Math.max(0, gain) + player.maxHp * 0.18);
    ui.setHp(player.hp, player.maxHp);
    ui.banner('LV.' + save.level, 'gold');
    ui.toast(`사냥꾼 레벨 ${save.level} · 최대 HP +${Math.max(0, gain)}`, 1800);
    sfx.levelUp();
    ui.flashScreen(0.4);
    G.levels += ups;
    const rp = player.pos.clone();
    rp.y = 0.12;
    world.effects.ring(rp, new THREE.Vector3(0, 1, 0), stats.tier.aura, 3.4, 0.7);
    world.effects.burst(player.pos.clone().setY(1.1), new THREE.Vector3(0, 1, 0), 20, 6, 3);
    shake = Math.max(shake, 0.5);
  } else {
    const xp = xpProgress(save);
    ui.setXp(xp.pct, Math.round(xp.pct) + '%', save.level >= 99 ? '최대 레벨' : `LV.${save.level + 1}까지 ${fmt(Math.max(0, xp.need - save.xp))}`);
  }
  queueSave();
  if (before !== save.level) applyStats(false);
}

/* ---------------- 전투 ---------------- */
function rollDamage(m, source, powerMul = 1) {
  const crit = Math.random() * 100 < stats.crit;
  const base = stats.atk * (0.92 + Math.random() * 0.16);
  const comboMult = 1 + Math.min(0.4, G.combo * 0.012);
  const srcMult = source === 'wave' ? stats.wavePower * powerMul : source === 'skill' ? 1.15 : 1;
  const damage = base * (crit ? stats.critMult : 1) * comboMult * srcMult;
  return { damage, crit };
}

/** 몹 한 마리를 베었을 때의 전체 처리 (일반 베기 · 검기 · 스킬 공용) */
world.onHit = (m, point, normal, opts = {}) => {
  if (!m || !m.alive || G.mode !== 'play') return null;
  const source = opts.source || 'blade';
  const { damage, crit } = rollDamage(m, source, opts.powerMul || 1);
  const cpRatio = stats.cp / Math.max(1, m.power);
  const overwhelm = !m.def.boss && cpRatio >= 3;

  // 압도적 투력 — 첫 일격에 그대로 두 동강
  if (overwhelm) {
    G.overwhelms += 1;
    G.lastCuts.push(m.name);
    G.lastKills.push(m.name);
    const res = world.finishMonster(m, point, normal, { source, recut: true, overwhelm: true });
    const sp = projectPoint(point);
    if (sp) ui.popupAt(sp.x, sp.y - 16, '압도', 'gold');
    sfx.cut(1.1);
    shake = Math.max(shake, 0.45);
    hitStop = Math.max(hitStop, 0.05);
    return res;
  }

  const res = world.damageMonster(m, damage, point, normal);
  G.hits += 1;
  if (res) {
    const sp = projectPoint(point);
    if (sp) ui.damageAt(sp.x, sp.y, Math.round(res.damage), crit);
    if (crit) {
      sfx.crit();
      shake = Math.max(shake, 0.32);
      hitStop = Math.max(hitStop, 0.045);
      ui.pulseCrosshair();
    } else {
      sfx.hit(0.5);
      hitStop = Math.max(hitStop, 0.018);
      shake = Math.max(shake, 0.1);
    }
    ui.flashScreen(crit ? 0.16 : 0.05);
    ui.pulseCrosshair();
  }

  G.lastCuts.push(m.name);
  if (m.hp <= 0) {
    const fin = world.finishMonster(m, point, normal, { source, recut: true });
    if (fin) {
      G.lastKills.push(m.name);
      sfx.cut(m.def.boss ? 1.3 : 0.7);
      shake = Math.max(shake, 0.35 + m.def.radius * 0.14);
      hitStop = Math.max(hitStop, 0.06);
    }
  }
  return res;
};

world.onKill = (m, center, pieces, opts = {}) => {
  const def = m.def;
  G.kills += 1;
  G.combo += 1;
  G.comboT = 3.4;
  G.maxCombo = Math.max(G.maxCombo, G.combo);
  G.score += Math.round(def.score * (1 + (G.combo - 1) * 0.1));

  ui.setKills(G.kills);
  ui.setCombo(G.combo);
  ui.setBest(G.maxCombo);

  const dir = center.clone().sub(camera.position).normalize();
  world.effects.burst(center, dir, def.boss ? 40 : Math.round(10 + def.radius * 8), 5 + def.radius * 2.2, def.boss ? 3 : 0);
  world.effects.ring(center, dir, def.boss ? 0xff6a2b : 0xffd8a0, 0.6 + def.radius * 0.55, 0.28);
  for (let i = 0; i < (def.boss ? 3 : 1); i++) {
    world.effects.ring(center, new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize(), 0xffb648, 1.6 + def.radius, 0.4);
  }
  ui.pulseCrosshair();
  ui.flashScreen(def.boss ? 0.5 : 0.1);

  // 드롭 — 골드 / 영혼석 / 회복 구슬
  const goldValue = Math.max(1, Math.round((m.gold || def.gold) * (1 + G.combo * 0.02)));
  world.drops.spawn(center.clone(), 'gold', goldValue);
  if (goldValue > 22) world.drops.spawn(center.clone(), 'gold', Math.round(goldValue * 0.6));
  const soulChance = def.boss ? 1 : def.rank === 'large' ? 0.12 : 0.02;
  if ((m.souls > 0) || Math.random() < soulChance) {
    world.drops.spawn(center.clone(), 'soul', Math.max(1, m.souls || 1));
  }
  if (G.runMode !== 'trial' && Math.random() < 0.14) world.drops.spawn(center.clone(), 'heal', 1);

  sfx.cut(def.boss ? 1.2 : 0.4 + def.radius * 0.2);
  gainXpUi(Math.round(def.xp * (1 + G.combo * 0.03) * (G.runMode === 'trial' ? 1.25 : 1)));

  if (def.boss) {
    G.bossCuts += 1;
    G.score += 3000;
    slowMo = 1.5;
    shake = Math.max(shake, 2.2);
    ui.flashScreen(0.95);
    sfx.boom();
    ui.banner('일도양단', 'boss');
    ui.toast(`${m.name} 두 동강! +3,000`, 2200);
    ui.hideBoss();
    if (opts.tier) {
      save.best.boss = Math.max(save.best.boss, opts.tier);
      queueSave(0);
    }
    if (G.runMode === 'boss') setTimeout(() => endRun('boss-clear'), 1400);
  }
};

world.onPlayerHit = (m) => {
  if (player.iframe > 0 || G.mode !== 'play') return;
  const dmg = Math.max(1, Math.round(m.attack * (0.9 + Math.random() * 0.25)));
  player.hp = Math.max(0, player.hp - dmg);
  player.iframe = 0.85;
  player.hitFlash = 1;
  G.combo = 0;
  G.comboT = 0;
  ui.setCombo(0);
  ui.setHp(player.hp, player.maxHp);
  ui.damage(0.95);
  ui.flashScreen(0.2);
  shake = Math.max(shake, 1.2);
  sfx.hurt();
  const sp = projectPoint(player.pos.clone().setY(1.2));
  if (sp) ui.damageAt(sp.x, sp.y + 30, dmg, false);

  const away = player.pos.clone().sub(m.group.position);
  away.y = 0;
  if (away.lengthSq() < 0.001) away.set(0, 0, 1);
  away.normalize();
  player.vel.addScaledVector(away, 11);
  player.stagger = 0.3;

  if (player.hp <= 0) die();
  else if (player.hp / player.maxHp < 0.3) ui.toast('체력이 위험하다! 회복 구슬을 노려라', 1400);
};

world.onPickup = ({ kind, value, pos }) => {
  if (kind === 'gold') {
    save.gold += value;
    save.totals.gold += value;
    G.gold += value;
    ui.setPurse(save.gold, save.souls);
    ui.setTitleSummary(save, stats);
    queueSave();
  } else if (kind === 'soul') {
    save.souls += value;
    save.totals.souls += value;
    G.souls += value;
    ui.setPurse(save.gold, save.souls);
    ui.setTitleSummary(save, stats);
    queueSave();
    const sp = projectPoint(pos);
    if (sp) ui.popupAt(sp.x, sp.y, '◈ +' + value, 'violet');
    sfx.soul();
  } else if (kind === 'heal') {
    const heal = Math.round(player.maxHp * 0.1);
    player.hp = Math.min(player.maxHp, player.hp + heal);
    ui.setHp(player.hp, player.maxHp);
    const sp = projectPoint(pos);
    if (sp) ui.popupAt(sp.x, sp.y, '+' + heal, 'heal');
    sfx.heal();
  }
};

world.onWave = (n, comp) => {
  G.wave = n;
  ui.setWave(n, recommendedCp(n));
  if (G.runMode === 'trial') {
    ui.banner(`시련 ${n}층`, n % 5 === 0 ? 'boss' : '');
  } else if (n === 1) {
    ui.banner('사냥 개시');
  } else {
    ui.banner('WAVE ' + n);
  }
  const list = comp.map(([t, c]) => `${MONSTER_TYPES[t].name} ×${c}`).join(' · ');
  ui.toast(list, 1900);
  if (save.best.wave < n) {
    save.best.wave = n;
    if (G.runMode === 'trial') save.best.trial = Math.max(save.best.trial, n);
    queueSave();
  }
};

world.onWaveClear = (n) => {
  if (G.runMode === 'trial') {
    save.souls += 1;
    save.totals.souls += 1;
    G.souls += 1;
    ui.setPurse(save.gold, save.souls);
    ui.toast(`${n}층 돌파 · ◈ +1`, 1500);
    queueSave();
  } else {
    const heal = Math.round(player.maxHp * 0.15);
    player.hp = Math.min(player.maxHp, player.hp + heal);
    ui.setHp(player.hp, player.maxHp);
    const soulGain = n % 5 === 0 ? 3 : 1;
    save.souls += soulGain;
    save.totals.souls += soulGain;
    G.souls += soulGain;
    ui.setPurse(save.gold, save.souls);
    ui.toast(`웨이브 클리어 · HP +${heal} · ◈ +${soulGain}`, 1400);
    queueSave();
  }
};

world.onBoss = (m) => {
  ui.showBoss(m.name);
  ui.setBossPct(1, m.hp, m.maxHp);
  ui.banner('BOSS · ' + m.name, 'boss');
  sfx.boom();
  shake = Math.max(shake, 1.2);
  const gap = Math.round(stats.cp - m.power);
  ui.toast(gap >= 0 ? `보스 투력 ${fmt(m.power)} · 내 투력이 ${fmt(gap)} 앞선다` : `보스 투력 ${fmt(m.power)} · ${fmt(-gap)} 부족! 여러 번 베어야 한다`, 2200);
};

/* ---------------- 베기 → 타격 ---------------- */
function gatherHits(points) {
  const hits = [];
  const seen = new Set();
  const meshes = world.hitMeshes();
  raycaster.far = 95;
  for (const p of points) {
    raycaster.setFromCamera(screenToNDC(p.x, p.y), camera);
    const res = raycaster.intersectObjects(meshes, false);
    for (const r of res) {
      const owner = r.object.userData.owner;
      if (!owner || seen.has(owner)) continue;
      seen.add(owner);
      hits.push({ object: r.object, point: r.point, distance: r.distance, owner });
    }
  }
  return hits;
}

function assistHit(points) {
  const camPos = camera.position;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);

  const cands = [];
  for (const m of world.monsters) {
    if (!m.alive) continue;
    const c = m.group.position.clone();
    c.y += m.def.height * 0.5;
    cands.push({ owner: m, mesh: m.mesh, center: c, radius: m.def.radius * 1.15, monster: true });
  }
  for (const f of world.fragments) {
    if (f.size < world.minFragmentSize) continue;
    cands.push({ owner: f, mesh: f.meshes[0], center: f.group.position.clone(), radius: f.size, monster: false });
  }

  for (const c of cands) {
    c.dist = c.center.distanceTo(camPos);
    c.front = c.center.clone().sub(camPos).dot(fwd);
    if (c.front <= 0) c.dist = Infinity;
  }
  cands.sort((a, b) => a.dist - b.dist);

  for (const c of cands) {
    if (c.dist > 60) continue;
    const p = projectPoint(c.center);
    if (!p) continue;
    let d = distToPolyline(p, points);
    let topY = p.y;
    let botY = p.y;
    for (let k = 1; k <= 3; k++) {
      const up = projectPoint(c.center.clone().add(new THREE.Vector3(0, c.radius * (k / 2), 0)));
      const dn = projectPoint(c.center.clone().add(new THREE.Vector3(0, -c.radius * (k / 2), 0)));
      if (up) { d = Math.min(d, distToPolyline(up, points)); topY = Math.min(topY, up.y); }
      if (dn) { d = Math.min(d, distToPolyline(dn, points)); botY = Math.max(botY, dn.y); }
    }
    const screenR = Math.max(8, (botY - topY) * 0.5);
    const generous = c.monster ? 54 + screenR * 0.5 : 40 + screenR * 0.35;
    if (d <= generous) {
      return { object: c.mesh, point: c.center.clone(), distance: c.dist, owner: c.owner };
    }
    if (c.monster && c.dist < 5 && c.front > c.dist * 0.5 && d <= screenR + 210) {
      return { object: c.mesh, point: c.center.clone(), distance: c.dist, owner: c.owner };
    }
  }
  return null;
}

function chooseTargets(hits) {
  if (!hits.length) return [];
  hits.sort((a, b) => a.distance - b.distance);
  const primary = hits[0];
  const out = [primary];
  for (let i = 1; i < hits.length && out.length < 4; i++) {
    const h = hits[i];
    if (h.distance - primary.distance > 12) continue;
    if (h.point.distanceTo(primary.point) > 16) continue;
    out.push(h);
  }
  return out;
}

function planeNormalFromSwipe(dxPx, dyPx) {
  const len = Math.hypot(dxPx, dyPx) || 1;
  const sx = dxPx / len;
  const sy = dyPx / len;
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const aspect = window.innerWidth / window.innerHeight;
  const dirCam = new THREE.Vector3(sx * tanHalf * aspect, -sy * tanHalf, -1).normalize();
  const nCam = new THREE.Vector3().crossVectors(dirCam, new THREE.Vector3(0, 0, -1));
  if (nCam.lengthSq() < 1e-6) nCam.set(0, 1, 0);
  return nCam.normalize().applyQuaternion(camera.quaternion).normalize();
}

function performSlash(dxPx, dyPx, pts, opts = {}) {
  if (G.mode !== 'play' || G.paused) return;
  const len = Math.hypot(dxPx, dyPx);
  G.slashDebug = { dx: Math.round(dxPx), dy: Math.round(dyPx), len: Math.round(len) };
  if (len < 6) return;

  scene.updateMatrixWorld(true);

  const dirX = dxPx / len;
  const dirY = -dyPx / len;
  katana.slash(dirX, dirY, 0.7 + stats.tier.tier * 0.2);
  sfx.slash(0.45 + stats.tier.tier * 0.2);

  let points = pts && pts.length ? pts : drag.points.slice();
  if (!points.length) {
    points = [
      { x: window.innerWidth * 0.3, y: window.innerHeight * 0.5 },
      { x: window.innerWidth * 0.7, y: window.innerHeight * 0.5 },
    ];
  }
  const samples = samplePoints(points, 18);

  const hits = gatherHits(samples);
  const assist = assistHit(samples);
  if (assist) {
    const dupe = hits.some((h) => h.owner === assist.owner);
    if (!dupe && (!hits.length || assist.distance < hits[0].distance - 0.5)) hits.unshift(assist);
  }
  const targets = chooseTargets(hits);
  const n = planeNormalFromSwipe(dxPx, dyPx);

  G.lastCuts = [];
  G.lastKills = [];
  for (const t of targets) {
    const owner = t.owner || (t.object && world.ownerOfMesh(t.object));
    if (!owner) continue;

    if (owner.kind === 'fragment') {
      if (owner.size < world.minFragmentSize) {
        world.effects.burst(t.point, n, 6, 3.2, 1);
        continue;
      }
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, t.point);
      const res = world.sliceFragment(owner, plane);
      if (!res) {
        world.effects.burst(t.point, n, 6, 3.2, 1);
        continue;
      }
      G.lastCuts.push('파편');
      G.combo += 1;
      G.comboT = 3.4;
      G.maxCombo = Math.max(G.maxCombo, G.combo);
      G.score += Math.round(14 * G.combo);
      world.effects.burst(t.point, n, 8, 4.4, 3);
      world.effects.ring(t.point, n, 0xffb648, 2.0, 0.3);
      sfx.cut(0.35);
      shake = Math.max(shake, 0.13);
      hitStop = Math.max(hitStop, 0.03);
      ui.setCombo(G.combo);
      ui.setBest(G.maxCombo);
      continue;
    }

    if (owner.kind !== 'monster' || !owner.alive) continue;
    world.onHit(owner, t.point, n, { source: opts.source || 'blade' });
  }
}

/* ---------------- 액티브 스킬 ---------------- */
function useSkill(key) {
  if (G.mode !== 'play' || G.paused) return false;
  if (!save.skills[key]) {
    ui.toast(`${SKILL_DEFS[key].name}은(는) 대장간에서 영혼석으로 해금한다`, 1600);
    return false;
  }
  if (G.skillCd[key] > 0) return false;
  G.skillCd[key] = SKILL_DEFS[key].cd;

  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 0.001) fwd.set(0, 0, -1);
  fwd.normalize();

  if (key === 'spin') {
    const center = player.pos.clone().setY(1.0);
    const normal = new THREE.Vector3(Math.cos(player.yaw), 0.22, -Math.sin(player.yaw)).normalize();
    world.effects.ring(center, new THREE.Vector3(0, 1, 0), 0xffd45e, 7.4, 0.55);
    world.effects.ring(center, new THREE.Vector3(0, 0.3, 1).normalize(), 0xff8a3c, 5.5, 0.4);
    for (const m of world.monsters.slice()) {
      if (!m.alive) continue;
      const d = m.group.position.distanceTo(player.pos);
      if (d > 7.5) continue;
      world.onHit(m, m.group.position.clone().setY(m.def.height * 0.5), normal, { source: 'skill' });
    }
    katana.slash(1, 0, 4);
    sfx.spin();
    shake = Math.max(shake, 0.8);
    slowMo = Math.max(slowMo, 0.28);
    ui.banner('회전 베기', 'gold');
    ui.flashScreen(0.3);
    return true;
  }

  if (key === 'dash') {
    const start = player.pos.clone();
    const end = player.pos.clone().addScaledVector(fwd, 14);
    const limit = world.arenaRadius - 0.9;
    if (Math.hypot(end.x, end.z) > limit) {
      const k = limit / Math.hypot(end.x, end.z);
      end.x *= k;
      end.z *= k;
    }
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    const normal = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    if (normal.lengthSq() < 0.01) normal.set(1, 0, 0);
    for (let k = 0; k < 6; k++) {
      const p = new THREE.Vector3().lerpVectors(start, end, k / 5).setY(1.2);
      world.effects.burst(p, normal, 5, 4.5, 3);
      world.effects.ring(p, new THREE.Vector3(0, 1, 0), 0xffd45e, 1.8, 0.25);
    }
    for (const m of world.monsters.slice()) {
      if (!m.alive) continue;
      const rel = m.group.position.clone().sub(start);
      const along = rel.dot(fwd);
      if (along < -1 || along > 15) continue;
      const perp = rel.clone().addScaledVector(fwd, -along).setY(0).length();
      if (perp > 3.0 + m.def.radius) continue;
      world.onHit(m, m.group.position.clone().setY(m.def.height * 0.5), normal, { source: 'skill' });
    }
    player.pos.copy(end);
    camera.position.set(end.x, player.eye, end.z);
    katana.slash(0.2, -0.4, 4);
    sfx.dash();
    shake = Math.max(shake, 1.0);
    slowMo = Math.max(slowMo, 0.4);
    ui.banner('일섬', 'gold');
    ui.flashScreen(0.45);
    return true;
  }
  return false;
}

/* ---------------- run flow ---------------- */
function runLabel() {
  if (G.runMode === 'trial') return '시련 ' + G.wave + '층';
  if (G.runMode === 'boss') return '보스 도전';
  return 'WAVE ' + G.wave;
}

function startRun(mode = 'hunt', opts = {}) {
  applyStats(true);
  G.mode = 'play';
  G.paused = false;
  G.runMode = mode;
  G.runOpts = opts;
  G.time = 0;
  G.kills = 0;
  G.combo = 0;
  G.comboT = 0;
  G.maxCombo = 0;
  G.score = 0;
  G.bossCuts = 0;
  G.wave = 1;
  G.gold = 0;
  G.souls = 0;
  G.levels = 0;
  G.overwhelms = 0;
  G.hits = 0;
  G.waveCd = 0;
  G.skillCd.spin = 0;
  G.skillCd.dash = 0;
  G.startedAt = performance.now();
  G.lastCuts = [];
  G.lastKills = [];
  G.over = false;
  save.totals.runs += 1;
  clearCharge();

  world.reset();
  katana.clearTrail();
  player.pos.set(0, 0, 20);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.pitch = -0.04;
  player.stagger = 0;
  player.iframe = 0;
  player.hp = player.maxHp;

  ui.hideStart();
  ui.hideResult();
  ui.showHUD(true);
  ui.setKills(0);
  ui.setCombo(0);
  ui.setBest(0);
  ui.setWave(1, recommendedCp(1));
  ui.setRunTime(0);
  ui.setHp(player.hp, player.maxHp);
  ui.setCp(stats.cp);
  ui.setPurse(save.gold, save.souls);
  ui.hideBoss();
  ui.clearTrail();
  ui.hint.classList.remove('fade');
  ui.setHint(ui.isTouch
    ? '<b>왼쪽 조이스틱</b> 이동·시점 · <b>오른쪽 드래그</b> 시점 · <b>斬</b> 베기 · <b>0.35초 꾹</b> 검기 차지'
    : '<b>WASD</b> 이동 · <b>우클릭</b> 시점 · <b>좌클릭 드래그</b> 베기 · <b>Space</b> 베기 · <b>좌클릭/Space 꾹</b> 검기 차지 · <b>F</b> 회전 · <b>R</b> 일섬');
  hintTimer = 10;

  if (mode === 'boss') {
    const tier = BOSS_TIERS.find((b) => b.id === (opts.tier || 1)) || BOSS_TIERS[0];
    world.waves.configure({ mode: 'boss' });
    world.waves.hpMul = 1;
    world.currentWave = tier.wave;
    G.wave = tier.wave;
    ui.setWave(tier.wave, tier.cp);
    world.spawnBossFight({
      type: tier.map,
      name: tier.name,
      tier: tier.id,
      wave: tier.wave,
      hp: Math.round(tier.cp * 6),
      power: Math.round(tier.cp * 0.92),
      gold: tier.gold,
      souls: tier.souls,
      scale: tier.scale || 1,
    });
    world.waves.running = false;
  } else {
    world.waves.configure({ mode: mode === 'trial' ? 'trial' : 'hunt' });
    world.waves.running = true;
    world.waves.startWave(1);
  }

  sfx.start();
  ui.showRotateBadge(ui.isTouch && window.innerHeight > window.innerWidth);
  setTimeout(() => ui.showRotateBadge(false), 6000);
  applyStats(false);
  queueSave();
}

function endRun(reason = 'return') {
  if (G.mode !== 'play') return;
  clearCharge();
  G.mode = 'result';
  G.over = true;
  world.waves.running = false;
  ui.setCombo(0);
  ui.hideBoss();
  const secs = Math.max(1, Math.round((performance.now() - G.startedAt) / 1000));
  const timeLabel = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
  const title = reason === 'dead' ? '쓰러졌다' : reason === 'boss-clear' ? '보스 격파!' : '귀환';
  ui.showResult({
    kills: G.kills,
    combo: G.maxCombo,
    boss: G.bossCuts,
    level: save.level,
    score: G.score,
    wave: G.wave,
    waveLabel: runLabel(),
    gold: G.gold,
    souls: G.souls,
    cp: stats.cp,
    timeLabel,
    title,
    sub: reason === 'dead'
      ? '모은 골드·영혼석은 그대로 남습니다. 대장간에서 강화하고 다시 도전하세요'
      : '모은 골드·영혼석은 그대로 남습니다',
  });
  if (reason === 'dead') sfx.death();
  queueSave(0);
}

function die() {
  player.hp = 0;
  ui.setHp(0, player.maxHp);
  ui.damage(1.3);
  shake = Math.max(shake, 2.4);
  slowMo = 1.2;
  endRun('dead');
}

/* ---------------- 대장간 ---------------- */
const forge = new Forge({
  getSave: () => save,
  onUpgradeWeapon: () => {
    if (save.weapon >= 20) return { ok: false, msg: '이미 최대 강화다' };
    const cost = weaponCost(save.weapon);
    if (save.gold < cost) return { ok: false, msg: `골드가 ${fmt(cost - save.gold)} 부족하다` };
    save.gold -= cost;
    save.weapon += 1;
    applyStats(false);
    writeSave(save);
    sfx.forge();
    return { ok: true, msg: `무기 +${save.weapon} 강화! 투력 ${fmt(stats.cp)}` };
  },
  onUpgradeWeaponMax: () => {
    let n = 0;
    let spent = 0;
    while (save.weapon < 20) {
      const cost = weaponCost(save.weapon);
      if (save.gold < cost) break;
      save.gold -= cost;
      save.weapon += 1;
      spent += cost;
      n += 1;
    }
    if (!n) return { ok: false, msg: `골드가 부족하다 (다음 강화 💰${fmt(weaponCost(save.weapon))})` };
    applyStats(false);
    writeSave(save);
    sfx.forge();
    return { ok: true, msg: `${n}단계 강화 → +${save.weapon} · 투력 ${fmt(stats.cp)} · 💰${fmt(spent)}` };
  },
  onUpgradeStat: (key) => {
    const lv = save.stats[key];
    if (lv >= 20) return { ok: false, msg: '이미 최대다' };
    const cost = statCost(key, lv);
    if (save.gold < cost) return { ok: false, msg: `골드가 ${fmt(cost - save.gold)} 부족하다` };
    save.gold -= cost;
    save.stats[key] = lv + 1;
    applyStats(false);
    writeSave(save);
    sfx.forge();
    return { ok: true, msg: `${key.toUpperCase()} 강화 완료 · 투력 ${fmt(stats.cp)}` };
  },
  onUnlockSkill: (key) => {
    if (save.skills[key]) return { ok: false, msg: '이미 해금했다' };
    const def = SKILL_DEFS[key];
    if (save.souls < def.cost) return { ok: false, msg: `영혼석이 ${def.cost - save.souls} 부족하다` };
    save.souls -= def.cost;
    save.skills[key] = true;
    applyStats(false);
    writeSave(save);
    sfx.levelUp();
    return { ok: true, msg: def.hold ? `${def.name} 해금! 공격을 0.35초 이상 꾹 누르면 발사된다` : `${def.name} 해금! ${def.key} 키로 사용` };
  },
  onEnter: (mode, tier) => {
    closeForge();
    startRun(mode || 'hunt', { tier });
    return { ok: true };
  },
  onClose: () => closeForge(),
  onSensitivityChange: (key, value) => setSensitivity(key, value),
  onSensitivityReset: () => resetSensitivity(),
  onReset: () => ({ ok: false, msg: '기록 초기화는 지원하지 않는다' }),
});

function openForge(tab) {
  clearCharge();
  if (G.mode === 'play') {
    prevMode = 'play';
    G.paused = true;
  } else {
    prevMode = G.mode;
  }
  G.mode = 'forge';
  ui.showHUD(G.mode === 'forge' && prevMode === 'play');
  forge.open(tab);
}

function closeForge() {
  forge.close();
  if (prevMode === 'play' && !G.over) {
    G.mode = 'play';
    G.paused = false;
    prevMode = 'play';
  } else if (prevMode === 'result') {
    G.mode = 'result';
    ui.showHUD(false);
  } else {
    G.mode = 'menu';
    G.over = true;
    ui.showHUD(false);
    ui.showStart();
  }
  applyStats(false);
}

/* ---------------- input ---------------- */
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyM') {
    const on = sfx.toggle();
    ui.toast(on ? '사운드 ON' : '사운드 OFF');
  }
  if (e.code === 'Escape') {
    if (G.mode === 'forge') closeForge();
    else if (G.mode === 'play') openForge();
  }
  if (e.code === 'KeyB' && G.mode === 'play') openForge();
  if (G.mode !== 'play' || G.paused) return;
  if (e.code === 'Space') beginHold('key');
  if (e.code === 'KeyF') useSkill('spin');
  if (e.code === 'KeyR') useSkill('dash');
});

function spaceSlash() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  performSlash(w * 0.5, 0, [
    { x: w * 0.22, y: h * 0.52 },
    { x: w * 0.5, y: h * 0.5 },
    { x: w * 0.78, y: h * 0.48 },
  ]);
}

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space') {
    // 짧게 눌렀으면 일반 베기, 꾹 누른 뒤 뗐으면 차지 검기
    const fired = releaseHold('key');
    if (!fired && G.mode === 'play' && !G.paused) spaceSlash();
  }
});
window.addEventListener('blur', () => { keys.clear(); clearCharge(); });
window.addEventListener('contextmenu', (e) => e.preventDefault());
canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());

canvasEl.addEventListener('pointerdown', (e) => {
  if (G.mode !== 'play' || G.paused) return;
  sfx.resume();
  if (e.pointerType === 'touch') ui.markTouch();

  const W = window.innerWidth;

  if (e.pointerType === 'touch' && e.clientX < W * 0.45 && !joy.active && !lookDrag.active) {
    joy.active = true;
    joy.id = e.pointerId;
    joy.ox = e.clientX;
    joy.oy = e.clientY;
    joy.x = 0;
    joy.y = 0;
    joy.mag = 0;
    joy.heading = player.yaw;
    joy.lastAng = 0;
    joy.hasGoal = true;
    joy.auto = true;
    ui.setJoystick(true, joy.ox, joy.oy, 0, 0);
    return;
  }

  if (e.button === 2) {
    lookDrag.active = true;
    lookDrag.id = e.pointerId;
    lookDrag.lastX = e.clientX;
    lookDrag.lastY = e.clientY;
    lookDrag.touch = false;
    joy.hasGoal = false;
    return;
  }

  if (e.pointerType === 'touch') {
    if (lookDrag.active) return;
    lookDrag.active = true;
    lookDrag.id = e.pointerId;
    lookDrag.lastX = e.clientX;
    lookDrag.lastY = e.clientY;
    lookDrag.touch = true;
    lookDrag.dx = 0;
    lookDrag.dy = 0;
    lookDrag.dist = 0;
    lookDrag.points = [{ x: e.clientX, y: e.clientY }];
    lookDrag.t0 = performance.now();
    joy.hasGoal = false;
    joy.auto = false;
    ui.clearTrail();
    ui.addTrailPoint(e.clientX, e.clientY);
    return;
  }

  if (drag.active) return;
  drag.active = true;
  drag.id = e.pointerId;
  drag.lastX = e.clientX;
  drag.lastY = e.clientY;
  drag.dx = 0;
  drag.dy = 0;
  drag.dist = 0;
  drag.points = [{ x: e.clientX, y: e.clientY }];
  drag.t0 = performance.now();
  ui.clearTrail();
  ui.addTrailPoint(e.clientX, e.clientY);
  // 왼쪽 버튼을 꾹 누르고 있으면 검기 차지(스킬 해금 후) — 움직이면 스와이프 베기
  beginHold('mouse');
});

window.addEventListener('pointermove', (e) => {
  if (joy.active && e.pointerId === joy.id) {
    const dx = e.clientX - joy.ox;
    const dy = e.clientY - joy.oy;
    const max = Math.max(40, Math.min(64, Math.min(window.innerWidth, window.innerHeight) * 0.15));
    const len = Math.hypot(dx, dy) || 1;
    const raw = len / max;
    const mag = raw <= 0.14 ? 0 : Math.min(1, (raw - 0.14) / 0.86);
    joy.x = (dx / len) * mag;
    joy.y = (dy / len) * mag;
    joy.mag = mag;
    ui.setJoystick(true, joy.ox, joy.oy, joy.x, joy.y);

    // 조이스틱이 향한 쪽으로 시점이 따라 돌아간다 (방향을 틀 때마다 목표 갱신)
    const ang = Math.atan2(joy.x, -joy.y);
    if (mag > 0.14 && Math.abs(wrapPi(ang - joy.lastAng)) > 0.16) {
      joy.heading = player.yaw - ang;
      joy.lastAng = ang;
      joy.hasGoal = true;
    }
    return;
  }

  if (lookDrag.active && e.pointerId === lookDrag.id) {
    const dx = e.clientX - lookDrag.lastX;
    const dy = e.clientY - lookDrag.lastY;
    lookDrag.lastX = e.clientX;
    lookDrag.lastY = e.clientY;
    player.yaw -= dx * (lookDrag.touch ? 0.0042 : 0.0035) * sens('look');
    player.pitch = clamp(player.pitch - dy * (lookDrag.touch ? 0.0036 : 0.003) * sens('look'), -1.15, 0.95);
    lookSwayX = clamp(lookSwayX + dx * 0.05, -1, 1);
    lookSwayY = clamp(lookSwayY + dy * 0.05, -1, 1);
    if (lookDrag.touch) {
      lookDrag.dx += dx;
      lookDrag.dy += dy;
      lookDrag.dist += Math.hypot(dx, dy);
      lookDrag.points.push({ x: e.clientX, y: e.clientY });
      if (lookDrag.points.length > 40) lookDrag.points.shift();
      ui.addTrailPoint(e.clientX, e.clientY);
    }
    return;
  }

  if (drag.active && e.pointerId === drag.id) {
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.dx += dx;
    drag.dy += dy;
    drag.dist += Math.hypot(dx, dy);
    drag.points.push({ x: e.clientX, y: e.clientY });
    if (drag.points.length > 40) drag.points.shift();
    ui.addTrailPoint(e.clientX, e.clientY);
    // 움직이기 시작하면 차지가 아니라 스와이프 베기다
    if ((charge.armed || charge.active) && charge.source === 'mouse' && drag.dist > 12) clearCharge();
  }
});

function endPointer(e) {
  if (joy.active && e.pointerId === joy.id) {
    joy.active = false;
    joy.id = null;
    joy.x = 0;
    joy.y = 0;
    joy.mag = 0;
    joy.hasGoal = false;
    joy.auto = true;
    ui.setJoystick(false, 0, 0, 0, 0);
    return;
  }
  if (lookDrag.active && e.pointerId === lookDrag.id) {
    const dur = performance.now() - lookDrag.t0;
    if (lookDrag.touch && lookDrag.dist > 55 && dur < 420) {
      performSlash(lookDrag.dx, lookDrag.dy, lookDrag.points.slice());
    }
    lookDrag.active = false;
    lookDrag.id = null;
    lookDrag.points = [];
    joy.auto = true;
    return;
  }
  if (drag.active && e.pointerId === drag.id) {
    drag.active = false;
    drag.id = null;
    const dur = performance.now() - drag.t0;
    const charged = releaseHold('mouse');
    if (!charged && drag.dist > 26 && dur < 1100) {
      performSlash(drag.dx, drag.dy, drag.points.slice());
    }
    drag.points = [];
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

if (ui.slashBtn) {
  let slashHold = false;
  const slashStrike = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const y = h * (0.46 + Math.random() * 0.08);
    ui.clearTrail();
    ui.addTrailPoint(w * 0.42, y + 70);
    ui.addTrailPoint(w * 0.5, y);
    ui.addTrailPoint(w * 0.58, y - 70);
    performSlash(w * 0.16, -0.02, [
      { x: w * 0.42, y: y + 70 },
      { x: w * 0.5, y },
      { x: w * 0.58, y: y - 70 },
    ]);
  };
  ui.slashBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (G.mode !== 'play' || G.paused) return;
    sfx.resume();
    slashHold = beginHold('slash');
    ui.slashBtn.classList.add('act');
  });
  ui.slashBtn.addEventListener('pointerup', (e) => {
    e.preventDefault();
    e.stopPropagation();
    ui.slashBtn.classList.remove('act');
    if (!slashHold) return;
    slashHold = false;
    // 짧은 탭 = 일반 베기, 꾹 누른 뒤 떼면 차지 검기 발사
    if (!releaseHold('slash')) slashStrike();
  });
  ui.slashBtn.addEventListener('pointercancel', () => {
    slashHold = false;
    clearCharge();
    ui.slashBtn.classList.remove('act');
  });
  ui.slashBtn.addEventListener('click', (e) => e.preventDefault());
}

for (const [key, btn] of Object.entries(ui.skillBtns)) {
  if (!btn) continue;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    useSkill(key);
    btn.classList.add('act');
    setTimeout(() => btn.classList.remove('act'), 120);
  });
}

/* ---------------- player / camera ---------------- */
function updatePlayer(dt) {
  const turn = 2.3 * sens('look');
  if (keys.has('ArrowLeft') || keys.has('KeyQ')) player.yaw += turn * dt;
  if (keys.has('ArrowRight') || keys.has('KeyE')) player.yaw -= turn * dt;
  if (keys.has('ArrowUp')) player.pitch = clamp(player.pitch + 1.5 * sens('look') * dt, -1.15, 0.95);
  if (keys.has('ArrowDown')) player.pitch = clamp(player.pitch - 1.5 * sens('look') * dt, -1.15, 0.95);

  let ix = 0;
  let iz = 0;
  if (keys.has('KeyW')) iz += 1;
  if (keys.has('KeyS')) iz -= 1;
  if (keys.has('KeyA')) ix -= 1;
  if (keys.has('KeyD')) ix += 1;

  if (player.stagger > 0) {
    player.stagger = Math.max(0, player.stagger - dt);
    ix = 0;
    iz = 0;
  }

  const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  let wish = new THREE.Vector3();

  if (joy.active && joy.mag > 0.08) {
    // 조이스틱 방향으로 시점 회전 (속도는 설정 감도 배율)
    if (joy.auto && joy.hasGoal) {
      const diff = wrapPi(joy.heading - player.yaw);
      player.yaw += diff * Math.min(1, dt * 9.5 * sens('joy'));
    }
    if (joy.hasGoal && joy.auto) {
      const hd = new THREE.Vector3(-Math.sin(joy.heading), 0, -Math.cos(joy.heading));
      wish.copy(hd).multiplyScalar(joy.mag);
    } else {
      wish.copy(forward).multiplyScalar(-joy.y * joy.mag).addScaledVector(right, joy.x * joy.mag);
    }
  } else {
    wish.copy(forward).multiplyScalar(iz).addScaledVector(right, ix);
    const mag = Math.hypot(wish.x, wish.z);
    if (mag > 1) wish.multiplyScalar(1 / mag);
  }

  const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 11.5 : 7.4;
  wish.multiplyScalar(speed);

  const accel = Math.min(1, dt * 11);
  player.vel.x += (wish.x - player.vel.x) * accel;
  player.vel.z += (wish.z - player.vel.z) * accel;
  player.pos.addScaledVector(player.vel, dt);

  const limit = world.arenaRadius - 0.7;
  const r = Math.hypot(player.pos.x, player.pos.z);
  if (r > limit) {
    player.pos.x *= limit / r;
    player.pos.z *= limit / r;
  }

  player.walk += player.vel.length() * dt;

  if (player.iframe > 0) player.iframe = Math.max(0, player.iframe - dt);
  if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt * 3);
  for (const k of Object.keys(G.skillCd)) if (G.skillCd[k] > 0) G.skillCd[k] = Math.max(0, G.skillCd[k] - dt);
}

function updateCamera(raw) {
  const speed = Math.hypot(player.vel.x, player.vel.z);
  const bob = Math.sin(player.walk * 2.2) * Math.min(0.05, speed * 0.007);
  const swayX = Math.sin(player.walk) * Math.min(0.02, speed * 0.003);

  shake = Math.max(0, shake - raw * 2.4);
  const s = shake * shake;
  const sx = (Math.random() - 0.5) * s * 0.035;
  const sy = (Math.random() - 0.5) * s * 0.035;
  const sz = (Math.random() - 0.5) * s * 0.02;

  const hurtDrop = player.hitFlash > 0 ? player.hitFlash * 0.06 : 0;
  camera.position.set(player.pos.x + swayX, player.eye + bob - hurtDrop, player.pos.z);
  camera.rotation.set(player.pitch + sx, player.yaw + sy, sz);

  lookSwayX *= Math.pow(0.02, raw);
  lookSwayY *= Math.pow(0.02, raw);
}

/* ---------------- HUD: 몹 HP 바 · 보스 바 ---------------- */
function updateBars() {
  const bars = [];
  const camPos = camera.position;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  let nearest = null;
  let nearestIdx = -1;
  let nd = Infinity;
  for (const m of world.monsters) {
    if (!m.alive) continue;
    const c = m.group.position.clone();
    c.y += m.def.height + 0.35;
    const dist = c.distanceTo(camPos);
    if (dist > 46) continue;
    if (c.clone().sub(camPos).dot(fwd) <= 0) continue;
    const p = projectPoint(c);
    if (!p) continue;
    const pct = m.hp / m.maxHp;
    bars.push({
      x: p.x, y: p.y,
      w: (m.def.radius * 46) / Math.max(0.6, dist * 0.12),
      pct,
      high: m.power > stats.cp,
      label: null,
    });
    if (dist < nd) { nd = dist; nearest = m; nearestIdx = bars.length - 1; }
  }
  if (nearest && nearestIdx >= 0) {
    bars[nearestIdx].label = `투력 ${fmt(nearest.power)}`;
  }
  ui.monsterBars = bars.slice(0, 30);

  const info = world.bossInfo();
  if (info) {
    ui.showBoss(info.name);
    ui.setBossPct(info.pct, info.hp, info.maxHp);
  } else if (!ui.bossbar.classList.contains('hidden')) {
    ui.hideBoss();
  }
}

/* ---------------- main loop ---------------- */
const clock = new THREE.Clock();
let fpsAcc = 0;
let fpsFrames = 0;

function animate() {
  requestAnimationFrame(animate);
  if (ui.frozen) {
    renderer.render(scene, camera);
    return;
  }
  G.frames = (G.frames || 0) + 1;
  const raw = Math.min(clock.getDelta(), 0.05);

  let scale = 1;
  if (hitStop > 0) {
    hitStop -= raw;
    scale = 0.14;
  }
  if (slowMo > 0) {
    slowMo -= raw;
    scale = Math.min(scale, 0.32);
  }
  const dt = raw * scale;
  G.timeDbg = { raw, scale, hitStop, slowMo };

  if (G.mode === 'play' && !G.paused) {
    G.time += raw;
    updatePlayer(dt);
    chargeTick(raw);
    ui.setRunTime(G.time);
    if (hintTimer > 0) {
      hintTimer -= raw;
      if (hintTimer <= 0) ui.fadeHint();
    }
  } else if (G.mode === 'menu') {
    const t = performance.now() * 0.00018;
    player.yaw = Math.sin(t) * 0.3;
    player.pitch = -0.03 + Math.sin(t * 1.7) * 0.02;
  }

  if (G.comboT > 0) {
    G.comboT -= raw;
    if (G.comboT <= 0) {
      G.combo = 0;
      ui.setCombo(0);
    }
  }
  if (G.waveCd > 0) G.waveCd -= raw;

  if (G.mode === 'play' && !G.paused) {
    world.update(dt, player.pos, player.yaw);
  } else if (G.mode === 'menu' || G.mode === 'result') {
    world.update(Math.min(raw, 0.033) * 0.35, player.pos, player.yaw);
  }

  katana.update(G.mode === 'play' && !G.paused ? dt : raw * 0.4, {
    moving: player.vel.lengthSq() > 1,
    lookDeltaX: lookSwayX,
    lookDeltaY: lookSwayY,
    enabled: true,
  });
  updateCamera(raw);

  if (G.mode === 'play' && !G.paused) {
    ui.setCp(stats.cp);
    ui.setSkill('spin', { owned: save.skills.spin, cd: G.skillCd.spin, cdMax: SKILL_DEFS.spin.cd });
    ui.setSkill('dash', { owned: save.skills.dash, cd: G.skillCd.dash, cdMax: SKILL_DEFS.dash.cd });
    updateBars();
  }
  adaptQuality(raw);
  ui.tick(raw);

  renderer.render(scene, camera);

  fpsAcc += raw;
  fpsFrames++;
  if (fpsAcc > 0.5) {
    ui.setFps(fpsFrames / fpsAcc);
    fpsAcc = 0;
    fpsFrames = 0;
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = fovFor(window.innerWidth, window.innerHeight);
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
  katana.root.scale.setScalar(camera.aspect < 0.85 ? 0.42 : 0.6);
});

async function tryLandscape() {
  if (!ui.isTouch) return;
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch (e) { /* iOS 사파리 등 미지원 — 세로 UI로 동작 */ }
}

/* ---------------- boot ---------------- */
$('startBtn').addEventListener('click', () => {
  tryLandscape();
  startRun('hunt');
});
$('trialBtn').addEventListener('click', () => {
  tryLandscape();
  startRun('trial');
});
$('bossBtn').addEventListener('click', () => {
  openForge('content');
});
$('forgeBtnTitle').addEventListener('click', () => openForge('weapon'));
$('retryBtn').addEventListener('click', () => startRun(G.runMode, G.runOpts));
$('forgeFromResult').addEventListener('click', () => openForge('weapon'));
$('homeBtn').addEventListener('click', () => {
  ui.hideResult();
  ui.showStart();
  ui.showHUD(false);
  G.mode = 'menu';
  G.over = true;
  applyStats(false);
});
$('forgeBtn').addEventListener('click', () => {
  if (G.mode === 'play') openForge('weapon');
});
$('settingsBtn').addEventListener('click', () => {
  if (G.mode === 'play' || G.mode === 'result' || G.mode === 'forge') openForge('settings');
});
$('settingsBtnTitle').addEventListener('click', () => openForge('settings'));
$('homeRunBtn').addEventListener('click', () => {
  if (G.mode === 'play') endRun('return');
});

ui.showHUD(false);
applyStats(false);
ui.setHint(ui.isTouch
  ? '<b>왼쪽 조이스틱</b> 이동·시점 · <b>오른쪽 드래그</b> 시점 · <b>斬 버튼</b> 베기 · <b>⚙</b> 감도'
  : '<b>WASD</b> 이동 · <b>우클릭</b> 시점 · <b>좌클릭 드래그</b> 베기 · <b>⚙</b> 감도');
requestAnimationFrame(animate);
katana.root.scale.setScalar(camera.aspect < 0.85 ? 0.42 : 0.6);
const loadingEl = $('loading');
setTimeout(() => loadingEl.classList.add('done'), 240);
setTimeout(() => loadingEl.remove(), 1400);

/* ---------------- debug hooks (자동 검증용) ---------------- */
window.__sliceWorld = {
  THREE,
  build: BUILD,
  scene,
  camera,
  renderer,
  world,
  katana,
  player,
  G,
  ui,
  forge,
  charge,
  joy,
  get save() { return save; },
  get stats() { return stats; },
  performSlash,
  startRun,
  endRun,
  useSkill,
  openForge,
  closeForge,
  setSensitivity,
  resetSensitivity,
  sensOf: (key) => sens(key),
  holdCharge(seconds = 0.5, source = 'mouse') {
    let ok = true;
    if (!charge.armed && !charge.active) ok = beginHold(source);
    else if (charge.source !== source) ok = false;
    if (ok) {
      // 시간을 나눠 넣어 실제 프레임처럼 단계가 올라가게 한다
      const steps = Math.max(1, Math.ceil(seconds / 0.05));
      for (let i = 0; i < steps; i++) chargeTick(seconds / steps);
    }
    return { ok, armed: charge.armed, active: charge.active, pct: +charge.pct.toFixed(3), stage: charge.stage, source: charge.source, t: +charge.t.toFixed(3) };
  },
  releaseCharge(source = 'mouse') { return releaseHold(source); },
  cancelCharge() { clearCharge(); return true; },
  fireChargedWave: (stage = 3) => fireChargedWave(stage),
  computeStats,
  recommendedCp,
  weaponCost,
  statCost,
  gainXp: (xp) => { gainXpUi(xp); return save.level; },
  aimMonster(filter = null) {
    const camPos = camera.position;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    let best = null;
    let bd = Infinity;
    for (const m of world.monsters) {
      if (!m.alive) continue;
      if (filter && m.type !== filter) continue;
      const c = m.group.position.clone();
      c.y += m.def.height * 0.5;
      if (c.clone().sub(camPos).dot(fwd) <= 0.5) continue;
      const d = c.distanceTo(camPos);
      if (d < bd) { bd = d; best = { m, c }; }
    }
    if (!best) return null;
    const p = projectPoint(best.c);
    if (!p) return null;
    return {
      type: best.m.type, name: best.m.name, dist: +bd.toFixed(1),
      x: Math.round(p.x), y: Math.round(p.y), pos: best.c.toArray().map((v) => +v.toFixed(2)),
      hp: best.m.hp, maxHp: best.m.maxHp, power: best.m.power,
    };
  },
  swipeMonster(angle = -0.35, span = 0.2, filter = null) {
    const info = this.aimMonster(filter);
    if (!info) return null;
    this.lookAt(info.pos[0], info.pos[1], info.pos[2]);
    const c = document.getElementById('gl');
    const mk = (t, px, py, id) => new PointerEvent(t, {
      clientX: px, clientY: py, pointerId: id, pointerType: 'mouse', button: 0, buttons: 1, bubbles: true, cancelable: true,
    });
    const half = Math.min(window.innerWidth, window.innerHeight) * span;
    const dx = Math.cos(angle) * half * 2;
    const dy = Math.sin(angle) * half * 2;
    const x0 = info.x - dx * 0.5;
    const y0 = info.y - dy * 0.5;
    c.dispatchEvent(mk('pointerdown', x0, y0, 7));
    for (let i = 1; i <= 12; i++) window.dispatchEvent(mk('pointermove', x0 + (dx * i) / 12, y0 + (dy * i) / 12, 7));
    window.dispatchEvent(mk('pointerup', x0 + dx, y0 + dy, 7));
    return { ...info, cuts: G.lastCuts, kills: G.kills, level: save.level, wave: G.wave };
  },
  stepWorld(seconds = 0.3, fixed = 1 / 60) {
    let t = 0;
    while (t < seconds) {
      updatePlayer(fixed);
      world.update(fixed, player.pos, player.yaw);
      t += fixed;
    }
    return { fragments: world.fragments.length, monsters: world.monsters.length };
  },
  movePlayer(dt = 1 / 60, steps = 1) {
    for (let i = 0; i < steps; i++) updatePlayer(dt);
    return { x: player.pos.x, z: player.pos.z, yaw: player.yaw, vel: player.vel.length() };
  },
  lookAt(x, y, z) {
    const dx = x - player.pos.x;
    const dz = z - player.pos.z;
    player.yaw = Math.atan2(-dx, -dz);
    const dist = Math.hypot(dx, dz);
    const h = y - player.eye;
    player.pitch = Math.atan2(h, dist);
    camera.position.set(player.pos.x, player.eye, player.pos.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    camera.updateMatrixWorld(true);
  },
  spawn(type, x, z, instant = true, opts = {}) {
    const m = world.spawnMonsterAt(type, x, z, { instant, ...opts });
    return m.name;
  },
  killAll() {
    for (const m of world.monsters.slice()) world.killSilently(m);
    world.waves.queue = [];
  },
  damagePlayer(n) {
    player.hp = Math.max(0, player.hp - n);
    ui.setHp(player.hp, player.maxHp);
    if (player.hp <= 0) die();
    return player.hp;
  },
  freeze(on = true) {
    G.paused = !!on;
    ui.setFrozen(!!on);
    return G.paused;
  },
  /** 검기 궤적·이펙트만 몇 프레임 진행 (스크린샷용) */
  fxStep(dt = 0.02, n = 6) {
    for (let i = 0; i < n; i++) {
      katana.update(dt, { moving: false, lookDeltaX: 0, lookDeltaY: 0 });
      world.effects.update(dt);
    }
    return true;
  },
  addGold(n) { save.gold += n; applyStats(false); writeSave(save); return save.gold; },
  addSouls(n) { save.souls += n; applyStats(false); writeSave(save); return save.souls; },
  setTime() { /* 타이머 없음 — 남겨둔 호환용 */ },
  setQuality(level) {
    perf.level = level;
    perf.done = true;
    world.setQuality(level);
    renderer.shadowMap.enabled = level !== 'low';
    renderer.setPixelRatio(level === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, level === 'mid' ? 1.5 : 2));
    if (level === 'low') scene.environment = null;
    else scene.environment = world.envMap;
  },
  quality: () => perf.level,
};
