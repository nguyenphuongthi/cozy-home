// Time of day: runs by itself or stays at a chosen moment.
const HOURS_PER_SECOND = 24 / (15 * 60);
export const MODES = ['auto', 'day', 'sunset', 'night'];
const FIXED = { day: 14, sunset: 17.7, night: 21.5 };
const MANUAL = ['living', 'kitchen', 'master', 'desk'];
const DAYTIME = 'kitchen'; // far from the windows, so its lamps stay on by day

export class Clock {
  constructor(lighting) {
    this.lighting = lighting;
    this.mode = 'auto';
    this.wasDark = false;
    this.left = {}; // seconds until a motion sensor switches off
    this.nextRain = 260;
    this.rainMode = 'auto';
    lighting.hour = 14;
    lighting.setLamp(DAYTIME, true);
  }

  get auto() {
    return this.mode === 'auto';
  }

  set auto(on) {
    this.mode = on ? 'auto' : 'fixed';
  }

  setMode(mode) {
    this.mode = mode;
  }

  toggleRain() {
    const on = this.lighting.rainTarget < 0.5;
    this.rainMode = 'manual';
    this.lighting.rainTarget = on ? 1 : 0;
    return on;
  }

  // Returns true while the hour is moving.
  update(dt, room) {
    const l = this.lighting;
    const target = FIXED[this.mode];
    let moving = false;
    if (this.mode === 'auto') l.hour = (l.hour + dt * HOURS_PER_SECOND) % 24;
    else if (target !== undefined) {
      // Glide forward to the chosen moment.
      const left = (target - l.hour + 24) % 24;
      if (left > 0.01 && left < 23.99) {
        l.hour = (l.hour + Math.min(left, dt * Math.max(0.6, left * 1.3))) % 24;
        moving = true;
      }
    }
    if (this.rainMode === 'auto' && this.mode === 'auto') {
      this.nextRain -= dt;
      if (this.nextRain < 0) {
        l.rainTarget = l.rainTarget ? 0 : 1;
        this.nextRain = l.rainTarget ? 100 : 320;
      }
    }

    if (this.mode === 'fixed') return moving;

    // Lamps come on at dusk and go off in the morning; switches still win in between.
    const dark = l.state.dark > 0.42;
    if (dark !== this.wasDark) {
      this.wasDark = dark;
      for (const g of MANUAL) l.setLamp(g, dark || g === DAYTIME);
    }
    // Rooms without daylight have a motion sensor; seen from above they are all lit.
    const all = room === 'all';
    this.sense('bath', all || room === 'wc' || room === 'wcMaster', dt);
    this.sense('storage', all || (room === 'storage' && dark), dt);
    return moving;
  }

  sense(group, present, dt) {
    if (present && !this.left[group]) this.lighting.setLamp(group, true);
    if (present) this.left[group] = 5;
    else if (this.left[group] > 0) {
      this.left[group] -= dt;
      if (this.left[group] <= 0) {
        this.left[group] = 0;
        this.lighting.setLamp(group, false);
      }
    }
  }

  get text() {
    const h = Math.floor(this.lighting.hour);
    const m = Math.floor((this.lighting.hour - h) * 6) * 10;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
