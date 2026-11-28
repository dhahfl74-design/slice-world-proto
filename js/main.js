import * as THREE from 'three';
import { World } from './world.js';
import { Katana, BLADE_LEVELS } from './sword.js';
import { Sfx } from './audio.js';
import { UI } from './ui.js';
import { MONSTER_TYPES } from './monsters.js';

/* ------------------------------------------------------------------ *
 *  일도양단 — 1인칭 3D 몬스터 사냥
 *  · 스와이프 방향 그대로 몹이 두 동강 나는 실시간 메쉬 슬라이싱
 *  · 몹을 베어 레벨업하면 검기가 날아가 멀리서도 몹을 가른다
 *  · 모바일 가로 모드: 왼쪽 조이스틱 · 오른쪽 시점 · 斬 버튼
 * ------------------------------------------------------------------ */

window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message || e)));
window.addEventListener('unhandledrejection', (e) => window.__errors.push('promise: ' + String(e.reason)));

const clamp = THREE.MathUtils.clamp;
const $ = (id) => document.getElementById(id);

/* ---------------- renderer / scene ---------------- */
const canvasEl = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1a1a2e, 0.0085);

function fovFor(w, h) {
  const aspect = w / h;
  return aspect > 1.9 ? 66 : 74;
}

const camera = new THREE.PerspectiveCamera(fovFor(window.innerWidth, window.innerHeight), window.innerWidth / window.innerHeight, 0.05, 1000);
camera.rotation.order = 'YXZ';
scene.add(camera);

const world = new World(scene);
const katana = new Katana(camera);
const sfx = new Sfx();
const ui = new UI();

/* ---------------- state ---------------- */
const player = {
  pos: new THREE.Vector3(0, 0, 20),
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: -0.04,
  eye: 1.68,
  walk: 0,
  stagger: 0,
};

const XP_TABLE = [0, 100, 300, 640];
const XP_MAX = 640;

const G = {
  mode: 'menu',
  free: false,
  time: 60,
  kills: 0,
  combo: 0,
  comboT: 0,
  maxCombo: 0,
  xp: 0,
  level: 1,
  score: 0,
  bossCuts: 0,
  wave: 1,
  waveCd: 0,
};

let shake = 0;
let hitStop = 0;
let slowMo = 0;
let lookSwayX = 0;
let lookSwayY = 0;
let hintTimer = 0;

const keys = new Set();
const drag = {
  active: false,
  id: null,
  lastX: 0,
  lastY: 0,
  dx: 0,
  dy: 0,
  dist: 0,
  points: [],
  t0: 0,
};
const lookDrag = { active: false, id: null, lastX: 0, lastY: 0, touch: false, dx: 0, dy: 0, dist: 0, points: [], t0: 0 };
const joy = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };

const raycaster = new THREE.Raycaster();
raycaster.near = 0.1;
const ndc = new THREE.Vector2();

/* ---------------- helpers ---------------- */
function levelForXp(xp) {
  return xp >= XP_TABLE[3] ? 4 : xp >= XP_TABLE[2] ? 3 : xp >= XP_TABLE[1] ? 2 : 1;
}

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

/* ---------------- XP / level ---------------- */
function updateXpUI() {
  const lvl = G.level;
  let pct;
  let next;
  if (lvl >= 4) {
    pct = 100;
    next = '최대 레벨 · 신검';
  } else {
    const lo = XP_TABLE[lvl - 1];
    const hi = XP_TABLE[lvl];
    pct = ((G.xp - lo) / (hi - lo)) * 100;
    next = `다음 LV.${lvl + 1}`;
  }
  ui.setXp(pct, Math.round(Math.max(0, Math.min(100, pct))) + '%', next);
}

function levelUp(newLevel) {
  G.level = newLevel;
  const cfg = BLADE_LEVELS[newLevel - 1];
  katana.setLevel(newLevel);
  ui.setLevel(newLevel, cfg.name);
  ui.setTrailColor(katana.trailColor);
  sfx.levelUp();
  ui.flashScreen(0.55);
  ui.banner(`LV.${newLevel} ${cfg.name}`, 'gold');
  if (cfg.wave) {
    ui.toast(`검기 해금 · 휘두르면 ${cfg.wave.label}가 날아갑니다`, 2400);
  } else {
    ui.toast('신검 각성 · 모든 것을 베어라', 2400);
  }
  const ringPos = player.pos.clone();
  ringPos.y = 0.12;
  const fwdRing = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  ringPos.addScaledVector(fwdRing, 2.6);
  world.effects.ring(ringPos, new THREE.Vector3(0, 1, 0), cfg.aura, 3.6, 0.8);
  world.effects.burst(ringPos.clone().setY(1.1), new THREE.Vector3(0, 1, 0), 26, 8, 3);
  shake = Math.max(shake, 0.7);
  updateXpUI();
}

function gainXp(amount) {
  G.xp = Math.min(XP_MAX, G.xp + amount);
  const lvl = levelForXp(G.xp);
  if (lvl > G.level) levelUp(lvl);
  else updateXpUI();
}

/* ---------------- world callbacks ---------------- */
world.onKill = (m, center, pieces, opts = {}) => {
  const def = m.def;
  G.kills += 1;
  G.combo += 1;
  G.comboT = 3.2;
  G.maxCombo = Math.max(G.maxCombo, G.combo);

  const mult = 1 + Math.min(0.9, (G.combo - 1) * 0.07);
  const xpGain = Math.round(def.xp * mult);
  G.score += Math.round(def.score * (1 + (G.combo - 1) * 0.1));

  ui.setKills(G.kills);
  ui.setCombo(G.combo);
  ui.setBest(G.maxCombo);

  const dir = center.clone().sub(camera.position).normalize();
  world.effects.burst(center, dir, Math.round(10 + def.radius * 8), 5 + def.radius * 2.2, def.boss ? 3 : 0);
  world.effects.ring(center, dir, def.boss ? 0xff6a2b : 0xffd8a0, 0.6 + def.radius * 0.55, 0.28);
  sfx.cut(def.boss ? 1.3 : 0.45 + def.radius * 0.25);
  ui.pulseCrosshair();
  ui.flashScreen(def.boss ? 0.5 : 0.12 + Math.min(0.2, def.radius * 0.1));

  if (opts.source !== 'wave') {
    shake = Math.max(shake, 0.2 + def.radius * 0.22);
    hitStop = Math.max(hitStop, 0.04 + def.radius * 0.02);
  }

  const sp = projectPoint(center);
  if (sp) ui.popupAt(sp.x, sp.y, `+${xpGain}`, def.boss ? 'gold' : (opts.source === 'wave' ? 'violet' : 'cyan'));

  if (def.boss) {
    G.bossCuts += 1;
    G.score += 3000;
    slowMo = 1.4;
    shake = Math.max(shake, 2.2);
    ui.flashScreen(0.95);
    sfx.boom();
    ui.banner('BOSS 절단', 'boss');
    ui.toast(`${def.name} 두 동강! +3,000`, 2200);
    ui.hideBoss();
  }

  gainXp(xpGain);
};

world.onPlayerHit = (m) => {
  G.combo = 0;
  G.comboT = 0;
  ui.setCombo(0);
  ui.damage(0.95);
  ui.flashScreen(0.18);
  shake = Math.max(shake, 1.15);
  sfx.hurt();
  const away = player.pos.clone().sub(m.group.position);
  away.y = 0;
  if (away.lengthSq() < 0.001) away.set(0, 0, 1);
  away.normalize();
  player.vel.addScaledVector(away, 10);
  player.stagger = 0.32;
  ui.toast(`${m.def.name}의 반격! 콤보 끊김`, 1300);
};

world.onWave = (n, comp) => {
  G.wave = n;
  ui.setWave(n);
  if (n === 1) {
    ui.banner('사냥 개시');
  } else {
    ui.banner('WAVE ' + n);
  }
  const list = comp.map(([t, c]) => `${MONSTER_TYPES[t].name} ×${c}`).join(' · ');
  ui.toast(list, 1900);
};

world.onBoss = (m) => {
  ui.banner('BOSS · ' + m.def.name, 'boss');
  sfx.boom();
  shake = Math.max(shake, 1.2);
  ui.toast('거대한 기척… 보스를 베어라', 1800);
};

/* ---------------- run flow ---------------- */
function startRun(free = false) {
  G.mode = 'play';
  G.free = free;
  G.time = 60;
  G.kills = 0;
  G.combo = 0;
  G.comboT = 0;
  G.maxCombo = 0;
  G.xp = 0;
  G.level = 1;
  G.score = 0;
  G.bossCuts = 0;
  G.wave = 1;
  G.waveCd = 0;
  G.bossShown = false;

  world.reset();
  katana.setLevel(1, true);
  player.pos.set(0, 0, 20);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.pitch = -0.04;
  player.stagger = 0;

  world.waves.running = true;
  ui.hideStart();
  ui.hideResult();
  ui.showHUD(true);
  ui.setLevel(1, BLADE_LEVELS[0].name);
  ui.setTrailColor(katana.trailColor);
  ui.setKills(0);
  ui.setCombo(0);
  ui.setBest(0);
  ui.setWave(1);
  ui.hideBoss();
  updateXpUI();

  if (G.free) {
    ui.timerEl.textContent = '∞';
    ui.timerEl.classList.remove('warn');
  } else {
    ui.setTimer(60);
  }
  ui.clearTrail();
  ui.hint.classList.remove('fade');
  ui.setHint(ui.isTouch
    ? '<b>왼쪽 조이스틱</b> 이동 · <b>오른쪽 드래그</b> 시점 · <b>斬 버튼</b> 베기'
    : '<b>WASD</b> 이동 · <b>우클릭 드래그</b> 시점 · <b>좌클릭 드래그</b> 베기 · <b>Space</b> 정면 베기');
  hintTimer = 9;

  sfx.start();
  ui.showRotateBadge(ui.isTouch && window.innerHeight > window.innerWidth);
  setTimeout(() => ui.showRotateBadge(false), 6500);
}

function endRun() {
  G.mode = 'result';
  ui.showResult({
    kills: G.kills,
    combo: G.maxCombo,
    boss: G.bossCuts,
    level: G.level,
    score: G.score,
    wave: G.wave,
  });
  ui.setCombo(0);
}

/* ---------------- slash → slice ---------------- */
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

/** 화면 스와이프 선 아래에서 가장 가까운 몹을 찾는다(정면 근접 몹 보정 포함). */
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
    // 코앞의 몹은 화면에서 살짝 벗어나도 벤다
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

function fireSwordWave(dxPx, dyPx, cutNormal) {
  const cfg = BLADE_LEVELS[G.level - 1].wave;
  if (!cfg || G.waveCd > 0) return null;
  G.waveCd = 0.18;

  const origin = camera.position.clone();
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);

  // 살짝 조준 보정: 정면 22° 안의 가장 가까운 몹 쪽으로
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
    if (dot < Math.cos(THREE.MathUtils.degToRad(22))) continue;
    const score = dot - dist * 0.004;
    if (score > bestScore) {
      bestScore = score;
      best = v.normalize();
    }
  }
  if (best) dir.lerp(best, 0.5).normalize();

  const angle = Math.atan2(-dyPx, dxPx);
  world.waveField.fire({
    origin,
    dir,
    quaternion: camera.quaternion.clone(),
    angle,
    cfg,
    cutNormal,
  });
  sfx.wave(cfg.color);
  return cfg;
}

function performSlash(dxPx, dyPx, pts) {
  if (G.mode !== 'play') return;
  const len = Math.hypot(dxPx, dyPx);
  G.slashDebug = { dx: Math.round(dxPx), dy: Math.round(dyPx), len: Math.round(len) };
  if (len < 6) return;

  scene.updateMatrixWorld(true);

  const dirX = dxPx / len;
  const dirY = -dyPx / len;
  katana.slash(dirX, dirY, 0.7 + G.level * 0.2);
  sfx.slash(0.45 + G.level * 0.2);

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
      G.comboT = 3.2;
      G.maxCombo = Math.max(G.maxCombo, G.combo);
      G.score += Math.round(14 * G.combo);
      world.effects.burst(t.point, n, 8, 4.4, 3);
      world.effects.ring(t.point, n, 0xffb648, 2.0, 0.3);
      sfx.cut(0.35);
      shake = Math.max(shake, 0.13);
      hitStop = Math.max(hitStop, 0.03);
      ui.setCombo(G.combo);
      ui.setBest(G.maxCombo);
      const sp = projectPoint(t.point);
      if (sp) ui.popupAt(sp.x, sp.y, '+파편', 'cyan');
      continue;
    }

    if (owner.kind !== 'monster' || !owner.alive) continue;
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, t.point);
    const res = world.sliceMonster(owner, plane, { source: 'blade' });
    if (res) G.lastCuts.push(owner.def.name);
  }

  // 레벨 2부터: 그은 각도 그대로 검기가 날아간다
  fireSwordWave(dxPx, dyPx, n);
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
  if (e.code === 'Space' && G.mode === 'play') {
    const w = window.innerWidth;
    const h = window.innerHeight;
    performSlash(w * 0.5, 0, [
      { x: w * 0.22, y: h * 0.52 },
      { x: w * 0.5, y: h * 0.5 },
      { x: w * 0.78, y: h * 0.48 },
    ]);
  }
  if (e.code === 'Enter' && G.mode === 'result') startRun(false);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('contextmenu', (e) => e.preventDefault());

canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());

canvasEl.addEventListener('pointerdown', (e) => {
  if (G.mode !== 'play') return;
  sfx.resume();
  if (e.pointerType === 'touch') ui.markTouch();

  const W = window.innerWidth;
  const H = window.innerHeight;

  // 모바일: 왼쪽 45% = 가상 조이스틱(터치한 곳이 중심)
  if (e.pointerType === 'touch' && e.clientX < W * 0.45 && !joy.active && !lookDrag.active) {
    joy.active = true;
    joy.id = e.pointerId;
    joy.ox = e.clientX;
    joy.oy = e.clientY;
    joy.x = 0;
    joy.y = 0;
    ui.setJoystick(true, joy.ox, joy.oy, 0, 0);
    return;
  }

  // 오른쪽 버튼(PC) = 시점 회전
  if (e.button === 2) {
    lookDrag.active = true;
    lookDrag.id = e.pointerId;
    lookDrag.lastX = e.clientX;
    lookDrag.lastY = e.clientY;
    lookDrag.touch = false;
    return;
  }

  // 모바일 오른쪽 = 시점 회전 + 빠른 스와이프면 그 각도로 베기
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
});

window.addEventListener('pointermove', (e) => {
  if (joy.active && e.pointerId === joy.id) {
    const dx = e.clientX - joy.ox;
    const dy = e.clientY - joy.oy;
    const max = Math.max(40, Math.min(64, Math.min(window.innerWidth, window.innerHeight) * 0.15));
    const len = Math.hypot(dx, dy) || 1;
    // 데드존(14%)을 부드럽게 넘긴다
    const raw = len / max;
    const mag = raw <= 0.14 ? 0 : Math.min(1, (raw - 0.14) / 0.86);
    joy.x = (dx / len) * mag;
    joy.y = (dy / len) * mag;
    ui.setJoystick(true, joy.ox, joy.oy, joy.x, joy.y);
    return;
  }

  if (lookDrag.active && e.pointerId === lookDrag.id) {
    const dx = e.clientX - lookDrag.lastX;
    const dy = e.clientY - lookDrag.lastY;
    lookDrag.lastX = e.clientX;
    lookDrag.lastY = e.clientY;
    player.yaw -= dx * (lookDrag.touch ? 0.0042 : 0.0035);
    player.pitch = clamp(player.pitch - dy * (lookDrag.touch ? 0.0036 : 0.003), -1.15, 0.95);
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
  }
});

function endPointer(e) {
  if (joy.active && e.pointerId === joy.id) {
    joy.active = false;
    joy.id = null;
    joy.x = 0;
    joy.y = 0;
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
    return;
  }
  if (drag.active && e.pointerId === drag.id) {
    drag.active = false;
    drag.id = null;
    const dur = performance.now() - drag.t0;
    if (drag.dist > 26 && dur < 1100) {
      performSlash(drag.dx, drag.dy, drag.points.slice());
    }
    drag.points = [];
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

/* 斬 버튼 */
if (ui.slashBtn) {
  const press = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (G.mode !== 'play') return;
    sfx.resume();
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
    ui.slashBtn.classList.add('act');
    setTimeout(() => ui.slashBtn.classList.remove('act'), 110);
  };
  ui.slashBtn.addEventListener('pointerdown', press);
  ui.slashBtn.addEventListener('click', (e) => e.preventDefault());
}

/* ---------------- player / camera ---------------- */
function updatePlayer(dt) {
  const turn = 2.3;
  if (keys.has('ArrowLeft') || keys.has('KeyQ')) player.yaw += turn * dt;
  if (keys.has('ArrowRight') || keys.has('KeyE')) player.yaw -= turn * dt;
  if (keys.has('ArrowUp')) player.pitch = clamp(player.pitch + 1.5 * dt, -1.15, 0.95);
  if (keys.has('ArrowDown')) player.pitch = clamp(player.pitch - 1.5 * dt, -1.15, 0.95);

  let ix = 0;
  let iz = 0;
  if (keys.has('KeyW')) iz += 1;
  if (keys.has('KeyS')) iz -= 1;
  if (keys.has('KeyA')) ix -= 1;
  if (keys.has('KeyD')) ix += 1;
  if (joy.active) {
    ix += joy.x;
    iz += -joy.y;
  }
  const mag = Math.hypot(ix, iz);
  if (mag > 1) {
    ix /= mag;
    iz /= mag;
  }
  if (player.stagger > 0) {
    player.stagger = Math.max(0, player.stagger - dt);
    ix = 0;
    iz = 0;
  }

  const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const wish = forward.multiplyScalar(iz).add(right.multiplyScalar(ix));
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

  camera.position.set(player.pos.x + swayX, player.eye + bob, player.pos.z);
  camera.rotation.set(player.pitch + sx, player.yaw + sy, sz);

  lookSwayX *= Math.pow(0.02, raw);
  lookSwayY *= Math.pow(0.02, raw);
}

/* ---------------- main loop ---------------- */
const clock = new THREE.Clock();
let fpsAcc = 0;
let fpsFrames = 0;

function animate() {
  requestAnimationFrame(animate);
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

  if (G.mode === 'play') {
    updatePlayer(dt);
    if (!G.free) {
      G.time -= raw;
      ui.setTimer(G.time);
      if (G.time <= 0) {
        G.time = 0;
        endRun();
      }
    }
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

  // 보스 바는 실제 보스 존재와 항상 동기화
  const bossOn = world.bossAlive();
  if (bossOn !== G.bossShown) {
    G.bossShown = bossOn;
    if (bossOn) {
      const boss = world.monsters.find((m) => m.alive && m.def.boss);
      if (boss) ui.showBoss(boss.def.name);
    } else {
      ui.hideBoss();
    }
  }

  world.update(dt, player.pos, player.yaw);
  katana.update(dt, { moving: player.vel.lengthSq() > 1, lookDeltaX: lookSwayX, lookDeltaY: lookSwayY });
  updateCamera(raw);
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
});

/* 가로 모드 고정 시도 — 지원하는 브라우저에서만, 실패해도 게임은 그대로 (배지/가로 레이아웃으로 대응) */
async function tryLandscape() {
  if (!ui.isTouch) return;
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch (e) { /* iOS 사파리·일반 탭 등 미지원 — 세로 대응 UI로 동작 */ }
}

/* ---------------- boot ---------------- */
$('startBtn').addEventListener('click', () => {
  tryLandscape();
  startRun(false);
});
$('retryBtn').addEventListener('click', () => startRun(false));
$('freeBtn').addEventListener('click', () => startRun(true));

ui.showHUD(false);
ui.setLevel(1, BLADE_LEVELS[0].name);
ui.setTrailColor(katana.trailColor);
ui.setXp(0, '0%', '다음 LV.2');
if (ui.isTouch) {
  ui.setHint('<b>왼쪽 조이스틱</b> 이동 · <b>오른쪽 드래그</b> 시점 · <b>斬 버튼</b> 베기');
}
requestAnimationFrame(animate);
setTimeout(() => $('loading').classList.add('done'), 260);

/* ---------------- debug hooks (자동 검증용) ---------------- */
window.__sliceWorld = {
  THREE,
  scene,
  camera,
  world,
  katana,
  player,
  G,
  ui,
  performSlash,
  startRun,
  endRun,
  levelForXp,
  gainXp,
  /** 가장 가까운 살아있는 몹을 바라보고 화면 좌표를 돌려준다 */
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
    return { type: best.m.type, name: best.m.def.name, dist: +bd.toFixed(1), x: Math.round(p.x), y: Math.round(p.y), pos: best.c.toArray().map((v) => +v.toFixed(2)) };
  },
  /** 몹을 향해 실제 포인터 스와이프를 보낸다 */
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
    return { ...info, cuts: G.lastCuts, kills: G.kills, level: G.level, wave: G.wave };
  },
  stepWorld(seconds = 0.3, fixed = 1 / 60) {
    let t = 0;
    while (t < seconds) {
      world.update(fixed, player.pos, player.yaw);
      t += fixed;
    }
    return { fragments: world.fragments.length, monsters: world.monsters.length };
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
  /** 테스트용: 지정한 위치에 몹 소환 */
  spawn(type, x, z, instant = true) {
    return world.spawnMonsterAt(type, x, z, { instant }).def.name;
  },
  setTime(t) { G.time = t; },
};
