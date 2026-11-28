import * as THREE from 'three';

const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);

/** Sparks, debris shards and shock rings. Light-weight, pooled-ish, no allocations in the loop. */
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
    this.ringGeo = new THREE.RingGeometry(0.9, 1.0, 48);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x9ff6ff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  shard(pos, normal, colorIndex = 0, speed = 4) {
    if (this.shards.length > 260) return;
    const m = new THREE.Mesh(this.shardGeo, this.mats[colorIndex % this.mats.length]);
    m.position.copy(pos);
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
    if (this.rings.length > 24) return;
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
  }

  clear() {
    for (const m of this.shards) this.scene.remove(m);
    this.shards.length = 0;
    for (const m of this.rings) { m.material.dispose(); this.scene.remove(m); }
    this.rings.length = 0;
  }
}
