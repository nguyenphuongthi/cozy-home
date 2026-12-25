import * as THREE from 'three';
import { ROOMS } from './layout.js';

// Baked light is stored as cbrt(value / LIGHT_RANGE); keep in sync with tools/pack_assets.py.
const LIGHT_RANGE = 8;

export const LAMP_GROUPS = ['master', 'living', 'kitchen', 'storage', 'bath', 'desk'];

const LAMP_COLOR = new THREE.Color(1, 0.85, 0.68);
const DESK_COLOR = new THREE.Color(0.95, 0.92, 0.88);

// Shared by every material, so changing the light never recompiles shaders.
export const uniforms = {
  uSky: { value: new THREE.Vector3(1, 0, 0) },
  uSkyTint: { value: new THREE.Color(1, 1, 1) },
  uFill: { value: 0 }, // least light on any surface, for the view from above
  uAmbientTint: { value: new THREE.Color(0.2, 0.25, 0.4) },
  uLampA: { value: new THREE.Vector3() },
  uLampB: { value: new THREE.Vector3() },
  uLampColor: { value: LAMP_COLOR },
  uDeskColor: { value: DESK_COLOR },
  uRoomBox: { value: ROOMS.map((r) => new THREE.Vector4(r.x[0], r.x[1], r.z[0], r.z[1])) },
  uRoomSky: { value: ROOMS.map(() => 1) },
  uSunDir: { value: new THREE.Vector3(0.35, 0.55, -0.8).normalize() },
  uSunColor: { value: new THREE.Color(1, 0.93, 0.82) },
};

const HEAD = /* glsl */ `
uniform vec3 uSky, uSkyTint, uAmbientTint, uLampA, uLampB, uLampColor, uDeskColor, uSunDir, uSunColor;
uniform float uFill;
uniform vec4 uRoomBox[${ROOMS.length}];
uniform float uRoomSky[${ROOMS.length}];
varying vec3 vRoomPos;
float roomSky(vec3 p) {
  for (int i = 0; i < ${ROOMS.length}; i++) {
    vec4 b = uRoomBox[i];
    if (p.x >= b.x && p.x < b.y && p.z >= b.z && p.z < b.w) return uRoomSky[i];
  }
  return 1.0;
}
`;

const BAKED = /* glsl */ `
uniform sampler2D uHueA, uHueB, uLampMapA, uLampMapB;
vec3 expand(sampler2D map, vec2 uv) {
  vec3 v = texture2D(map, uv).rgb;
  return v * v * v * ${LIGHT_RANGE.toFixed(1)};
}
vec3 tinted(float level, float red, float blue) {
  return level * 3.0 * vec3(red, 1.0 - red - blue, blue);
}
vec3 bakedLight(vec2 uv, vec3 normal) {
  vec3 level = expand(lightMap, uv) * uSky;
  vec3 ha = texture2D(uHueA, uv).rgb;
  vec3 hb = texture2D(uHueB, uv).rgb;
  vec3 sky = (tinted(level.x, ha.r, ha.g) + tinted(level.y, ha.b, hb.r)) * uSkyTint + tinted(level.z, hb.g, hb.b) * uAmbientTint;
  sky *= roomSky(vRoomPos + normal * 0.06);
  // Lift the deep shadows a little, the way eyes do.
  sky *= 1.0 / sqrt(sqrt(max(dot(sky, vec3(0.33)), 0.004) * 1.4 + 0.02));
  vec3 a = expand(uLampMapA, uv) * uLampA;
  vec3 b = expand(uLampMapB, uv) * uLampB;
  return max(sky + (a.r + a.g + a.b + b.r) * uLampColor + b.g * vec3(1.02, 0.95, 0.87) + b.b * uDeskColor, vec3(uFill));
}
`;

const ROOM_POS = `#include <worldpos_vertex>
vRoomPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`;

// Baked materials: diffuse light from the light maps, reflections from the room probe.
// 'moves' marks doors and drawers: their hidden sides were baked in the dark.
export function patchBaked(material, maps, moves = false) {
  material.lightMap = maps.sky;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uHueA: { value: maps.hueA }, uHueB: { value: maps.hueB },
      uLampMapA: { value: maps.lampsA }, uLampMapB: { value: maps.lampsB },
    });
    shader.vertexShader = `varying vec3 vRoomPos;\n${shader.vertexShader}`.replace('#include <worldpos_vertex>', ROOM_POS);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lightmap_pars_fragment>', `#include <lightmap_pars_fragment>\n${HEAD}${BAKED}`)
      .replace('#include <lights_fragment_maps>', /* glsl */ `
        vec3 roomNormal = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
        vec3 baked = bakedLight(vLightMapUv, roomNormal);
        #ifdef USE_ENVMAP
          ${moves ? 'baked = max(baked, getIBLIrradiance(geometryNormal) * 0.62 / PI);' : ''}
          // Dim reflections where little light arrives.
          float seen = dot(baked, vec3(0.33));
          radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * clamp(0.25 + seen * 4.0, 0.0, 1.0);
        #endif
        irradiance += baked * PI;
      `);
  };
  material.customProgramCacheKey = () => (moves ? 'baked-moves' : 'baked');
  return material;
}

// Moving or generated objects: light from the room probe plus an optional sun term.
export function patchProbe(material, sun = 0, cloth = false) {
  const amount = (material.userData.sun = { value: sun });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uSunAmount: amount });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lightmap_pars_fragment>', `#include <lightmap_pars_fragment>
        uniform float uSunAmount; uniform vec3 uSunDir, uSunColor;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        vec3 worldNormal = inverseTransformDirection(geometryNormal, viewMatrix);
        irradiance += uSunColor * uSunAmount * ${cloth ? 'abs' : 'max'}(${cloth ? '' : '0.0, '}dot(worldNormal, uSunDir)) * PI;`);
  };
  material.customProgramCacheKey = () => (cloth ? 'cloth' : 'probe');
  return material;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Everything that depends on the clock, derived from one number of hours.
export function skyState(hour, rain) {
  const h = ((hour % 24) + 24) % 24;
  const sunset = smooth(15.6, 17.4, h) * (1 - smooth(18.2, 19.2, h)) + smooth(5.2, 6, h) * (1 - smooth(6.4, 7.6, h));
  const night = Math.max(smooth(18.2, 19.4, h), 1 - smooth(4.8, 6, h));
  const day = Math.max(0, 1 - sunset - night);
  const clear = 1 - rain;
  return {
    day, sunset, night, rain,
    dayLight: day * (0.12 + 0.88 * clear),
    sunsetLight: sunset * (0.15 + 0.85 * clear),
    ambientLight: night * 0.05 + rain * (day * 0.75 + sunset * 0.35),
    dark: night + rain * 0.35 * (day + sunset),
  };
}

export class Lighting {
  constructor() {
    this.hour = 15;
    this.rain = 0;
    this.rainTarget = 0;
    this.lamps = Object.fromEntries(LAMP_GROUPS.map((g) => [g, { on: false, level: 0 }]));
    this.curtains = Object.fromEntries(ROOMS.map((r) => [r.id, 1]));
    this.version = 0;
    this.state = skyState(this.hour, this.rain);
    this.apply();
  }

  set fill(amount) {
    uniforms.uFill.value = amount;
  }

  setLamp(group, on) {
    this.lamps[group].on = on;
  }

  apply() {
    const s = (this.state = skyState(this.hour, this.rain));
    uniforms.uSky.value.set(s.dayLight, s.sunsetLight, 1);
    const rainy = s.rain;
    uniforms.uAmbientTint.value.setRGB(
      s.night * 0.022 + rainy * s.day * 0.55 + rainy * s.sunset * 0.3,
      s.night * 0.03 + rainy * s.day * 0.6 + rainy * s.sunset * 0.29,
      s.night * 0.055 + rainy * s.day * 0.66 + rainy * s.sunset * 0.36,
    );
    const l = (g) => this.lamps[g].level;
    uniforms.uLampA.value.set(l('master'), l('living'), l('kitchen')).multiplyScalar(0.95);
    uniforms.uLampB.value.set(l('storage'), l('bath'), l('desk')).multiplyScalar(0.95);
    uniforms.uSunColor.value.setRGB(1, 0.93, 0.82).multiplyScalar(s.dayLight * 1.4)
      .add(new THREE.Color(1, 0.5, 0.22).multiplyScalar(s.sunsetLight * 1.1));
    uniforms.uSunDir.value.set(0.35, 0.55, -0.8).multiplyScalar(s.day + 0.001)
      .add(new THREE.Vector3(0.42, 0.2, -0.86).multiplyScalar(s.sunset)).normalize();
    ROOMS.forEach((r, i) => { uniforms.uRoomSky.value[i] = 0.28 + 0.72 * this.curtains[r.id]; });
  }

  // Returns true while the light is still changing.
  update(dt) {
    let moving = false;
    for (const lamp of Object.values(this.lamps)) {
      const target = lamp.on ? 1 : 0;
      if (Math.abs(lamp.level - target) > 0.002) {
        lamp.level += (target - lamp.level) * (1 - Math.exp(-dt * 9));
        moving = true;
      } else lamp.level = target;
    }
    if (Math.abs(this.rain - this.rainTarget) > 0.002) {
      this.rain += Math.sign(this.rainTarget - this.rain) * Math.min(dt * 0.35, Math.abs(this.rainTarget - this.rain));
      moving = true;
    }
    this.apply();
    return moving;
  }

  // Exposure for a scene brightness, like an eye that adapts only part of the way.
  exposure(brightness) {
    const s = this.state;
    const full = 0.33 / Math.max(brightness, 0.002);
    const x = 0.8 * full;
    const adapt = (x < 1 ? 1 : 0.72) - 0.2 * s.night;
    return Math.min(6, Math.max(0.5, (1.7 - 0.3 * s.night) * x ** adapt));
  }
}
