import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './paint.js';

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
const UP = new THREE.Vector3(0, 1, 0);

function random(seed) {
  let s = seed * 7919 + 13;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function leaf({ length, width, yaw, tilt, bend = 0.3, y = 0, high = 0x7da262, low = 0x4c7540 }) {
  const g = new THREE.PlaneGeometry(width, length, 2, length > 0.1 ? 6 : 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / length + 0.5;
    const x = p.getX(i) * Math.sin(Math.PI * (0.1 + t * 0.9));
    p.setXYZ(i, x, t * length, bend * length * t * t + Math.abs(x) * 0.35);
  }
  paint(g, high, low);
  g.rotateX(tilt).rotateY(yaw).translate(0, y, 0);
  g.computeVertexNormals();
  return g;
}

// A curved petal wrapped around the flower axis; 'open' flares the rim outward.
function petal({ radius, height, yaw, half, open = 0, high, low }) {
  const g = new THREE.PlaneGeometry(2, 1, 4, 5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5;
    const taper = t < 0.55 ? 0.5 + 0.5 * (t / 0.55) : Math.sqrt(Math.max(0.01, 1 - ((t - 0.55) / 0.46) ** 2));
    const angle = yaw + p.getX(i) * half * taper;
    const r = radius * (Math.sin(Math.PI * (0.08 + 0.55 * t)) + open * t * t);
    p.setXYZ(i, Math.sin(angle) * r, height * t * (1 - open * 0.22 * t), Math.cos(angle) * r);
  }
  g.computeVertexNormals();
  return paint(g, high, low);
}

const ring = (count, offset, options) => Array.from({ length: count }, (_, i) => petal({
  ...options, yaw: offset + (i / count) * Math.PI * 2,
}));

const BLOOMS = {
  tulip: ([high, low], rnd) => {
    const open = rnd() * 0.18;
    return [
      ...ring(3, 0, { radius: 0.017, height: 0.047, half: 1.1, open, high, low }),
      ...ring(3, Math.PI / 3, { radius: 0.0195, height: 0.045, half: 1.0, open: open + 0.06, high, low }),
    ];
  },
  rose: ([high, low]) => [
    ...ring(3, 0, { radius: 0.006, height: 0.026, half: 1.5, high: low, low }),
    ...ring(3, 0.9, { radius: 0.0105, height: 0.027, half: 1.3, open: 0.08, high, low }),
    ...ring(5, 0.4, { radius: 0.0155, height: 0.025, half: 0.95, open: 0.3, high, low }),
    ...ring(5, 1.1, { radius: 0.0205, height: 0.021, half: 0.85, open: 0.55, high, low }),
  ],
  daisy: ([high, low]) => [
    ...Array.from({ length: 13 }, (_, i) => leaf({
      length: 0.017, width: 0.0075, yaw: (i / 13) * Math.PI * 2, tilt: 1.35, bend: -0.15, y: 0.002, high, low,
    })),
    paint(new THREE.SphereGeometry(0.0055, 8, 5).scale(1, 0.6, 1).translate(0, 0.003, 0), 0xe9b33c),
  ],
};

const BLOOM_COLORS = {
  tulip: [[0xe98a92, 0xf6d9c4], [0xf2c14e, 0xf7e3a1], [0xf6efe4, 0xdfe3b8], [0xdf6f55, 0xf0b27c]],
  rose: [[0xd1495b, 0xa32638], [0xeeb0ae, 0xd98088], [0xf6e9da, 0xe9c9a8]],
  daisy: [[0xffffff, 0xf3ead2], [0xf3c2c6, 0xe79aa5]],
};

// A bent stem with the bloom facing along its tip.
function flower({ kind, length, lean, yaw, y, color, rnd, scale = 1 }) {
  const out = lean * length;
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, y, 0),
    new THREE.Vector3(Math.sin(yaw) * out * 0.15, y + length * 0.6, Math.cos(yaw) * out * 0.15),
    new THREE.Vector3(Math.sin(yaw) * out, y + length * Math.sqrt(1 - Math.min(0.9, lean * lean)), Math.cos(yaw) * out),
  );
  const head = new THREE.Matrix4().compose(
    curve.getPoint(1),
    new THREE.Quaternion().setFromUnitVectors(UP, curve.getTangent(1)),
    new THREE.Vector3(scale, scale, scale),
  );
  const parts = [
    paint(new THREE.TubeGeometry(curve, 7, kind === 'daisy' ? 0.0013 : 0.0022, 5), 0x86a865, 0x567a41),
    ...BLOOMS[kind](color, rnd).map((g) => g.applyMatrix4(head)),
  ];
  if (kind === 'rose') {
    for (const [i, t] of [0.35, 0.5, 0.65, 0.8].entries()) {
      const at = curve.getPoint(t);
      for (const side of [-1, 1]) {
        parts.push(leaf({
          length: 0.034, width: 0.02, yaw: yaw + i * 1.7 + side * 1.2, tilt: 1.05, high: 0x4f7d47, low: 0x355a35,
        }).translate(at.x, at.y, at.z));
      }
    }
  }
  return parts;
}

const lathe = (points, high, low) => {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  return paint(new THREE.LatheGeometry(curve.getPoints(24), 32), high, low);
};

const POT_PLANT = {
  tulip: { count: 5, length: [0.17, 0.08], lean: [0.05, 0.22] },
  rose: { count: 7, length: [0.12, 0.08], lean: [0.1, 0.5] },
  daisy: { count: 12, length: [0.07, 0.05], lean: [0.1, 0.6] },
};

function potted({ kind, radius: r = 0.07, seed, color = 0, pot }) {
  const rnd = random(seed);
  const h = r * 1.7;
  const soil = h * 0.88;
  const { count, length, lean } = POT_PLANT[kind];
  const parts = [
    paint(new THREE.LatheGeometry(
      [[0, 0], [r * 0.72, 0], [r * 0.95, h * 0.82], [r, h * 0.82], [r, h], [r * 0.88, h], [r * 0.86, soil]]
        .map(([x, y]) => new THREE.Vector2(x, y)), 32), pot),
    paint(new THREE.CylinderGeometry(r * 0.87, r * 0.87, 0.004, 24).translate(0, soil, 0), 0x4b3a2c),
  ];
  for (let i = 0; i < count; i++) {
    const yaw = i * 2.4 + rnd() * 0.4;
    const spread = r * 0.5 * Math.sqrt(i / count);
    const plant = flower({
      kind, yaw, y: soil, rnd, color: BLOOM_COLORS[kind][color],
      length: length[0] + rnd() * length[1], lean: lean[0] + rnd() * lean[1],
    });
    if (kind === 'tulip') {
      for (const side of [0.9, 3.6]) {
        plant.push(leaf({ length: 0.13 + rnd() * 0.05, width: 0.032, yaw: yaw + side, tilt: 0.15, y: soil, high: 0x8fb07f, low: 0x55804f }));
      }
    }
    if (kind === 'daisy') {
      for (let k = 0; k < 4; k++) {
        plant.push(leaf({ length: 0.05 + rnd() * 0.02, width: 0.014, yaw: yaw + k * 1.6, tilt: 0.5 + rnd() * 0.6, y: soil }));
      }
    }
    parts.push(...plant.map((g) => g.translate(Math.sin(yaw) * spread, 0, Math.cos(yaw) * spread)));
  }
  return parts;
}

function vase({ kind, height: h = 0.2, seed, stems = 7, colors = [0], glaze }) {
  const rnd = random(seed);
  const parts = [
    lathe([[0.001, 0], [h * 0.2, 0.002], [h * 0.33, h * 0.32], [h * 0.25, h * 0.66], [h * 0.14, h * 0.88], [h * 0.18, h]], ...glaze),
    paint(new THREE.CylinderGeometry(h * 0.13, h * 0.13, 0.002, 20).translate(0, h * 0.88, 0), 0x3c3a30),
  ];
  for (let i = 0; i < stems; i++) {
    const yaw = i * 2.4;
    const outer = Math.sqrt((i + 0.4) / stems);
    parts.push(...flower({
      kind, yaw, y: h * 0.8, rnd, color: BLOOM_COLORS[kind][colors[i % colors.length]], scale: 1.15,
      length: h * (1.15 - outer * 0.25 + rnd() * 0.15), lean: outer * 0.62,
    }));
    if (kind === 'tulip' && i % 2 === 0) {
      parts.push(leaf({ length: h * 0.7, width: 0.026, yaw: yaw + 1.2, tilt: 0.25, bend: 0.45, y: h * 0.86, high: 0x8fb07f, low: 0x55804f }));
    }
    if (kind === 'daisy') {
      parts.push(leaf({ length: 0.06, width: 0.014, yaw: yaw + 1, tilt: 0.6, y: h * 0.9 }));
    }
  }
  return parts;
}

// One mesh per plant, so off-screen plants are skipped.
export function buildPlants(items) {
  const group = new THREE.Group();
  for (const item of items) {
    const mesh = new THREE.Mesh(mergeGeometries(item.model === 'vase' ? vase(item) : potted(item)), material);
    mesh.position.set(...item.at);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
