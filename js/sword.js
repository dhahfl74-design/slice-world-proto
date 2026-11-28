import * as THREE from 'three';

const _chargeWhite = new THREE.Color(0xfff6dc);

/** 무기 강화 단계(1~4)에 따른 칼 외형 — 코다치 → 우치가타나 → 오다치 → 신검 */
export const BLADE_LEVELS = [
  {
    level: 1, name: '코다치', length: 0.62, width: 0.34, glow: 0x9fe8ff, trail: '#9ff6ff', aura: 0x6ff2ff, scale: 1.0,
  },
  {
    level: 2, name: '우치가타나', length: 0.88, width: 0.42, glow: 0xffd98a, trail: '#ffd45e', aura: 0xffb648, scale: 1.05,
  },
  {
    level: 3, name: '오다치', length: 1.08, width: 0.50, glow: 0xff9a4a, trail: '#ff8a3c', aura: 0xff7a2b, scale: 1.1,
  },
  {
    level: 4, name: '신검', length: 1.16, width: 0.58, glow: 0xff5fb0, trail: '#ff6fd0', aura: 0xb46bff, scale: 1.12,
  },
];

/** 검기 설정 — 무기 등급(1~4)에서 파생. 차지 단계가 배율을 더한다 */
export function waveConfigFor(tier) {
  const base = [
    { radius: 1.0, speed: 30, range: 26, pierce: 4, color: 0x9fe8ff, label: '검기 · 코다치' },
    { radius: 1.15, speed: 34, range: 30, pierce: 5, color: 0xffd45e, label: '검기 · 우치가타나' },
    { radius: 1.5, speed: 38, range: 42, pierce: 7, color: 0xff8a3c, label: '검기 · 오다치' },
    { radius: 2.0, speed: 44, range: 58, pierce: 99, color: 0xff6fd0, label: '검기 · 신검' },
  ][Math.max(0, Math.min(3, tier - 1))];
  return base;
}

function bladeShape() {  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.085, 0.012);
  s.lineTo(0.077, 0.78);
  s.lineTo(0.045, 0.94);
  s.lineTo(0.006, 1.0);
  s.lineTo(-0.028, 0.93);
  s.lineTo(-0.05, 0.78);
  s.lineTo(-0.052, 0.012);
  s.closePath();
  return s;
}

/* ------------------------------------------------------------------ *
 *  3D 리본 검기 궤적 — 칼끝이 지나간 자리를 실제 메쉬 리본으로 남긴다.
 *  화면 캔버스 궤적과 별개로, 세계 공간에 발광 리본이 그려진다.
 * ------------------------------------------------------------------ */

class SwordTrail {
  constructor(scene, maxPoints = 24) {
    this.scene = scene;
    this.max = maxPoints;
    this.pts = [];
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(maxPoints * 2 * 3);
    this.col = new Float32Array(maxPoints * 2 * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const idx = [];
    for (let i = 0; i < maxPoints - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geo.setIndex(idx);
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
    this.color = new THREE.Color(0x9ff6ff);
    this.visible = 0;
  }

  setColor(hex) {
    this.color.set(hex);
  }

  push(base, tip) {
    const last = this.pts[this.pts.length - 1];
    if (last && last.tip.distanceToSquared(tip) < 0.0004) return;
    this.pts.push({ base: base.clone(), tip: tip.clone(), life: 1 });
    while (this.pts.length > this.max) this.pts.shift();
  }

  clear() {
    this.pts.length = 0;
    this.geo.setDrawRange(0, 0);
  }

  update(dt, strength = 0) {
    // 궤적 수명
    for (let i = 0; i < this.pts.length; i++) {
      this.pts[i].life -= dt * (strength > 0.15 ? 1.9 : 4.5);
    }
    while (this.pts.length && this.pts[0].life <= 0) this.pts.shift();
    const n = this.pts.length;
    if (n < 2) {
      this.geo.setDrawRange(0, 0);
      return;
    }
    for (let i = 0; i < n; i++) {
      const p = this.pts[i];
      const k = Math.max(0, Math.min(1, p.life));
      const fade = Math.pow(k, 1.6);
      // 칼끝을 따라가는 얇은 리본 — 칼날 전체 폭이 아니라 날 끝 18%만 궤적으로 남긴다
      const ax = p.tip.x - (p.tip.x - p.base.x) * 0.82;
      const ay = p.tip.y - (p.tip.y - p.base.y) * 0.82;
      const az = p.tip.z - (p.tip.z - p.base.z) * 0.82;
      const o = i * 6;
      this.pos[o + 0] = ax; this.pos[o + 1] = ay; this.pos[o + 2] = az;
      this.pos[o + 3] = p.tip.x; this.pos[o + 4] = p.tip.y; this.pos[o + 5] = p.tip.z;
      const b = 0.05 * fade;
      const t = 0.85 * fade;
      this.col[o + 0] = this.color.r * b; this.col[o + 1] = this.color.g * b; this.col[o + 2] = this.color.b * b;
      this.col[o + 3] = this.color.r * t; this.col[o + 4] = this.color.g * t; this.col[o + 5] = this.color.b * t;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.setDrawRange(0, (n - 1) * 6);
  }
}

export class Katana {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    camera.add(this.root);
    this.root.scale.setScalar(0.6);

    this.pivot = new THREE.Group();
    this.root.add(this.pivot);

    this.basePos = new THREE.Vector3(1.02, -1.30, -2.15);
    this.baseRot = new THREE.Euler(0.25, -0.35, 0.7);
    this.pivot.position.copy(this.basePos);
    this.pivot.rotation.copy(this.baseRot);

    this.bladeGroup = new THREE.Group();
    this.pivot.add(this.bladeGroup);

    this.handleMat = new THREE.MeshStandardMaterial({ color: 0x1d222c, roughness: 0.86, metalness: 0.18, envMapIntensity: 0.8 });
    this.wrapMat = new THREE.MeshStandardMaterial({ color: 0x6b4c34, roughness: 0.78, metalness: 0.05 });
    this.fittingMat = new THREE.MeshStandardMaterial({ color: 0x3a3040, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.4 });
    this.bladeMat = new THREE.MeshStandardMaterial({
      color: 0xeaf1fb,
      roughness: 0.14,
      metalness: 0.95,
      emissive: 0x0a1018,
      emissiveIntensity: 0.2,
      envMapIntensity: 1.8,
    });

    // handle
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.04, 0.3, 10), this.handleMat);
    handle.position.y = 0.15;
    this.pivot.add(handle);
    for (let i = 0; i < 4; i++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.007, 5, 10), this.wrapMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.y = 0.05 + i * 0.062;
      this.pivot.add(wrap);
    }

    // guard
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.013, 18), this.fittingMat);
    guard.position.y = 0.305;
    this.pivot.add(guard);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, 0.042), this.fittingMat);
    collar.position.y = 0.33;
    this.pivot.add(collar);

    // blade (unit height 1 -> scaled by level length)
    const geo = new THREE.ExtrudeGeometry(bladeShape(), { depth: 0.024, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 1, curveSegments: 1 });
    geo.translate(0, 0, -0.012);
    this.bladeMesh = new THREE.Mesh(geo, this.bladeMat);
    this.bladeMesh.position.y = 0.335;
    this.bladeGroup.add(this.bladeMesh);

    // glowing edge (刃文)
    const edgeGeo = new THREE.BoxGeometry(0.016, 0.98, 0.034);
    this.edgeMat = new THREE.MeshBasicMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.edgeMesh = new THREE.Mesh(edgeGeo, this.edgeMat);
    this.edgeMesh.position.set(0.052, 0.5, 0);
    this.bladeGroup.add(this.edgeMesh);

    // 궤적 샘플용 앵커
    this.tipAnchor = new THREE.Object3D();
    this.tipAnchor.position.set(0.045, 1.0, 0);
    this.bladeGroup.add(this.tipAnchor);
    this.baseAnchor = new THREE.Object3D();
    this.baseAnchor.position.set(0.0, 0.12, 0);
    this.bladeGroup.add(this.baseAnchor);

    this.light = new THREE.PointLight(0xeaf4ff, 0.3, 2.4, 2);
    this.light.position.set(0.05, 0.8, 0);
    this.bladeGroup.add(this.light);

    this.trail = new SwordTrail(camera.parent || camera, 26);
    this.sfxHook = null;

    this.level = 0;
    this.setLevel(1, true);

    // 차지(검기 모으기) — 발광이 차오른다
    this.chargePct = 0;
    this.chargeTarget = 0;
    this.chargeStage = 0;

    this.slashT = 1;
    this.slashDur = 0.24;
    this.slashDir = new THREE.Vector2(1, 0);
    this.slashPower = 1;
    this.idle = 0;
    this.sway = new THREE.Vector2();
    this.growT = 1;
    this.targetLength = 0.72;
    this._v = new THREE.Vector3();
    this._b = new THREE.Vector3();
  }

  setLevel(level, instant = false) {
    const cfg = BLADE_LEVELS[Math.max(0, Math.min(3, level - 1))];
    this.cfg = cfg;
    this.level = level;
    this.targetLength = cfg.length;
    this.edgeMat.color.setHex(cfg.glow);
    this.edgeBase = new THREE.Color(cfg.glow);
    this.light.color.setHex(cfg.aura);
    this.light.intensity = 0.3 + level * 0.22;
    this.bladeMat.emissive.setHex(cfg.aura);
    this.bladeMat.emissiveIntensity = 0.03 + level * 0.05;
    this.trail.setColor(cfg.trail);
    if (instant) {
      this.currentLength = cfg.length;
      this.growT = 1;
      this.applyLength();
    } else {
      this.growT = 0;
    }
  }

  applyLength() {
    const cfg = this.cfg;
    this.currentLength = this.currentLength === undefined ? cfg.length : this.currentLength;
    const len = this.currentLength;
    this.bladeGroup.scale.set(cfg.width, len / 0.72, cfg.width);
    this.pivot.scale.setScalar(cfg.scale);
    this.edgeMesh.position.x = 0.052 * cfg.width;
  }

  slash(dirX, dirY, power = 1) {
    const len = Math.hypot(dirX, dirY) || 1;
    this.slashDir.set(dirX / len, dirY / len);
    this.slashT = 0;
    this.slashPower = power;
    this.trail.clear();
  }

  /** 차지 게이지 반영 — pct 0~1, stage 0~3 */
  setCharge(pct = 0, stage = 0) {
    this.chargeTarget = Math.max(0, Math.min(1, pct));
    this.chargeStage = stage;
  }

  /** 차지 발사 순간 — 크게 한 번 휘두른다 */
  chargeRelease(power = 2.4) {
    this.slash(0.55, -0.15, power);
    this.chargeTarget = 0;
    this.chargeStage = 0;
  }

  get trailColor() {
    return this.cfg ? this.cfg.trail : '#9ff6ff';
  }

  update(dt, state = {}) {
    this.idle += dt;

    if (this.growT < 1) {
      this.growT = Math.min(1, this.growT + dt * 3.2);
      const e = 1 - Math.pow(1 - this.growT, 3);
      this.currentLength = THREE.MathUtils.lerp(this.currentLength, this.targetLength, Math.min(1, e * 0.6 + 0.15));
      this.applyLength();
    } else if (this.currentLength === undefined) {
      this.currentLength = this.cfg.length;
      this.applyLength();
    }

    const move = state.moving ? 1 : 0;
    const bobY = Math.sin(this.idle * 1.7) * 0.008 + Math.sin(this.idle * (move ? 9 : 3)) * (move ? 0.017 : 0.004);
    const bobX = Math.cos(this.idle * 1.1) * 0.006;

    const basePos = this.basePos;
    const baseRot = this.baseRot;

    let px = basePos.x + bobX + (this.level - 1) * 0.17;
    let py = basePos.y + bobY;
    let pz = basePos.z;
    let rx = baseRot.x;
    let ry = baseRot.y;
    let rz = baseRot.z + (this.level - 1) * 0.05;

    const swayX = THREE.MathUtils.clamp(state.lookDeltaX || 0, -1, 1);
    const swayY = THREE.MathUtils.clamp(state.lookDeltaY || 0, -1, 1);
    this.sway.x += (swayX - this.sway.x) * Math.min(1, dt * 8);
    this.sway.y += (swayY - this.sway.y) * Math.min(1, dt * 8);
    px += this.sway.x * 0.03;
    py -= this.sway.y * 0.02;
    rz += this.sway.x * 0.05;
    rx -= this.sway.y * 0.04;

    let sweep = 0;
    if (this.slashT < 1) {
      this.slashT = Math.min(1, this.slashT + dt / this.slashDur);
      const t = this.slashT;
      sweep = Math.sin(Math.pow(t, 0.65) * Math.PI);
      const dx = this.slashDir.x;
      const dy = this.slashDir.y;
      const pw = 0.9 + this.slashPower * 0.35;

      rz -= dx * 1.25 * sweep * pw;
      rx -= dy * 0.85 * sweep * pw;
      px -= dx * 0.26 * sweep * pw;
      py += dy * 0.16 * sweep * pw;
      pz -= 0.34 * sweep * Math.abs(dy) * pw;
      if (t < 0.22) {
        const w = t / 0.22;
        rz += dx * 0.35 * (1 - w) * pw;
        rx += dy * 0.25 * (1 - w) * pw;
      }
      this.edgeMat.opacity = 0.9 + sweep * 0.1;
    } else {
      this.edgeMat.opacity = 0.75 + Math.sin(this.idle * 2.2) * 0.12;
    }

    // ---- 차지 발광 ----
    this.chargePct += (this.chargeTarget - this.chargePct) * Math.min(1, dt * 9);
    const ch = this.chargePct;
    const stage = this.chargeStage;
    const white = _chargeWhite;
    this.edgeMat.color.copy(this.edgeBase).lerp(white, Math.min(1, ch * 0.9));
    this.light.intensity = (0.3 + this.level * 0.22) + ch * (2.4 + stage * 1.5);
    this.light.color.copy(this.edgeBase).lerp(white, ch * 0.6);
    this.bladeMat.emissiveIntensity = (0.03 + this.level * 0.05) + ch * (0.5 + stage * 0.35);
    if (ch > 0.02) {
      px += Math.sin(this.idle * 46) * 0.004 * ch;
      py += Math.cos(this.idle * 39) * 0.003 * ch;
      rz += Math.sin(this.idle * 31) * 0.02 * ch;
    }

    this.pivot.position.set(px, py, pz);
    this.pivot.rotation.set(rx, ry, rz);

    // ---- 3D 리본 궤적 ----
    this.pivot.updateWorldMatrix(true, true);
    if (state.enabled !== false) {
      if (sweep > 0.02) {
        this.tipAnchor.getWorldPosition(this._v);
        this.baseAnchor.getWorldPosition(this._b);
        this.trail.push(this._b, this._v);
      }
      this.trail.update(dt, sweep);
    }
  }

  clearTrail() {
    this.trail.clear();
  }
}
