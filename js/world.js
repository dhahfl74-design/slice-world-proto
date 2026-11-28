import * as THREE from 'three';
import { sliceGeometry } from './slicer.js';
import { buildLayout, buildProp } from './props.js';
import { Effects } from './effects.js';

const GRAVITY = 26;
const MIN_FRAGMENT_SIZE = 0.22; // smaller shards stop being sliceable
const MAX_FRAGMENTS = 120;
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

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
    // keep stars away from the seam so the wrapped sphere has no hard edge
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

    this.objects = [];
    this.fragments = [];
    this.effects = new Effects(scene);
    this.time = 0;
    this.boss = null;
    this.bossTimer = 0;

    this.buildEnvironment();
    this.spawnAll();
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

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(24.6, 25.1, 96),
      new THREE.MeshBasicMaterial({ color: 0x6ff2ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    scene.add(ring);

    const hemi = new THREE.HemisphereLight(0x8ea6e0, 0x3a2c34, 1.2);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffc08a, 2.8);
    sun.position.set(34, 46, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -55;
    sun.shadow.camera.right = 55;
    sun.shadow.camera.top = 55;
    sun.shadow.camera.bottom = -55;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 160;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);
    this.sun = sun;

    const beacon = new THREE.PointLight(0x9fd8ff, 90, 140, 2);
    beacon.position.set(0, 47, -2);
    scene.add(beacon);

    const rim = new THREE.DirectionalLight(0x6b8bff, 0.85);
    rim.position.set(-30, 20, -40);
    scene.add(rim);
    scene.add(new THREE.AmbientLight(0x6a4a3a, 0.35));

    // distant skyline (decor, not sliceable)
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    towerGeo.translate(0, 0.5, 0);
    const count = 90;
    const inst = new THREE.InstancedMesh(
      towerGeo,
      new THREE.MeshStandardMaterial({ color: 0x121a2c, roughness: 0.95, metalness: 0.1 }),
      count
    );
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 58 + Math.random() * 95;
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

  spawnAll() {
    for (const obj of this.objects) {
      if (obj.mesh) {
        this.root.remove(obj.mesh);
        obj.mesh.geometry.dispose();
      }
    }
    this.objects.length = 0;
    this.boss = null;

    const layout = buildLayout();
    for (const item of layout) {
      const def = buildProp(item.type, item.params || {});
      const mesh = new THREE.Mesh(def.geometry, this.material);
      mesh.position.set(item.pos[0], item.pos[1] || 0, item.pos[2]);
      mesh.rotation.y = item.rotY || 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
      const obj = { kind: 'object', mesh, def, alive: true, type: item.type, key: item.key || null, punch: 0 };
      mesh.userData.owner = obj;
      this.objects.push(obj);
      if (item.key === 'boss') this.boss = obj;
    }
  }

  reset() {
    this.spawnAll();
    this.clearFragments();
    this.effects.clear();
    this.time = 0;
    this.bossTimer = 0;
  }

  disposeFragment(frag) {
    this.fragRoot.remove(frag.group);
    frag.group.traverse((c) => {
      if (c.isMesh) c.geometry.dispose();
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

  /** Every mesh a slash can hit: alive props + every fragment piece. */
  hitMeshes() {
    const out = [];
    for (const o of this.objects) {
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

  /**
   * Slice a group of shells by a world-space plane.
   * Returns {pos:[{geometry,cap,material}], neg:[...]} or null when nothing solid was split.
   */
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

  /** Cut a whole prop. Returns { fragments, tier, name } or null on a graze. */
  sliceObject(obj, planeWorld) {
    if (!obj.alive || !obj.mesh) return null;
    const mesh = obj.mesh;
    mesh.updateMatrixWorld(true);
    const shells = [{ geometry: mesh.geometry, material: this.material, solid: true }];
    const parts = this.splitShells(shells, mesh.matrixWorld, planeWorld);
    if (!parts) return null;

    const made = [];
    if (parts.pos.length) made.push(this.buildFragment(parts.pos, mesh.matrixWorld, planeWorld, true));
    if (parts.neg.length) made.push(this.buildFragment(parts.neg, mesh.matrixWorld, planeWorld, false));

    obj.alive = false;
    mesh.userData.owner = null;
    this.root.remove(mesh);
    mesh.geometry.dispose();
    obj.mesh = null;

    return { fragments: made.length, tier: obj.def.tier, name: obj.def.name, pieces: made };
  }

  /** Recursively cut an already-separated fragment. */
  sliceFragment(frag, planeWorld) {
    if (!frag || frag.fading) return null;
    frag.group.updateMatrixWorld(true);
    const parts = this.splitShells(frag.shells, frag.group.matrixWorld, planeWorld);
    if (!parts) return null;

    const made = [];
    if (parts.pos.length) made.push(this.buildFragment(parts.pos, frag.group.matrixWorld, planeWorld, true));
    if (parts.neg.length) made.push(this.buildFragment(parts.neg, frag.group.matrixWorld, planeWorld, false));
    if (made.length < 2) {
      // nothing usable — roll back the throwaway geometry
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
      dir.x * (1.8 + Math.random() * 1.2),
      Math.abs(dir.y) * 0.9 + 0.7 + Math.random() * 1.1,
      dir.z * (1.8 + Math.random() * 1.2)
    );
    // a near-horizontal cut separates the halves vertically only: nudge sideways so the
    // top piece visibly slides / tips instead of dropping straight back down
    const flat = new THREE.Vector3(n.x, 0, n.z);
    if (flat.lengthSq() < 0.05) flat.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    if (flat.lengthSq() > 1e-4) {
      flat.normalize().multiplyScalar((1.2 + Math.random() * 1.1) * (isPos ? 1 : 0.35));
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
        (Math.random() - 0.5) * 2.2 + flat.z * 1.1,
        (Math.random() - 0.5) * 2.2,
        (Math.random() - 0.5) * 2.2 - flat.x * 1.1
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

  /** Lowest world-space point of a fragment's bounding box. */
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

  hitBlocked(obj, point, normal) {
    obj.punch = 0.22;
    this.effects.burst(point, normal, 10, 4.5, 0);
    this.effects.ring(point, normal, 0xff7a4a, 2.2, 0.3);
  }

  update(dt) {
    this.time += dt;

    for (let i = this.fragments.length - 1; i >= 0; i--) {
      const b = this.fragments[i];
      b.age += dt;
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
      if (b.age > 11) b.fading = true;
      if (b.fading) {
        const k = 1 - (b.age - 11) / 1.2;
        b.group.scale.setScalar(Math.max(0.001, k));
        if (k <= 0) {
          this.disposeFragment(b);
          this.fragments.splice(i, 1);
        }
      }
    }

    for (const o of this.objects) {
      if (!o.alive || !o.mesh) continue;
      if (o.punch > 0) {
        o.punch = Math.max(0, o.punch - dt);
        const k = Math.sin((1 - o.punch / 0.22) * Math.PI) * 0.05;
        o.mesh.scale.setScalar(1 + k);
      }
    }

    if (this.boss && !this.boss.alive) {
      this.bossTimer -= dt;
      if (this.bossTimer <= 0) this.respawnBoss();
    }

    this.effects.update(dt);
  }

  respawnBoss() {
    const def = buildProp('boss', {});
    const mesh = new THREE.Mesh(def.geometry, this.material);
    mesh.position.set(0, 0, -2);
    mesh.rotation.y = Math.PI / 4;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    const obj = { kind: 'object', mesh, def, alive: true, type: 'boss', key: 'boss', punch: 0 };
    mesh.userData.owner = obj;
    this.objects.push(obj);
    this.boss = obj;
    this.effects.ring(new THREE.Vector3(0, 2, -2), new THREE.Vector3(0, 1, 0), 0xffb648, 14, 0.9);
  }

  onBossCut() {
    this.bossTimer = 12;
  }

  get minFragmentSize() {
    return MIN_FRAGMENT_SIZE;
  }
}
