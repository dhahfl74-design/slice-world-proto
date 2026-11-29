import * as THREE from 'three';
import { sliceGeometry } from './slicer.js';
import { buildProp, buildArena } from './props.js';
import { Effects } from './effects.js';
import { TelegraphField } from './telegraph.js';
import { MONSTER_TYPES, MONSTER_GLOW, monsterGeometry, updateMonsters, WaveDirector } from './monsters.js';
import { SwordWaveField } from './wave.js';
import { DropField } from './drops.js';
import { waveScale } from './progress.js';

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

/** 돌바닥 요철용 노멀맵 — 캔버스 노이즈를 소벨로 기울여 만든다. */
function makeNormalTexture(size = 256) {
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = Math.random();
  // blur a few passes so the bumps read as stone rather than static
  for (let pass = 0; pass < 3; pass++) {
    const out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = (x + dx + size) % size;
            const yy = (y + dy + size) % size;
            sum += h[yy * size + xx];
          }
        }
        out[y * size + x] = sum / 9;
      }
    }
    h.set(out);
  }
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 3.2;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 3.2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 26);
  return tex;
}

/** 회전하는 룬 원반 텍스처 */
function makeRuneRingTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.translate(256, 256);
  ctx.strokeStyle = 'rgba(140, 230, 255, 0.55)';
  ctx.lineWidth = 2;
  for (let r = 120; r <= 248; r += 32) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(180, 245, 255, 0.8)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 208, Math.sin(a) * 208);
    ctx.lineTo(Math.cos(a) * 246, Math.sin(a) * 246);
    ctx.stroke();
  }
  const glyphs = ['一', '刀', '両', '断', '斬', '氣', '魂', '刃'];
  ctx.font = 'bold 40px serif';
  ctx.fillStyle = 'rgba(170, 240, 255, 0.75)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(0, -160);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(glyphs[i % glyphs.length], 0, 0);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class World {
  constructor(scene, renderer = null, quality = 'high') {
    this.scene = scene;
    this.renderer = renderer;
    this.quality = quality;
    this.root = new THREE.Group();
    this.fragRoot = new THREE.Group();
    scene.add(this.root);
    scene.add(this.fragRoot);

    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.6,
      metalness: 0.24,
      envMapIntensity: 1.05,
      side: THREE.DoubleSide,
    });
    this.flashMaterial = new THREE.MeshStandardMaterial({
      color: 0xffc9a0,
      emissive: 0xff8a4a,
      emissiveIntensity: 1.1,
      roughness: 0.9,
      metalness: 0.05,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    this.capMaterial = new THREE.MeshStandardMaterial({
      color: 0xffa23a,
      emissive: 0xff4400,
      emissiveIntensity: 2.0,
      roughness: 0.35,
      metalness: 0.35,
      side: THREE.DoubleSide,
      flatShading: true,
    });

    // 몬스터 실루엣 광 / 발광 코어용 공유 리소스
    this.glowSphereGeo = new THREE.SphereGeometry(1, 10, 8);
    this._shellMats = new Map();
    this._coreMats = new Map();

    this.monsters = [];
    this.fragments = [];
    this.recutQueue = [];
    this.effects = new Effects(scene);
    this.telegraphs = new TelegraphField(scene);
    this.drops = new DropField(scene, this);
    this.waveField = new SwordWaveField(scene, this);
    this.waves = new WaveDirector(this);
    this.playerPos = new THREE.Vector3(0, 0, 20);
    this.playerYaw = 0;
    this.time = 0;
    this.hitCd = 0;
    this.currentWave = 1;
    this.boss = null;
    this.hpMul = 1;

    /** main이 연결하는 훅 */
    this.onKill = null;
    this.onPlayerHit = null;
    this.onWave = null;
    this.onBoss = null;
    this.onWaveClear = null;
    this.onPickup = null;
    /** 데미지 계산은 main이 소유한다 (투력·치명타·콤보 반영) */
    this.onHit = null;

    this.buildEnvironment();
    this.buildScenery();
  }

  buildEnvironment() {
    const scene = this.scene;

    const skyTex = makeSkyTexture();
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(520, 40, 24),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    sky.rotation.y = 0.6;
    scene.add(sky);

    // PBR 환경 반사 — 하늘 그라데이션을 큐브맵으로 구워 금속·바닥이 빛을 반사한다
    if (this.renderer) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        skyTex.mapping = THREE.EquirectangularReflectionMapping;
        const env = pmrem.fromEquirectangular(skyTex).texture;
        scene.environment = env;
        this.envMap = env;
        pmrem.dispose();
      } catch (e) { /* 환경맵을 못 만들어도 게임은 돌아간다 */ }
    }

    const normalTex = makeNormalTexture(256);
    const groundTex = makeGroundTexture();
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900),
      new THREE.MeshStandardMaterial({
        map: groundTex, normalMap: normalTex, normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.92, metalness: 0.18, envMapIntensity: 0.7, color: 0xffffff,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // 아레나 바닥 원
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(ARENA_RADIUS + 1.2, 96),
      new THREE.MeshStandardMaterial({
        map: makeArenaTexture(), normalMap: normalTex, normalScale: new THREE.Vector2(0.22, 0.22),
        roughness: 0.48, metalness: 0.62, envMapIntensity: 1.25,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.012;
    disc.receiveShadow = true;
    scene.add(disc);

    // 회전하는 룬 원반
    const runeTex = makeRuneRingTexture();
    const rune = new THREE.Mesh(
      new THREE.CircleGeometry(ARENA_RADIUS * 0.8, 64),
      new THREE.MeshBasicMaterial({
        map: runeTex, transparent: true, opacity: 0.32,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
    );
    rune.rotation.x = -Math.PI / 2;
    rune.position.y = 0.028;
    scene.add(rune);
    this.rune = rune;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(ARENA_RADIUS - 0.35, ARENA_RADIUS + 0.05, 128),
      new THREE.MeshBasicMaterial({ color: 0x6ff2ff, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })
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

    const sun = new THREE.DirectionalLight(0xffc08a, 2.5);
    sun.position.set(34, 46, 26);
    sun.castShadow = true;
    const shadowSize = this.quality === 'mid' ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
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

    const rim = new THREE.DirectionalLight(0x6b8bff, 1.0);
    rim.position.set(-30, 20, -40);
    scene.add(rim);
    scene.add(new THREE.AmbientLight(0x6a4a3a, 0.52));

    // 아레나 중앙의 푸른 의식 불꽃
    const core = new THREE.PointLight(0x6ff2ff, 46, 60, 2);
    core.position.set(0, 3, 0);
    scene.add(core);
    this.core = core;

    // 화로 불빛 — 발밑을 따뜻하게, 벽을 어둡게
    this.torches = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const l = new THREE.PointLight(0xff8a3c, 22, 20, 2);
      l.position.set(Math.cos(a) * 20.5, 2.4, Math.sin(a) * 20.5);
      if (this.quality === 'mid' && i >= 2) l.visible = false;
      scene.add(l);
      this.torches.push(l);
    }
    this.crystalLights = [];
    for (let i = 0; i < 2; i++) {
      const a = Math.PI * (0.15 + i * 0.7);
      const l = new THREE.PointLight(0x78c8ff, 16, 18, 2);
      l.position.set(Math.cos(a) * 22.5, 2.2, Math.sin(a) * 22.5);
      if (this.quality === 'mid' && i >= 1) l.visible = false;
      scene.add(l);
      this.crystalLights.push(l);
    }

    // 떠도는 불씨
    const count = 180;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 26;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.random() * 9;
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.embers = new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({
        color: 0xffb066, size: 0.11, sizeAttenuation: true, transparent: true, opacity: 0.75,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    scene.add(this.embers);

    // 멀리 도시 실루엣
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    towerGeo.translate(0, 0.5, 0);
    const towerCount = 80;
    const inst = new THREE.InstancedMesh(
      towerGeo,
      new THREE.MeshStandardMaterial({ color: 0x121a2c, roughness: 0.9, metalness: 0.25 }),
      towerCount
    );
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    for (let i = 0; i < towerCount; i++) {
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
    this.glowMaterials = {};
    const layout = buildArena();
    for (const item of layout) {
      const def = buildProp(item.type, item.params || {});
      const near = Math.hypot(item.pos[0], item.pos[2]) < 32;
      let mat = this.material;
      if (def.glow) {
        if (!this.glowMaterials[def.glow]) {
          this.glowMaterials[def.glow] = new THREE.MeshStandardMaterial({
            vertexColors: true, flatShading: true, roughness: 0.28, metalness: 0.4,
            emissive: def.glow, emissiveIntensity: 0.85, envMapIntensity: 1.2,
            side: THREE.DoubleSide,
          });
        }
        mat = this.glowMaterials[def.glow];
      }
      const mesh = new THREE.Mesh(def.geometry, mat);
      mesh.position.set(item.pos[0], item.pos[1] || 0, item.pos[2]);
      mesh.rotation.y = item.rotY || 0;
      mesh.castShadow = near;
      mesh.receiveShadow = near;
      this.scenery.add(mesh);
      if (item.type === 'brazier') mesh.userData.flame = true;
    }
  }

  /** 실루엣 광 물질 — 색이 같으면 재사용한다 */
  glowShellMaterial(color, opacity) {
    const key = color + ':' + opacity;
    let m = this._shellMats.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, side: THREE.BackSide,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      this._shellMats.set(key, m);
    }
    return m;
  }

  glowCoreMaterial(color) {
    let m = this._coreMats.get(color);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      this._coreMats.set(color, m);
    }
    return m;
  }

  /** 품질 단계 — 그림자·조명·환경 반사를 줄여 프레임을 지킨다 */
  setQuality(level) {
    this.quality = level;
    const shadows = level !== 'low';
    if (this.sun) this.sun.castShadow = shadows;
    for (let i = 0; i < this.torches.length; i++) {
      this.torches[i].visible = level === 'low' ? i < 1 : level === 'mid' ? i < 2 : true;
    }
    for (let i = 0; i < this.crystalLights.length; i++) {
      this.crystalLights[i].visible = level !== 'low' && i < 1;
    }
    if (this.embers) this.embers.visible = level !== 'low';
    if (this.core) this.core.visible = level !== 'low';
    this.material.envMapIntensity = level === 'low' ? 0.15 : level === 'mid' ? 0.8 : 1.05;
    this.material.needsUpdate = true;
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
    // 정예 — 웨이브가 오르면 가끔 붉게 빛나는 강화 개체가 섞인다
    const rank = MONSTER_TYPES[type].rank;
    const eliteChance = rank === 'large' ? 0.16 : rank === 'medium' ? 0.1 : 0.025;
    const elite = (this.currentWave || 1) >= 3 && !MONSTER_TYPES[type].boss && Math.random() < eliteChance;
    return this.spawnMonsterAt(type, x, z, { elite });
  }

  spawnMonsterAt(type, x, z, opts = {}) {
    const baseDef = MONSTER_TYPES[type];
    if (!baseDef) throw new Error('unknown monster ' + type);
    const def = { ...baseDef };
    if (opts.boss) def.boss = true;
    const elite = !!opts.elite && !def.boss;
    const sc = opts.scale || 1;
    if (elite) {
      def.height = baseDef.height * 1.12;
      def.radius = baseDef.radius * 1.12;
    }
    if (sc !== 1) {
      def.height = baseDef.height * sc * (elite ? 1.12 : 1);
      def.radius = baseDef.radius * sc * (elite ? 1.12 : 1);
      def.attackRange = baseDef.attackRange * (0.75 + 0.25 * sc);
    }
    const geo = monsterGeometry(type);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const group = new THREE.Group();
    group.add(mesh);

    // 실루엣 광 — 뒤통수 면을 살짝 키워 테두리가 빛나 보이게 한다
    if (this.quality !== 'low') {
      const shellColor = def.boss ? 0xff3a20 : elite ? 0xff6a3a : 0x5a86ff;
      const shell = new THREE.Mesh(geo, this.glowShellMaterial(shellColor, def.boss ? 0.4 : elite ? 0.34 : 0.16));
      shell.scale.setScalar(1.035);
      group.add(shell);
    }
    // 발광 코어 · 눈
    if (this.quality !== 'low') {
      const spots = MONSTER_GLOW[type] || [];
      for (const s of spots) {
        const gm = new THREE.Mesh(this.glowSphereGeo, this.glowCoreMaterial(s.c));
        gm.position.set(s.p[0], s.p[1], s.p[2]);
        gm.scale.setScalar(s.r * (def.boss ? 1.5 : 1));
        group.add(gm);
      }
    }

    const scale = waveScale(this.currentWave || 1);
    const hpMul = (opts.hpMul ?? this.waves.hpMul ?? 1) * (def.boss ? 1 + 0.08 * Math.max(0, (this.currentWave || 1) - 1) : scale.hp);
    const powerMul = opts.powerMul ?? scale.power;
    const eliteHp = elite ? 1.7 : 1;
    const maxHp = Math.max(1, Math.round((opts.hp ?? def.hp * hpMul) * eliteHp));

    const base = this.playerPos;
    group.position.set(x, -def.height * 0.9, z);
    group.rotation.y = Math.atan2(base.x - x, base.z - z);
    if (sc !== 1) group.scale.setScalar(sc);
    else if (elite) group.scale.setScalar(1.12);
    this.root.add(group);

    const m = {
      kind: 'monster',
      type,
      def,
      name: (elite ? '정예 ' : '') + (opts.name || def.name),
      elite,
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
      hp: maxHp,
      maxHp,
      power: Math.max(1, Math.round((opts.power ?? def.power) * powerMul * (elite ? 1.15 : 1))),
      attack: def.attack * (1 + 0.1 * Math.max(0, (this.currentWave || 1) - 1)) * (opts.atkMul || 1) * (elite ? 1.25 : 1),
      gold: Math.round((opts.gold ?? def.gold) * (this.waves.rewardMul || 1) * (elite ? 2.2 : 1)),
      souls: opts.souls ?? def.souls ?? 0,
      hitFlash: 0,
      hitPulse: 0,
      staggerT: 0,
      staggerCd: 0,
      knock: null,
      tier: opts.tier || 0,
      telegraph: null,
    };
    mesh.userData.owner = m;
    this.monsters.push(m);

    if (opts.instant) {
      m.state = 'chase';
      group.position.y = 0;
    }

    this.effects.ring(new THREE.Vector3(x, 0.1, z), new THREE.Vector3(0, 1, 0), def.boss ? 0xff6a2b : 0x9ff6ff, def.boss ? 8 : 2.4, 0.5);
    if (def.boss) {
      this.boss = m;
      this.onBoss?.(m);
      this.effects.burst(new THREE.Vector3(x, def.height * 0.5, z), new THREE.Vector3(0, 1, 0), 30, 9, 3);
    }
    return m;
  }

  /** 보스 도전 — 한 마리 거대 보스 + 호위 몹 */
  spawnBossFight({ type = 'demon', name, tier = 1, hp, power, gold, souls, scale = 1, wave = 5 } = {}) {
    this.currentWave = wave;
    this.waves.configure({ mode: 'boss' });
    this.waves.hpMul = 1;
    const boss = this.spawnMonsterAt(type, 0, 6, {
      name: name || MONSTER_TYPES[type].name,
      hp, power, gold, souls, scale, tier, boss: true,
      powerMul: 1, atkMul: 1.15,
    });
    this.spawnMonsterAt('goblin', -7, 12, { instant: true });
    this.spawnMonsterAt('goblin', 7, 12, { instant: true });
    return boss;
  }

  /** 피해 적용 — HP가 남으면 경직·피격 연출만, 0이 되면 main이 finishMonster를 부른다 */
  damageMonster(m, damage, point, normal) {
    if (!m || !m.alive) return null;
    const dmg = Math.max(1, Math.round(damage));
    m.hp = Math.max(0, m.hp - dmg);
    m.hitFlash = 0.1;
    m.hitPulse = 1;
    if (!m.def.boss) {
      const away = new THREE.Vector3().subVectors(m.group.position, this.playerPos);
      away.y = 0;
      if (away.lengthSq() < 0.001) away.set(0, 0, 1);
      away.normalize();
      const rank = m.def.rank;
      const k = rank === 'small' ? 2.4 : rank === 'medium' ? 1.3 : 0.55;
      m.knock = away.multiplyScalar(k);
    }
    // 경직 — 크고 단단한 몹은 잘 안 멈춘다. 한 번 경직되면 잠깐 면역.
    const rank = m.def.rank;
    const chance = m.state === 'windup' ? 0.3 : rank === 'small' ? 0.65 : rank === 'medium' ? 0.45 : 0.25;
    if (!m.def.boss && m.staggerCd <= 0 && m.state !== 'lunge' && m.state !== 'spawn' && Math.random() < chance) {
      m.state = 'stagger';
      m.staggerT = 0.16;
      m.staggerCd = 0.55;
      // 공격 예고를 끊었다 — 장판이 사라지는 것으로 '경직시켰다'를 알린다
      this.telegraphs.forMonster(m, 'cancel');
    }
    this.effects.burst(point || m.group.position.clone().setY(m.def.height * 0.5), normal || new THREE.Vector3(0, 1, 0), 7, 3.6, 1);
    return { hp: m.hp, maxHp: m.maxHp, damage: dmg };
  }

  /** 마무리 — HP 0의 일격에 실제 메쉬를 두 동강(+재절단) */
  finishMonster(m, point, normal, opts = {}) {
    if (!m || !m.alive) return null;
    const center = m.group.position.clone();
    center.y += m.def.height * 0.5;
    const p = (point || center).clone();
    const n = (normal || new THREE.Vector3(0, 1, 0)).clone().normalize();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p);
    const res = this.sliceMonster(m, plane, { ...opts, source: opts.source || 'blade' });
    if (res && !m.def.boss) this.scheduleRecut(res.pieces, p, n);
    return res;
  }

  /** 두 동강 난 조각을 다시 가로로 갈라 산산조각 —「재절단」 */
  scheduleRecut(count, point, normal) {
    this.recutQueue.push({ count, point: point.clone(), normal: normal.clone(), t: 0.1 });
  }

  processRecuts(dt) {
    for (let i = this.recutQueue.length - 1; i >= 0; i--) {
      const q = this.recutQueue[i];
      q.t -= dt;
      if (q.t > 0) continue;
      this.recutQueue.splice(i, 1);
      const spare = MAX_FRAGMENTS - this.fragments.length;
      if (spare < 4) continue;
      const axis = new THREE.Vector3(Math.abs(q.normal.y) > 0.8 ? 1 : 0, Math.abs(q.normal.y) > 0.8 ? 0 : 1, 0.35).normalize();
      const cross = new THREE.Vector3().crossVectors(q.normal, axis).normalize();
      if (cross.lengthSq() < 0.01) cross.set(0, 1, 0);
      const list = this.fragments.slice(-Math.min(4, Math.max(1, q.count)));
      let cuts = 0;
      for (const f of list) {
        if (cuts >= 2) break;
        if (f.size < MIN_FRAGMENT_SIZE * 1.3) continue;
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(cross, f.group.position.clone());
        if (this.sliceFragment(f, plane)) cuts += 1;
      }
      if (cuts) this.effects.ring(q.point, q.normal, 0xffb648, 2.2, 0.35);
    }
  }


  killSilently(m) {
    if (!m.alive) return;
    m.alive = false;
    m.mesh.userData.owner = null;
    this.telegraphs.forMonster(m, 'cancel');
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
    this.telegraphs.forMonster(m, 'cancel');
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
    this.telegraphs.clear();
    this.drops.clear();
    this.recutQueue.length = 0;
    this.boss = null;
    this.time = 0;
    this.hitCd = 0;
    this.currentWave = 1;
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
    this.telegraphs.update(dt);
    this.processRecuts(dt);
    this.drops.update(dt, this.playerPos, 1.35);

    // 피격 플래시 — 맞은 몹만 하얗게 번쩍인다
    for (const m of this.monsters) {
      if (!m.alive || !m.mesh) continue;
      const want = m.hitFlash > 0 ? this.flashMaterial : this.material;
      if (m.mesh.material !== want) m.mesh.material = want;
      if (m.hitPulse > 0) {
        m.mesh.position.x = (Math.random() - 0.5) * 0.09 * m.hitPulse;
        m.mesh.position.z = (Math.random() - 0.5) * 0.09 * m.hitPulse;
      } else if (m.mesh.position.x !== 0 || m.mesh.position.z !== 0) {
        m.mesh.position.x = 0;
        m.mesh.position.z = 0;
      }
    }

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

    // 분위기 — 룬 회전, 화로 불빛 흔들림, 불씨
    if (this.rune) this.rune.rotation.z += dt * 0.045;
    const t = this.time;
    for (let i = 0; i < this.torches.length; i++) {
      this.torches[i].intensity = 20 + Math.sin(t * 7.3 + i * 2.1) * 3.2 + Math.sin(t * 13.7 + i) * 1.6;
    }
    for (let i = 0; i < this.crystalLights.length; i++) {
      this.crystalLights[i].intensity = 14 + Math.sin(t * 2.1 + i * 1.7) * 3;
    }
    if (this.embers) {
      const pos = this.embers.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * (0.5 + (i % 5) * 0.14);
        if (y > 9) y = 0.1;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }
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

  bossInfo() {
    const m = this.monsters.find((x) => x.alive && x.def.boss);
    if (!m) return null;
    return { name: m.name, hp: m.hp, maxHp: m.maxHp, pct: m.hp / m.maxHp, power: m.power };
  }
}
