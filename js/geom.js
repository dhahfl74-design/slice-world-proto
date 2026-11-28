import * as THREE from 'three';

/**
 * Merge several primitive parts into one non-indexed BufferGeometry that carries
 * position / normal / vertex-color. One mesh = one mergeable destructible object,
 * which is what makes real-time plane slicing practical.
 *
 * part = { geo, position:[x,y,z], rotation:[x,y,z], scale:[x,y,z], color, jitter }
 */
export function mergeParts(parts) {
  const chunks = [];
  let total = 0;

  for (const part of parts) {
    let g = part.geo;
    if (g.index) g = g.toNonIndexed();
    else g = g.clone();

    const pos = part.position || [0, 0, 0];
    const rot = part.rotation || [0, 0, 0];
    const scl = part.scale || [1, 1, 1];
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(pos[0], pos[1], pos[2]),
      q,
      new THREE.Vector3(scl[0], scl[1], scl[2])
    );
    g.applyMatrix4(m);

    if (!g.attributes.normal) g.computeVertexNormals();

    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const base = new THREE.Color(part.color === undefined ? 0xffffff : part.color);
    const jitter = part.jitter || 0;
    for (let t = 0; t < count; t += 3) {
      const f = jitter ? 1 + (Math.random() - 0.5) * jitter : 1;
      for (let k = 0; k < 3 && t + k < count; k++) {
        colors[(t + k) * 3 + 0] = base.r * f;
        colors[(t + k) * 3 + 1] = base.g * f;
        colors[(t + k) * 3 + 2] = base.b * f;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Drop attributes the slicer does not interpolate, to keep geometry light.
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
    }
    chunks.push(g);
    total += count;
  }

  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const color = new Float32Array(total * 3);
  let offset = 0;
  for (const g of chunks) {
    position.set(g.attributes.position.array, offset * 3);
    normal.set(g.attributes.normal.array, offset * 3);
    color.set(g.attributes.color.array, offset * 3);
    offset += g.attributes.position.count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.BufferAttribute(color, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
