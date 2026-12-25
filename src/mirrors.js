import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

// Real reflections, rendered only from rooms where the mirror can be seen.
const SEEN_FROM = { mirror_master: ['wcMaster', 'master'], mirror_wc: ['wc', 'living'] };

export function buildMirrors(apartment) {
  const mirrors = [];
  for (const [name, rooms] of Object.entries(SEEN_FROM)) {
    const part = apartment.parts.get(name);
    if (!part) continue;
    const { w, h } = part.userData;
    const mirror = new Reflector(new THREE.PlaneGeometry(w, h), { textureWidth: 640, textureHeight: Math.round((640 * h) / w), color: 0xf2f5f5, clipBias: 0.001 });
    part.updateWorldMatrix(true, false);
    if (name === 'mirror_master') {
      mirror.rotation.y = -Math.PI / 2;
      mirror.position.set(1.7295, 1.455, 4.65);
    } else mirror.position.set(2.875, 1.455, 4.2706);
    mirrors.push({ mirror, part, rooms });
  }
  return {
    objects: mirrors.map((m) => m.mirror),
    update(room) {
      for (const m of mirrors) m.mirror.visible = m.rooms.includes(room);
    },
  };
}
