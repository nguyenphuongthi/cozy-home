import { PLAYER_RADIUS } from './layout.js';
import { moveCircle } from './collision.js';

const WALK = 1.6;
const FAST = 2.9;
const STICK_RADIUS = 48;
const MAX_PITCH = 1.45;

const KEYS = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export class Controls {
  constructor(canvas, stick, start, rects) {
    this.canvas = canvas;
    this.stick = stick;
    this.rects = rects;
    this.pos = { x: start.x, z: start.z };
    this.yaw = start.yaw;
    this.pitch = 0;
    this.velocity = { x: 0, z: 0 };
    this.active = false;
    this.keys = new Set();
    this.stickInput = [0, 0];
    this.pointers = new Map();

    addEventListener('keydown', (e) => {
      if (!this.active || !(e.code in KEYS || e.code.startsWith('Shift'))) return;
      this.keys.add(e.code);
      e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.release());

    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => this.onUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  release() {
    this.keys.clear();
    this.pointers.clear();
    this.stickInput = [0, 0];
    this.stick.hidden = true;
  }

  look(dx, dy, speed) {
    this.yaw -= dx * speed;
    this.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, this.pitch - dy * speed));
  }

  onDown(e) {
    if (!this.active) return;
    this.canvas.setPointerCapture(e.pointerId);
    const stickTaken = [...this.pointers.values()].some((p) => p.role === 'stick');
    const role = e.pointerType !== 'mouse' && e.clientX < innerWidth / 2 && !stickTaken ? 'stick' : 'look';
    this.pointers.set(e.pointerId, { role, x: e.clientX, y: e.clientY });
    if (role === 'stick') {
      this.stick.style.left = `${e.clientX}px`;
      this.stick.style.top = `${e.clientY}px`;
      this.stick.firstElementChild.style.transform = '';
      this.stick.hidden = false;
    }
  }

  onMove(e) {
    if (!this.active) return;
    if (document.pointerLockElement === this.canvas) {
      this.look(e.movementX, e.movementY, 0.0022);
      return;
    }
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (p.role === 'stick') {
      const k = Math.min(1, STICK_RADIUS / (Math.hypot(dx, dy) || 1));
      this.stickInput = [(dx * k) / STICK_RADIUS, (-dy * k) / STICK_RADIUS];
      this.stick.firstElementChild.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    } else {
      this.look(dx, dy, 0.005);
      p.x = e.clientX;
      p.y = e.clientY;
    }
  }

  onUp(e) {
    if (this.pointers.get(e.pointerId)?.role === 'stick') {
      this.stickInput = [0, 0];
      this.stick.hidden = true;
    }
    this.pointers.delete(e.pointerId);
  }

  update(dt) {
    let [right, forward] = this.stickInput;
    let speed = WALK;
    for (const code of this.keys) {
      if (code in KEYS) {
        right += KEYS[code][0];
        forward += KEYS[code][1];
      } else speed = FAST;
    }
    const scale = (this.active ? speed : 0) / Math.max(1, Math.hypot(right, forward));
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const ease = 1 - Math.exp(-dt * 12);
    this.velocity.x += ((right * cos - forward * sin) * scale - this.velocity.x) * ease;
    this.velocity.z += ((-right * sin - forward * cos) * scale - this.velocity.z) * ease;
    this.pos = moveCircle(this.pos, this.velocity.x * dt, this.velocity.z * dt, PLAYER_RADIUS, this.rects);
  }
}
