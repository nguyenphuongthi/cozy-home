import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './paint.js';

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
const METAL = 0x4a4b48;

function toMesh(parts) {
  const mesh = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const rod = (from, to, y, z, r = 0.01) => paint(
  new THREE.CylinderGeometry(r, r, to - from, 12).rotateZ(Math.PI / 2).translate((from + to) / 2, y, z), METAL);

// Gathered fabric hanging in soft folds, slightly wider at the hem.
function drape([x0, x1], [y0, y1], z, color) {
  const width = x1 - x0;
  const folds = Math.max(3, Math.round(width / 0.075));
  const g = new THREE.PlaneGeometry(width, y1 - y0, folds * 8, 6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i) / (y1 - y0);
    const phase = (p.getX(i) / width + 0.5) * folds * Math.PI * 2;
    p.setX(i, p.getX(i) * (0.92 + 0.08 * t));
    p.setZ(i, Math.sin(phase + Math.sin(phase * 0.37) * 0.5) * (0.018 + 0.016 * t));
  }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, z);
  g.computeVertexNormals();
  return paint(g, color);
}

// Roman blind with stacked folds at the bottom, facing -x.
function blind([z0, z1], [y0, y1], x, color) {
  const g = new THREE.PlaneGeometry(z1 - z0, y1 - y0, 1, 40);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i) / (y1 - y0);
    p.setZ(i, t > 0.55 ? Math.abs(Math.sin((t - 0.55) * 21)) * 0.03 : 0);
  }
  g.rotateY(-Math.PI / 2).translate(x, (y0 + y1) / 2, (z0 + z1) / 2);
  g.computeVertexNormals();
  return paint(g, color);
}

export function buildCurtains(items) {
  return toMesh(items.flatMap((c) => (c.type === 'blind'
    ? [blind(c.along, c.y, c.at, c.color)]
    : [...c.panels.map((panel) => drape(panel, c.y, c.at, c.color)), rod(...c.rod, c.y[1] + 0.012, c.at)])));
}

// T-shirt on a hanger, hanging across the bar; origin is the bar.
function shirt(x, bar, color) {
  const s = new THREE.Shape();
  const half = [[0.06, 0], [0.13, -0.025], [0.235, -0.13], [0.175, -0.19], [0.15, -0.16], [0.155, -0.56]];
  s.moveTo(-half[0][0], half[0][1]);
  for (const [u, v] of half.slice(1)) s.lineTo(-u, v);
  for (const [u, v] of [...half].reverse()) s.lineTo(u, v);
  s.quadraticCurveTo(0, -0.07, -half[0][0], half[0][1]);
  const place = (g) => g.rotateY(Math.PI / 2).translate(x, bar.y, bar.z);
  return [
    paint(place(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false }).translate(0, -0.06, -0.007)), color),
    paint(place(new THREE.TorusGeometry(0.022, 0.0025, 6, 16, Math.PI * 1.4).translate(0, -0.018, 0)), METAL),
    paint(place(new THREE.CylinderGeometry(0.0025, 0.0025, 0.035, 6).translate(0, -0.055, 0)), METAL),
  ];
}

// Towel folded over the bar, with uneven front and back.
function towel([x0, x1], bar, color) {
  const g = new THREE.BoxGeometry(x1 - x0, 1, 0.006, 8, 1, 1);
  const side = (length, dz) => paint(
    g.clone().scale(1, length, 1).translate((x0 + x1) / 2, bar.y + 0.012 - length / 2, bar.z + dz), color);
  return [side(0.55, 0.014), side(0.42, -0.014),
    paint(new THREE.BoxGeometry(x1 - x0, 0.006, 0.034).translate((x0 + x1) / 2, bar.y + 0.014, bar.z), color)];
}

// Ceiling-mounted drying rack with some laundry on it.
export function buildLaundry({ x, y, ceiling, bars, shirts, towels }) {
  const at = (i) => ({ y, z: bars[i] });
  const parts = bars.map((z) => rod(...x, y, z, 0.011));
  for (const end of [x[0] + 0.12, x[1] - 0.12]) {
    for (const z of bars) {
      parts.push(paint(new THREE.CylinderGeometry(0.004, 0.004, ceiling - y, 6).translate(end, (ceiling + y) / 2, z), METAL));
    }
    parts.push(paint(new THREE.BoxGeometry(0.05, 0.025, bars[1] - bars[0] + 0.08)
      .translate(end, ceiling - 0.0125, (bars[0] + bars[1]) / 2), METAL));
  }
  for (const s of shirts) parts.push(...shirt(s.x, at(1), s.color));
  for (const t of towels) parts.push(...towel(t.x, at(0), t.color));
  return toMesh(parts);
}
