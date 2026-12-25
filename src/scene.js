import * as THREE from 'three';
import { CURTAINS, FURNITURE, HEIGHT, LAUNDRY, PLANTS, ROOMS, WALLS, wallBoxes } from './layout.js';
import { buildPlants } from './plants.js';
import { buildCurtains, buildLaundry } from './textiles.js';

const COLORS = {
  wall: 0xf3ede2, white: 0xf7f5f0, oak: 0xc9a574, olive: 0x7b8450, linen: 0xe4dccd,
  terracotta: 0xbf6d49, dark: 0x25272b, metal: 0xb4b8ba, plant: 0x4f7343,
  rug: 0xd9cfb8, box: 0xb8905f, wood: 0xd8bc91, tile: 0xcfd2cc, deck: 0xa9825a,
  closedDoor: 0x8d6b48,
};

export function buildScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfd8e8);

  const cache = new Map();
  const material = (name) => {
    if (!cache.has(name)) {
      cache.set(name, name === 'glass'
        ? new THREE.MeshStandardMaterial({ color: 0xcfe3e6, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false })
        : new THREE.MeshStandardMaterial({ color: COLORS[name], roughness: name === 'metal' ? 0.35 : 0.85, metalness: name === 'metal' ? 0.6 : 0 }));
    }
    return cache.get(name);
  };

  // Outlines keep plain blocks readable until real models replace them.
  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x4a4638, transparent: true, opacity: 0.35 });

  const addBox = ({ x, y, z, round }, name, shadow = true) => {
    const size = [x[1] - x[0], y[1] - y[0], z[1] - z[0]];
    const geometry = round
      ? new THREE.CylinderGeometry(size[0] / 2, size[0] / 2, size[1], 32)
      : new THREE.BoxGeometry(...size);
    const mesh = new THREE.Mesh(geometry, material(name));
    mesh.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30), edgeMaterial));
    scene.add(mesh);
    return mesh;
  };

  for (const r of ROOMS) {
    addBox({ x: r.x, y: [-0.1, 0], z: r.z }, r.floor);
  }
  addBox({ x: [-0.2, 10.2], y: [HEIGHT, HEIGHT + 0.15], z: [-0.2, 7.2] }, 'white');

  for (const box of WALLS.flatMap(wallBoxes)) {
    if (box.kind === 'wall' || box.kind === 'closedDoor') addBox(box, box.kind);
    else if (box.kind === 'rail') addRail(scene, box, material('dark'));
    else {
      const mid = box.axis === 'x' ? 'z' : 'x';
      const c = (box[mid][0] + box[mid][1]) / 2;
      addBox({ ...box, [mid]: [c - 0.01, c + 0.01] }, 'glass', false);
    }
  }

  for (const item of FURNITURE) addBox(item, item.color, item.color !== 'glass');

  scene.add(buildPlants(PLANTS), buildCurtains(CURTAINS), buildLaundry(LAUNDRY));

  addCity(scene);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xf0e6d6, 2.6));
  const sun = new THREE.DirectionalLight(0xffe3b8, 3.2);
  sun.position.set(9, 7, -9);
  sun.target.position.set(5, 0, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 28 });
  scene.add(sun, sun.target);
  return scene;
}

// Handrail plus cat-safe netting up to the ceiling.
function addRail(scene, box, material) {
  const [x0, x1] = box.x;
  const bars = [];
  for (let x = x0; x <= x1 + 1e-6; x += 0.1) bars.push(x);
  const net = new THREE.InstancedMesh(new THREE.BoxGeometry(0.006, HEIGHT, 0.006), material, bars.length);
  const m = new THREE.Matrix4();
  bars.forEach((x, i) => net.setMatrixAt(i, m.makeTranslation(x, HEIGHT / 2, -0.05)));
  const handrail = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.05, 0.06), material);
  handrail.position.set((x0 + x1) / 2, 1.1, -0.05);
  handrail.castShadow = true;
  scene.add(net, handrail);
}

// Placeholder skyline, seen from a high floor.
function addCity(scene) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = 160;
  const city = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ roughness: 1 }),
    count,
  );
  const m = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // Covers the balcony side and the right side only.
    const angle = -Math.PI * 0.95 + rnd() * Math.PI * 1.25;
    const distance = 70 + rnd() * 130;
    const height = 25 + rnd() * 55;
    m.makeScale(9 + rnd() * 12, height, 9 + rnd() * 12);
    m.setPosition(5 + Math.cos(angle) * distance, height / 2 - 60, 3 + Math.sin(angle) * distance);
    city.setMatrixAt(i, m);
    city.setColorAt(i, color.setHSL(0.57, 0.12, 0.66 + rnd() * 0.16));
  }
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(400, 48),
    new THREE.MeshStandardMaterial({ color: 0xa9b3a4, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -60;
  scene.add(city, ground);
}
