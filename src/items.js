import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './paint.js';
import { read, write } from './storage.js';

// Five things the cat has lost. 'parent' items sit inside a door or drawer.
export const ITEMS = [
  { id: 'mouse', name: 'Toy mouse', room: 'kitchen', at: [7.26, 0, 4.17], turn: 0.6 },
  { id: 'yarn', name: 'Ball of yarn', room: 'storage', at: [8.86, 0, 1.86], turn: 0 },
  { id: 'collar', name: 'Collar with a bell', room: 'master', at: [0.3, 0.337, 1.99], turn: 0.4, parent: 'drawer_1' },
  { id: 'tin', name: 'Tin of tuna', room: 'kitchen', at: [7.3, 0, 6.52], turn: -0.3, shelf: true },
  { id: 'feather', name: 'Feather wand', room: 'balcony', at: [5.86, 0, 0.98], turn: 2.2 },
];

const flat = (parts) => mergeGeometries(parts.map((g) => {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  return n;
}));

const BUILD = {
  mouse: () => [
    paint(new THREE.SphereGeometry(0.03, 18, 12).scale(0.8, 0.75, 1.35).translate(0, 0.022, 0), 0x9a9da0),
    ...[-1, 1].map((s) => paint(new THREE.SphereGeometry(0.011, 10, 8).scale(1, 1, 0.4).translate(s * 0.016, 0.043, 0.02), 0xe0a49c)),
    paint(new THREE.SphereGeometry(0.004, 8, 6).translate(0, 0.02, 0.041), 0x2b2b2b),
    paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.02, -0.038], [0.012, 0.01, -0.065], [-0.006, 0.005, -0.09], [0.012, 0.005, -0.115]].map((p) => new THREE.Vector3(...p))), 16, 0.0025, 6), 0xe0a49c),
  ],
  yarn: () => {
    const parts = [paint(new THREE.SphereGeometry(0.045, 20, 14).translate(0, 0.047, 0), 0xb85f43)];
    for (let i = 0; i < 9; i++) {
      parts.push(paint(new THREE.TorusGeometry(0.0455, 0.0032, 6, 36).rotateX(i * 0.7).rotateY(i * 1.3).translate(0, 0.047, 0), i % 2 ? 0xd0714f : 0xc2674a));
    }
    parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.03, 0.012, 0.03], [0.07, 0.003, 0.05], [0.1, 0.003, 0.01], [0.15, 0.003, 0.04]].map((p) => new THREE.Vector3(...p))), 24, 0.003, 6), 0xd0714f));
    return parts;
  },
  collar: () => [
    paint(new THREE.TorusGeometry(0.036, 0.0045, 8, 40).scale(1, 1, 1.4).rotateX(Math.PI / 2).translate(0, 0.006, 0), 0xe5806c),
    paint(new THREE.SphereGeometry(0.0095, 14, 10).translate(0, 0.008, 0.043), 0xd9a83f),
  ],
  tin: () => [
    paint(new THREE.CylinderGeometry(0.038, 0.038, 0.034, 28).translate(0, 0.017, 0), 0x7f9fb5),
    paint(new THREE.CylinderGeometry(0.0395, 0.0395, 0.004, 28).translate(0, 0.035, 0), 0xc9ccce),
    paint(new THREE.SphereGeometry(0.012, 12, 8).scale(1.6, 0.8, 0.3).translate(0, 0.018, 0.038), 0xf4f1ea),
  ],
  feather: () => [
    paint(new THREE.CylinderGeometry(0.003, 0.004, 0.42, 8).rotateZ(Math.PI / 2).translate(0, 0.005, 0), 0xb98d5b),
    ...[[0xc9785a, 0], [0x8a9468, 0.5], [0xedc85c, -0.5]].map(([color, a]) => paint(
      new THREE.SphereGeometry(0.03, 10, 8).scale(1.9, 0.14, 0.42).translate(0.05, 0, 0).rotateY(a).translate(0.21, 0.008, 0), color)),
  ],
};

export class Items {
  constructor(apartment) {
    this.found = new Set((read('found', '') || '').split(',').filter((id) => ITEMS.some((i) => i.id === id)));
    this.meshes = {};
    this.leaving = [];
    for (const item of ITEMS) {
      const mesh = new THREE.Mesh(flat(BUILD[item.id]()), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
      mesh.name = `item_${item.id}`;
      mesh.userData = { kind: 'item', id: item.id, label: item.name };
      mesh.position.set(...item.at);
      mesh.rotation.y = item.turn;
      if (item.shelf) mesh.position.y = this.shelf(apartment, item.at);
      const parent = item.parent && apartment.parts.get(item.parent);
      if (parent) {
        apartment.root.updateMatrixWorld(true);
        parent.worldToLocal(mesh.position);
        parent.add(mesh);
      } else apartment.root.add(mesh);
      apartment.adopt(mesh, item.room);
      mesh.visible = !this.found.has(item.id);
      this.meshes[item.id] = mesh;
    }
  }

  // Finds a free shelf height inside the fridge.
  shelf(apartment, [x, , z]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 1.72, z), new THREE.Vector3(0, -1, 0), 0, 1.3);
    apartment.root.updateMatrixWorld(true);
    const hits = ray.intersectObject(apartment.root, true).filter((h) => h.object.userData.room === 'kitchen');
    return hits[0]?.point.y ?? 1.1;
  }

  collect(id) {
    if (this.found.has(id)) return;
    this.found.add(id);
    write('found', [...this.found].join(','));
    this.leaving.push({ mesh: this.meshes[id], t: 0, y: this.meshes[id].position.y });
  }

  reset() {
    this.found.clear();
    write('found', '');
    this.leaving = [];
    for (const item of ITEMS) {
      const m = this.meshes[item.id];
      if (m.userData.home !== undefined) m.position.y = m.userData.home;
      m.scale.setScalar(1);
      m.visible = true;
    }
  }

  get complete() {
    return this.found.size === ITEMS.length;
  }

  update(dt) {
    this.leaving = this.leaving.filter((l) => {
      l.mesh.userData.home ??= l.y;
      l.t += dt * 1.6;
      l.mesh.position.y = l.y + Math.sin(Math.min(1, l.t) * Math.PI * 0.5) * 0.18;
      l.mesh.rotation.y += dt * 9;
      l.mesh.scale.setScalar(Math.max(0.001, 1 - l.t * l.t));
      if (l.t < 1) return true;
      l.mesh.visible = false;
      return false;
    });
  }
}
