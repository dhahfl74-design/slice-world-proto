import * as THREE from 'three';
import { World } from './world.js';
import { Katana, BLADE_LEVELS } from './sword.js';
import { Sfx } from './audio.js';
import { UI } from './ui.js';
import { TIER_INFO } from './props.js';

/* ------------------------------------------------------------------ *
 *  일도양단 — 1인칭 3D 메쉬 절단 프로토타입
 *  · 스와이프 방향 그대로 절단면이 생기는 실시간 메쉬 슬라이싱
 *  · 작게 시작해 검기를 모아 거신까지 베는 Smash & Grow 루프
 * ------------------------------------------------------------------ */

window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message || e)));
window.addEventListener('unhandledrejection', (e) => window.__errors.push('promise: ' + String(e.reason)));

const clamp = THREE.MathUtils.clamp;

/* ---------------- renderer / scene ---------------- */
const canvasEl = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1a1a2e, 0.0085);

const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 1000);
camera.rotation.order = 'YXZ';
scene.add(camera);

const world = new World(scene);
const katana = new Katana(camera);
const sfx = new Sfx();
const ui = new UI();

/* ---------------- state ---------------- */
const player = {
  pos: new THREE.Vector3(0, 0, 27),
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: -0.05,
  eye: 1.68,
  walk: 0,
};

const G = {
  mode: 'menu',
  free: false,
  time: 60,
  pieces: 0,
  combo: 0,
  comboT: 0,
  maxCombo: 0,
  power: 0,
  level: 1,
  score: 0,
  bossCuts: 0,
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
const lookDrag = { active: false, id: null, lastX: 0, lastY: 0 };
const joy = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };

const raycaster = new THREE.Raycaster();
raycaster.near = 0.1;
const ndc = new THREE.Vector2();

/* ---------------- helpers ---------------- */
function levelForPower(p) {
  return p >= 100 ? 4 : p >= 60 ? 3 : p >= 30 ? 2 : 1;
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
  for (let i = 0; i < n; i++) {
    out.push(points[Math.round((i / (n - 1)) * (points.length - 1))]);
  }
  return out;
}

function screenToNDC(x, y) {
  return ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
}

function rayHitsAt(x, y) {
  raycaster.far = 95;
  raycaster.setFromCamera(screenToNDC(x, y), camera);
  return world.raycastObjects(raycaster);
}

/* ---------------- run flow ---------------- */
function startRun(free = false) {
  G.mode = 'play';
  G.free = free;
  G.time = 60;
  G.pieces = 0;
  G.combo = 0;
  G.comboT = 0;
  G.maxCombo = 0;
  G.power = 0;
  G.level = 1;
  G.score = 0;
  G.bossCuts = 0;

  world.reset();
  katana.setLevel(1, true);
  player.pos.set(0, 0, 27);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.pitch = -0.05;

  ui.hideStart();
  ui.hideResult();
  ui.showHUD(true);
  ui.setLevel(1);
  ui.setPower(0, 1, BLADE_LEVELS[0].name);
  ui.setTrailColor(katana.trailColor);
  ui.setPieces(0);
  ui.setCombo(0);
  ui.setBest(0);
  if (G.free) {
    ui.timerEl.textContent = '∞';
    ui.timerEl.classList.remove('warn');
  } else {
    ui.setTimer(60);
  }
  ui.fadeHint(false);
  ui.hint.classList.remove('fade');
  ui.showBossBar(false);
  ui.setPowerTip('작은 것부터 베어 칼을 키우세요');

  sfx.start();
  hintTimer = 9;
}

function endRun() {
  G.mode = 'result';
  ui.showResult({
    pieces: G.pieces,
    combo: G.maxCombo,
    boss: G.bossCuts,
    score: G.score,
  });
  ui.setCombo(0);
}

function levelUp(newLevel) {
  G.level = newLevel;
  katana.setLevel(newLevel);
  ui.setLevel(newLevel);
  ui.setTrailColor(katana.trailColor);
  sfx.levelUp();
  ui.flashScreen(0.55);
  const cfg = BLADE_LEVELS[newLevel - 1];
  const unlocks = ['소품', '차량', '빌딩', '거신'];
  ui.banner(`LV.${newLevel} ${cfg.name}`);
  ui.toast(`${unlocks[newLevel - 1]} 절단 해금 · 검기가 칼을 키웠다`);
  const ringPos = player.pos.clone();
  ringPos.y = 1.2;
  world.effects.ring(ringPos, new THREE.Vector3(0, 1, 0), cfg.aura, 8, 0.8);
  shake = Math.max(shake, 0.6);
}

/* ---------------- swipe → slice ---------------- */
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

  // gather candidates, nearest first — the player means the closest thing under the blade
  const cands = [];
  for (const obj of world.objects) {
    if (!obj.alive || !obj.mesh) continue;
    const geo = obj.mesh.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const center = geo.boundingSphere.center.clone().applyMatrix4(obj.mesh.matrixWorld);
    center.y += geo.boundingSphere.radius * 0.35;
    cands.push({ owner: obj, mesh: obj.mesh, center, radius: geo.boundingSphere.radius });
  }
  for (const f of world.fragments) {
    if (f.size < world.minFragmentSize) continue;
    cands.push({ owner: f, mesh: f.meshes[0], center: f.group.position.clone(), radius: f.size });
  }

  for (const c of cands) {
    c.dist = c.center.distanceTo(camPos);
    if (c.center.clone().sub(camPos).dot(fwd) <= 0) c.dist = Infinity;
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
      const up = projectPoint(c.center.clone().add(new THREE.Vector3(0, c.radius * (k / 3), 0)));
      const dn = projectPoint(c.center.clone().add(new THREE.Vector3(0, -c.radius * (k / 3), 0)));
      if (up) { d = Math.min(d, distToPolyline(up, points)); topY = Math.min(topY, up.y); }
      if (dn) { d = Math.min(d, distToPolyline(dn, points)); botY = Math.max(botY, dn.y); }
    }
    const screenR = Math.max(6, (botY - topY) * 0.5);
    if (d <= 46 + screenR * 0.35) {
      return { object: c.mesh, point: c.center, distance: c.dist, owner: c.owner };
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
    if (h.distance - primary.distance > 10) continue;
    if (h.point.distanceTo(primary.point) > 14) continue;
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

function performSlash(dxPx, dyPx, pts) {
  if (G.mode !== 'play') return;
  const len = Math.hypot(dxPx, dyPx);
  G.slashDebug = { dx: Math.round(dxPx), dy: Math.round(dyPx), len: Math.round(len) };
  if (len < 6) return;

  // make sure every transform is current (headless/低fps runs can be a frame behind)
  scene.updateMatrixWorld(true);

  const dirX = dxPx / len;
  const dirY = -dyPx / len;
  katana.slash(dirX, dirY, 0.7 + G.level * 0.2);
  sfx.slash(0.5 + G.level * 0.22);

  let points = pts && pts.length ? pts : drag.points.slice();
  if (!points.length) {
    points = [
      { x: window.innerWidth * 0.3, y: window.innerHeight * 0.5 },
      { x: window.innerWidth * 0.7, y: window.innerHeight * 0.5 },
    ];
  }
  const samples = samplePoints(points, 17);

  let hits = gatherHits(samples);
  // Aim assist: the ray can slip past a thin trunk / pole and land on something far behind,
  // so also take the closest thing under the swipe when it is nearer than the ray hit.
  const assist = assistHit(samples);
  G.slashDebug = { ...(G.slashDebug || {}), assist: assist ? (assist.owner.def ? assist.owner.def.name : 'frag') : null,
                   assistD: assist ? +assist.distance.toFixed(1) : null };
  if (assist) {
    const dupe = hits.some((h) => h.owner === assist.owner);
    if (!dupe && (!hits.length || assist.distance < hits[0].distance - 0.5)) hits.unshift(assist);
  }
  const targets = chooseTargets(hits);
  G.slashDebug = { ...(G.slashDebug || {}), dx: Math.round(dxPx), dy: Math.round(dyPx), pts: points.length, hits: hits.length, targets: targets.length };
  if (!targets.length) return;

  const n = planeNormalFromSwipe(dxPx, dyPx);

  let cutAny = false;
  let blocked = null;
  G.lastCuts = [];

  for (const t of targets) {
    const owner = t.owner || (t.object && world.ownerOfMesh(t.object));
    if (!owner) continue;

    /* ---- already-broken piece: keep smashing it ---- */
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
      cutAny = true;
      G.lastCuts.push('파편');
      G.pieces += 1; // one shard replaced by two
      G.combo += 1;
      G.comboT = 2.8;
      G.maxCombo = Math.max(G.maxCombo, G.combo);
      G.power = Math.min(100, G.power + 2);
      G.score += Math.round(12 * G.combo);

      world.effects.burst(t.point, n, 8, 4.4, 3);
      world.effects.ring(t.point, n, 0xffb648, 2.0, 0.3);
      sfx.cut(0.35);
      shake = Math.max(shake, 0.14);
      hitStop = Math.max(hitStop, 0.03);
      ui.pulseCrosshair();
      ui.setPieces(G.pieces);
      ui.setCombo(G.combo);
      ui.setBest(G.maxCombo);
      const sp = projectPoint(t.point);
      if (sp) ui.popupAt(sp.x, sp.y, '+2', 'cyan');
      continue;
    }

    /* ---- intact prop ---- */
    const obj = owner;
    if (!obj.alive) continue;
    const need = TIER_INFO[obj.def.tier].need;
    if (G.power < need) {
      G.slashDebug.reason = 'blocked:' + obj.def.name;
      blocked = obj;
      world.hitBlocked(obj, t.point, n.clone().multiplyScalar(-1));
      continue;
    }

    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, t.point);
    const res = world.sliceObject(obj, plane);
    if (!res) {
      G.slashDebug.reason = 'graze:' + obj.def.name;
      world.effects.burst(t.point, n, 8, 3.5, 1);
      continue;
    }
    cutAny = true;
    G.lastCuts.push(obj.def.name);

    const tier = obj.def.tier;
    G.pieces += res.fragments;
    G.combo += 1;
    G.comboT = 2.8;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    const mult = 1 + Math.min(0.5, (G.combo - 1) * 0.04);
    const gain = Math.round(obj.def.power * mult);
    G.power = Math.min(100, G.power + gain);
    G.score += Math.round((14 + tier * 26) * G.combo);

    const size = 0.4 + tier * 0.5;
    world.effects.burst(t.point, n, 12 + tier * 8, 5 + tier * 2, tier >= 2 ? 3 : 0);
    world.effects.ring(t.point, n, tier >= 2 ? 0xffb648 : 0x9ff6ff, 3 + tier * 3.5, 0.45);
    sfx.cut(tier >= 2 ? 1 : 0.5);
    shake = Math.max(shake, 0.22 + tier * 0.42);
    hitStop = Math.max(hitStop, 0.055 + tier * 0.035);
    ui.flashScreen(0.18 + tier * 0.12);
    ui.pulseCrosshair();
    ui.setPieces(G.pieces);
    ui.setCombo(G.combo);
    ui.setBest(G.maxCombo);

    const sp = projectPoint(t.point);
    if (sp) ui.popupAt(sp.x, sp.y, `+${gain}`, tier >= 2 ? 'gold' : 'cyan');

    if (tier === 3) {
      G.bossCuts += 1;
      G.score += 5000;
      slowMo = 1.6;
      shake = 2.2;
      sfx.boom();
      ui.flashScreen(0.9);
      ui.banner('거 신 절 단');
      world.onBossCut();
      ui.showBossBar(false);
      ui.toast('거신이 두 동강 났다! +5,000');
    }
  }

  if (blocked && !cutAny) {
    const info = TIER_INFO[blocked.def.tier];
    sfx.block();
    ui.toast(`검기 ${info.need}% 필요 · ${info.name} 절단 불가`);
    ui.setPowerTip(`검기를 ${info.need}%까지 모으면 ${info.name}을(를) 벨 수 있습니다`);
  }

  const newLevel = levelForPower(G.power);
  if (newLevel > G.level) levelUp(newLevel);

  ui.setPower(G.power, G.level, BLADE_LEVELS[G.level - 1].name);
  if (G.power >= 60 && world.boss && world.boss.alive) ui.showBossBar(true, G.power / 100);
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
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());

canvasEl.addEventListener('pointerdown', (e) => {
  if (G.mode !== 'play') return;
  sfx.resume();
  if (e.pointerType === 'touch') ui.markTouch();

  // mobile: left third = virtual stick, elsewhere = swipe
  if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.42 && !joy.active) {
    joy.active = true;
    joy.id = e.pointerId;
    joy.ox = e.clientX;
    joy.oy = e.clientY;
    joy.x = 0;
    joy.y = 0;
    ui.setJoystick(true, joy.ox, joy.oy, 0, 0);
    return;
  }

  if (e.button === 2) {
    lookDrag.active = true;
    lookDrag.id = e.pointerId;
    lookDrag.lastX = e.clientX;
    lookDrag.lastY = e.clientY;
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
    const max = 52;
    const len = Math.hypot(dx, dy);
    const k = len > max ? max / len : 1;
    joy.x = (dx * k) / max;
    joy.y = (dy * k) / max;
    ui.setJoystick(true, joy.ox, joy.oy, joy.x, joy.y);
    return;
  }

  if (lookDrag.active && e.pointerId === lookDrag.id) {
    const dx = e.clientX - lookDrag.lastX;
    const dy = e.clientY - lookDrag.lastY;
    lookDrag.lastX = e.clientX;
    lookDrag.lastY = e.clientY;
    player.yaw -= dx * 0.0035;
    player.pitch = clamp(player.pitch - dy * 0.003, -1.15, 0.95);
    lookSwayX = clamp(lookSwayX + dx * 0.05, -1, 1);
    lookSwayY = clamp(lookSwayY + dy * 0.05, -1, 1);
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
    lookDrag.active = false;
    lookDrag.id = null;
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

  const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const wish = forward.multiplyScalar(iz).add(right.multiplyScalar(ix));
  const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 11.5 : 7.2;
  wish.multiplyScalar(speed);

  const accel = Math.min(1, dt * 11);
  player.vel.x += (wish.x - player.vel.x) * accel;
  player.vel.z += (wish.z - player.vel.z) * accel;
  player.pos.addScaledVector(player.vel, dt);

  const r = Math.hypot(player.pos.x, player.pos.z);
  if (r > 54) {
    player.pos.x *= 54 / r;
    player.pos.z *= 54 / r;
  }

  // mobile: ease the view toward the stick direction
  if (ui.isTouch && joy.active && mag > 0.45 && !drag.active) {
    const desired = Math.atan2(-wish.x, -wish.z);
    let diff = ((desired - player.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    player.yaw += diff * Math.min(1, dt * 1.6);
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
    scale = Math.min(scale, 0.3);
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
  if (G.mode === 'play' && G.power >= 60 && world.boss && world.boss.alive) {
    ui.showBossBar(true, G.power / 100);
  }

  world.update(dt);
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
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
});

/* ---------------- boot ---------------- */
document.getElementById('startBtn').addEventListener('click', () => startRun(false));
document.getElementById('retryBtn').addEventListener('click', () => startRun(false));
document.getElementById('freeBtn').addEventListener('click', () => startRun(true));

ui.showHUD(false);
ui.setPower(0, 1, BLADE_LEVELS[0].name);
ui.setLevel(1);
ui.setTrailColor(katana.trailColor);
requestAnimationFrame(animate);
setTimeout(() => document.getElementById('loading').classList.add('done'), 260);

/* ---------------- debug hooks (used by automated browser checks) ---------------- */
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
  levelForPower,
  /** Aim at an object of the given tier and perform a real swipe through its screen position. */
  sliceNearest(tier = 0, angle = -0.35) {
    const camPos = camera.position;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    let best = null;
    let bestD = Infinity;
    for (const obj of world.objects) {
      if (!obj.alive || !obj.mesh) continue;
      if (tier >= 0 && obj.def.tier !== tier) continue;
      const g = obj.mesh.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const c = g.boundingSphere.center.clone().applyMatrix4(obj.mesh.matrixWorld);
      c.y += g.boundingSphere.radius * 0.4;
      if (c.clone().sub(camPos).dot(fwd) <= 0.5) continue;
      const d = c.distanceTo(camPos);
      if (d < bestD) {
        bestD = d;
        best = { obj, center: c };
      }
    }
    if (!best) return null;
    const p = projectPoint(best.center);
    if (!p) return null;
    const half = Math.min(window.innerWidth, window.innerHeight) * 0.16;
    const dx = Math.cos(angle) * half * 2;
    const dy = Math.sin(angle) * half * 2;
    performSlash(dx, dy, [
      { x: p.x - dx * 0.5, y: p.y - dy * 0.5 },
      { x: p.x, y: p.y },
      { x: p.x + dx * 0.5, y: p.y + dy * 0.5 },
    ]);
    return { name: best.obj.def.name, tier: best.obj.def.tier };
  },
  /** Deterministic simulation stepping for automated checks (headless software GL is slow). */
  stepWorld(seconds = 0.3, fixed = 1 / 60) {
    let t = 0;
    while (t < seconds) {
      world.update(fixed);
      t += fixed;
    }
    return { fragments: world.fragments.length, alive: world.objects.filter((o) => o.alive).length };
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
};
