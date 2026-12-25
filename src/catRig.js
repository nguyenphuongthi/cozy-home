import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { patchProbe } from './lighting.js';

// Cat space: z forward, y up, x to the cat's left. All rest rotations are identity.
const RAD = Math.PI / 180;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const LID = new THREE.Color(0xf1ece4);

// Pitches are absolute angles in degrees, nose up positive; feet are positions on the ground.
const STAND = {
  hx: 0, hy: 0.205, hz: -0.115, hp: 0, sp: 0, cp: 0, np: 0, fp: 0, // hips, spine, chest, neck, face
  y0: 0, y1: 0, y2: 0, y3: 0, y4: 0, roll: 0, headRoll: 0, // yaw of the same five parts
  flx: 0.034, fly: 0.03, flz: 0.104, frx: 0.034, fry: 0.03, frz: 0.104, pawL: 0, pawR: 0,
  blx: 0.039, bly: 0.016, blz: -0.142, brx: 0.039, bry: 0.016, brz: -0.142, hock: 20, toe: 0,
  te0: -25, te1: 25, ta0: 0, ta1: 0, // tail elevation and azimuth from base to tip
  lid: 0, ear: 0, look: 1, tuck: 0,
};

const POSES = {
  stand: {},
  sit: {
    hy: 0.066, hz: -0.075, hp: 50, sp: 45, cp: 31, np: 26, fp: 3, flz: 0.112, frz: 0.112, flx: 0.022, frx: 0.022,
    blx: 0.05, brx: 0.05, bly: 0.0135, bry: 0.0135, blz: 0.01, brz: 0.01, hock: 86, te0: -8, te1: 0, ta0: 25, ta1: 165,
  },
  loaf: {
    hy: 0.082, hz: -0.1, hp: 2, sp: 4, cp: 6, np: 4, fp: 0, fly: 0.02, fry: 0.02, flz: 0.115, frz: 0.115, flx: 0.026, frx: 0.026, pawL: 170, pawR: 170,
    blx: 0.05, brx: 0.05, bly: 0.0135, bry: 0.0135, blz: -0.03, brz: -0.03, hock: 86, te0: -5, te1: 0, ta0: 25, ta1: 175, lid: 0.45, look: 0.7,
  },
  sleep: {
    hx: -0.055, hy: 0.06, hz: -0.06, hp: 0, sp: 0, cp: -4, np: -28, fp: -24, y0: -28, y1: 22, y2: 72, y3: 128, y4: 158, roll: -14, headRoll: 16,
    flx: 0.05, fly: 0.02, flz: 0.0, frx: -0.02, fry: 0.018, frz: 0.03, pawL: 0, pawR: 0,
    blx: 0.03, brx: -0.03, bly: 0.016, bry: 0.016, blz: -0.02, brz: -0.02, hock: 88, te0: 0, te1: 0, ta0: -45, ta1: -175, lid: 1, look: 0, tuck: 1,
  },
  eat: {
    hy: 0.165, hz: -0.115, hp: -8, sp: -15, cp: -24, np: -58, fp: -46, flz: 0.125, frz: 0.115, hock: 42, te0: -30, te1: 10, look: 0, lid: 0.3,
  },
  crouch: { hy: 0.125, hz: -0.1, hp: 0, sp: -4, cp: -6, np: -14, fp: 2, flz: 0.13, frz: 0.12, blz: -0.105, brz: -0.115, hock: 52, te0: -18, te1: 0, ear: 0.3 },
  wiggle: { hy: 0.14, hz: -0.1, hp: -6, sp: -12, cp: -10, np: -10, fp: 4, flz: 0.14, frz: 0.13, blz: -0.105, brz: -0.115, hock: 52, te0: -10, te1: 8, ear: 0.5 },
  pounce: {
    hy: 0.17, hz: -0.07, hp: 10, sp: 6, cp: 2, np: -30, fp: -20, flz: 0.235, frz: 0.225, fly: 0.05, fry: 0.03, blz: -0.15, brz: -0.15, hock: 24, te0: 10, te1: 30, ear: 0.4,
  },
  leap: {
    hy: 0.2, hp: 12, sp: 9, cp: 8, np: 0, fp: 0, flz: 0.23, frz: 0.215, fly: 0.13, fry: 0.12, pawL: -35, pawR: -35,
    blz: -0.255, brz: -0.245, bly: 0.05, bry: 0.055, hock: -30, toe: -60, te0: 0, te1: 25, look: 0.4,
  },
  stretch: {
    hy: 0.212, hz: -0.1, hp: -20, sp: -30, cp: -24, np: 14, fp: 22, flz: 0.225, frz: 0.21, fly: 0.024, fry: 0.024, blz: -0.15, brz: -0.15, hock: 14, te0: 45, te1: 70, lid: 0.8, look: 0,
  },
  knead: { hy: 0.18, hz: -0.115, hp: -4, sp: -6, cp: -8, np: -22, fp: -18, flz: 0.125, frz: 0.12, hock: 34, te0: -10, te1: 20, lid: 0.55, look: 0.3 },
  lick: {
    hy: 0.066, hz: -0.075, hp: 50, sp: 45, cp: 30, np: -12, fp: -34, flz: 0.112, flx: 0.018, frx: -0.004, fry: 0.187, frz: 0.196, pawR: 72,
    blx: 0.05, brx: 0.05, bly: 0.0135, bry: 0.0135, blz: 0.01, brz: 0.01, hock: 86, te0: -8, te1: 0, ta0: 25, ta1: 165, lid: 0.75, look: 0,
  },
  rub: { np: 12, fp: 6, te0: 62, te1: 95, lid: 0.7, look: 0, headRoll: 28, y3: 24, y4: 34 },
};

const KEYS = Object.keys(STAND);
const POSE = Object.fromEntries(Object.entries(POSES).map(([k, v]) => [k, { ...STAND, ...v }]));

const orient = (out, yaw, pitch, roll = 0) => {
  const q = new THREE.Quaternion();
  out.setFromAxisAngle(Y, yaw * RAD);
  out.multiply(q.setFromAxisAngle(X, -pitch * RAD));
  if (roll) out.multiply(q.setFromAxisAngle(Z, roll * RAD));
  return out;
};

const noise = (t, k) => Math.sin(t * 1.3 + k) * 0.5 + Math.sin(t * 2.17 + k * 2.3) * 0.3 + Math.sin(t * 0.61 + k * 5.1) * 0.2;

export class CatRig {
  constructor(gltf, { shells = 0, anisotropy = 4 } = {}) {
    this.root = new THREE.Group();
    this.root.name = 'cat';
    this.model = gltf.scene;
    this.root.add(this.model);
    this.bones = {};
    this.materials = [];
    this.model.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.rest = Object.fromEntries(Object.entries(this.bones).map(([n, b]) => [n, b.position.clone()]));
    this.world = Object.fromEntries(Object.keys(this.bones).map((n) => [n, { p: new THREE.Vector3(), q: new THREE.Quaternion() }]));
    this.now = { ...POSE.sit };
    this.time = 0;
    this.phase = 0;
    this.gaze = { yaw: 0, pitch: 0 };
    this.blink = 2;
    this.pupil = 0.3;
    this.moving = 0;
    this.earTwitch = [0, 0];
    this.dress(shells, anisotropy);
    this.buildShadow();
  }

  dress(shells, anisotropy) {
    const make = (color, roughness, extra = {}) => {
      const m = patchProbe(new THREE.MeshStandardMaterial({ color, roughness, ...extra }), 0);
      this.materials.push(m);
      return m;
    };
    const skin = make(0xf6f1ea, 0.85);
    const plain = skin.onBeforeCompile;
    skin.onBeforeCompile = (shader, renderer) => {
      plain(shader, renderer);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 uv1; varying float vPink;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPink = 1.0 - uv1.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vPink;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.42, 0.37), vPink);');
    };
    skin.customProgramCacheKey = () => 'skin';
    const looks = {
      nose: make(0xd98f88, 0.45), mouth: make(0x5b3b38, 0.8), rim: make(0x4a3834, 0.6), lash: make(0x4a3834, 0.8), lid: make(0xf1ece4, 0.85), whiskers: make(0xffffff, 0.5), eye: this.eyeMaterial(anisotropy),
    };
    this.rim = looks.rim;
    const skins = [];
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const key = Object.keys(looks).find((k) => o.name.startsWith(k));
      o.material = key ? looks[key] : skin;
      if (!key) skins.push(o);
    });
    this.fur = [];
    if (!shells) return;
    const data = new Uint8Array(256 * 256 * 4);
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 256 * 256; i++) data.set([rnd() * 255, rnd() * 255, 0, 255], i * 4);
    const strands = new THREE.DataTexture(data, 256, 256);
    strands.wrapS = strands.wrapT = THREE.RepeatWrapping;
    strands.magFilter = THREE.LinearFilter;
    strands.minFilter = THREE.LinearMipmapLinearFilter;
    strands.generateMipmaps = true;
    strands.anisotropy = anisotropy;
    strands.needsUpdate = true;
    for (const body of skins) {
      for (let k = 1; k <= shells; k++) {
        const h = k / shells;
        const m = patchProbe(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), 0);
        const base = m.onBeforeCompile;
        m.onBeforeCompile = (shader, renderer) => {
          base(shader, renderer);
          Object.assign(shader.uniforms, { uShell: { value: h }, uStrands: { value: strands } });
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 uv1; uniform float uShell; varying vec2 vFur; varying float vHair;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              float hair = uv1.x * 1.25;
              vFur = uv; vHair = hair;
              // Hair leans backwards and down towards its tip.
              transformed += (normal * uShell + vec3(0.0, -0.45, -0.55) * uShell * uShell) * 0.0085 * hair;`);
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uShell; uniform sampler2D uStrands; varying vec2 vFur; varying float vHair;')
            .replace('#include <color_fragment>', `#include <color_fragment>
              float strand = texture2D(uStrands, vFur * 0.42).r;
              float clump = texture2D(uStrands, vFur * 0.11).g;
              if (vHair < 0.12 || strand * 0.75 + clump * 0.35 < uShell * 0.92 + 0.1) discard;
              diffuseColor.a = 1.0;
              diffuseColor.rgb *= 0.8 + 0.2 * uShell;`);
        };
        m.customProgramCacheKey = () => 'fur';
        this.materials.push(m);
        const shell = new THREE.SkinnedMesh(body.geometry, m);
        shell.bind(body.skeleton, body.bindMatrix);
        shell.frustumCulled = false;
        body.parent.add(shell);
        this.fur.push(shell);
      }
    }
  }

  eyeMaterial(anisotropy) {
    this.eyeCanvas = document.createElement('canvas');
    this.eyeCanvas.width = this.eyeCanvas.height = 256;
    this.eyeMap = new THREE.CanvasTexture(this.eyeCanvas);
    this.eyeMap.colorSpace = THREE.SRGBColorSpace;
    this.eyeMap.flipY = false;
    this.eyeMap.anisotropy = anisotropy;
    this.drawEye(0.3);
    const m = patchProbe(new THREE.MeshStandardMaterial({ map: this.eyeMap, roughness: 0.04, envMapIntensity: 1.2, emissiveMap: this.eyeMap, emissive: 0x222222 }), 0);
    this.materials.push(m);
    return m;
  }

  // Vertical slit by day, round and wide in the dark.
  drawEye(open) {
    this.drawn = open;
    const g = this.eyeCanvas.getContext('2d');
    const c = 128;
    g.fillStyle = '#2a211c';
    g.fillRect(0, 0, 256, 256);
    const iris = g.createRadialGradient(c, c, 12, c, c, 108);
    iris.addColorStop(0, '#d9c65a');
    iris.addColorStop(0.45, '#a9b84e');
    iris.addColorStop(0.85, '#6f9150');
    iris.addColorStop(1, '#3a4a2c');
    g.fillStyle = iris;
    g.beginPath();
    g.arc(c, c, 108, 0, 7);
    g.fill();
    g.globalAlpha = 0.16;
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      g.strokeStyle = i % 2 ? '#f0e69a' : '#41562f';
      g.beginPath();
      g.moveTo(c + Math.cos(a) * 26, c + Math.sin(a) * 26);
      g.lineTo(c + Math.cos(a + 0.05) * 100, c + Math.sin(a + 0.05) * 100);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.fillStyle = '#060505';
    g.beginPath();
    g.ellipse(c, c, 9 + open * 58, 60 + open * 14, 0, 0, 7);
    g.fill();
    this.eyeMap.needsUpdate = true;
  }

  buildShadow() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d');
    const fade = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    fade.addColorStop(0, 'rgba(0,0,0,0.75)');
    fade.addColorStop(0.5, 'rgba(0,0,0,0.32)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(canvas);
    this.shadows = [0, 1].map(() => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.renderOrder = 1;
      this.root.add(m);
      return m;
    });
  }

  // state: x, y, z, heading, speed, turning, stride, pose, tailUp, air; gaze in world space or null.
  update(dt, state, { gaze = null, dark = 0, laser = null } = {}) {
    this.time += dt;
    const t = this.time;
    const target = POSE[state.pose] ?? POSE.stand;
    const quick = ['leap', 'pounce', 'crouch', 'wiggle'].includes(state.pose);
    const k = 1 - Math.exp(-dt * (quick ? 16 : state.pose === 'sleep' ? 2.2 : 5));
    for (const key of KEYS) this.now[key] += (target[key] - this.now[key]) * k;
    const p = { ...this.now };
    this.root.position.set(state.x, state.y, state.z);
    this.root.rotation.y = state.heading;

    this.gait(p, state, dt);
    this.habits(p, state, t);

    // Head follows whatever it is watching.
    let yaw = 0;
    let pitch = 0;
    const seen = laser ?? gaze;
    if (seen && p.look > 0.05) {
      const dx = seen.x - state.x;
      const dz = seen.z - state.z;
      const a = Math.atan2(dx, dz) - state.heading;
      yaw = Math.atan2(Math.sin(a), Math.cos(a)) / RAD;
      pitch = Math.atan2(seen.y - state.y - 0.26, Math.hypot(dx, dz)) / RAD;
      if (Math.abs(yaw) > 125) yaw = pitch = 0;
      yaw = THREE.MathUtils.clamp(yaw, -78, 78) * p.look;
      pitch = THREE.MathUtils.clamp(pitch, -45, 48) * p.look;
    } else if (state.pose !== 'sleep') yaw = noise(t * 0.35, 3) * 22 * p.look;
    const g = 1 - Math.exp(-dt * (laser ? 12 : 4.5));
    this.gaze.yaw += (yaw - this.gaze.yaw) * g;
    this.gaze.pitch += (pitch - this.gaze.pitch) * g;
    p.y3 += this.gaze.yaw * 0.45;
    p.y4 += this.gaze.yaw;
    p.np += this.gaze.pitch * 0.35;
    p.fp += this.gaze.pitch;

    this.solve(p);

    // Lids blink now and then; pupils widen in the dark or when hunting.
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 2 + Math.random() * 5;
    const shut = Math.max(p.lid, this.blink < 0 ? 1 - Math.abs(this.blink + 0.08) / 0.08 : 0);
    this.rim.visible = shut < 0.96;
    this.rim.color.set(0x4a3834).lerp(LID, THREE.MathUtils.smoothstep(shut, 0.6, 1));
    for (const s of ['L', 'R']) this.bones[`lid${s}`].quaternion.setFromAxisAngle(X, -(1 - shut) * 118 * RAD);
    for (let i = 0; i < 2; i++) {
      this.earTwitch[i] = Math.max(0, this.earTwitch[i] - dt * 4);
      if (Math.random() < dt * 0.12) this.earTwitch[i] = 1;
      const side = i ? -1 : 1;
      this.bones[i ? 'earR' : 'earL'].quaternion.setFromEuler(new THREE.Euler(-p.ear * 0.5, side * (p.ear * 0.4 + this.earTwitch[i] * 0.5), -side * p.ear * 0.35));
    }
    const wide = laser ? 0.95 : 0.12 + 0.75 * Math.min(1, dark);
    this.pupil += (wide - this.pupil) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.pupil - this.drawn) > 0.04) this.drawEye(this.pupil);

    const lift = Math.max(0, state.air ?? 0);
    [['hips', 0.27], ['chest', 0.25]].forEach(([bone, size], i) => {
      const b = this.world[bone].p;
      this.shadows[i].position.set(b.x, 0.004, b.z);
      this.shadows[i].scale.set(size * 0.85, 1, size * 1.1);
      this.shadows[i].material.opacity = 0.62 * (1 - lift) * THREE.MathUtils.clamp(1.25 - b.y * 2.2, 0.35, 1);
    });
  }

  gait(p, state, dt) {
    const still = Math.min(1, Math.abs(state.turning ?? 0) * 0.35);
    const speed = Math.max(state.speed, still * 0.25);
    this.moving += ((speed > 0.06 && !['leap', 'pounce'].includes(state.pose) ? 1 : 0) - this.moving) * (1 - Math.exp(-dt * 9));
    const m = this.moving;
    if (m < 0.01) return;
    const run = THREE.MathUtils.smoothstep(speed, 0.9, 1.7);
    const period = THREE.MathUtils.lerp(0.68 - 0.18 * Math.min(1, speed / 0.8), 0.34, run);
    this.phase = (this.phase + dt / period) % 1;
    const duty = THREE.MathUtils.lerp(0.62, 0.4, run);
    const reach = Math.min(0.095 + 0.03 * run, (speed * period * duty) / 2);
    const height = 0.028 + 0.035 * run;
    const walk = [['bl', 0], ['fl', 0.25], ['br', 0.5], ['fr', 0.75]];
    const bound = { bl: 0, br: 0.08, fl: 0.48, fr: 0.58 };
    for (const [leg, offset] of walk) {
      const f = (this.phase + THREE.MathUtils.lerp(offset, bound[leg], run)) % 1;
      let z;
      let y = 0;
      if (f < duty) z = reach - (2 * reach * f) / duty;
      else {
        const s = (f - duty) / (1 - duty);
        const e = s * s * (3 - 2 * s);
        z = -reach + 2 * reach * e;
        y = Math.sin(Math.PI * s) * height;
      }
      p[`${leg}z`] += z * m;
      p[`${leg}y`] += y * m;
      p[`${leg}x`] -= 0.009 * m;
      if (leg[0] === 'f') p[leg === 'fl' ? 'pawL' : 'pawR'] -= (y / height) * 55 * m;
    }
    const w = this.phase * Math.PI * 2;
    p.hy += (Math.sin(w * 2) * 0.0035 * (1 - run) + Math.sin(w + 1) * 0.016 * run - 0.012 * run) * m;
    p.hp += (Math.sin(w) * 9 * run) * m;
    p.sp += (Math.sin(w + 0.7) * 5 * run) * m;
    p.cp -= (Math.sin(w) * 8 * run) * m;
    p.y0 += Math.sin(w) * 5 * (1 - run) * m;
    p.y2 -= Math.sin(w) * 4 * (1 - run) * m;
    p.fp += Math.sin(w * 2) * 1.5 * m;
    p.np -= 6 * m;
    // Lean into turns.
    const bend = THREE.MathUtils.clamp((state.turning ?? 0) * 9, -28, 28);
    p.y1 += bend * 0.3 * m;
    p.y2 += bend * 0.5 * m;
    p.y3 += bend * 0.8 * m;
    p.y4 += bend * 1.1 * m;
    p.te0 += (8 + 12 * run) * m;
    if (state.tailUp) {
      p.te0 += 65 * m;
      p.te1 += 55 * m;
    }
  }

  habits(p, state, t) {
    const calm = 1 - this.moving;
    const breath = Math.sin(t * (state.pose === 'sleep' ? 1.7 : 2.6));
    this.bones.spine.scale.setScalar(1 + breath * (state.pose === 'sleep' ? 0.014 : 0.007));
    this.bones.chest.scale.setScalar(1 / this.bones.spine.scale.x);
    const swish = state.pose === 'sleep' ? 0.1 : 1;
    p.ta0 += noise(t * 0.7, 1) * 10 * swish;
    p.ta1 += noise(t * 1.1, 2) * (state.pose === 'sit' ? 12 : 34) * swish;
    if (state.pose === 'lick') {
      const s = Math.sin(t * 8.5);
      p.fp += s * 7;
      p.np += s * 3;
      p.fry += s * 0.004;
    } else if (state.pose === 'eat') {
      p.fp += Math.sin(t * 9) * 2.5;
      p.np += Math.sin(t * 1.1) * 3;
    } else if (state.pose === 'knead') {
      p.fly += Math.max(0, Math.sin(t * 5)) * 0.022;
      p.fry += Math.max(0, -Math.sin(t * 5)) * 0.022;
    } else if (state.pose === 'wiggle') {
      p.hx += Math.sin(t * 21) * 0.009;
      p.y0 += Math.sin(t * 21) * 6;
      p.ta1 += Math.sin(t * 9) * 30;
    } else if (state.pose === 'rub') {
      const s = Math.sin(t * 2.1);
      p.headRoll *= s;
      p.y2 += s * 10;
      p.y3 *= s;
      p.y4 *= s;
      p.hx -= s * 0.012;
      p.hz += Math.cos(t * 2.1) * 0.02;
      p.fp += 8 * Math.abs(s);
    } else if (state.pose === 'stretch') {
      p.hp += Math.sin(t * 1.5) * 2;
    } else if (state.pose === 'sit' || state.pose === 'stand') {
      p.hx += noise(t * 0.5, 4) * 0.002 * calm;
    }
    if (state.pose === 'leap' && state.climb !== undefined) {
      const a = THREE.MathUtils.clamp(state.climb * 11, -32, 38);
      p.hp += a;
      p.sp += a;
      p.cp += a * 0.9;
      p.np += a * 0.3;
      const y = Math.sin(a * RAD);
      p.hy -= y * 0.1;
      p.fly += y * 0.13;
      p.fry += y * 0.13;
      p.bly = Math.max(0.01, p.bly - y * 0.09);
      p.bry = Math.max(0.01, p.bry - y * 0.09);
    }
  }

  place(name, parent, q) {
    const w = this.world[name];
    const up = this.world[parent];
    w.p.copy(this.rest[name]).applyQuaternion(up.q).add(up.p);
    w.q.copy(q);
    return w;
  }

  solve(p) {
    const q = new THREE.Quaternion();
    const W = this.world;
    W.hips.p.set(p.hx, p.hy, p.hz);
    orient(W.hips.q, p.y0, p.hp, p.roll);
    this.place('spine', 'hips', orient(q, p.y1, p.sp, p.roll));
    this.place('chest', 'spine', orient(q, p.y2, p.cp, p.roll * 0.8));
    this.place('neck', 'chest', orient(q, p.y3, p.np, p.headRoll * 0.4));
    this.place('head', 'neck', orient(q, p.y4, p.fp, p.headRoll));

    for (const [s, side, f, b, paw] of [['L', 1, 'fl', 'bl', 'pawL'], ['R', -1, 'fr', 'br', 'pawR']]) {
      const wrist = new THREE.Vector3(side * p[`${f}x`], p[`${f}y`], p[`${f}z`]);
      this.limb(`arm${s}`, `fore${s}`, `paw${s}`, 'chest', wrist, new THREE.Vector3(side * 0.12, -0.25, -1));
      this.place(`paw${s}`, `fore${s}`, orient(q, p.tuck ? p.y2 : 0, p[paw]));

      const ankle = new THREE.Vector3(side * p[`${b}x`], p[`${b}y`], p[`${b}z`]);
      const lift = Math.max(0, p[`${b}y`] - 0.02) * 420;
      const down = (p.hock - lift) * RAD;
      const heading = p.tuck ? p.y0 * RAD : 0;
      const length = this.rest[`foot${s}`].length();
      const shank = new THREE.Vector3(Math.sin(heading) * Math.sin(down), -Math.cos(down), Math.cos(heading) * Math.sin(down));
      const heel = ankle.clone().addScaledVector(shank, -length);
      this.limb(`thigh${s}`, `shin${s}`, `hock${s}`, 'hips', heel, new THREE.Vector3(side * 0.22, 0.2, 1));
      this.place(`hock${s}`, `shin${s}`, this.aim(q, this.rest[`foot${s}`], ankle.clone().sub(W[`hock${s}`].p)));
      this.place(`foot${s}`, `hock${s}`, orient(q, p.tuck ? p.y0 : 0, p.toe - lift * 0.6));
    }

    // Tail: every segment has its own direction and never sinks into the ground.
    let parent = 'hips';
    const dir = new THREE.Vector3();
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const e = (p.te0 + (p.te1 - p.te0) * t) * RAD;
      const a = (180 + p.y0 + p.ta0 + (p.ta1 - p.ta0) * t) * RAD;
      const next = this.rest[`tail${Math.min(6, i + 1)}`];
      const w = W[`tail${i}`];
      w.p.copy(this.rest[`tail${i}`]).applyQuaternion(W[parent].q).add(W[parent].p);
      dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      const low = (0.019 - w.p.y) / 0.036;
      if (dir.y < low) {
        dir.y = Math.min(0.95, low);
        const flat = Math.hypot(dir.x, dir.z) || 1;
        const scale = Math.sqrt(1 - dir.y * dir.y) / flat;
        dir.x *= scale;
        dir.z *= scale;
      }
      this.aim(w.q, next, dir);
      parent = `tail${i}`;
    }

    // Convert to local bone transforms.
    this.bones.hips.position.copy(W.hips.p);
    for (const [name, bone] of Object.entries(this.bones)) {
      if (name.startsWith('ear') || name.startsWith('lid')) continue;
      const up = bone.parent.isBone ? W[bone.parent.name].q : null;
      bone.quaternion.copy(W[name].q);
      if (up) bone.quaternion.premultiply(q.copy(up).invert());
    }
  }

  aim(out, rest, direction) {
    return out.setFromUnitVectors(rest.clone().normalize(), direction.clone().normalize());
  }

  // Two-bone reach towards a target, bending in the pole direction.
  limb(upper, lower, end, parent, target, pole) {
    const W = this.world;
    const q = new THREE.Quaternion();
    const a = this.rest[lower].length();
    const b = this.rest[end].length();
    const w = W[upper];
    w.p.copy(this.rest[upper]).applyQuaternion(W[parent].q).add(W[parent].p);
    const line = target.clone().sub(w.p);
    const d = THREE.MathUtils.clamp(line.length(), Math.abs(a - b) + 0.002, (a + b) * 0.998);
    line.normalize();
    // The pole turns with the body, but only around the vertical axis.
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(W[parent].q);
    const side = pole.clone().applyAxisAngle(Y, Math.atan2(f.x, f.z));
    side.addScaledVector(line, -side.dot(line)).normalize();
    const c = (a * a + d * d - b * b) / (2 * a * d);
    const knee = line.clone().multiplyScalar(c * a).addScaledVector(side, Math.sqrt(Math.max(0, 1 - c * c)) * a);
    this.aim(w.q, this.rest[lower], knee);
    const reach = line.multiplyScalar(d).sub(knee);
    this.place(lower, upper, this.aim(q, this.rest[end], reach));
    W[end].p.copy(this.rest[end]).applyQuaternion(W[lower].q).add(W[lower].p);
  }
}

export async function loadCat(base) {
  const draco = new DRACOLoader();
  const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(`${base}cat.glb`);
  draco.dispose();
  return gltf;
}

export const POSE_NAMES = Object.keys(POSES);
