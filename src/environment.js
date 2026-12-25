import * as THREE from 'three';

const SKY_SUN_U = { day: 0.6001, sunset: 0.5999, night: 0.5579, rain: 0.5815 };

const noise = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`;

// Sky dome mixing four photographed skies; the lower half fades to haze.
function buildSky(textures) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uDay: { value: textures.day }, uSunset: { value: textures.sunset }, uNight: { value: textures.night }, uRain: { value: textures.rain },
      uMix: { value: new THREE.Vector4(1, 0, 0, 0) },
      uShift: { value: new THREE.Vector4() },
      uFlash: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDay, uSunset, uNight, uRain;
      uniform vec4 uMix, uShift;
      uniform float uFlash;
      varying vec3 vDir;
      ${noise}
      vec3 look(sampler2D map, float u, float v, float shift) {
        vec2 uv = vec2(fract(u + shift), v);
        vec3 c = textureLod(map, uv, 0.0).rgb;
        return pow(c, vec3(2.2));
      }
      void main() {
        vec3 d = normalize(vDir);
        float u = atan(d.z, d.x) / 6.2831853;
        float v = clamp(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963, 0.004, 0.996);
        vec3 c = look(uDay, u, v, uShift.x) * uMix.x + look(uSunset, u, v, uShift.y) * uMix.y
          + look(uNight, u, v, uShift.z) * 0.13 * uMix.z;
        c = mix(c, look(uRain, u, v, uShift.w) * (uMix.x * 0.8 + uMix.y * 0.45 + uMix.z * 0.05), uMix.w);
        c += uFlash * vec3(0.6, 0.65, 0.8);
        c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

const CITY_LIGHT = /* glsl */ `
uniform vec4 uMix;
uniform vec3 uHaze, uSunDirCity;
uniform float uTime;
`;

function buildCity(shared) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = 420;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  geometry.translate(0, 0.5, 0);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count * 3);
  const material = new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute float aSeed; attribute vec3 aSize;
      varying vec3 vLocal, vNormalW, vSize; varying float vSeed, vDist;
      void main() {
        vLocal = position * aSize; vSize = aSize; vSeed = aSeed;
        vNormalW = normalize(mat3(instanceMatrix) * normal / vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]), dot(instanceMatrix[2], instanceMatrix[2])));
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vDist = distance(world.xyz, cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${CITY_LIGHT}
      varying vec3 vLocal, vNormalW, vSize; varying float vSeed, vDist;
      ${noise}
      void main() {
        float side = step(0.5, abs(vNormalW.y));
        float along = abs(vNormalW.x) > 0.5 ? vLocal.z : vLocal.x;
        vec2 cell = vec2(along / (2.6 + fract(vSeed * 7.0) * 1.8), vLocal.y / 3.2);
        vec2 id = floor(cell), f = fract(cell);
        float detail = 1.0 - smoothstep(120.0, 420.0, vDist);
        float window = step(0.16, f.x) * step(f.x, 0.84) * step(0.26, f.y) * step(f.y, 0.82) * (1.0 - side);
        vec3 wall = mix(vec3(0.62, 0.58, 0.53), vec3(0.42, 0.46, 0.5), fract(vSeed * 13.0));
        wall = mix(wall, vec3(0.68, 0.5, 0.4), step(0.8, fract(vSeed * 29.0)) * 0.7);
        vec3 glass = mix(vec3(0.2, 0.26, 0.32), uHaze, 0.45);
        float soft = mix(0.45, window, detail) * (1.0 - side);
        vec3 base = mix(wall, glass, soft);
        float sun = max(0.0, dot(vNormalW, uSunDirCity));
        vec3 lit = base * (0.42 + sun * 0.75) * uMix.x + base * (vec3(0.22, 0.2, 0.26) + sun * vec3(1.0, 0.5, 0.25)) * uMix.y + base * vec3(0.012, 0.016, 0.03) * uMix.z;
        lit = mix(lit, base * (0.3 * uMix.x + 0.14 * uMix.y + 0.01 * uMix.z), uMix.w);
        // Lit windows after dark, each switching on at its own time.
        float r = hash(id + vSeed * 91.0);
        float evening = clamp(uMix.z * 1.1 + uMix.y * 0.45 + uMix.w * uMix.x * 0.15, 0.0, 1.0);
        float on = step(1.0 - 0.42 * evening, r);
        vec3 lampColor = mix(vec3(1.0, 0.72, 0.38), vec3(0.85, 0.92, 1.0), step(0.75, hash(id.yx + vSeed)));
        lit += lampColor * on * mix(0.35, window, detail) * (0.35 + 0.65 * hash(id * 1.7 + vSeed)) * 0.75 * (1.0 - side);
        float haze = 1.0 - exp(-vDist * (0.0016 + uMix.w * 0.004));
        gl_FragColor = vec4(pow(mix(lit, uHaze, haze), vec3(1.0 / 2.2)), 1.0);
      }`,
  });
  const city = new THREE.InstancedMesh(geometry, material, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const near = i < 60;
    const angle = -Math.PI * 1.02 + rnd() * Math.PI * 1.3;
    const distance = near ? 60 + rnd() * 90 : 130 + rnd() ** 0.8 * 520;
    const tower = rnd() < 0.16;
    const height = near ? 14 + rnd() * 26 : 18 + rnd() * 34 + (tower ? 30 + rnd() * 55 : 0);
    const w = tower ? 14 + rnd() * 10 : 12 + rnd() * 22;
    const d = tower ? 14 + rnd() * 10 : 12 + rnd() * 22;
    m.makeScale(w, height, d);
    m.setPosition(5 + Math.cos(angle) * distance, -62, 3 + Math.sin(angle) * distance);
    city.setMatrixAt(i, m);
    seeds[i] = rnd();
    sizes.set([w, height, d], i * 3);
  }
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizes, 3));
  city.frustumCulled = false;

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(900, 64),
    new THREE.ShaderMaterial({
      uniforms: shared,
      vertexShader: 'varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }',
      fragmentShader: /* glsl */ `
        ${CITY_LIGHT}
        varying vec3 vWorld;
        ${noise}
        void main() {
          vec2 g = abs(fract(vWorld.xz / 64.0) - 0.5) * 64.0;
          float road = 1.0 - smoothstep(4.5, 5.5, min(g.x, g.y));
          vec2 block = floor(vWorld.xz / 64.0);
          vec3 land = mix(vec3(0.3, 0.38, 0.24), vec3(0.45, 0.43, 0.4), step(0.35, hash(block)));
          vec3 c = mix(land, vec3(0.24), road);
          vec3 lit = c * (uMix.x * 0.8 + uMix.y * vec3(0.5, 0.34, 0.3) + uMix.z * 0.015);
          // Traffic drifting along the roads at night.
          float lane = min(g.x, g.y) < 2.6 ? 1.0 : 0.0;
          float along = g.x < g.y ? vWorld.z : vWorld.x;
          float dir = (g.x < g.y ? fract(vWorld.x / 64.0) : fract(vWorld.z / 64.0)) > 0.5 ? 1.0 : -1.0;
          float car = step(0.93, hash(vec2(floor(along / 5.0 + dir * uTime * 1.4), dir)));
          lit += lane * car * (dir > 0.0 ? vec3(1.0, 0.85, 0.6) : vec3(0.9, 0.12, 0.05)) * (uMix.z + uMix.y * 0.4) * 0.8;
          lit += road * vec3(1.0, 0.6, 0.25) * 0.1 * uMix.z;
          float dist = distance(vWorld, cameraPosition);
          float haze = 1.0 - exp(-dist * (0.0016 + uMix.w * 0.004));
          gl_FragColor = vec4(pow(mix(lit, uHaze, haze), vec3(1.0 / 2.2)), 1.0);
        }`,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -62;
  const group = new THREE.Group();
  group.add(ground, city);
  return group;
}

// Rain streaks outside the windows only.
function buildRain() {
  const count = 1600;
  const base = new THREE.PlaneGeometry(0.006, 0.5);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.setAttribute('position', base.attributes.position);
  const offsets = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const side = Math.random() < 0.72;
    offsets[i * 4] = side ? -4 + Math.random() * 20 : 10.8 + Math.random() * 6;
    offsets[i * 4 + 1] = Math.random();
    offsets[i * 4 + 2] = side ? -0.8 - Math.random() * 9 : -6 + Math.random() * 14;
    offsets[i * 4 + 3] = 0.8 + Math.random() * 0.4;
  }
  geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 4));
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uLight: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aOffset; uniform float uTime; varying float vFade;
      void main() {
        vec3 p = vec3(aOffset.x, 7.0 - fract(aOffset.y + uTime * aOffset.w * 0.9) * 14.0, aOffset.z);
        vec3 toCam = normalize(vec3(cameraPosition.x - p.x, 0.0, cameraPosition.z - p.z));
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
        p += side * position.x + vec3(0.02, 1.0, 0.0) * position.y;
        vFade = position.y + 0.5;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float uAmount, uLight; varying float vFade;
      void main() { gl_FragColor = vec4(vec3(0.75, 0.82, 0.9) * uLight, 0.34 * uAmount * vFade); }`,
  });
  const rain = new THREE.Mesh(geometry, material);
  rain.frustumCulled = false;
  rain.visible = false;
  return rain;
}

const HAZE = {
  day: new THREE.Color(0.6, 0.72, 0.84), sunset: new THREE.Color(0.85, 0.5, 0.34), night: new THREE.Color(0.02, 0.027, 0.05), rain: new THREE.Color(0.4, 0.44, 0.48),
};

export class Environment {
  constructor(textures) {
    this.sky = buildSky(textures);
    this.shared = {
      uMix: { value: new THREE.Vector4(1, 0, 0, 0) }, uHaze: { value: new THREE.Color() },
      uSunDirCity: { value: new THREE.Vector3(0.35, 0.55, -0.8).normalize() }, uTime: { value: 0 },
    };
    this.city = buildCity(this.shared);
    this.rain = buildRain();
    this.group = new THREE.Group();
    this.group.add(this.sky, this.city, this.rain);
    // Turn each photo so its sun sits where the baked sun is.
    const at = (x, z) => Math.atan2(z, x) / (Math.PI * 2);
    const s = this.sky.material.uniforms.uShift.value;
    s.set(SKY_SUN_U.day - at(0.35, -0.8), SKY_SUN_U.sunset - at(0.42, -0.86), SKY_SUN_U.night - at(0.1, -1), 0);
  }

  update(state, time) {
    const mix = this.shared.uMix.value.set(state.day, state.sunset, state.night, state.rain);
    this.sky.material.uniforms.uMix.value.copy(mix);
    const haze = this.shared.uHaze.value.setRGB(0, 0, 0);
    for (const k of ['day', 'sunset', 'night']) haze.add(HAZE[k].clone().multiplyScalar(state[k]));
    haze.lerp(HAZE.rain.clone().multiplyScalar(state.day + state.sunset * 0.5 + state.night * 0.06), state.rain);
    this.shared.uTime.value = time;
    this.rain.visible = state.rain > 0.02;
    const r = this.rain.material.uniforms;
    r.uTime.value = time;
    r.uAmount.value = state.rain;
    r.uLight.value = 0.25 + 0.75 * (state.day + state.sunset * 0.6);
  }
}
