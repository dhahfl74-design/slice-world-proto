import * as THREE from 'three';

/** Visual tiers of the blade: the sword literally grows as the run's 剣気 rises. */
export const BLADE_LEVELS = [
  {
    level: 1, name: '코다치', length: 0.62, width: 0.34, glow: 0x9fe8ff, trail: '#9ff6ff', aura: 0x6ff2ff, scale: 1.0,
    wave: null,
  },
  {
    level: 2, name: '우치가타나', length: 0.88, width: 0.42, glow: 0xffd98a, trail: '#ffd45e', aura: 0xffb648, scale: 1.05,
    wave: { radius: 1.15, speed: 34, range: 30, pierce: 3, color: 0xffd45e, label: '검기 소' },
  },
  {
    level: 3, name: '오다치', length: 1.08, width: 0.50, glow: 0xff9a4a, trail: '#ff8a3c', aura: 0xff7a2b, scale: 1.1,
    wave: { radius: 1.5, speed: 38, range: 42, pierce: 5, color: 0xff8a3c, label: '검기 중' },
  },
  {
    level: 4, name: '신검', length: 1.14, width: 0.56, glow: 0xff5fb0, trail: '#ff6fd0', aura: 0xb46bff, scale: 1.12,
    wave: { radius: 2.0, speed: 44, range: 58, pierce: 99, color: 0xff6fd0, label: '검기 극' },
  },
];

function bladeShape() {
  const s = new THREE.Shape();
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

    this.handleMat = new THREE.MeshStandardMaterial({ color: 0x232833, roughness: 0.92, metalness: 0.05 });
    this.wrapMat = new THREE.MeshStandardMaterial({ color: 0x5c4433, roughness: 0.9 });
    this.fittingMat = new THREE.MeshStandardMaterial({ color: 0x3a3040, roughness: 0.55, metalness: 0.6 });
    this.bladeMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf7,
      roughness: 0.28,
      metalness: 0.45,
      emissive: 0x0a1018,
      emissiveIntensity: 0.3,
    });

    // handle
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.04, 0.3, 8), this.handleMat);
    handle.position.y = 0.15;
    this.pivot.add(handle);
    for (let i = 0; i < 3; i++) {
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 8), this.wrapMat);
      wrap.position.y = 0.055 + i * 0.07;
      this.pivot.add(wrap);
    }

    // guard
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.014, 14), this.fittingMat);
    guard.position.y = 0.305;
    this.pivot.add(guard);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, 0.042), this.fittingMat);
    collar.position.y = 0.33;
    this.pivot.add(collar);

    // blade (unit height 1 -> scaled by level length)
    const geo = new THREE.ExtrudeGeometry(bladeShape(), { depth: 0.022, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -0.011);
    this.bladeMesh = new THREE.Mesh(geo, this.bladeMat);
    this.bladeMesh.position.y = 0.335;
    this.bladeGroup.add(this.bladeMesh);

    // glowing edge
    const edgeGeo = new THREE.BoxGeometry(0.022, 1, 0.03);
    this.edgeMat = new THREE.MeshBasicMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.edgeMesh = new THREE.Mesh(edgeGeo, this.edgeMat);
    this.edgeMesh.position.set(0.052, 0.5, 0);
    this.bladeGroup.add(this.edgeMesh);

    this.light = new THREE.PointLight(0xeaf4ff, 0.3, 2.0, 2);
    this.light.position.set(0.05, 0.8, 0);
    this.bladeGroup.add(this.light);

    this.level = 0;
    this.setLevel(1, true);

    this.slashT = 1;
    this.slashDur = 0.26;
    this.slashDir = new THREE.Vector2(1, 0);
    this.slashPower = 1;
    this.idle = 0;
    this.sway = new THREE.Vector2();
    this.growT = 1;
    this.targetLength = 0.72;
  }

  setLevel(level, instant = false) {
    const cfg = BLADE_LEVELS[Math.max(0, Math.min(3, level - 1))];
    this.cfg = cfg;
    this.level = level;
    this.targetLength = cfg.length;
    this.edgeMat.color.setHex(cfg.glow);
    this.light.color.setHex(cfg.aura);
    this.light.intensity = 0.25 + level * 0.2;
    this.bladeMat.emissive.setHex(cfg.aura);
    this.bladeMat.emissiveIntensity = 0.02 + level * 0.03;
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
  }

  /** Screen-space trail color for the current blade level. */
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

    // look sway
    const swayX = THREE.MathUtils.clamp(state.lookDeltaX || 0, -1, 1);
    const swayY = THREE.MathUtils.clamp(state.lookDeltaY || 0, -1, 1);
    this.sway.x += (swayX - this.sway.x) * Math.min(1, dt * 8);
    this.sway.y += (swayY - this.sway.y) * Math.min(1, dt * 8);
    px += this.sway.x * 0.03;
    py -= this.sway.y * 0.02;
    rz += this.sway.x * 0.05;
    rx -= this.sway.y * 0.04;

    if (this.slashT < 1) {
      this.slashT = Math.min(1, this.slashT + dt / this.slashDur);
      const t = this.slashT;
      const sweep = Math.sin(Math.pow(t, 0.65) * Math.PI);
      const dx = this.slashDir.x;
      const dy = this.slashDir.y;
      const pw = 0.9 + this.slashPower * 0.35;

      rz -= dx * 1.25 * sweep * pw;
      rx -= dy * 0.85 * sweep * pw;
      px -= dx * 0.26 * sweep * pw;
      py += dy * 0.16 * sweep * pw;
      pz -= 0.34 * sweep * Math.abs(dy) * pw;
      // a little wind-up before the sweep
      if (t < 0.22) {
        const w = t / 0.22;
        rz += dx * 0.35 * (1 - w) * pw;
        rx += dy * 0.25 * (1 - w) * pw;
      }
      this.edgeMat.opacity = 0.9 + sweep * 0.1;
    } else {
      this.edgeMat.opacity = 0.75 + Math.sin(this.idle * 2.2) * 0.12;
    }

    this.pivot.position.set(px, py, pz);
    this.pivot.rotation.set(rx, ry, rz);
  }
}
