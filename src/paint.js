import * as THREE from 'three';

// Vertical vertex-color blend from 'low' at the bottom to 'high' at the top.
export function paint(geometry, high, low = high) {
  const a = new THREE.Color(low);
  const b = new THREE.Color(high);
  const c = new THREE.Color();
  const p = geometry.attributes.position;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    c.lerpColors(a, b, (p.getY(i) - min.y) / (max.y - min.y || 1)).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}
