import * as THREE from 'three';

const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);

/** 초승달 모양 슬래시 리본 — 양끝이 뾰족하게 줄어드는 호 */
function crescentArcGeo(radius, width, start, theta, seg = 30) {
  const pos = [];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const a = start + theta * t;
    const taper = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.55);
    const w = Math.max(0.004, width * taper);
    const rIn = radius - w * 0.5;
    const rOut = radius + w * 0.5;
    pos.push(Math.cos(a) * rIn, Math.sin(a) * rIn, 0);
    pos.push(Math.cos(a) * rOut, Math.sin(a) * rOut, 0);
    if (i < seg) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function radialTexture(inner = 'rgba(255,255,255,0.95)', outer = 'rgba(255,120,30,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, 'rgba(255,170,70,0.55)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sparks, debris shards, shock rings, slash arcs, lightning, ghost streaks. */
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.shardGeo = new THREE.TetrahedronGeometry(0.085, 0);
    this.mats = [
      new THREE.MeshBasicMaterial({ color: 0xffc45e }),
      new THREE.MeshBasicMaterial({ color: 0xfff3d0 }),
      new THREE.MeshBasicMaterial({ color: 0x9ff6ff }),
      new THREE.MeshBasicMaterial({ color: 0xff7a3c }),
    ];
    this.shards = [];
    this.rings = [];
    this.arcs = [];
    this.bolts = [];
    this.streaks = [];
    this.pillars = [];
    this.flashes = [];
    this.patches = [];
    this.ringGeo = new THREE.RingGeometry(0.9, 1.0, 48);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x9ff6ff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.glowTex = radialTexture();
    this.flashGeo = new THREE.SphereGeometry(1, 16, 12);
    this.nearCam = null;
    this.streakGeo = new THREE.PlaneGeometry(1, 1);
  }

  /** 카메라 바로 앞에서 터지는 조각은 화면을 가리므로 살짝 밀어낸다 */
  _nudge(pos) {
    if (!this.nearCam) return pos;
    const d = pos.distanceTo(this.nearCam);
    if (d >= 1.3) return pos;
    const out = pos.clone().sub(this.nearCam);
    if (out.lengthSq() < 1e-4) out.set(0, -0.2, -1);
    return this.nearCam.clone().addScaledVector(out.normalize(), 1.45);
  }

  shard(pos, normal, colorIndex = 0, speed = 4) {
    if (this.shards.length > 260) return;
    const m = new THREE.Mesh(this.shardGeo, this.mats[colorIndex % this.mats.length]);
    m.position.copy(this._nudge(pos));
    const v = new THREE.Vector3(
      normal.x + (Math.random() - 0.5) * 1.6,
      normal.y + Math.random() * 1.6 + 0.6,
      normal.z + (Math.random() - 0.5) * 1.6
    ).normalize().multiplyScalar(speed * (0.45 + Math.random()));
    m.userData.v = v;
    m.userData.av = new THREE.Vector3(
      (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 14
    );
    m.userData.life = 0.55 + Math.random() * 0.5;
    m.userData.max = m.userData.life;
    this.scene.add(m);
    this.shards.push(m);
  }

  burst(pos, normal, count = 14, speed = 5, colorIndex = 0) {
    for (let i = 0; i < count; i++) {
      this.shard(pos, normal, colorIndex + (i % 2), speed);
    }
  }

  ring(pos, normal, color = 0x9ff6ff, maxScale = 6, life = 0.45) {
    if (this.rings.length > 26) return;
    const mat = this.ringMat.clone();
    mat.color.setHex(color);
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.copy(pos);
    m.quaternion.setFromUnitVectors(_z, normal.clone().normalize());
    m.scale.setScalar(0.2);
    m.userData = { life, max: life, maxScale };
    this.scene.add(m);
    this.rings.push(m);
  }

  /**
   * 다층 3D 슬래시 아크 — 카메라 앞에 세 겹의 발광 리본이 그어진다.
   * stage 1(베기) / 2(역베기) / 3(내려찍기)에 따라 각도·두께가 달라진다.
   */
  slashArc(quat, pos, {
    radius = 2.6, theta = 2.1, start = -1.05, color = 0xfff0c8, life = 0.2, stage = 1,
  } = {}) {
    if (this.arcs.length > 18) return;
    const group = new THREE.Group();
    group.position.copy(pos);
    group.quaternion.copy(quat);
    group.rotateZ(stage === 3 ? -0.55 : (stage === 2 ? 0.15 : -0.8));
    group.translateX(stage === 2 ? 0.15 : 0.42);
    group.translateY(stage === 3 ? -0.3 : -0.46);
    const layers = stage >= 3
      ? [
        { r: radius, w: radius * 0.34, c: color, o: 0.72 },
        { r: radius, w: radius * 0.12, c: 0xffffff, o: 0.9 },
        { r: radius * 1.05, w: radius * 0.52, c: 0xff9a3c, o: 0.34 },
      ]
      : [
        { r: radius, w: radius * 0.3, c: color, o: 0.7 },
        { r: radius, w: radius * 0.08, c: 0xffffff, o: 0.85 },
      ];
    const meshes = [];
    for (const L of layers) {
      const geo = crescentArcGeo(L.r, L.w, start, theta);
      const mat = new THREE.MeshBasicMaterial({
        color: L.c, transparent: true, opacity: L.o, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 6;
      m.userData.baseOpacity = L.o;
      group.add(m);
      meshes.push(m);
    }
    this.scene.add(group);
    this.arcs.push({ group, meshes, life, max: life, spin: (stage === 2 ? -1 : 1) * 1.8, stage });
  }

  /** 번개 — 두 점을 잇는 지그재그 */
  bolt(a, b, color = 0x8fd8ff, life = 0.18) {
    if (this.bolts.length > 26) return;
    const segs = 7;
    const pos = [];
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const p0 = _v.copy(a).lerp(b, t0).clone();
      const p1 = _v2.copy(a).lerp(b, t1).clone();
      const mid = 0.6 + Math.random() * 0.9;
      p0.x += (Math.random() - 0.5) * mid;
      p0.y += (Math.random() - 0.5) * mid;
      p0.z += (Math.random() - 0.5) * mid;
      p1.x += (Math.random() - 0.5) * mid;
      p1.y += (Math.random() - 0.5) * mid;
      p1.z += (Math.random() - 0.5) * mid;
      pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    const line = new THREE.LineSegments(geo, mat);
    line.renderOrder = 6;
    this.scene.add(line);
    this.bolts.push({ line, life, max: life });
  }

  /** 회피 잔상 — 진행 방향으로 늘어난 반투명 잔상 조각 */
  streak(pos, dir, color = 0x9ff6ff, size = 1.1, life = 0.34) {
    if (this.streaks.length > 30) return;
    const mat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const m = new THREE.Mesh(this.streakGeo, mat);
    m.position.copy(pos);
    m.scale.set(size * 0.9, size * 1.9, 1);
    const yaw = Math.atan2(-dir.x, -dir.z);
    m.rotation.set(0, yaw, 0);
    m.renderOrder = 5;
    this.scene.add(m);
    this.streaks.push({ mesh: m, life, max: life, dir: dir.clone() });
  }

  /** 보물상자 기둥 / 각성 폭발 기둥 */
  pillar(pos, color = 0xffd45e, height = 6, life = 0.8) {
    if (this.pillars.length > 12) return;
    const geo = new THREE.CylinderGeometry(0.28, 0.42, 1, 14, 1, true);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.75, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    m.scale.set(1, height, 1);
    this.scene.add(m);
    this.pillars.push({ mesh: m, life, max: life, height });
  }

  /** 타격 순간의 작은 섬광 */
  flash(pos, color = 0xfff0c8, size = 0.9, life = 0.12) {
    if (this.flashes.length > 20) return;
    pos = this._nudge(pos);
    if (this.nearCam && pos.distanceTo(this.nearCam) < 2.2) size = Math.min(size, 0.42);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    const m = new THREE.Mesh(this.flashGeo, mat);
    m.position.copy(pos);
    m.scale.setScalar(size);
    this.scene.add(m);
    this.flashes.push({ mesh: m, life, max: life, size });
  }

  /** 바닥에 남는 불길/장판 — 지속 피해의 시각 표현 */
  patch(pos, color = 0xff7a2b, radius = 2, life = 3) {
    if (this.patches.length > 14) return;
    const mat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const geo = new THREE.CircleGeometry(1, 24);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, 0.06, pos.z);
    m.scale.setScalar(radius);
    m.renderOrder = 2;
    this.scene.add(m);
    this.patches.push({ mesh: m, life, max: life, radius, phase: Math.random() * 6 });
  }

  update(dt) {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const m = this.shards[i];
      const u = m.userData;
      u.life -= dt;
      if (u.life <= 0) {
        this.scene.remove(m);
        this.shards.splice(i, 1);
        continue;
      }
      u.v.y -= 22 * dt;
      m.position.addScaledVector(u.v, dt);
      if (m.position.y < 0.03) {
        m.position.y = 0.03;
        u.v.y *= -0.35;
        u.v.x *= 0.7;
        u.v.z *= 0.7;
      }
      m.rotation.x += u.av.x * dt;
      m.rotation.y += u.av.y * dt;
      m.rotation.z += u.av.z * dt;
      const k = u.life / u.max;
      m.scale.setScalar(Math.max(0.05, k));
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const m = this.rings[i];
      m.userData.life -= dt;
      const k = 1 - m.userData.life / m.userData.max;
      if (m.userData.life <= 0) {
        m.material.dispose();
        this.scene.remove(m);
        this.rings.splice(i, 1);
        continue;
      }
      m.scale.setScalar(0.2 + k * m.userData.maxScale);
      m.material.opacity = (1 - k) * 0.9;
    }

    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.life -= dt;
      const k = 1 - Math.max(0, a.life) / a.max;
      if (a.life <= 0) {
        for (const m of a.meshes) { m.geometry.dispose(); m.material.dispose(); }
        this.scene.remove(a.group);
        this.arcs.splice(i, 1);
        continue;
      }
      const grow = 0.96 + k * 0.1;
      a.group.scale.setScalar(grow);
      a.group.rotateZ(a.spin * dt * 2.6);
      const fade = Math.pow(1 - k, 0.7);
      for (const m of a.meshes) m.material.opacity = m.userData.baseOpacity * fade;
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) {
        b.line.geometry.dispose();
        b.line.material.dispose();
        this.scene.remove(b.line);
        this.bolts.splice(i, 1);
        continue;
      }
      b.line.material.opacity = Math.pow(Math.max(0, b.life) / b.max, 0.7);
    }

    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const s = this.streaks[i];
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.material.dispose();
        this.scene.remove(s.mesh);
        this.streaks.splice(i, 1);
        continue;
      }
      const k = s.life / s.max;
      s.mesh.position.addScaledVector(s.dir, -dt * 4.5);
      s.mesh.material.opacity = 0.55 * k;
      s.mesh.scale.y *= 1 + dt * 1.2;
    }

    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i];
      p.life -= dt;
      const k = 1 - Math.max(0, p.life) / p.max;
      if (p.life <= 0) {
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.scene.remove(p.mesh);
        this.pillars.splice(i, 1);
        continue;
      }
      p.mesh.material.opacity = 0.75 * Math.pow(1 - k, 1.3);
      p.mesh.scale.x = p.mesh.scale.z = 1 + k * 1.4;
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.mesh.material.dispose();
        this.scene.remove(f.mesh);
        this.flashes.splice(i, 1);
        continue;
      }
      const k = f.life / f.max;
      f.mesh.material.opacity = 0.5 * Math.pow(k, 0.6);
      f.mesh.scale.setScalar(f.size * (1.5 - k * 0.6));
    }

    for (let i = this.patches.length - 1; i >= 0; i--) {
      const p = this.patches[i];
      p.life -= dt;
      p.phase += dt * 9;
      if (p.life <= 0) {
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.scene.remove(p.mesh);
        this.patches.splice(i, 1);
        continue;
      }
      const k = Math.min(1, p.life / 0.6);
      p.mesh.material.opacity = (0.28 + Math.sin(p.phase) * 0.12) * k;
      p.mesh.scale.setScalar(p.radius * (0.92 + Math.sin(p.phase * 0.7) * 0.06));
    }
  }

  clear() {
    for (const m of this.shards) this.scene.remove(m);
    this.shards.length = 0;
    for (const m of this.rings) { m.material.dispose(); this.scene.remove(m); }
    this.rings.length = 0;
    for (const a of this.arcs) {
      for (const m of a.meshes) { m.geometry.dispose(); m.material.dispose(); }
      this.scene.remove(a.group);
    }
    this.arcs.length = 0;
    for (const b of this.bolts) { b.line.geometry.dispose(); b.line.material.dispose(); this.scene.remove(b.line); }
    this.bolts.length = 0;
    for (const s of this.streaks) { s.mesh.material.dispose(); this.scene.remove(s.mesh); }
    this.streaks.length = 0;
    for (const p of this.pillars) { p.mesh.geometry.dispose(); p.mesh.material.dispose(); this.scene.remove(p.mesh); }
    this.pillars.length = 0;
    for (const f of this.flashes) { f.mesh.material.dispose(); this.scene.remove(f.mesh); }
    this.flashes.length = 0;
    for (const p of this.patches) { p.mesh.geometry.dispose(); p.mesh.material.dispose(); this.scene.remove(p.mesh); }
    this.patches.length = 0;
  }
}
