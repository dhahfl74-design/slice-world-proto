import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  적 공격 예고 장판 (Red Telegraph)
 *
 *  · 공격이 들어올 자리를 바닥에 미리 그린다 — 모양 = 실제 판정 범위
 *    (원 = 주변 강타, 부채꼴 = 전방 휘두르기, 돌진선 = 직선 돌진)
 *  · 시계처럼 안쪽부터 차오르고, 가득 차는 순간이 타격 순간이다
 *  · 색만이 아니라 '모양'으로 구분한다 (원/부채꼴/긴 레인)
 *  · 큰 공격일수록 오래 예고한다 (windup 시간과 연동)
 * ------------------------------------------------------------------ */

const TWO_PI = Math.PI * 2;

function circleGeo() {
  const g = new THREE.CircleGeometry(1, 48);
  g.rotateX(-Math.PI / 2);
  return g;
}

function sectorGeo(angle) {
  const start = Math.PI / 2 - angle / 2;
  const g = new THREE.CircleGeometry(1, 32, start, angle);
  g.rotateX(-Math.PI / 2);
  return g;
}

function ringGeo(angle) {
  if (angle >= TWO_PI - 0.01) {
    const g = new THREE.RingGeometry(0.955, 1, 64);
    g.rotateX(-Math.PI / 2);
    return g;
  }
  const start = Math.PI / 2 - angle / 2;
  const g = new THREE.RingGeometry(0.94, 1, 40, 1, start, angle);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** XZ 평면 위 사각형 여러 개를 한 지오메트리로 (레인 테두리용) */
function quadsGeo(rects) {
  const pos = [];
  for (const [x0, z0, x1, z1] of rects) {
    pos.push(x0, 0, z0, x1, 0, z0, x1, 0, z1);
    pos.push(x0, 0, z0, x1, 0, z1, x0, 0, z1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function laneGeo() {
  const g = new THREE.PlaneGeometry(1, 1, 1, 1);
  g.translate(0, 0.5, 0);
  g.rotateX(-Math.PI / 2); // z 0 .. -1 (정면), x -0.5 .. 0.5
  return g;
}

const GEO = {
  circle: null,
  sector: null,
  sectorWide: null,
  lane: null,
  ringC: null,
  ringS: null,
  ringW: null,
  ringLane: null,
};

function geos(kind) {
  if (!GEO.circle) {
    GEO.circle = circleGeo();
    GEO.sector = sectorGeo(1.6);
    GEO.sectorWide = sectorGeo(2.5);
    GEO.lane = laneGeo();
    GEO.ringC = ringGeo(TWO_PI);
    GEO.ringS = ringGeo(1.6);
    GEO.ringW = ringGeo(2.5);
    GEO.ringLane = quadsGeo([
      [-0.5, 0, -0.47, -1],
      [0.47, 0, 0.5, -1],
      [-0.5, -1, 0.5, -0.965],
    ]);
  }
  switch (kind) {
    case 'sector': return { fill: GEO.sector, ring: GEO.ringS };
    case 'sectorWide': return { fill: GEO.sectorWide, ring: GEO.ringW };
    case 'lane': return { fill: GEO.lane, ring: GEO.ringLane };
    default: return { fill: GEO.circle, ring: GEO.ringC };
  }
}

const MAX_DECALS = 16;

export class TelegraphField {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.renderOrder = 2;
    scene.add(this.root);
    this.cache = [];
    this.active = [];
    this.time = 0;
  }

  _decal() {
    let d = this.cache.pop();
    if (d) {
      d.group.visible = true;
      return d;
    }
    const group = new THREE.Group();
    group.rotation.order = 'YXZ';
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xff3a2a, transparent: true, opacity: 0.16, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const clockMat = new THREE.MeshBasicMaterial({
      color: 0xff5a3a, transparent: true, opacity: 0.3, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff6a44, transparent: true, opacity: 0.8, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const fill = new THREE.Mesh(GEO.circle || circleGeo(), fillMat);
    const clock = new THREE.Mesh(GEO.circle || circleGeo(), clockMat);
    const ring = new THREE.Mesh(GEO.ringC || ringGeo(TWO_PI), ringMat);
    fill.position.y = 0.035;
    clock.position.y = 0.038;
    ring.position.y = 0.042;
    fill.renderOrder = 1;
    clock.renderOrder = 2;
    ring.renderOrder = 3;
    group.add(fill, clock, ring);
    group.visible = false;
    this.root.add(group);
    d = { group, fill, clock, ring, fillMat, clockMat, ringMat, active: false };
    return d;
  }

  /**
   * 예고 장판 표시.
   * @param {object} o { x, z, kind, radius, len, width, rotY, dur, color, mon }
   */
  show(o = {}) {
    const kind = o.kind || 'circle';
    const g = geos(kind);
    let d;
    if (this.active.length >= MAX_DECALS) d = this.active.shift();
    else d = this._decal();

    d.kind = kind;
    d.fill.geometry = g.fill;
    d.ring.geometry = g.ring;
    d.clock.geometry = g.fill;
    d.mon = o.mon || null;
    d.t = 0;
    d.dur = Math.max(0.12, o.dur || 0.5);
    d.x = o.x || 0;
    d.z = o.z || 0;
    d.rotY = o.rotY || 0;
    d.radius = o.radius || 2;
    d.len = o.len || 8;
    d.width = o.width || 2.4;
    d.color = o.color || 0xff3a2a;
    d.state = 'charge';
    d.fadeT = 0;
    d.flash = 0;

    const col = new THREE.Color(d.color);
    d.fillMat.color.copy(col);
    d.clockMat.color.copy(col).offsetHSL(0.01, 0.05, 0.08);
    d.ringMat.color.copy(col).offsetHSL(0, 0, 0.12);
    d.fillMat.opacity = 0.14;
    d.clockMat.opacity = 0.2;
    d.ringMat.opacity = 0.7;

    d.group.position.set(d.x, 0, d.z);
    d.group.rotation.y = d.rotY;
    if (kind === 'lane') {
      d.fill.scale.set(d.width, 1, d.len);
      d.clock.scale.set(d.width, 1, d.len * 0.02);
      d.ring.scale.set(d.width, 1, d.len);
    } else {
      d.fill.scale.set(d.radius, 1, d.radius);
      d.clock.scale.set(d.radius * 0.02, 1, d.radius * 0.02);
      const wide = kind === 'sectorWide';
      d.ring.scale.set(d.radius, 1, d.radius);
      if (kind === 'sector' || wide) {
        // 부채꼴 테두리가 채움과 같은 반경을 쓰도록
        d.ring.scale.set(d.radius, 1, d.radius);
      }
    }
    d.group.visible = true;
    d.active = true;
    this.active.push(d);
    return d;
  }

  /** 타격 순간 — 장판이 하얗게 번쩍였다가 사라진다 */
  strike(d) {
    if (!d.active) return;
    d.state = 'flash';
    d.fadeT = 0;
    d.flash = 1;
  }

  cancel(d) {
    if (!d.active) return;
    d.state = 'cancel';
    d.cancelT = 0;
  }

  /** 몹의 windup 상태에 붙인다 */
  attach(m, o = {}) {
    const rank = m.def.rank;
    const dx = (o.tx ?? 0) - m.group.position.x;
    const dz = (o.tz ?? 0) - m.group.position.z;
    const rotY = Math.atan2(-dx, -dz);
    let opt;
    if (m.def.boss) {
      opt = { kind: 'circle', radius: o.radius || 6.4, color: 0xff2000 };
    } else if (rank === 'large') {
      opt = { kind: 'lane', len: o.len || 9, width: o.width || 3.1, color: 0xff3a1a };
    } else if (rank === 'medium') {
      opt = { kind: 'sector', radius: o.radius || 4.2, color: 0xff3a2a };
    } else {
      opt = { kind: 'circle', radius: o.radius || 2.6, color: 0xff4a2a };
    }
    const d = this.show({
      x: m.group.position.x, z: m.group.position.z, rotY,
      dur: o.dur || m.def.windup, mon: m, ...opt,
    });
    m.telegraph = d;
    return d;
  }

  /** 몹이 죽거나 경직되었을 때 */
  forMonster(m, how = 'cancel') {
    for (const d of this.active) {
      if (d.mon === m) {
        if (how === 'strike') this.strike(d);
        else this.cancel(d);
      }
    }
  }

  update(dt) {
    this.time += dt;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const d = this.active[i];
      if (!d.active) { this.active.splice(i, 1); continue; }

      // 몹을 따라간다 (돌진·추격으로 위치가 바뀌므로)
      if (d.mon && d.mon.alive && d.state === 'charge') {
        d.group.position.x = d.mon.group.position.x;
        d.group.position.z = d.mon.group.position.z;
      }

      if (d.state === 'charge') {
        d.t += dt;
        const p = Math.min(1, d.t / d.dur);
        d.p = p;
        if (d.kind === 'lane') {
          d.clock.scale.set(d.width, 1, d.len * Math.max(0.02, p));
        } else {
          const s = d.radius * Math.max(0.02, p);
          d.clock.scale.set(s, 1, s);
        }
        // 가득 차기 직전 — 테두리가 빠르게 맥동한다
        const near = p > 0.72 ? (p - 0.72) / 0.28 : 0;
        d.fillMat.opacity = 0.13 + p * 0.08 + near * 0.05;
        d.clockMat.opacity = 0.16 + p * 0.3;
        d.ringMat.opacity = 0.55 + Math.sin(this.time * (14 + near * 34)) * 0.18 + near * 0.2;
        if (p >= 1) this.strike(d);
      } else if (d.state === 'flash') {
        d.fadeT += dt;
        const k = Math.min(1, d.fadeT / 0.16);
        d.fillMat.opacity = 0.35 * (1 - k);
        d.clockMat.opacity = 0.85 * (1 - k);
        d.ringMat.opacity = 1.0 * (1 - k);
        const pop = 1 + k * 0.12;
        if (d.kind === 'lane') d.clock.scale.set(d.width * pop, 1, d.len);
        else d.clock.scale.set(d.radius * pop, 1, d.radius * pop);
        if (k >= 1) this._release(d);
      } else if (d.state === 'cancel') {
        d.cancelT = (d.cancelT || 0) + dt;
        const k = Math.min(1, d.cancelT / 0.14);
        d.fillMat.opacity *= 0.72;
        d.clockMat.opacity *= 0.72;
        d.ringMat.opacity *= 0.7;
        if (k >= 1) this._release(d);
      }
    }
  }

  _release(d) {
    d.active = false;
    d.mon = null;
    d.group.visible = false;
    const i = this.active.indexOf(d);
    if (i >= 0) this.active.splice(i, 1);
    this.cache.push(d);
  }

  clear() {
    for (const d of this.active) {
      d.active = false;
      d.mon = null;
      d.group.visible = false;
      this.cache.push(d);
    }
    this.active.length = 0;
  }
}
