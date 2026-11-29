import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  드롭 — 골드 · 영혼석 · 회복 구슬 · 보물상자
 *  몹이 죽으면 튀어 올랐다가 플레이어에게 빨려 들어와 회수된다.
 * ------------------------------------------------------------------ */

const KIND = {
  gold: { color: 0xffd45e, size: 0.17, glow: 0xffa830 },
  soul: { color: 0xc9a0ff, size: 0.2, glow: 0x8a4bff },
  heal: { color: 0x6ff2a0, size: 0.19, glow: 0x2aff8a },
};

/** 상자 등급 색 — 일반 / 희귀 / 영웅 / 전설 */
export const CHEST_TINT = [
  { body: 0x8a94a8, edge: 0xd8dee8, glow: 0x9fb2cc, emis: 0x445066 },
  { body: 0x2f6cc0, edge: 0x8fd0ff, glow: 0x5fa8ff, emis: 0x1a4a9a },
  { body: 0x6a35b0, edge: 0xd8b0ff, glow: 0xb46bff, emis: 0x4a1a8a },
  { body: 0xb07818, edge: 0xffe08a, glow: 0xffb638, emis: 0x8a4a00 },
];

export class DropField {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.items = [];
    this.max = 70;
    this.pullRadius = 7.5;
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
    // 보물상자 메쉬
    this.chestGeo = new THREE.BoxGeometry(0.42, 0.34, 0.32);
    this.lidGeo = new THREE.BoxGeometry(0.46, 0.12, 0.36);
    this.bandGeo = new THREE.BoxGeometry(0.48, 0.05, 0.38);
    this.chestMats = CHEST_TINT.map((t) => ({
      body: new THREE.MeshStandardMaterial({
        color: t.body, emissive: t.emis, emissiveIntensity: 0.9,
        roughness: 0.32, metalness: 0.72, flatShading: true,
      }),
      edge: new THREE.MeshStandardMaterial({
        color: t.edge, emissive: t.glow, emissiveIntensity: 1.8,
        roughness: 0.2, metalness: 0.85, flatShading: true,
      }),
    }));
    this.ringGeo = new THREE.RingGeometry(0.34, 0.5, 24);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd45e, transparent: true, opacity: 0.35,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
  }

  spawn(pos, kind = 'gold', value = 0, opts = {}) {
    if (kind !== 'chest' && !KIND[kind]) kind = 'gold';
    if (this.items.length >= this.max) this.removeItem(this.items[0]);
    let mesh;
    if (kind === 'chest') {
      const grade = Math.max(0, Math.min(3, value | 0));
      const mats = this.chestMats[grade];
      const g = new THREE.Group();
      const body = new THREE.Mesh(this.chestGeo, mats.body);
      body.castShadow = true;
      const lid = new THREE.Mesh(this.lidGeo, mats.body);
      lid.position.y = 0.22;
      const band = new THREE.Mesh(this.bandGeo, mats.edge);
      band.position.y = 0.12;
      const band2 = new THREE.Mesh(this.bandGeo, mats.edge);
      band2.position.y = 0.24;
      g.add(body, lid, band, band2);
      g.scale.setScalar(1.55 + grade * 0.16);
      mesh = g;
    } else {
      mesh = new THREE.Mesh(this.geos[kind], this.mats[kind]);
    }
    mesh.position.copy(pos);
    const ang = Math.random() * Math.PI * 2;
    const sp = 1.6 + Math.random() * 2.6;
    const item = {
      kind,
      value,
      mesh,
      glow: kind === 'chest' ? new THREE.Mesh(
        this.geos.gold,
        new THREE.MeshBasicMaterial({
          color: CHEST_TINT[Math.max(0, Math.min(3, value | 0))].glow,
          transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false,
        })
      ) : null,
      vel: new THREE.Vector3(Math.cos(ang) * sp, 4 + Math.random() * 3, Math.sin(ang) * sp),
      t: 0,
      phase: 0,
      magnet: false,
      delay: opts.delay ?? (kind === 'chest' ? 0.45 : 0),
    };
    this.scene.add(mesh);
    if (item.glow) {
      item.glow.position.set(pos.x, 0.4, pos.z);
      item.glow.scale.setScalar(1.1 + (value | 0) * 0.5);
      this.scene.add(item.glow);
    }
    this.items.push(item);
    return item;
  }

  removeItem(item) {
    const i = this.items.indexOf(item);
    if (i >= 0) this.items.splice(i, 1);
    this.scene.remove(item.mesh);
    if (item.glow) this.scene.remove(item.glow);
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

      if (it.glow) {
        it.glow.position.set(m.position.x, 0.35, m.position.z);
        it.glow.material.opacity = 0.22 + Math.sin(it.t * 5) * 0.08;
      }

      const dist = m.position.distanceTo(target);
      if (!it.magnet && it.t > 0.32 && (it.kind === 'chest' ? it.t > 1.1 : dist < this.pullRadius)) it.magnet = true;

      if (it.magnet) {
        const to = target.clone().sub(m.position);
        const d = to.length();
        if (d < (it.kind === 'chest' ? 1.5 : 1.0)) {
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
      m.rotation.y += dt * (it.kind === 'chest' ? 1.4 : 3.5);
      if (it.kind !== 'chest') m.rotation.x += dt * 1.7;
      const s = 1 + Math.sin(it.phase) * 0.12;
      if (it.kind === 'chest') {
        const grade = Math.max(0, Math.min(3, it.value | 0));
        m.position.y = Math.max(0.2, m.position.y);
        m.scale.setScalar((1.55 + grade * 0.16) * (1 + Math.sin(it.t * 3.2) * 0.04));
      } else {
        m.scale.setScalar(s * (it.kind === 'soul' ? 1.15 : 1));
      }
    }
  }

  clear() {
    for (const it of this.items.slice()) this.removeItem(it);
    this.items.length = 0;
  }
}
