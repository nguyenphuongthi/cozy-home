import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { ROOMS } from './layout.js';
import { patchBaked, patchProbe } from './lighting.js';
import SPEC from './materials.json';

const BASE = import.meta.env.BASE_URL;
const PROBE_HEIGHT = 1.35;
const NORMALS = { linen_gray: 'rough_linen', laminate_floor_02: 'laminate_floor_02', wall_tile: 'wall_tile' };

const loadTexture = (url, setup) => new Promise((resolve, reject) => {
  new THREE.TextureLoader().load(BASE + url, (t) => { setup?.(t); resolve(t); }, undefined, () => reject(new Error(`Cannot load ${url}`)));
});

// Light maps arrive as tall images (see tools/pack_assets.py); this turns the tiles into channels.
function unstack(renderer, source, tiles) {
  const { width } = source.image;
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { uMap: { value: source }, uTile: { value: 0 }, uGray: { value: tiles === 1 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform int uTile; uniform bool uGray; out vec4 color;
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy);
        int n = textureSize(uMap, 0).x;
        color = uGray
          ? vec4(texelFetch(uMap, p, 0).g, texelFetch(uMap, p + ivec2(0, n), 0).g, texelFetch(uMap, p + ivec2(0, 2 * n), 0).g, 1.0)
          : texelFetch(uMap, p + ivec2(0, uTile * n), 0);
      }`,
  }));
  const out = [];
  for (let i = 0; i < tiles; i++) {
    const target = new THREE.WebGLRenderTarget(width, width, { depthBuffer: false });
    target.texture.channel = 1;
    quad.material.uniforms.uTile.value = i;
    renderer.setRenderTarget(target);
    quad.render(renderer);
    out.push(target.texture);
  }
  renderer.setRenderTarget(null);
  quad.material.dispose();
  quad.dispose();
  source.dispose();
  return out;
}

export async function loadAssets(renderer, quality, onProgress) {
  const names = new Set();
  for (const s of Object.values(SPEC)) {
    if (s.map) names.add(s.map);
    const nor = s.nor ?? NORMALS[s.map];
    if (s.bump && nor && quality === 'high') names.add(`${nor}_nor`);
  }
  let done = 0;
  const jobs = [];
  const track = (promise) => {
    jobs.push(promise);
    return promise.then((v) => { onProgress(++done / jobs.length); return v; });
  };
  const level = quality === 'high' ? 'high' : 'low';
  const maps = Object.fromEntries([...names].map((n) => [n, track(loadTexture(`textures/${n}.webp`, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = quality === 'high' ? 8 : 4;
    if (!n.endsWith('_nor')) t.colorSpace = THREE.SRGBColorSpace;
  }))]));
  const raw = (name) => track(loadTexture(`light/${name}.webp`, (t) => {
    t.flipY = false;
    t.generateMipmaps = false;
    t.minFilter = t.magFilter = THREE.NearestFilter;
  }));
  const lights = Object.fromEntries(['arch', 'props'].map((a) => [a, Promise.all([
    ...['sky', 'lampsA', 'lampsB'].map((n) => raw(`${n}_${a}_${level}`)), raw(`hue_${a}`),
  ])]));
  const skies = Object.fromEntries(['day', 'sunset', 'night', 'rain'].map((n) => [n, track(loadTexture(`sky/${n}.webp`, (t) => {
    t.wrapS = THREE.RepeatWrapping;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
  }))]));
  const draco = new DRACOLoader();
  const model = track(new GLTFLoader().setDRACOLoader(draco).loadAsync(`${BASE}apartment.glb`));

  const settle = async (o) => Object.fromEntries(await Promise.all(Object.entries(o).map(async ([k, v]) => [k, await v])));
  const channels = async ([sky, lampsA, lampsB, hue]) => {
    const [hueA, hueB] = unstack(renderer, hue, 2);
    const one = (t) => unstack(renderer, t, 1)[0];
    return { sky: one(sky), lampsA: one(lampsA), lampsB: one(lampsB), hueA, hueB };
  };
  const result = {
    maps: await settle(maps),
    lights: { arch: await channels(await lights.arch), props: await channels(await lights.props) },
    skies: await settle(skies),
    gltf: await model,
  };
  draco.dispose();
  return result;
}

const GLOWS = { lampShade: 1, fridgeLight: 1, pcGlow: 1 };

export class Apartment {
  constructor(assets, quality) {
    this.assets = assets;
    this.quality = quality;
    this.root = assets.gltf.scene;
    this.materials = new Map();
    this.parts = new Map();
    this.glow = [];
    this.probes = {};
    this.probed = [];
    this.byRoom = Object.fromEntries([...ROOMS.map((r) => r.id), 'shell'].map((id) => [id, []]));
    this.hiddenFromAbove = [];

    this.root.traverse((o) => {
      if (o.userData.kind) this.parts.set(o.name, o);
      if (!o.isMesh) return;
      const { mat, room, atlas } = o.userData;
      const part = o.parent?.userData.kind ? o.parent : null;
      o.material = this.material(mat, room, atlas, part);
      o.renderOrder = o.material.transparent ? 2 : 0;
      this.byRoom[room]?.push(o);
      if (mat === 'ceiling' || (part && (part.name.startsWith('lamp_') || part.name === 'ceiling_fan') && part.position.y > 2.4)) this.hiddenFromAbove.push(o);
    });
  }

  texture(name, scale) {
    const t = this.assets.maps[name].clone();
    t.repeat.set(1 / scale, 1 / scale);
    return t;
  }

  material(mat, room, atlas, part) {
    const glows = mat in GLOWS;
    const own = glows || ['screen', 'monitor', 'mirror'].includes(mat);
    const moves = ['hinge', 'slide'].includes(part?.userData.kind);
    const key = `${mat}|${room}|${atlas}|${own ? part?.name : ''}|${moves}`;
    if (this.materials.has(key)) return this.materials.get(key);
    const s = SPEC[mat] ?? { color: '#cccccc' };
    const m = new THREE.MeshStandardMaterial({ color: s.color, roughness: s.rough ?? 0.8, metalness: s.metal ?? 0 });
    const scale = s.scale ?? 1;
    if (s.map) {
      m.map = s.uv === 'own' ? this.assets.maps[s.map].clone() : this.texture(s.map, scale);
      if (s.uv === 'own') m.map.flipY = false;
    }
    const normal = s.bump && this.quality === 'high' ? s.nor ?? NORMALS[s.map] : null;
    if (normal) {
      m.normalMap = this.texture(`${normal}_nor`, scale);
      m.normalScale.setScalar(s.bump);
    }
    if (mat === 'leaves') m.side = THREE.DoubleSide;
    if (s.opacity) {
      m.transparent = true;
      m.opacity = s.opacity;
      m.depthWrite = false;
      m.envMapIntensity = 1.4;
    }
    if (atlas === 'none') {
      patchProbe(m, mat === 'exterior' ? 1 : 0);
      if (mat.startsWith('fridge')) m.emissive.set(s.color).multiplyScalar(mat === 'fridgeInside' ? 0.12 : 1);
    } else patchBaked(m, this.assets.lights[atlas], moves);
    if (glows) {
      m.emissive.set('#ffd9a8');
      m.emissiveIntensity = 0;
      const group = part?.userData.group;
      if (group) this.glow.push({ material: m, group });
    }
    const probeRoom = room === 'shell' ? 'living' : room;
    if (mat !== 'wall' && mat !== 'ceiling') this.probed.push({ material: m, room: probeRoom });
    this.materials.set(key, m);
    return m;
  }

  // Registers generated objects so they receive the room probe too.
  adopt(object, room, sun = 0, cloth = false) {
    object.traverse((o) => {
      if (!o.isMesh) return;
      patchProbe(o.material, o.userData.sheer ? sun * 2.5 : sun, cloth);
      this.probed.push({ material: o.material, room });
    });
  }

  updateGlow(lighting) {
    const night = 0.35 + 0.65 * Math.min(1, lighting.state.dark);
    for (const g of this.glow) g.material.emissiveIntensity = lighting.lamps[g.group].level * (1.1 + 1.6 * night);
  }
}

// Captures one small reflection cube per room and refreshes them a few at a time.
export class Probes {
  constructor(renderer, scene, apartment, size) {
    this.renderer = renderer;
    this.scene = scene;
    this.apartment = apartment;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.queue = [];
    this.face = 0;
    this.current = {};
    this.target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.camera = new THREE.CubeCamera(0.05, 900, this.target);
    this.hidden = [];
    this.size = size;
    this.brightness = {}; // log-average luminance per room
  }

  refresh(first, all = true) {
    const ids = all ? ROOMS.map((r) => r.id) : [first];
    ids.sort((a, b) => (b === first) - (a === first));
    // A room that is half captured stays in front.
    const started = this.face ? [this.queue[0]] : [];
    this.queue = [...new Set([...started, ...ids, ...this.queue])];
  }

  // Reads a grid of samples from every face without stalling the frame.
  async measure(id) {
    const n = this.size;
    const faces = await Promise.all([0, 1, 2, 3, 4, 5].map((face) => this.renderer
      .readRenderTargetPixelsAsync(this.target, 0, 0, n, n, new Uint16Array(n * n * 4), face)));
    let sum = 0;
    let count = 0;
    for (const px of faces) for (let i = 0; i < px.length; i += 4 * 37) {
      const f = (k) => THREE.DataUtils.fromHalfFloat(px[i + k]);
      sum += Math.log(0.002 + Math.min(4, f(0) * 0.2126 + f(1) * 0.7152 + f(2) * 0.0722));
      count++;
    }
    this.brightness[id] = Math.exp(sum / count);
  }

  get busy() {
    return this.queue.length > 0;
  }

  // Renders one cube face per call, so refreshing never costs a whole frame.
  step() {
    const id = this.queue[0];
    if (!id) return false;
    const r = ROOMS.find((room) => room.id === id);
    if (!this.face) {
      this.face = 0;
      this.camera.position.set((r.x[0] + r.x[1]) / 2, PROBE_HEIGHT, (r.z[0] + r.z[1]) / 2);
      if (id === 'storage') this.camera.position.set(8.4, PROBE_HEIGHT, 2.4);
      this.camera.updateMatrixWorld(true);
      if (this.camera.coordinateSystem !== this.renderer.coordinateSystem) {
        this.camera.coordinateSystem = this.renderer.coordinateSystem;
        this.camera.updateCoordinateSystem();
      }
    }
    const tone = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    const visible = this.hidden.map((o) => [o, o.visible]);
    for (const [o] of visible) o.visible = false;
    this.target.texture.generateMipmaps = this.face === 5;
    this.renderer.setRenderTarget(this.target, this.face);
    this.renderer.render(this.scene, this.camera.children[this.face]);
    this.renderer.setRenderTarget(null);
    for (const [o, v] of visible) o.visible = v;
    this.renderer.toneMapping = tone;
    if (++this.face < 6) return true;

    this.face = 0;
    this.queue.shift();
    this.measure(id);
    const next = this.pmrem.fromCubemap(this.target.texture);
    for (const p of this.apartment.probed) if (p.room === id) p.material.envMap = next.texture;
    this.current[id]?.dispose();
    this.current[id] = next;
    return true;
  }
}
