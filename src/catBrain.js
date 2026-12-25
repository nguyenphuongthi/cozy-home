// What the cat does and where it is; the rig turns this into a moving body.
export const FRONT = 0.1; // shoulders and hips, measured from the middle of the body
const REAR = 0.11;
const LENGTH = FRONT + REAR;

// Circles along the body used to check that it fits somewhere: offset, radius.
export const BODY = [[0.215, 0.045], [0.1, 0.07], [0, 0.07], [-0.11, 0.07]];

const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

// Places it knows. hops: [x, y, z] landing points; y is refined from the real model.
export const SPOTS = {
  sofa: { at: [5.76, 3.5], hops: [[6.36, 0.45, 2.97]], face: -2.2 },
  tree: { at: [6.16, 1.55], hops: [[6.62, 0.82, 1.55], [6.79, 1.365, 1.68]], face: -1.4 },
  bed: { at: [1.45, 2.05], hops: [[1.45, 0.53, 1.38]], face: 0.4 },
  guestBed: { at: [8.7, 1.25], hops: [[9.42, 0.47, 1.1]], face: -1.2 },
  bowls: { at: [9.35, 4.52], face: Math.PI / 2 },
  window: { at: [6.1, 1.58], face: Math.PI },
  balcony: { at: [5.35, 0.5], face: Math.PI },
  rug: { at: [4.75, 2.3], face: 0.9 },
  hall: { at: [4.9, 5.2], face: 0.3 },
  kitchen: { at: [8.45, 5.55], face: -1.2 },
  bedside: { at: [2.45, 2.3], face: -1.8 },
  bathroom: { at: [2.9, 5.3], face: Math.PI - 0.5 },
  bath: { at: [0.95, 5.1], face: 0.2 },
  storage: { at: [8.3, 2.7], face: 1.2 },
};

export class CatBrain {
  constructor(nav, { random = Math.random, start = 'rug' } = {}) {
    this.nav = nav;
    this.random = random;
    this.spots = structuredClone(SPOTS);
    const [x, z] = SPOTS[start].at;
    this.x = x;
    this.z = z;
    this.y = 0;
    this.heading = SPOTS[start].face;
    this.speed = 0;
    this.turning = 0;
    this.stride = 0;
    this.pose = 'sit';
    this.perch = null; // name of the raised spot it is on
    this.steps = [{ type: 'pose', name: 'sit', time: 4 }];
    this.air = 0;
    this.events = [];
    this.mood = 'idle';
    this.greeted = 20;
    this.laserTime = 0;
  }

  emit(name) {
    this.events.push(name);
  }

  get front() {
    return { x: this.x + Math.sin(this.heading) * FRONT, z: this.z + Math.cos(this.heading) * FRONT };
  }

  fits(x, z, heading) {
    return BODY.every(([o, r]) => this.nav.quick(x + Math.sin(heading) * o, z + Math.cos(heading) * o) >= r);
  }

  // Shifts the body off anything it would touch.
  nudge() {
    for (let pass = 0; pass < 3; pass++) {
      let clean = true;
      for (const [o, r] of BODY) {
        const x = this.x + Math.sin(this.heading) * o;
        const z = this.z + Math.cos(this.heading) * o;
        const miss = r + 0.004 - this.nav.clearance(x, z);
        if (miss <= 0) continue;
        clean = false;
        const e = 0.02;
        const gx = this.nav.clearance(x + e, z) - this.nav.clearance(x - e, z);
        const gz = this.nav.clearance(x, z + e) - this.nav.clearance(x, z - e);
        const g = Math.hypot(gx, gz) || 1;
        this.x += (gx / g) * miss;
        this.z += (gz / g) * miss;
      }
      if (clean) return;
    }
  }

  // Steps to reach a named spot, ending on its last landing point.
  goTo(name, speed = 0.55) {
    const spot = this.spots[name];
    if (this.perch === name) return [];
    const steps = [...this.descend(), { type: 'go', x: spot.at[0], z: spot.at[1], speed, need: true }];
    if (spot.hops) {
      for (const [x, y, z] of spot.hops) steps.push({ type: 'jump', x, y, z });
      steps.push({ type: 'perch', name });
    }
    steps.push({ type: 'turn', heading: spot.face });
    return steps;
  }

  descend() {
    if (!this.perch) return [];
    const spot = this.spots[this.perch];
    const steps = [];
    for (const [x, y, z] of spot.hops.slice(0, -1).reverse()) steps.push({ type: 'jump', x, y, z });
    steps.push({ type: 'jump', x: spot.at[0], y: 0, z: spot.at[1] }, { type: 'perch', name: null });
    return steps;
  }

  choose(ctx) {
    const h = ctx.hour;
    const r = (a, b) => a + this.random() * (b - a);
    const hold = (name, a, b) => ({ type: 'pose', name, time: r(a, b) });
    const noon = h >= 11.5 && h < 14.5;
    const night = h >= 21 || h < 5;
    const meal = (h >= 6 && h < 8.5) || (h >= 17.5 && h < 19.5);
    const options = [
      [noon ? 14 : night ? 5 : 1.6, () => [...this.goTo('sofa'), hold('knead', 2, 4), hold('sleep', 45, 90), hold('stretch', 2.6, 3)]],
      [night ? 6 : 1, () => [...this.goTo('bed'), hold('knead', 2, 4), hold('sleep', 40, 80), hold('stretch', 2.6, 3)]],
      [1.2, () => [...this.goTo('tree'), hold('loaf', 12, 30)]],
      [0.7, () => [...this.goTo('guestBed'), hold('loaf', 10, 25)]],
      [meal ? 7 : 1.2, () => [...this.goTo('bowls'), hold('eat', 7, 12), hold('lick', 4, 7)]],
      [night ? 1 : 3, () => [...this.goTo('window'), hold('sit', 8, 18)]],
      [h > 16 && h < 18.5 ? 6 : 1.2, () => [...this.goTo('balcony'), hold('sit', 8, 18)]],
      [2, () => [...this.goTo('rug'), hold('lick', 6, 12), hold('sit', 3, 6)]],
      [1, () => [...this.goTo('hall'), hold('sit', 4, 9)]],
      [1, () => [...this.goTo('kitchen'), hold('sit', 4, 9)]],
      [1, () => [...this.goTo('bedside'), hold('sit', 3, 8), hold('lick', 4, 8)]],
      [1, () => [...this.goTo('bathroom'), hold('sit', 4, 10)]],
      [0.6, () => [...this.goTo('bath'), hold('sit', 4, 8)]],
      [1, () => [...this.goTo('storage'), hold('sit', 4, 8)]],
    ];
    // Draw again when a closed door is in the way.
    for (let tries = 0; tries < 6; tries++) {
      let pick = this.random() * options.reduce((s, [w]) => s + w, 0);
      const steps = (options.find(([w]) => (pick -= w) <= 0) ?? options[0])[1]();
      const goal = steps.find((s) => s.type === 'go');
      const from = this.perch ? { x: this.spots[this.perch].at[0], z: this.spots[this.perch].at[1] } : this;
      if (!goal || this.nav.path(from, goal)) return steps;
    }
    return [hold('sit', 4, 8), hold('lick', 5, 9)];
  }

  // The body needs space before it can turn around.
  get canInterrupt() {
    const s = this.steps[0];
    if (s?.type === 'jump' || s?.type === 'perch') return false;
    return this.perch || this.nav.clearance(this.x, this.z) >= 0.27;
  }

  call() {
    this.emit('meow');
    this.wanted = 'greet';
  }

  dinner() {
    this.wanted = 'dinner';
  }

  greet(visitor) {
    // Stop beside the visitor's legs.
    const a = toward(visitor, this);
    let spot = null;
    for (const d of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const p = { x: visitor.x + Math.sin(a + d) * 0.47, z: visitor.z + Math.cos(a + d) * 0.47 };
      if (this.nav.clearance(p.x, p.z) >= 0.25 && this.nav.sees(p.x, p.z, visitor.x, visitor.z, 0.05)) {
        spot = p;
        break;
      }
    }
    if (!spot) return [{ type: 'pose', name: 'sit', time: 4 }];
    return [
      ...this.descend(),
      { type: 'go', ...spot, speed: 0.8, tail: true },
      { type: 'face', visitor: true },
      { type: 'pose', name: 'rub', time: 5 },
      { type: 'pose', name: 'sit', time: 6 },
    ];
  }

  chase(laser) {
    // Stay out of nooks too narrow to turn around in.
    const goal = this.nav.nearest(laser.x, laser.z, 0.7, 0.24);
    return goal < 0 ? null : this.nav.point(goal);
  }

  update(dt, ctx) {
    this.greeted += dt;
    const { visitor, laser } = ctx;
    const near = visitor ? Math.hypot(visitor.x - this.x, visitor.z - this.z) : 9;
    const asleep = this.pose === 'sleep';

    if (this.wanted && this.canInterrupt) {
      if (this.wanted === 'greet' && visitor) {
        this.steps = this.greet(visitor);
        this.greeted = 0;
      } else if (this.wanted === 'dinner') {
        this.steps = [...this.goTo('bowls', 1.3), { type: 'pose', name: 'eat', time: 12 }, { type: 'pose', name: 'lick', time: 6 }];
      }
      this.wanted = null;
      this.mood = 'idle';
    } else if (laser && this.mood !== 'hunt' && this.canInterrupt && Math.hypot(laser.x - this.x, laser.z - this.z) < 5) {
      this.mood = 'hunt';
      this.steps = [...this.descend(), { type: 'hunt' }];
    } else if (!laser && this.mood === 'hunt' && this.canInterrupt) {
      this.mood = 'idle';
      this.steps = [{ type: 'pose', name: 'sit', time: 3 }];
    } else if (near < 1.7 && this.greeted > 75 && !asleep && !this.perch && this.mood === 'idle' && visitor?.still && this.canInterrupt) {
      this.greeted = 0;
      this.emit('chirp');
      this.steps = this.greet(visitor);
    }

    if (!this.steps.length) {
      this.steps = this.choose(ctx);
      this.mood = 'idle';
    }
    this.turning = 0;
    this.tailUp = false;
    this.run(this.steps[0], dt, ctx, near);
    this.stride += dt * this.speed;
  }

  next() {
    this.steps.shift();
  }

  slow(dt) {
    this.speed = Math.max(0, this.speed - dt * 5);
  }

  turnTo(heading, dt, rate = 3.4) {
    let d = angle(heading - this.heading);
    if (Math.abs(d) < 0.04) return true;
    // Go the other way round when something is in the way.
    if (!this.perch && Math.abs(d) > 0.3) {
      const open = (dir) => {
        const total = dir > 0 ? (d + Math.PI * 2) % (Math.PI * 2) : (Math.PI * 2 - d) % (Math.PI * 2);
        for (let a = 0.1; a < total; a += 0.2) if (!this.fits(this.x, this.z, this.heading + dir * a)) return false;
        return true;
      };
      this.turnDir ??= open(Math.sign(d)) || !open(-Math.sign(d)) ? Math.sign(d) : -Math.sign(d);
      if (Math.sign(d) !== this.turnDir) d += this.turnDir * Math.PI * 2;
    }
    const step = Math.sign(d) * Math.min(Math.abs(d), rate * dt);
    this.heading = angle(this.heading + step);
    this.turning = step / dt;
    this.stride += Math.abs(step) * 0.1;
    if (Math.abs(d) < 0.05) this.turnDir = null;
    if (!this.perch) this.nudge();
    return false;
  }

  // Shoulders follow the path and the hips trail behind.
  follow(step, dt, speed) {
    if (!step.path) {
      step.path = this.nav.path(this.front, step);
      step.index = 1;
      this.turnDir = null;
      if (!step.path) return 'blocked';
      if (step.path.length < 2) return 'done';
      const f = this.front;
      let ahead = step.path[1];
      for (const p of step.path) if (Math.hypot(p.x - f.x, p.z - f.z) > 0.12) { ahead = p; break; }
      step.aim = toward(this, ahead);
      step.turn = Math.abs(angle(step.aim - this.heading)) > 0.9;
    }
    if (step.turn) {
      this.slow(dt);
      if (!this.turnTo(step.aim, dt, 4.2)) return 'moving';
      step.turn = false;
      step.path = this.nav.path(this.front, step);
      step.index = 1;
      if (!step.path || step.path.length < 2) return 'done';
    }
    const rear = { x: this.x - Math.sin(this.heading) * REAR, z: this.z - Math.cos(this.heading) * REAR };
    const f = this.front;
    let left = 0;
    for (let k = step.index; k < step.path.length; k++) {
      const a = k === step.index ? f : step.path[k - 1];
      left += Math.hypot(step.path[k].x - a.x, step.path[k].z - a.z);
    }
    const target = Math.min(speed, 0.18 + left * 2.6);
    this.speed += Math.max(-dt * 4, Math.min(dt * 2.6, target - this.speed));
    let move = this.speed * dt;
    while (move > 1e-6 && step.index < step.path.length) {
      const p = step.path[step.index];
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      const k = Math.min(1, move / (d || 1e-9));
      f.x += (p.x - f.x) * k;
      f.z += (p.z - f.z) * k;
      move -= d * k;
      if (k === 1) step.index++;
    }
    const before = this.heading;
    this.heading = toward(rear, f);
    this.turning = angle(this.heading - before) / dt;
    this.x = f.x - Math.sin(this.heading) * FRONT;
    this.z = f.z - Math.cos(this.heading) * FRONT;
    if (step.index >= step.path.length) return 'done';
    return 'moving';
  }

  run(step, dt, ctx, near) {
    const { visitor, laser } = ctx;
    if (step.type === 'go') {
      this.pose = 'stand';
      this.tailUp = !!step.tail;
      // Wait instead of walking through the visitor.
      const ahead = { x: this.x + Math.sin(this.heading) * 0.3, z: this.z + Math.cos(this.heading) * 0.3 };
      if (visitor && !step.tail && Math.hypot(visitor.x - ahead.x, visitor.z - ahead.z) < 0.3 && (step.wait ?? 0) < 6) {
        step.wait = (step.wait ?? 0) + dt;
        this.slow(dt);
        return;
      }
      const result = this.follow(step, dt, step.speed);
      if (result === 'blocked') {
        this.speed = 0;
        // Behind a closed door: complain and find something else to do.
        this.emit('meow');
        this.steps = [{ type: 'pose', name: 'sit', time: 5 }];
      } else if (result === 'done') this.next();
    } else if (step.type === 'turn' || step.type === 'face') {
      this.slow(dt);
      this.pose = 'stand';
      const heading = step.type === 'face' ? (visitor ? toward(this, visitor) + 0.5 : this.heading) : step.heading;
      step.time = (step.time ?? 0) + dt;
      if (this.turnTo(heading, dt) || step.time > 4) {
        this.turnDir = null;
        this.next();
      }
    } else if (step.type === 'pose') {
      this.slow(dt);
      this.pose = step.name;
      step.time -= dt;
      if (step.name === 'sit' && near < 1.2) step.time -= dt * 0.2;
      if (step.time <= 0) this.next();
    } else if (step.type === 'perch') {
      this.perch = step.name;
      this.next();
    } else if (step.type === 'jump') this.jump(step, dt);
    else if (step.type === 'hunt') this.hunt(step, dt, laser);
  }

  jump(step, dt) {
    if (step.t === undefined) {
      this.slow(dt);
      this.pose = 'stand';
      step.aim ??= toward(this, step);
      // Raised spots have no floor plan, so only turn there.
      const old = this.perch;
      this.perch ??= this.y > 0.05 ? 'edge' : null;
      const ready = this.turnTo(step.aim, dt, 4);
      if (this.perch === 'edge') this.perch = old;
      if (!ready) return;
      this.turnDir = null;
      Object.assign(step, { t: -0.38, from: { x: this.x, y: this.y, z: this.z } });
    }
    this.speed = 0;
    step.t += dt;
    if (step.t < 0) {
      this.pose = 'crouch';
      return;
    }
    const { from } = step;
    const rise = step.y - from.y;
    const time = 0.34 + Math.abs(rise) * 0.14 + Math.hypot(step.x - from.x, step.z - from.z) * 0.12;
    const t = Math.min(1, step.t / time);
    const peak = Math.max(rise, 0) + 0.1 + (rise < 0 ? 0.02 : 0);
    // Parabola through both ends that clears the edge.
    const b = 2 * peak + 2 * Math.sqrt(Math.max(0, peak * (peak - rise)));
    this.x = from.x + (step.x - from.x) * t;
    this.z = from.z + (step.z - from.z) * t;
    this.y = from.y + b * t + (rise - b) * t * t;
    this.air = t < 1 ? Math.sin(Math.PI * t) : 0;
    this.climb = b + 2 * (rise - b) * t;
    this.pose = t < 0.75 ? 'leap' : 'crouch';
    if (t >= 1) {
      this.y = step.y;
      this.air = 0;
      if (from.y > 0.3 || rise > 0.3) this.emit('land');
      this.next();
    }
  }

  hunt(step, dt, laser) {
    if (!laser) {
      this.slow(dt);
      return;
    }
    const d = Math.hypot(laser.x - this.x, laser.z - this.z);
    const reach = this.nav.clearance(laser.x, laser.z) > 0.02;
    if (step.pounce !== undefined) {
      step.pounce -= dt;
      this.speed = 0;
      this.pose = step.pounce > 0.45 ? 'wiggle' : 'pounce';
      if (step.pounce <= 0) step.pounce = undefined;
      return;
    }
    this.laserTime -= dt;
    if (d < 0.36 && reach) {
      this.slow(dt);
      const off = Math.abs(angle(toward(this, laser) - this.heading));
      this.pose = 'crouch';
      if (off > 0.35 && this.nav.clearance(this.x, this.z) > 0.2) this.turnTo(toward(this, laser), dt, 6);
      else {
        this.turnDir = null;
        step.pounce = 1.05;
      }
      return;
    }
    this.pose = 'stand';
    if (!step.go || (this.laserTime <= 0 && Math.hypot(step.go.x - laser.x, step.go.z - laser.z) > 0.2 && !step.go.turn)) {
      const goal = this.chase(laser);
      if (!goal) {
        this.slow(dt);
        this.pose = 'crouch';
        return;
      }
      const old = step.go;
      step.go = { ...goal };
      const path = this.nav.path(this.front, goal);
      const first = path?.find((p) => Math.hypot(p.x - this.front.x, p.z - this.front.z) > 0.12);
      // In a narrow gap, keep going until there is space to turn.
      if (old?.path && first && Math.abs(angle(toward(this, first) - this.heading)) > 0.9 && this.nav.clearance(this.x, this.z) < 0.27) step.go = old;
      this.laserTime = 0.35;
    }
    const result = this.follow(step.go, dt, 2.1);
    if (result !== 'moving') {
      step.go = null;
      if (result === 'blocked') this.pose = 'crouch';
      this.slow(dt);
      if (d < 0.6) step.pounce = 1.05;
    }
  }
}

// Footprints the cat walks around; low items count too.
export function catColliders(furniture, walls) {
  return [
    ...walls,
    ...furniture.filter((f) => (f.solid !== false || f.name === 'Cat bowls') && f.y[0] < 0.4),
  ].filter((b) => b.y[0] < 0.4).map(({ x, z }) => ({ x, z }));
}
