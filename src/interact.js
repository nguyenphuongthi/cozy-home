import * as THREE from 'three';
import { isBlocked } from './collision.js';
import { HEIGHT, PLAYER_RADIUS, WALLS, wallBoxes } from './layout.js';

const REACH = 2.7;
const VERBS = {
  lamp: (t) => (t.on() ? 'Turn off' : 'Turn on'), hinge: (t) => (t.open ? 'Close' : 'Open'), slide: (t) => (t.open ? 'Close' : 'Open'),
  curtain: (t) => (t.open ? 'Close' : 'Open'), tv: (t) => (t.on() ? 'Turn off' : 'Turn on'), monitor: (t) => (t.on() ? 'Turn off' : 'Turn on'),
  record: (t) => (t.on() ? 'Stop' : 'Play'), washer: (t) => (t.on() ? 'Stop' : 'Start'), fan: (t) => (t.on() ? 'Turn off' : 'Turn on'), coffee: () => 'Use', bowls: () => 'Fill', story: () => 'Look at', item: () => 'Take',
};

const walls = WALLS.flatMap(wallBoxes).filter((b) => b.kind === 'wall' || b.kind === 'closedDoor')
  // The side of the wardrobe hides the door leaf behind it.
  .concat({ x: [2.15, 2.18], y: [0, HEIGHT], z: [3.58, 4.15] })
  .map((b) => new THREE.Box3(new THREE.Vector3(b.x[0], b.y[0], b.z[0]), new THREE.Vector3(b.x[1], b.y[1], b.z[1])));

// Finds what the visitor points at and moves doors, drawers and curtains.
export class Interactions {
  constructor(apartment, curtains) {
    this.targets = [];
    this.movers = [];
    this.ray = new THREE.Ray();
    this.box = new THREE.Box3();
    this.point = new THREE.Vector3();
    this.inverse = new THREE.Matrix4();
    apartment.root.updateMatrixWorld(true);
    apartment.root.traverse((o) => { if (o.userData.kind && o.userData.kind !== 'mirror') this.add(o); });
    for (const c of curtains) this.add(c);
  }

  add(object) {
    const { kind, label, blocks } = object.userData;
    const target = { object, kind, label, name: object.name, on: () => false, meshes: [] };
    // Items inside a drawer belong to themselves, not to the drawer.
    const collect = (o) => {
      if (o !== object && o.userData.kind) return;
      if (o.isMesh) {
        o.geometry.computeBoundingBox();
        target.meshes.push(o);
      }
      o.children.forEach(collect);
    };
    collect(object);
    if (['hinge', 'slide', 'curtain'].includes(kind)) {
      const builtOpen = !!blocks || kind === 'curtain';
      Object.assign(target, { open: builtOpen, builtOpen, t: 0, base: object.position.clone(), speed: kind === 'curtain' ? 0.9 : 1.5 });
      if (blocks) {
        const [x0, x1, z0, z1] = blocks.split(',').map(Number);
        target.rect = { x: [x0, x1], z: [z0, z1] };
      }
      this.movers.push(target);
    }
    this.targets.push(target);
  }

  // Nearest thing along a world ray, ignoring what is behind a wall.
  pick(ray, reach = REACH) {
    let best = null;
    let limit = reach;
    for (const w of walls) {
      const hit = ray.intersectBox(w, this.point);
      if (hit) limit = Math.min(limit, hit.distanceTo(ray.origin) + 0.05);
    }
    for (const t of this.targets) {
      if (!t.object.visible) continue;
      const far = t.kind === 'lamp' || t.kind === 'curtain' ? Math.min(limit, 4) : limit;
      for (const m of t.meshes) {
        this.inverse.copy(m.matrixWorld).invert();
        this.ray.copy(ray).applyMatrix4(this.inverse);
        this.box.copy(m.geometry.boundingBox);
        // Small or thin things get a little margin.
        this.box.expandByScalar(['door_master', 'door_wc', 'door_wc_master', 'door_storage'].includes(t.name) ? 0.002 : 0.012);
        const hit = this.ray.intersectBox(this.box, this.point);
        if (!hit) continue;
        const d = hit.applyMatrix4(m.matrixWorld).distanceTo(ray.origin);
        // Things lying on or in a mover win over the mover itself.
        const score = d - (t.kind === 'item' ? 0.35 : 0);
        if (d < far + 1e-3 && (!best || score < best.score)) best = { target: t, distance: d, score };
      }
    }
    return best;
  }

  describe(t) {
    return `${VERBS[t.kind]?.(t) ?? 'Use'}: ${t.label}`;
  }

  // Returns false when somebody stands in the way.
  toggle(target, people = []) {
    const list = target.object.userData.pair ? this.movers.filter((m) => m.object.userData.pair === target.object.userData.pair) : [target];
    const open = !target.open;
    if (!open && target.rect && people.some((p) => isBlocked(p.x, p.z, p.radius ?? PLAYER_RADIUS, [target.rect]))) return false;
    for (const t of list) t.open = open;
    return true;
  }

  // Footprints of closed doors.
  closed() {
    return this.movers.filter((m) => m.rect && !m.open);
  }

  update(dt) {
    let moving = false;
    for (const m of this.movers) {
      const goal = m.open === m.builtOpen ? 0 : 1;
      if (m.t === goal) continue;
      moving = true;
      const step = dt * m.speed;
      m.t = Math.abs(goal - m.t) <= step ? goal : m.t + Math.sign(goal - m.t) * step;
      const k = m.t * m.t * (3 - 2 * m.t);
      const { angle, dx, set } = m.object.userData;
      if (m.kind === 'hinge') m.object.rotation.y = angle * k * (Math.PI / 180);
      else if (m.kind === 'slide') m.object.position.x = m.base.x + dx * k;
      else set(1 - k);
    }
    return moving;
  }

  // Where a downward-looking pointer meets the floor or furniture.
  static surface(ray, furniture, out) {
    let best = Infinity;
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    const test = (x, y, z) => {
      box.min.set(x[0], y[0], z[0]);
      box.max.set(x[1], y[1], z[1]);
      const hit = ray.intersectBox(box, p);
      if (!hit) return;
      const d = hit.distanceTo(ray.origin);
      if (d < best) {
        best = d;
        out.copy(hit);
      }
    };
    test([0, 10], [-0.1, 0], [0, 7]);
    for (const w of WALLS.flatMap(wallBoxes)) if (w.kind !== 'glass') test(w.x, w.y, w.z);
    for (const f of furniture) test(f.x, f.y, f.z);
    return best < 9 && out.y < HEIGHT;
  }
}
