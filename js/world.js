import * as THREE from 'three';
import { sliceGeometry } from './slicer.js';
import { buildProp, buildArena } from './props.js';
import { Effects } from './effects.js';
import { MONSTER_TYPES, monsterGeometry, updateMonsters, WaveDirector } from './monsters.js';
import { SwordWaveField } from './wave.js';

const GRAVITY = 26;
const MIN_FRAGMENT_SIZE = 0.22;
const MAX_FRAGMENTS = 110;
const ARENA_RADIUS = 24;
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

function makeArenaTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  const R = 512;

  const g = ctx.createRadialGradient(R, R, 40, R, R, R);
  g.addColorStop(0, '#3a4566');
  g.addColorStop(0.42, '#2e3852');
  g.addColorStop(0.85, '#232c42');
  g.addColorStop(1, '#1a2233');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);

  // 콘센트릭 링
  for (let i = 1; i <= 9; i++) {
    ctx.beginPath();
    ctx.arc(R, R, (R * i) / 9.5, 0, Math.PI * 2);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(111, 242, 255, 0.16)' : 'rgba(120, 170, 240, 0.08)';
    ctx.lineWidth = i % 3 === 0 ? 3 : 1.5;
    ctx.stroke();
  }

  // 방사형 금 / 룬
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(R + Math.cos(a) * R * 0.22, R + Math.sin(a) * R * 0.22);
    ctx.lineTo(R + Math.cos(a) * R * 0.96, R + Math.sin(a) * R * 0.96);
    ctx.strokeStyle = 'rgba(130, 180, 245, 0.07)';
    ctx.lineWidth = i % 6 === 0 ? 4 : 1.5;
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    const rr = R * 0.62;
    const x = R + Math.cos(a) * rr;
    const y = R + Math.sin(a) * rr;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(111, 242, 255, 0.10)';
    ctx.fillRect(-26, -5, 52, 10);
    ctx.fillRect(-5, -26, 10, 52);
    ctx.restore();
  }

  // 중앙 의식진 + 광열
  const core = ctx.createRadialGradient(R, R, 4, R, R, 120);
  core.addColorStop(0, 'rgba(150, 245, 255, 0.35)');
  core.addColorStop(0.5, 'rgba(90, 180, 255, 0.10)');
  core.addColorStop(1, 'rgba(60, 120, 220, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(R, R, 130, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(512, 512, 60, 512, 512, 720);
  g.addColorStop(0, '#26324a');
  g.addColorStop(0.55, '#1a2334');
  g.addColorStop(1, '#131a28');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.strokeStyle = 'rgba(96, 150, 220, 0.13)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    const p = (i / 8) * 1024;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 1024); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(1024, p); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(120, 190, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 32; i++) {
    const p = (i / 32) * 1024;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 1024); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(1024, p); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 20);
  tex.anisotropy = 4;
  return tex;
}

function makeSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#05060f');
  g.addColorStop(0.22, '#0c1030');
  g.addColorStop(0.36, '#241a45');
  g.addColorStop(0.44, '#5a2a52');
  g.addColorStop(0.481, '#b84a3e');
  g.addColorStop(0.5, '#ff9a4d');
  g.addColorStop(0.515, '#d9613c');
  g.addColorStop(0.56, '#2a1a2e');
  g.addColorStop(0.75, '#120e1c');
  g.addColorStop(1.0, '#0a0812');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 220; i++) {
    const y = Math.random() * 210;
    const a = 0.15 + Math.random() * 0.6 * (1 - y / 210);
    ctx.fillStyle = `rgba(210, 230, 255, ${a})`;
    ctx.fillRect(12 + Math.random() * 488, y, Math.random() < 0.2 ? 2 : 1, 1);
  }
  const sun = ctx.createRadialGradient(310, 258, 3, 310, 258, 130);
  sun.addColorStop(0, 'rgba(255, 245, 210, 0.95)');
  sun.addColorStop(0.1, 'rgba(255, 180, 110, 0.6)');
  sun.addColorStop(1, 'rgba(255, 110, 50, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.fragRoot = new THREE.Group();
    scene.add(this.root);
    scene.add(this.fragRoot);

    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    this.capMaterial = new THREE.MeshStandardMaterial({
      color: 0xffa23a,
      emissive: 0xff4400,
      emissiveIntensity: 1.6,
      roughness: 0.42,
      metalness: 0.25,
      side: THREE.DoubleSide,
      flatShading: true,
    });

    this.monsters = [];
    this.fragments = [];
    this.effects = new Effects(scene);
    this.waveField = new SwordWaveField(scene, this);
    this.waves = new WaveDirector(this);
    this.playerPos = new THREE.Vector3(0, 0, 20);
    this.playerYaw = 0;
    this.time = 0;
    this.hitCd = 0;

    /** main이 연결하는 훅 */
    this.onKill = null;
    this.onPlayerHit = null;
    this.onWave = null;
    this.onBoss = null;

    this.buildEnvironment();
    this.buildScenery();
  }

  buildEnvironment() {
    const scene = this.scene;

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(520, 40, 24),
      new THREE.MeshBasicMaterial({ map: makeSkyTexture(), side: THREE.BackSide, depthWrite: false, fog: false })
    );
    sky.rotation.y = 0.6;
    scene.add(sky);

    const groundTex = makeGroundTexture();
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900),
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1, metalness: 0.0, color: 0xffffff })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // 아레나 바닥 원
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(ARENA_RADIUS + 1.2, 96),
      new THREE.MeshStandardMaterial({ map: makeArenaTexture(), roughness: 0.9, metalness: 0.08 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.012;
    disc.receiveShadow = true;
    scene.add(disc);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(ARENA_RADIUS - 0.35, ARENA_RADIUS + 0.05, 128),
      new THREE.MeshBasicMaterial({ color: 0x6ff2ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    scene.add(ring);

    // 아레나 눈금
    const tickGeo = new THREE.BoxGeometry(0.16, 0.02, 0.9);
    const tickMat = new THREE.MeshBasicMaterial({ color: 0x6ff2ff, transparent: true, opacity: 0.16, depthWrite: false });
    const ticks = new THREE.InstancedMesh(tickGeo, tickMat, 48);
    const mat4 = new THREE.Matrix4();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      mat4.compose(
        new THREE.Vector3(Math.cos(a) * (ARENA_RADIUS - 1.1), 0.025, Math.sin(a) * (ARENA_RADIUS - 1.1)),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a),
        new THREE.Vector3(i % 4 === 0 ? 1.4 : 0.7, 1, i % 4 === 0 ? 1.4 : 0.7)
      );
      ticks.setMatrixAt(i, mat4);
    }
    scene.add(ticks);

    const hemi = new THREE.HemisphereLight(0x9fb6e8, 0x4a3a40, 1.55);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffc08a, 2.7);
    sun.position.set(34, 46, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 45;
    sun.shadow.camera.bottom = -45;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 160;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);
    this.sun = sun;

    const rim = new THREE.DirectionalLight(0x6b8bff, 0.9);
    rim.position.set(-30, 20, -40);
    scene.add(rim);
    scene.add(new THREE.AmbientLight(0x6a4a3a, 0.55));

    // 아레나 중앙의 푸른 의식 불꽃
    const core = new THREE.PointLight(0x6ff2ff, 40, 60, 2);
    core.position.set(0, 3, 0);
    scene.add(core);
    this.core = core;

    // 멀리 도시 실루엣
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    towerGeo.translate(0, 0.5, 0);
    const count = 80;
    const inst = new THREE.InstancedMesh(
      towerGeo,
      new THREE.MeshStandardMaterial({ color: 0x121a2c, roughness: 0.95, metalness: 0.1 }),
      count
    );
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 62 + Math.random() * 95;
      const w = 5 + Math.random() * 9;
      const h = 10 + Math.random() * 55;
      m.compose(
        new THREE.Vector3(Math.cos(ang) * r, 0, Math.sin(ang) * r),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI),
        new THREE.Vector3(w, h, w)
      );
      inst.setMatrixAt(i, m);
      color.setHex(0x101828).offsetHSL(0, 0, Math.random() * 0.06);
      inst.setColorAt(i, color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    scene.add(inst);
  }

  buildScenery() {
    this.scenery = new THREE.Group();
    this.root.add(this.scenery);
    const layout = buildArena();
    for (const item of layout) {
      const def = buildProp(item.type, item.params || {});
      const mesh = new THREE.Mesh(def.geometry, this.material);
      mesh.position.set(item.pos[0], item.pos[1] || 0, item.pos[2]);
      mesh.rotation.y = item.rotY || 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scenery.add(mesh);
    }
  }

  /* ---------------- 몬스터 ---------------- */

  spawnMonster(type) {
    const base = this.playerPos;
    // 몰려오는 몹은 대부분 플레이어 정면 쪽에서 등장한다(뒤통수 기습은 가끔)
    const fwdAng = Math.atan2(-Math.cos(this.playerYaw), -Math.sin(this.playerYaw));
    const flank = Math.random() < 0.22;
    const spread = flank ? 0.9 : 1.15;
    const ang = fwdAng + (flank ? Math.PI + (Math.random() - 0.5) * spread * 2 : (Math.random() - 0.5) * spread * 2);
    const r = 13 + Math.random() * 8;
    let x = base.x + Math.cos(ang) * r;
    let z = base.z + Math.sin(ang) * r;
    const d = Math.hypot(x, z);
    const maxR = ARENA_RADIUS - 0.5;
    if (d > maxR) {
      x *= maxR / d;
      z *= maxR / d;
    }
    return this.spawnMonsterAt(type, x, z);
  }

  spawnMonsterAt(type, x, z, opts = {}) {
    const def = MONSTER_TYPES[type];
    if (!def) throw new Error('unknown monster ' + type);
    const geo = monsterGeometry(type);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const group = new THREE.Group();
    group.add(mesh);

    const base = this.playerPos;
    group.position.set(x, -def.height * 0.9, z);
    group.rotation.y = Math.atan2(base.x - x, base.z - z);
    this.root.add(group);

    const m = {
      kind: 'monster',
      type,
      def,
      group,
      mesh,
      alive: true,
      state: 'spawn',
      spawnT: 0,
      t: Math.random() * 4,
      phase: Math.random() * Math.PI * 2,
      strafe: Math.random() < 0.5 ? -1 : 1,
      windT: 0,
      recoverT: 0,
      hitDone: false,
      dist: 99,
    };
    mesh.userData.owner = m;
    this.monsters.push(m);

    if (opts.instant) {
      m.state = 'chase';
      group.position.y = 0;
    }

    this.effects.ring(new THREE.Vector3(x, 0.1, z), new THREE.Vector3(0, 1, 0), def.boss ? 0xff6a2b : 0x9ff6ff, def.boss ? 8 : 2.4, 0.5);
    if (def.boss) {
      this.onBoss?.(m);
      this.effects.burst(new THREE.Vector3(x, def.height * 0.5, z), new THREE.Vector3(0, 1, 0), 30, 9, 3);
    }
    return m;
  }

  killSilently(m) {
    if (!m.alive) return;
    m.alive = false;
    m.mesh.userData.owner = null;
    this.root.remove(m.group);
    const i = this.monsters.indexOf(m);
    if (i >= 0) this.monsters.splice(i, 1);
  }

  /**
   * 몹을 그은 각도 그대로 두 동강 낸다.
   * 잃어버린 조각은 물리 파편이 되어 다시 벨 수 있다.
   */
  sliceMonster(m, planeWorld, opts = {}) {
    if (!m || !m.alive || !m.mesh) return null;
    const mesh = m.mesh;
    m.group.updateWorldMatrix(true, true);
    mesh.updateMatrixWorld(true);
    const parts = this.splitShells(
      [{ geometry: mesh.geometry, material: this.material, solid: true }],
      mesh.matrixWorld,
      planeWorld
    );
    if (!parts) return null;

    const made = [];
    if (parts.pos.length) made.push(this.buildFragment(parts.pos, mesh.matrixWorld, planeWorld, true));
    if (parts.neg.length) made.push(this.buildFragment(parts.neg, mesh.matrixWorld, planeWorld, false));

    const center = m.group.position.clone();
    center.y += m.def.height * 0.5;

    m.alive = false;
    mesh.userData.owner = null;
    this.root.remove(m.group);
    const i = this.monsters.indexOf(m);
    if (i >= 0) this.monsters.splice(i, 1);

    this.onKill?.(m, center, made.length, opts);
    return { pieces: made.length, center };
  }

  hitPlayer(m) {
    if (this.time < this.hitCd) return;
    this.hitCd = this.time + 1.15;
    this.onPlayerHit?.(m);
  }

  /* ---------------- 파편 ---------------- */

  disposeFragment(frag) {
    this.fragRoot.remove(frag.group);
    frag.group.traverse((c) => {
      if (c.isMesh && c.geometry) c.geometry.dispose();
    });
    for (const m of frag.meshes) m.userData.owner = null;
    frag.meshes.length = 0;
  }

  clearFragments() {
    for (const f of this.fragments) this.disposeFragment(f);
    this.fragments.length = 0;
  }

  trimFragments() {
    while (this.fragments.length > MAX_FRAGMENTS) {
      const f = this.fragments.shift();
      this.disposeFragment(f);
    }
  }

  hitMeshes() {
    const out = [];
    for (const o of this.monsters) {
      if (o.alive && o.mesh) out.push(o.mesh);
    }
    for (const f of this.fragments) {
      for (const m of f.meshes) out.push(m);
    }
    return out;
  }

  ownerOfMesh(mesh) {
    return mesh.userData.owner || null;
  }

  raycastObjects(raycaster) {
    return raycaster.intersectObjects(this.hitMeshes(), false);
  }

  splitShells(shells, matrixWorld, planeWorld) {
    const inv = new THREE.Matrix4().copy(matrixWorld).invert();
    const localPlane = planeWorld.clone().applyMatrix4(inv);
    const out = { pos: [], neg: [] };
    let splitSolid = false;

    for (const shell of shells) {
      const res = sliceGeometry(shell.geometry, localPlane);
      if (!res) continue;
      if (res.pos && res.neg && shell.solid) splitSolid = true;
      if (res.pos) out.pos.push({ geometry: res.pos.geometry, cap: res.pos.cap, material: shell.material });
      if (res.neg) out.neg.push({ geometry: res.neg.geometry, cap: res.neg.cap, material: shell.material });
    }
    return splitSolid ? out : null;
  }

  /** 잘린 조각을 또 두 동강 (부수는 대로 산산조각) */
  sliceFragment(frag, planeWorld) {
    if (!frag || frag.fading) return null;
    frag.group.updateMatrixWorld(true);
    const parts = this.splitShells(frag.shells, frag.group.matrixWorld, planeWorld);
    if (!parts) return null;

    const made = [];
    if (parts.pos.length) made.push(this.buildFragment(parts.pos, frag.group.matrixWorld, planeWorld, true));
    if (parts.neg.length) made.push(this.buildFragment(parts.neg, frag.group.matrixWorld, planeWorld, false));
    if (made.length < 2) {
      for (const m of made) this.disposeFragment(m);
      return null;
    }

    const idx = this.fragments.indexOf(frag);
    if (idx >= 0) this.fragments.splice(idx, 1);
    this.disposeFragment(frag);

    this.trimFragments();
    return { fragments: made.length, pieces: made };
  }

  buildFragment(parts, matrixWorld, planeWorld, isPos) {
    const box = new THREE.Box3();
    for (const p of parts) {
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox);
      if (p.cap) {
        p.cap.computeBoundingBox();
        box.union(p.cap.boundingBox);
      }
    }
    const center = box.getCenter(new THREE.Vector3());
    const localBox = box.clone().translate(center.clone().negate());

    const group = new THREE.Group();
    group.position.copy(center.clone().applyMatrix4(matrixWorld));
    matrixWorld.decompose(_v, _q, _v2);
    group.quaternion.copy(_q);
    group.scale.set(1, 1, 1);
    this.fragRoot.add(group);

    const shells = [];
    const meshes = [];
    for (const p of parts) {
      p.geometry.translate(-center.x, -center.y, -center.z);
      p.geometry.computeBoundingBox();
      p.geometry.computeBoundingSphere();
      const m = new THREE.Mesh(p.geometry, p.material);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      meshes.push(m);
      shells.push({ geometry: p.geometry, material: p.material, solid: true });
      if (p.cap) {
        p.cap.translate(-center.x, -center.y, -center.z);
        p.cap.computeBoundingBox();
        p.cap.computeBoundingSphere();
        const cm = new THREE.Mesh(p.cap, this.capMaterial);
        group.add(cm);
        meshes.push(cm);
        shells.push({ geometry: p.cap, material: this.capMaterial, solid: false });
      }
    }

    const n = planeWorld.normal;
    const dir = new THREE.Vector3().copy(n).multiplyScalar(isPos ? 1 : -1);
    const size = localBox.getSize(new THREE.Vector3()).length() * 0.5;
    const vel = new THREE.Vector3(
      dir.x * (1.9 + Math.random() * 1.4),
      Math.abs(dir.y) * 0.9 + 0.8 + Math.random() * 1.2,
      dir.z * (1.9 + Math.random() * 1.4)
    );
    const flat = new THREE.Vector3(n.x, 0, n.z);
    if (flat.lengthSq() < 0.05) flat.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    if (flat.lengthSq() > 1e-4) {
      flat.normalize().multiplyScalar((1.3 + Math.random() * 1.2) * (isPos ? 1 : 0.35));
      vel.x += flat.x;
      vel.z += flat.z;
    }

    const body = {
      kind: 'fragment',
      group,
      meshes,
      shells,
      vel,
      angVel: new THREE.Vector3(
        (Math.random() - 0.5) * 2.4 + flat.z * 1.2,
        (Math.random() - 0.5) * 2.4,
        (Math.random() - 0.5) * 2.4 - flat.x * 1.2
      ),
      bbox: localBox,
      age: 0,
      sleeping: false,
      size,
      fading: false,
    };
    for (const m of meshes) m.userData.owner = body;
    this.fragments.push(body);
    this.trimFragments();
    return body;
  }

  lowestY(body) {
    const bb = body.bbox;
    const q = body.group.quaternion;
    let min = Infinity;
    for (let i = 0; i < 8; i++) {
      _v2.set(
        (i & 1) ? bb.max.x : bb.min.x,
        (i & 2) ? bb.max.y : bb.min.y,
        (i & 4) ? bb.max.z : bb.min.z
      ).applyQuaternion(q);
      const y = _v2.y + body.group.position.y;
      if (y < min) min = y;
    }
    return min;
  }

  /* ---------------- loop ---------------- */

  reset() {
    for (const m of this.monsters.slice()) this.killSilently(m);
    this.clearFragments();
    this.waveField.clear();
    this.effects.clear();
    this.time = 0;
    this.hitCd = 0;
    this.playerPos.set(0, 0, 20);
    this.waves.reset();
  }

  update(dt, playerPos, playerYaw) {
    this.time += dt;
    if (playerPos) this.playerPos.copy(playerPos);
    if (typeof playerYaw === 'number') this.playerYaw = playerYaw;

    updateMonsters(this, dt, this.playerPos);
    this.waves.update(dt);
    this.waveField.update(dt);

    for (let i = this.fragments.length - 1; i >= 0; i--) {
      const b = this.fragments[i];
      b.age += dt;
      // 눈앞을 가로지는 파편은 잠깐 감춘다(카메라를 뚫고 보이는 거대한 단면 방지)
      const cd = Math.hypot(b.group.position.x - this.playerPos.x, b.group.position.z - this.playerPos.z);
      b.group.visible = !(cd < 1.15 && Math.abs(b.group.position.y - 1.68) < 1.5);
      if (!b.sleeping) {
        b.vel.y -= GRAVITY * dt;
        b.group.position.addScaledVector(b.vel, dt);
        const spin = b.angVel.length();
        if (spin > 1e-4) {
          _q.setFromAxisAngle(_v.copy(b.angVel).normalize(), spin * dt);
          b.group.quaternion.premultiply(_q).normalize();
        }
        const minY = this.lowestY(b);
        if (minY < 0) {
          b.group.position.y -= minY;
          if (b.vel.y < 0) b.vel.y = -b.vel.y * 0.18;
          b.vel.x *= 0.8;
          b.vel.z *= 0.8;
          b.angVel.multiplyScalar(0.76);
          if (Math.abs(b.vel.y) < 0.7 && b.vel.lengthSq() < 0.6) {
            b.vel.set(0, 0, 0);
            b.angVel.set(0, 0, 0);
            b.sleeping = true;
          }
        }
      }
      if (b.age > 7.5) b.fading = true;
      if (b.fading) {
        const k = 1 - (b.age - 7.5) / 1.2;
        b.group.scale.setScalar(Math.max(0.001, k));
        if (k <= 0) {
          this.disposeFragment(b);
          this.fragments.splice(i, 1);
        }
      }
    }

    this.effects.update(dt);
  }

  get minFragmentSize() {
    return MIN_FRAGMENT_SIZE;
  }

  get arenaRadius() {
    return ARENA_RADIUS;
  }

  bossAlive() {
    return this.waves.bossAlive();
  }
}
