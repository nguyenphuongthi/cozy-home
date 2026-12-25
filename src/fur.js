import * as THREE from 'three';
import { patchProbe } from './lighting.js';

// Longest hair in meters; the model stores a share of it per vertex.
const LENGTH = 0.0185;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Which way the coat is combed at a point of the standing cat (z forward).
function comb(x, y, z, out) {
  if (y > 0.3 && z > 0.14) return out.set(x * 6, 1, -0.4);
  if (y > 0.225 && z > 0.15) return out.set(x * 1.1, (y - 0.262) * 0.9 - 0.004, Math.min(-0.012, z - 0.262));
  if (z < -0.15 && y > 0.09) return out.set(x * 3, -0.45, -0.9);
  const leg = 1 - smooth(0.1, 0.19, y);
  const chest = smooth(0.08, 0.13, z);
  return out.set(x * 2, -0.35 - leg * 1.4 - chest * 1.3, -1 + leg * 0.85 + chest * 0.95);
}

// Grows separate hairs on a skinned mesh. Every hair is a thin, bent, tapering ribbon.
export function growHair(body, count, thickness) {
  const { position, normal, uv1, skinIndex, skinWeight } = body.geometry.attributes;
  const index = body.geometry.index;
  let seed = 77;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [a, b, c, n, t, p, lock] = Array.from({ length: 7 }, () => new THREE.Vector3());

  // Pick triangles by area; short hair grows denser.
  const faces = index.count / 3;
  const sums = new Float32Array(faces);
  let total = 0;
  for (let f = 0; f < faces; f++) {
    const [i, j, k] = [index.getX(f * 3), index.getX(f * 3 + 1), index.getX(f * 3 + 2)];
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, j).sub(a);
    c.fromBufferAttribute(position, k).sub(a);
    const bare = 1 - uv1.getY(i) > 0.3 ? 0.22 : 1;
    total += b.cross(c).length() * (1.9 - Math.min(1, uv1.getX(i) * 1.25)) * bare;
    sums[f] = total;
  }
  const find = (v) => {
    let lo = 0;
    let hi = faces - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sums[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  const verts = count * 5;
  const data = {
    position: new Float32Array(verts * 3), normal: new Float32Array(verts * 3), along: new Float32Array(verts * 3), hair: new Float32Array(verts * 3),
    skinIndex: new Uint8Array(verts * 4), skinWeight: new Float32Array(verts * 4),
  };
  const faceIndex = new Uint32Array(count * 9);
  const wave = (v, k) => Math.sin(v.x * 310 + k) * Math.sin(v.y * 270 + k * 1.7) * Math.sin(v.z * 290 + k * 2.3);
  for (let h = 0; h < count; h++) {
    const f = find(rnd() * total);
    const ids = [index.getX(f * 3), index.getX(f * 3 + 1), index.getX(f * 3 + 2)];
    let u = rnd();
    let v = rnd();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const w = [1 - u - v, u, v];
    p.set(0, 0, 0);
    n.set(0, 0, 0);
    let long = 0;
    const joints = new Map();
    ids.forEach((id, k) => {
      p.addScaledVector(a.fromBufferAttribute(position, id), w[k]);
      n.addScaledVector(a.fromBufferAttribute(normal, id), w[k]);
      long += uv1.getX(id) * w[k];
      for (let q = 0; q < 4; q++) {
        const amount = skinWeight.getComponent(id, q) * w[k];
        if (amount > 0) joints.set(skinIndex.getComponent(id, q), (joints.get(skinIndex.getComponent(id, q)) ?? 0) + amount);
      }
    });
    n.normalize();
    const top = [...joints].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const sum = top.reduce((s, [, x]) => s + x, 0);
    const length = LENGTH * long * (0.62 + rnd() * 0.5);

    comb(p.x, p.y, p.z, t);
    t.addScaledVector(n, -t.dot(n)).normalize();
    // Neighbours lean together and form locks.
    lock.set(wave(p, 1), wave(p, 4), wave(p, 7)).multiplyScalar(0.55);
    lock.x += (rnd() - 0.5) * 0.42;
    lock.y += (rnd() - 0.5) * 0.42;
    lock.z += (rnd() - 0.5) * 0.42;
    t.add(lock).addScaledVector(n, -t.dot(n)).normalize();
    const lift = 0.5 + rnd() * 0.35;
    b.copy(n).multiplyScalar(lift).addScaledVector(t, 0.72).normalize();
    c.copy(n).multiplyScalar(lift * 0.35).addScaledVector(t, 1).normalize();
    const shade = 0.86 + rnd() * 0.14 + wave(p, 2.5) * 0.09;

    for (let k = 0; k < 5; k++) {
      const i = h * 5 + k;
      const level = k >> 1; // 0 root, 1 middle, 2 tip
      a.copy(p);
      if (level) a.addScaledVector(b, length * 0.5);
      else a.addScaledVector(n, -0.0008);
      if (level > 1) a.addScaledVector(c, length * 0.55);
      a.toArray(data.position, i * 3);
      n.toArray(data.normal, i * 3);
      (level ? c : b).toArray(data.along, i * 3);
      data.hair.set([k === 4 ? 0 : (k & 1 ? 1 : -1) * thickness * (level ? 0.8 : 1), level / 2, shade], i * 3);
      top.forEach(([joint, amount], q) => {
        data.skinIndex[i * 4 + q] = joint;
        data.skinWeight[i * 4 + q] = amount / sum;
      });
    }
    const o = h * 5;
    faceIndex.set([o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4], h * 9);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, array] of Object.entries(data)) g.setAttribute(name, new THREE.BufferAttribute(array, name.startsWith('skin') ? 4 : 3));
  g.setIndex(new THREE.BufferAttribute(faceIndex, 1));

  const height = { value: 800 };
  const m = patchProbe(new THREE.MeshStandardMaterial({ color: 0xeef4ff, roughness: 0.62, side: THREE.DoubleSide }), 0);
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.uniforms.uHeight = height;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 along, hair; uniform float uHeight; varying float vShade;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        // Ribbons face the camera and never get thinner than about half a pixel.
        vec3 hairDir = normalize((modelViewMatrix * vec4((skinMatrix * vec4(along, 0.0)).xyz, 0.0)).xyz);
        vec3 hairSide = normalize(cross(hairDir, mvPosition.xyz));
        float pixel = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * uHeight);
        mvPosition.xyz += hairSide * sign(hair.x) * max(abs(hair.x), pixel * 0.42 * (1.0 - hair.y * 0.4));
        gl_Position = projectionMatrix * mvPosition;
        // Hairs thinner than a pixel blend into an even coat instead of speckles.
        float far = clamp(pixel / ${(thickness * 2).toFixed(5)} * 0.12 - 0.48, 0.0, 0.75);
        vNormal = normalize(vNormal + (hairSide * sign(hair.x) * 0.75 + hairDir * 0.25) * (1.0 - far));
        // Light barely reaches the roots.
        vShade = hair.z * mix(0.5, 1.0, smoothstep(0.0, 0.75, hair.y));
        vShade = mix(vShade, 0.94, far);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vShade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vec3(vShade, vShade * 0.99, vShade * 0.97);')
      // Both sides of a ribbon are lit like the coat below it.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'hair';

  const mesh = new THREE.SkinnedMesh(g, m);
  mesh.name = 'hair';
  mesh.bind(body.skeleton, body.bindMatrix);
  mesh.frustumCulled = false;
  const size = new THREE.Vector2();
  const eye = new THREE.Vector3();
  const at = new THREE.Vector3();
  mesh.onBeforeRender = (renderer, scene, camera) => {
    height.value = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).y;
    // Hairs are stored in random order, so far away a part of them is enough.
    const d = eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(at.setFromMatrixPosition(mesh.matrixWorld));
    g.setDrawRange(0, Math.floor(count * THREE.MathUtils.clamp(1.8 / d, 0.2, 1)) * 9);
  };
  return mesh;
}
