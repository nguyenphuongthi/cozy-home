import * as THREE from 'three';

const dot = (stops) => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, color] of stops) fade.addColorStop(at, color);
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};

// The red dot the cat cannot resist.
export function buildLaser() {
  const map = dot([[0, 'rgba(255,235,225,1)'], [0.16, 'rgba(255,60,40,1)'], [0.35, 'rgba(255,20,10,0.35)'], [1, 'rgba(255,0,0,0)']]);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  sprite.scale.setScalar(0.09);
  sprite.renderOrder = 20;
  sprite.visible = false;
  return sprite;
}

// Rising wisps above hot drinks.
export class Steam {
  constructor(sources) {
    const map = dot([[0, 'rgba(255,255,255,0.5)'], [0.5, 'rgba(255,255,255,0.16)'], [1, 'rgba(255,255,255,0)']]);
    this.group = new THREE.Group();
    this.sources = sources.map((s) => ({ ...s, wisps: [0, 1, 2, 3, 4].map((i) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
      sprite.renderOrder = 5;
      this.group.add(sprite);
      return { sprite, phase: i / 5 };
    }) }));
  }

  update(time, camera) {
    for (const s of this.sources) {
      const near = camera.position.distanceToSquared(s.at) < 25;
      for (const w of s.wisps) {
        w.sprite.visible = near && s.on();
        if (!w.sprite.visible) continue;
        const k = (time * 0.22 + w.phase) % 1;
        w.sprite.position.set(
          s.at.x + Math.sin(time * 1.1 + w.phase * 20) * 0.012 * k * 2,
          s.at.y + k * 0.17,
          s.at.z + Math.cos(time * 0.9 + w.phase * 14) * 0.012 * k * 2,
        );
        w.sprite.scale.setScalar(0.03 + k * 0.06);
        w.sprite.material.opacity = Math.sin(k * Math.PI) * 0.22;
      }
    }
  }
}

// Drops on the outside of the windows: beads that appear and fade, and a few that run down.
export function buildDroplets(door) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uLight: { value: 1 } },
    vertexShader: `varying vec2 vAt; void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vAt = vec2(w.x + w.z, w.y);
      gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uAmount, uLight; varying vec2 vAt;
      vec3 hash3(vec2 p) {
        uvec3 v = uvec3(ivec3(ivec2(p) + 5000, 17)) * 1664525u + 1013904223u;
        v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u;
        v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
        return vec3(v >> 8u) / 16777216.0;
      }
      // Light gathers at the lower edge of a drop, as it does in a lens.
      vec2 bead(vec2 d, float r) {
        float k = length(d) / r;
        return vec2(-d.y / r, 1.0) * smoothstep(1.0, 0.72, k);
      }
      void main() {
        vec2 sum = vec2(0.0);
        for (int i = 0; i < 2; i++) {
          vec2 g = vAt * (i == 0 ? 30.0 : 58.0) + float(i) * 7.3;
          vec3 h = hash3(floor(g));
          float life = fract(h.z + uTime * (0.03 + h.x * 0.04));
          vec2 d = fract(g) - 0.3 - 0.4 * h.xy;
          sum = max(abs(sum.x) > 0.0 ? sum : vec2(-9.0, 0.0), bead(d, (0.1 + 0.17 * h.x) * step(fract(h.x * 7.0 + h.y * 3.0), 0.42) * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.6, life) + 1e-4));
        }
        vec2 lane = vec2(vAt.x * 9.0, vAt.y);
        vec3 h = hash3(vec2(floor(lane.x), 3.0));
        float fall = fract(h.y + uTime * (0.05 + 0.08 * h.z));
        float y = 2.6 - fall * 3.0 + sin(fall * 60.0) * 0.01;
        float x = (fract(lane.x) - 0.5 - (h.x - 0.5) * 0.5 - sin(vAt.y * 14.0 + h.x * 9.0) * 0.06) / 9.0;
        vec2 run = bead(vec2(x, (vAt.y - y) * 0.7), 0.0052);
        float trail = smoothstep(0.0022, 0.0, abs(x)) * step(y, vAt.y) * smoothstep(0.45, 0.0, vAt.y - y) * 0.35;
        if (run.y > sum.y) sum = run;
        float alpha = max(sum.y * 0.5, trail * 0.6) * uAmount;
        if (alpha < 0.01) discard;
        float shade = 0.55 + 0.45 * clamp(sum.x + trail, -1.0, 1.0);
        gl_FragColor = vec4(vec3(0.82, 0.88, 0.94) * shade * uLight, alpha);
      }`,
  });
  const group = new THREE.Group();
  const pane = (w, h, x, y, z, turn = 0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    mesh.renderOrder = 3;
    group.add(mesh);
    return mesh;
  };
  pane(2.91, 1.41, 1.9, 1.6, -0.127);
  pane(1.11, 1.21, 8.5, 1.6, -0.127);
  pane(1.42, 2.17, 6.14, 1.185, 1.173);
  pane(1.21, 1.01, 10.127, 1.65, 5.65, Math.PI / 2);
  const sliding = pane(0.92, 2.17, 5.93, 1.185, 1.215);
  const update = (state, time) => {
    group.visible = sliding.visible = state.rain > 0.02;
    material.uniforms.uTime.value = time;
    material.uniforms.uAmount.value = state.rain;
    material.uniforms.uLight.value = 0.12 + 0.88 * (state.day + state.sunset * 0.6);
  };
  door.updateWorldMatrix(true, false);
  door.attach(sliding);
  return { group, sliding, update };
}
