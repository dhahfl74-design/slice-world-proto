import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  검기(剣氣) 웨이브 — 레벨업하면 칼을 휘두를 때 그 각도 그대로 날아간다.
 *  · 초승달 모양의 발광 메쉬가 전방으로 날아가며 닿는 몹을 두 동강 낸다
 *  · 레벨이 오르면 크기·사거리·관통 수·색이 강화된다
 * ------------------------------------------------------------------ */

const GEO_CACHE = new Map();

function crescentGeometry(radius) {
  const key = radius.toFixed(2);
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);

  const shape = new THREE.Shape();
  const a0 = -Math.PI * 0.52;
  const a1 = Math.PI * 0.52;
  const N = 26;
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((a1 - a0) * i) / N;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = N; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / N;
    shape.lineTo(Math.cos(a) * radius * 0.74, Math.sin(a) * radius * 0.74);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false, curveSegments: 1 });
  GEO_CACHE.set(key, geo);
  return geo;
}

export class SwordWaveField {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.waves = [];
    this.maxWaves = 6;
  }

  /**
   * @param {object} p
   * @param {THREE.Vector3} p.origin   카메라 위치
   * @param {THREE.Vector3} p.dir      진행 방향(정규화)
   * @param {THREE.Quaternion} p.quaternion 카메라 회전(초승달을 화면에 정면으로)
   * @param {number} p.angle           스와이프 각도(라디안, 화면 기준)
   * @param {object} p.cfg             { radius, speed, range, pierce, color }
   * @param {THREE.Vector3} p.cutNormal 절단면 노멀(스와이프 평면)
   */
  fire({ origin, dir, quaternion, angle, cfg, cutNormal }) {
    if (this.waves.length >= this.maxWaves) this.remove(0);

    const geo = crescentGeometry(cfg.radius);
    const mat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    const group = new THREE.Group();
    const main = new THREE.Mesh(geo, mat);
    group.add(main);
    const core = new THREE.Mesh(geo, coreMat);
    core.scale.setScalar(1.02);
    core.position.z = 0.04;
    group.add(core);

    group.position.copy(origin).addScaledVector(dir, 4.0);
    group.quaternion.copy(quaternion);
    group.rotateZ(angle);
    group.scale.setScalar(0.4);

    const light = new THREE.PointLight(cfg.color, 14, 18, 2);
    group.add(light);

    const start = group.position.clone();
    this.scene.add(group);

    this.waves.push({
      group,
      mat,
      coreMat,
      core,
      light,
      start,
      dir: dir.clone(),
      cutNormal: cutNormal.clone(),
      cfg,
      traveled: 0,
      hits: new Set(),
      cuts: 0,
      fragCuts: 0,
      alive: true,
    });
  }

  remove(i) {
    const w = this.waves[i];
    if (!w) return;
    this.scene.remove(w.group);
    w.mat.dispose();
    w.coreMat.dispose();
    this.waves.splice(i, 1);
  }

  clear() {
    while (this.waves.length) this.remove(this.waves.length - 1);
  }

  update(dt) {
    const world = this.world;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      const step = w.cfg.speed * dt;
      w.traveled += step;
      w.group.position.addScaledVector(w.dir, step);

      // 화면상 크기를 유지하며 멀어지는 느낌: 거리에 비례해 커진다
      const grow = Math.min(2.6, 0.4 + w.traveled * 0.09);
      w.group.scale.setScalar(grow);
      const fadeStart = w.cfg.range * 0.82;
      if (w.traveled > fadeStart) {
        const k = Math.max(0, 1 - (w.traveled - fadeStart) / (w.cfg.range - fadeStart));
        w.mat.opacity = 0.95 * k;
        w.coreMat.opacity = 0.22 * k;
      }
      w.light.intensity = 14 * (1 - Math.min(1, w.traveled / w.cfg.range));

      const radius = w.cfg.radius * (0.72 + w.traveled * 0.045);

      // ---- 몹 관통 절단 ----
      for (const m of world.monsters.slice()) {
        if (!m.alive || w.hits.has(m)) continue;
        if (w.cuts >= w.cfg.pierce) break;
        const center = m.group.position;
        const cy = center.y + m.def.height * 0.5;
        const vx = center.x - w.start.x;
        const vy = cy - w.start.y;
        const vz = center.z - w.start.z;
        const along = vx * w.dir.x + vy * w.dir.y + vz * w.dir.z;
        if (Math.abs(along - w.traveled) > 3.0) continue;
        const px = vx - w.dir.x * along;
        const py = vy - w.dir.y * along;
        const pz = vz - w.dir.z * along;
        const perp = Math.hypot(px, py, pz);
        if (perp > radius + m.def.radius * 0.85) continue;

        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
          w.cutNormal,
          new THREE.Vector3(center.x, cy, center.z)
        );
        w.hits.add(m);
        const res = world.sliceMonster(m, plane, { source: 'wave', from: w.start.clone() });
        if (res) {
          w.cuts += 1;
          world.effects.burst(center.clone().setY(cy), w.cutNormal, 14, 6, 3);
        }
      }

      // ---- 잘린 파편도 검기로 한 번 더 (과도한 증식 방지) ----
      let fragCuts = 0;
      for (const f of world.fragments.slice()) {
        if (w.hits.has(f) || fragCuts > 2 || w.fragCuts > 9) continue;
        if (f.size < world.minFragmentSize) continue;
        const p = f.group.position;
        const vx = p.x - w.start.x;
        const vy = p.y - w.start.y;
        const vz = p.z - w.start.z;
        const along = vx * w.dir.x + vy * w.dir.y + vz * w.dir.z;
        if (Math.abs(along - w.traveled) > 3.0) continue;
        const px = vx - w.dir.x * along;
        const py = vy - w.dir.y * along;
        const pz = vz - w.dir.z * along;
        if (Math.hypot(px, py, pz) > radius + f.size * 0.6) continue;
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(w.cutNormal, p.clone());
        w.hits.add(f);
        if (world.sliceFragment(f, plane)) {
          fragCuts += 1;
          w.fragCuts = (w.fragCuts || 0) + 1;
        }
      }

      if (w.traveled > w.cfg.range) this.remove(i);
    }
  }
}
