import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { roomAt } from './layout.js';

// The rooms a mirror can be seen from are also the only ones it shows.
const SEEN_FROM = { mirror_master: ['wcMaster', 'master'], mirror_wc: ['wc', 'living'] };
const FAR_INTERVAL = 6; // frames between updates when seen from the next room, 2 from its own

// 'loose' holds objects outside the rooms; 'cat' is skipped when it is elsewhere.
export function buildMirrors(apartment, loose, cat) {
  const mirrors = [];
  let here = null;
  let frame = 0;
  // The reflector blends its color as an overlay, where half gray (0xbc in sRGB) changes nothing.
  for (const [name, rooms] of Object.entries(SEEN_FROM)) {
    const part = apartment.parts.get(name);
    if (!part) continue;
    const { w, h } = part.userData;
    const mirror = new Reflector(new THREE.PlaneGeometry(w, h), { textureWidth: 512, textureHeight: Math.round((512 * h) / w), color: 0xb9bbbb, clipBias: 0.001 });
    part.updateWorldMatrix(true, false);
    if (name === 'mirror_master') {
      mirror.rotation.y = -Math.PI / 2;
      mirror.position.set(1.7295, 1.455, 4.65);
    } else mirror.position.set(2.875, 1.455, 4.2706);

    const others = [...loose];
    apartment.root.traverse((o) => { if (o.isMesh && o.userData.room && !rooms.includes(o.userData.room)) others.push(o); });
    const reflect = mirror.onBeforeRender;
    let drawn = -FAR_INTERVAL;
    mirror.onBeforeRender = (...args) => {
      if (frame - drawn < (here === rooms[0] ? 2 : FAR_INTERVAL)) return;
      drawn = frame;
      const away = rooms.includes(roomAt(cat.brain.x, cat.brain.z)?.id) ? others : [...others, cat.root];
      const hidden = away.filter((o) => o.visible);
      for (const o of hidden) o.visible = false;
      reflect.apply(mirror, args);
      for (const o of hidden) o.visible = true;
    };
    mirrors.push({ mirror, rooms });
  }
  return {
    objects: mirrors.map((m) => m.mirror),
    update(room) {
      here = room;
      frame++;
      for (const m of mirrors) m.mirror.visible = m.rooms.includes(room);
    },
  };
}
