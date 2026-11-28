import * as THREE from 'three';

/**
 * Real-time mesh slicing.
 *
 * A closed mesh is cut by an arbitrary world-space plane into two closed solids:
 *  - every triangle is clipped against the plane (Sutherland–Hodgman),
 *  - the resulting open borders are stitched into loops, projected to the plane,
 *    triangulated (earcut via THREE.ShapeUtils) and re-attached as bright caps.
 *
 * So the cut follows exactly the plane the player swiped, and each half is a
 * watertight solid that can be thrown around by the physics step.
 */

const EPS = 1e-7;
const KEY = 2000; // quantization grid (0.5 mm) for stitching cap loops

const keyOf = (v) =>
  `${Math.round(v.x * KEY)},${Math.round(v.y * KEY)},${Math.round(v.z * KEY)}`;

function lerpVert(a, b, t) {
  const n = new THREE.Vector3().lerpVectors(a.n, b.n, t);
  if (n.lengthSq() < 1e-12) n.copy(a.n);
  else n.normalize();
  return {
    p: new THREE.Vector3().lerpVectors(a.p, b.p, t),
    n,
    c: new THREE.Color().copy(a.c).lerp(b.c, t),
  };
}

function newBuf() {
  return { p: [], n: [], c: [], count: 0 };
}

function pushTri(buf, a, b, c) {
  const abx = b.p.x - a.p.x, aby = b.p.y - a.p.y, abz = b.p.z - a.p.z;
  const acx = c.p.x - a.p.x, acy = c.p.y - a.p.y, acz = c.p.z - a.p.z;
  const cx = aby * acz - abz * acy;
  const cy = abz * acx - abx * acz;
  const cz = abx * acy - aby * acx;
  if (cx * cx + cy * cy + cz * cz < 1e-16) return;
  for (const v of [a, b, c]) {
    buf.p.push(v.p.x, v.p.y, v.p.z);
    buf.n.push(v.n.x, v.n.y, v.n.z);
    buf.c.push(v.c.r, v.c.g, v.c.b);
  }
  buf.count += 3;
}

function fanTri(buf, poly) {
  for (let i = 1; i < poly.length - 1; i++) pushTri(buf, poly[0], poly[i], poly[i + 1]);
}

function clipPoly(verts, dists, sign) {
  const out = [];
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const da = dists[i] * sign;
    const db = dists[j] * sign;
    if (da >= -1e-9) out.push(verts[i]);
    if ((da > 1e-9 && db < -1e-9) || (da < -1e-9 && db > 1e-9)) {
      const t = da / (da - db);
      out.push(lerpVert(verts[i], verts[j], t));
    }
  }
  return out;
}

function pushCapTri(positions, normals, a, b, c, normalDir) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
  const cx = aby * acz - abz * acy;
  const cy = abz * acx - abx * acz;
  const cz = abx * acy - aby * acx;
  if (cx * cx + cy * cy + cz * cz < 1e-16) return;
  if (cx * normalDir.x + cy * normalDir.y + cz * normalDir.z < 0) {
    const tmp = b; b = c; c = tmp;
  }
  for (const v of [a, b, c]) {
    positions.push(v.x, v.y, v.z);
    normals.push(normalDir.x, normalDir.y, normalDir.z);
  }
}

/** Stitch the cut border segments into closed loops and triangulate them. */
function buildCap(segs, plane, normalDir) {
  const positions = [];
  const normals = [];
  if (!segs.length) return { positions, normals };

  const nodes = new Map();
  const edges = [];
  let id = 0;
  for (const s of segs) {
    const ka = keyOf(s[0]);
    const kb = keyOf(s[1]);
    if (ka === kb) continue;
    const e = { a: s[0], b: s[1], ka, kb, id: id++, used: false };
    edges.push(e);
    if (!nodes.has(ka)) nodes.set(ka, { p: s[0], edges: [] });
    if (!nodes.has(kb)) nodes.set(kb, { p: s[1], edges: [] });
    nodes.get(ka).edges.push(e);
    nodes.get(kb).edges.push(e);
  }

  const loops = [];
  for (const e of edges) {
    if (e.used) continue;
    e.used = true;
    const startKey = e.ka;
    const loop = [e.a.clone(), e.b.clone()];
    let cur = e.kb;
    let guard = 0;
    while (cur !== startKey && guard++ < 8000) {
      const node = nodes.get(cur);
      if (!node) break;
      const next = node.edges.find((x) => !x.used);
      if (!next) break;
      next.used = true;
      const otherKey = next.ka === cur ? next.kb : next.ka;
      loop.push(nodes.get(otherKey).p.clone());
      cur = otherKey;
    }
    if (loop.length > 3 && loop[0].distanceToSquared(loop[loop.length - 1]) < 1e-10) loop.pop();
    if (loop.length >= 3) loops.push(loop);
  }

  const pn = plane.normal.clone().normalize();
  const origin = plane.coplanarPoint(new THREE.Vector3());
  const helper = Math.abs(pn.x) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(pn, helper).normalize();
  const v = new THREE.Vector3().crossVectors(pn, u).normalize();
  const target = normalDir.clone().normalize();

  for (const loop of loops) {
    const c2 = loop.map((p) => {
      const d = p.clone().sub(origin);
      return new THREE.Vector2(d.dot(u), d.dot(v));
    });
    let area = 0;
    for (let i = 0; i < c2.length; i++) {
      const j = (i + 1) % c2.length;
      area += c2[i].x * c2[j].y - c2[j].x * c2[i].y;
    }
    if (Math.abs(area) < 1e-12) continue;

    let faces = null;
    try {
      faces = THREE.ShapeUtils.triangulateShape(c2, []);
    } catch (err) {
      faces = null;
    }
    if (!faces || !faces.length) {
      faces = [];
      for (let i = 1; i < loop.length - 1; i++) faces.push([0, i, i + 1]);
    }
    for (const f of faces) {
      const a = loop[f[0]], b = loop[f[1]], c = loop[f[2]];
      if (!a || !b || !c) continue;
      pushCapTri(positions, normals, a, b, c, target);
    }
  }

  return { positions, normals };
}

function makeGeometry(positions, normals, colors) {
  if (!positions.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
  if (colors) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * @param {THREE.BufferGeometry} geometry  source (any geometry with position/normal/color)
 * @param {THREE.Plane} plane              plane in the geometry's local space
 * @returns {{pos:?{geometry,cap}, neg:?{geometry,cap}}}
 */
export function sliceGeometry(geometry, plane) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const col = geo.attributes.color;

  const A = newBuf(); // positive side
  const B = newBuf(); // negative side
  const segs = [];

  const count = pos.count;
  for (let i = 0; i < count; i += 3) {
    const verts = [];
    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      verts.push({
        p: new THREE.Vector3().fromBufferAttribute(pos, idx),
        n: nor
          ? new THREE.Vector3().fromBufferAttribute(nor, idx)
          : new THREE.Vector3(0, 1, 0),
        c: col
          ? new THREE.Color().fromBufferAttribute(col, idx)
          : new THREE.Color(1, 1, 1),
      });
    }
    const d = [
      plane.distanceToPoint(verts[0].p),
      plane.distanceToPoint(verts[1].p),
      plane.distanceToPoint(verts[2].p),
    ];
    const anyPos = d[0] > EPS || d[1] > EPS || d[2] > EPS;
    const anyNeg = d[0] < -EPS || d[1] < -EPS || d[2] < -EPS;

    if (!anyNeg) { pushTri(A, verts[0], verts[1], verts[2]); continue; }
    if (!anyPos) { pushTri(B, verts[0], verts[1], verts[2]); continue; }

    const cuts = [];
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3;
      const da = d[k], db = d[j];
      if ((da > 1e-9 && db < -1e-9) || (da < -1e-9 && db > 1e-9)) {
        const t = da / (da - db);
        cuts.push(lerpVert(verts[k], verts[j], t));
      }
    }
    if (cuts.length === 2) segs.push([cuts[0].p, cuts[1].p]);

    fanTri(A, clipPoly(verts, d, 1));
    fanTri(B, clipPoly(verts, d, -1));
  }

  const capFront = buildCap(segs, plane, plane.normal.clone().negate());
  const capBack = buildCap(segs, plane, plane.normal.clone());

  const posGeo = makeGeometry(A.p, A.n, A.c);
  const negGeo = makeGeometry(B.p, B.n, B.c);

  return {
    pos: posGeo
      ? { geometry: posGeo, cap: makeGeometry(capFront.positions, capFront.normals, null) }
      : null,
    neg: negGeo
      ? { geometry: negGeo, cap: makeGeometry(capBack.positions, capBack.normals, null) }
      : null,
  };
}
