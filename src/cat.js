import * as THREE from 'three';
import { CatBrain, catColliders } from './catBrain.js';
import { CatRig, loadCat } from './catRig.js';
import { FURNITURE, HEIGHT, WALLS, roomAt, wallBoxes } from './layout.js';
import { uniforms } from './lighting.js';
import { Nav } from './nav.js';

const SOLID = [...WALLS.flatMap(wallBoxes).filter((b) => b.kind === 'wall' || b.kind === 'closedDoor'), { x: [-1, 11], y: [HEIGHT, HEIGHT + 0.2], z: [-0.1, 8] }]
  .map((b) => new THREE.Box3(new THREE.Vector3(b.x[0], b.y[0], b.z[0]), new THREE.Vector3(b.x[1], b.y[1], b.z[1])));
const DOWN = new THREE.Vector3(0, -1, 0);
// White fur scatters light, so it reads brighter than a plain surface.
const FUR_GLOW = { balcony: 1.1 };
const RUG = FURNITURE.find((f) => f.name === 'Rug');

export class Cat {
  static async load(quality) {
    return new Cat(await loadCat(import.meta.env.BASE_URL), quality);
  }

  constructor(gltf, quality) {
    this.nav = new Nav(catColliders(FURNITURE, WALLS.flatMap(wallBoxes)));
    this.brain = new CatBrain(this.nav);
    this.rig = new CatRig(gltf, { hairs: quality === 'high' ? 80000 : 16000, anisotropy: quality === 'high' ? 8 : 2 });
    this.root = this.rig.root;
    this.floor = 0;
    this.chew = 0;
    this.quiet = 5;
    this.light = 1;
    this.sun = 0;
    this.glow = 1.75;
    this.head = new THREE.Vector3();
    this.ray = new THREE.Ray();
    this.ball = new THREE.Sphere();
    this.probe = null;
  }

  // Measures the real cushion and shelf heights once.
  settle(apartment) {
    const ray = new THREE.Raycaster();
    apartment.root.updateMatrixWorld(true);
    const height = (x, y, z) => {
      let best = -1;
      for (const [dx, dz] of [[0, 0], [0.07, 0], [-0.07, 0], [0, 0.07], [0, -0.07]]) {
        ray.set(new THREE.Vector3(x + dx, y + 0.28, z + dz), DOWN);
        ray.far = 0.6;
        const hit = ray.intersectObject(apartment.root, true)[0];
        if (hit) best = Math.max(best, hit.point.y);
      }
      return best > 0 ? best : y;
    };
    for (const spot of Object.values(this.brain.spots)) {
      for (const hop of spot.hops ?? []) hop[1] = height(...hop);
    }
  }

  // Takes light from the room it is in, easing between rooms.
  relight(probes, dt) {
    const id = roomAt(this.brain.x, this.brain.z)?.id;
    const next = probes.current[id]?.texture;
    if (!next) return;
    if (this.room !== id) {
      const from = probes.brightness[this.room];
      const to = probes.brightness[id];
      if (from && to) this.light = THREE.MathUtils.clamp((this.light * from) / to, 0.2, 5);
      this.room = id;
    }
    this.glow += ((FUR_GLOW[id] ?? 1.75) - this.glow) * (1 - Math.exp(-dt * 2));
    this.light += (1 - this.light) * (1 - Math.exp(-dt * 2));
    for (const m of this.rig.materials) {
      m.envMap = next;
      m.envMapIntensity = this.light * this.glow;
    }
  }

  // Is there an open line through a window to the sun?
  sunbathe(dt) {
    this.ray.origin.copy(this.root.position).setY(this.root.position.y + 0.15);
    this.ray.direction.copy(uniforms.uSunDir.value);
    const open = !SOLID.some((b) => this.ray.intersectsBox(b));
    this.sun += ((open ? 0.55 : 0) - this.sun) * (1 - Math.exp(-dt * 3));
    for (const m of this.rig.materials) m.userData.sun.value = this.sun;
  }

  update(dt, { visitor, hour, laser, dark, probes, sound }) {
    const b = this.brain;
    b.update(dt, { visitor, hour, laser });
    const near = Math.hypot(visitor.x - b.x, visitor.z - b.z);
    const awake = b.pose !== 'sleep';
    const onRug = b.x > RUG.x[0] && b.x < RUG.x[1] && b.z > RUG.z[0] && b.z < RUG.z[1];
    this.floor += ((onRug && !b.perch ? 0.012 : 0) - this.floor) * (1 - Math.exp(-dt * 10));
    const state = { x: b.x, y: b.y + (b.y > 0.05 ? 0 : this.floor), z: b.z, heading: b.heading, speed: b.speed, turning: b.turning, pose: b.pose, tailUp: b.tailUp, air: b.air, climb: b.climb };
    this.rig.update(dt, state, { gaze: awake && near < 2.8 ? visitor : null, laser: b.mood === 'hunt' ? laser : null, dark });
    this.relight(probes, dt);
    this.sunbathe(dt);

    this.head.copy(this.rig.world.head.p).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.heading).add(this.root.position);
    for (const e of b.events.splice(0)) sound[e]?.(this.head); // also those sent between frames
    // Company makes it talkative.
    if (near < 3.5 && ['sit', 'rub', 'stand'].includes(b.pose) && (this.quiet -= dt) < 0) {
      this.quiet = 14 + Math.random() * 22;
      sound.meow(this.head, { gain: 0.42 });
    }
    if (b.pose === 'eat' && (this.chew -= dt) < 0) {
      this.chew = 0.16 + Math.random() * 0.2;
      sound.crunch(this.head);
    }
  }

  // Distance along the ray where it hits the cat, or null.
  hit(ray) {
    let best = null;
    for (const [bone, r] of [['head', 0.075], ['chest', 0.095], ['spine', 0.09], ['hips', 0.095]]) {
      this.ball.center.copy(this.rig.world[bone].p).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.brain.heading).add(this.root.position);
      this.ball.radius = r;
      const p = ray.intersectSphere(this.ball, new THREE.Vector3());
      if (!p) continue;
      const d = p.distanceTo(ray.origin);
      if (best === null || d < best) best = d;
    }
    return best;
  }

  call() {
    this.brain.call();
  }
}
