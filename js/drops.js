import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  드롭 — 골드 · 영혼석 · 회복 구슬
 *  몹이 죽으면 튀어 올랐다가 플레이어에게 빨려 들어와 회수된다.
 * ------------------------------------------------------------------ */

const KIND = {
  gold: { color: 0xffd45e, size: 0.17, glow: 0xffa830 },
  soul: { color: 0xc9a0ff, size: 0.2, glow: 0x8a4bff },
  heal: { color: 0x6ff2a0, size: 0.19, glow: 0x2aff8a },
};

export class DropField {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.items = [];
    this.max = 60;
    this.geos = {};
    this.mats = {};
    for (const [k, c] of Object.entries(KIND)) {
      this.geos[k] = new THREE.OctahedronGeometry(c.size, 0);
      this.mats[k] = new THREE.MeshStandardMaterial({
        color: c.color,
        emissive: c.glow,
        emissiveIntensity: 2.4,
        roughness: 0.25,
        metalness: 0.5,
        flatShading: true,
      });
    }
    this.ringGeo = new THREE.RingGeometry(0.34, 0.5, 24);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd45e, transparent: true, opacity: 0.35,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
  }

  spawn(pos, kind = 'gold', value = 0, opts = {}) {
    if (!KIND[kind]) kind = 'gold';
    if (this.items.length >= this.max) this.removeItem(this.items[0]);
    const mesh = new THREE.Mesh(this.geos[kind], this.mats[kind]);
    mesh.position.copy(pos);
    const ang = Math.random() * Math.PI * 2;
    const sp = 1.6 + Math.random() * 2.6;
    const item = {
      kind,
      value,
      mesh,
      vel: new THREE.Vector3(Math.cos(ang) * sp, 4 + Math.random() * 3, Math.sin(ang) * sp),
      t: 0,
      phase: 0,
      magnet: false,
      delay: opts.delay || 0,
    };
    this.scene.add(mesh);
    this.items.push(item);
    return item;
  }

  removeItem(item) {
    const i = this.items.indexOf(item);
    if (i >= 0) this.items.splice(i, 1);
    this.scene.remove(item.mesh);
  }

  update(dt, playerPos, playerEye = 1.4) {
    const target = new THREE.Vector3(playerPos.x, playerEye, playerPos.z);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const m = it.mesh;

      if (it.delay > 0) {
        it.delay -= dt;
        m.position.addScaledVector(it.vel, dt);
        it.vel.y -= 18 * dt;
        if (m.position.y < 0.2) { m.position.y = 0.2; it.vel.y = Math.abs(it.vel.y) * 0.35; }
        continue;
      }

      if (!it.magnet && it.t > 0.32) it.magnet = true;

      if (it.magnet) {
        const to = target.clone().sub(m.position);
        const d = to.length();
        if (d < 1.0) {
          it.mesh.scale.setScalar(Math.max(0.001, d));
          this.removeItem(it);
          this.world.onPickup?.({ kind: it.kind, value: it.value, pos: m.position.clone() });
          continue;
        }
        to.normalize();
        const speed = 9 + Math.min(26, 30 / Math.max(0.4, d) * 2.2);
        m.position.addScaledVector(to, speed * dt);
      } else {
        m.position.addScaledVector(it.vel, dt);
        it.vel.y -= 18 * dt;
        if (m.position.y < 0.2) { m.position.y = 0.2; it.vel.y = Math.abs(it.vel.y) * 0.4; it.vel.x *= 0.7; it.vel.z *= 0.7; }
      }

      it.phase += dt * 6;
      m.rotation.y += dt * 3.5;
      m.rotation.x += dt * 1.7;
      const s = 1 + Math.sin(it.phase) * 0.12;
      m.scale.setScalar(s * (it.kind === 'soul' ? 1.15 : 1));
    }
  }

  clear() {
    for (const it of this.items.slice()) this.removeItem(it);
    this.items.length = 0;
  }
}
