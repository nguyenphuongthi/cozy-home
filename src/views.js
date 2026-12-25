import * as THREE from 'three';
import { colliders } from './layout.js';
import { Nav } from './nav.js';

const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Doll house view: the ceiling is hidden and the camera circles above.
export class TopView {
  constructor() {
    this.yaw = 0.25;
    this.tilt = 1.12;
    this.distance = 13;
  }

  drag(dx, dy) {
    this.yaw -= dx * 0.005;
    this.tilt = THREE.MathUtils.clamp(this.tilt + dy * 0.004, 0.55, 1.5);
  }

  zoom(amount) {
    this.distance = THREE.MathUtils.clamp(this.distance * (1 + amount), 6, 20);
  }

  apply(camera) {
    const r = this.distance * (camera.aspect < 1 ? 1.75 : 1);
    const flat = Math.cos(this.tilt) * r;
    camera.position.set(5 + Math.sin(this.yaw) * flat, 1 + Math.sin(this.tilt) * r, 3.5 + Math.cos(this.yaw) * flat);
    camera.lookAt(5, 0.6, 3.5);
  }
}

const STOPS = [
  { at: [5.05, 5.6], look: [5.4, 1.1, 1.5], text: 'Welcome home. The balcony is straight ahead.' },
  { at: [4.75, 4.2], look: [6.5, 0.7, 2.8], text: 'The sofa belongs to the cat, especially around noon.' },
  { at: [4.95, 0.7], look: [9, 1.3, -4], text: 'The balcony faces south-west, so the sunset arrives here.' },
  { at: [3.3, 3.0], look: [0.8, 0.7, 1.2], text: 'The bedroom, with a desk by the window.' },
  { at: [2.35, 1.95], look: [3.1, 0.95, 0.1], text: 'Two monitors, one cat, zero free keyboards.' },
  { at: [0.95, 4.85], look: [0.9, 0.6, 7], text: 'The bath, and a book that has been in it.' },
  { at: [7.4, 5.35], look: [9.7, 0.95, 6.3], text: 'Wood, marble and globe lamps. Try opening the fridge.' },
  { at: [8.35, 3.35], look: [8.6, 0.8, 0.5], text: 'The spare room: guests, boxes and winter clothes.' },
  { at: [3.3, 5.4], look: [2.1, 0.8, 4.6], text: 'Second bathroom, laundry, and the way to the litter box.' },
];

// Walks through every room and pauses at the nicest spots.
export class Tour {
  constructor() {
    this.nav = new Nav(colliders(), 0.27);
    this.active = false;
  }

  start(controls) {
    this.active = true;
    this.index = 0;
    this.hold = 0;
    this.caption = '';
    this.plan(controls.pos);
  }

  stop() {
    this.active = false;
  }

  plan(from) {
    const [x, z] = STOPS[this.index].at;
    this.path = this.nav.path(from, { x, z }) ?? [from, { x, z }];
    this.next = 1;
    this.speed = 0;
  }

  update(dt, controls) {
    const stop = STOPS[this.index];
    const p = controls.pos;
    let goal;
    let pitch = -0.06;
    const near = this.next >= this.path.length;
    if (!near) {
      let left = 0;
      for (let k = this.next; k < this.path.length; k++) {
        const a = k === this.next ? p : this.path[k - 1];
        left += Math.hypot(this.path[k].x - a.x, this.path[k].z - a.z);
      }
      this.speed += (Math.min(1.15, 0.2 + left * 1.4) - this.speed) * ease(dt, 2.5);
      let move = this.speed * dt;
      while (move > 1e-6 && this.next < this.path.length) {
        const q = this.path[this.next];
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        const k = Math.min(1, move / (d || 1e-9));
        p.x += (q.x - p.x) * k;
        p.z += (q.z - p.z) * k;
        move -= d * k;
        if (k === 1) this.next++;
      }
      // Look a little ahead on the path, and at the view when close to it.
      let ahead = this.path.at(-1);
      for (let k = this.next; k < this.path.length; k++) if (Math.hypot(this.path[k].x - p.x, this.path[k].z - p.z) > 0.9) { ahead = this.path[k]; break; }
      goal = left < 0.8 ? null : Math.atan2(p.x - ahead.x, p.z - ahead.z);
      this.caption = '';
    }
    if (goal === undefined || goal === null) {
      const [x, y, z] = stop.look;
      goal = Math.atan2(p.x - x, p.z - z);
      pitch = Math.atan2(y - 1.45, Math.hypot(x - p.x, z - p.z));
      this.caption = stop.text;
    }
    controls.yaw = wrap(controls.yaw + wrap(goal - controls.yaw) * ease(dt, 1.9));
    controls.pitch += (pitch - controls.pitch) * ease(dt, 1.9);
    if (near) {
      this.hold += dt;
      if (this.hold > 5) {
        this.hold = 0;
        this.index++;
        if (this.index >= STOPS.length) this.stop();
        else this.plan(p);
      }
    }
  }
}

export const TOUR_STOPS = STOPS;

// The reward: seeing the apartment through the cat's eyes.
export class CatView {
  constructor() {
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.ready = false;
  }

  apply(camera, cat, dt) {
    const head = cat.rig.world.head;
    const heading = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cat.brain.heading);
    const forward = new THREE.Vector3(0, 0.012, 0.1).applyQuaternion(head.q).applyQuaternion(heading);
    const target = cat.head.clone().add(forward);
    // Cameras look down -z while the cat looks down +z; keep the horizon level.
    const gaze = new THREE.Vector3(0, 0, 1).applyQuaternion(head.q).applyQuaternion(heading);
    const goal = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.asin(THREE.MathUtils.clamp(gaze.y, -1, 1)) * 0.7, Math.atan2(-gaze.x, -gaze.z), 0, 'YXZ'));
    if (!this.ready) {
      this.position.copy(target);
      this.quaternion.copy(goal);
      this.ready = true;
    }
    this.position.lerp(target, ease(dt, 14));
    this.quaternion.slerp(goal, ease(dt, 5));
    camera.position.copy(this.position);
    camera.quaternion.copy(this.quaternion);
  }
}
