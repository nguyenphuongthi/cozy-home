import * as THREE from 'three';

// Gives a flat panel texture coordinates that start at its top left corner.
function unwrap(mesh, right) {
  mesh.updateWorldMatrix(true, false);
  const p = mesh.geometry.attributes.position;
  const points = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
  const us = points.map((v) => v.dot(right));
  const vs = points.map((v) => -v.y);
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap((_, i) => [(us[i] - u0) / (u1 - u0), (vs[i] - v0) / (v1 - v0)]), 2));
}

// Animated pictures for the TV and the computer.
class Screen {
  constructor(width, height, meshes, right, draw) {
    for (const m of meshes) unwrap(m, right);
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.g = this.canvas.getContext('2d');
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.flipY = false;
    this.materials = meshes.map((m) => m.material);
    this.draw = draw;
    this.on = false;
    this.level = 0;
    this.wait = 0;
    for (const m of this.materials) {
      m.emissiveMap = this.map;
      m.emissive.set(0xffffff);
      m.emissiveIntensity = 0;
    }
  }

  update(dt, time) {
    this.level += ((this.on ? 1 : 0) - this.level) * (1 - Math.exp(-dt * 8));
    for (const m of this.materials) m.emissiveIntensity = this.level * 0.6;
    this.wait -= dt;
    if (!this.on || this.wait > 0) return;
    this.wait = 1 / 12;
    this.draw(this.g, time, this.canvas.width, this.canvas.height);
    this.map.needsUpdate = true;
  }
}

// Cat television: birds on a branch, with a paw print logo.
function birds(g, t, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#8fc1d9');
  sky.addColorStop(1, '#e9f0d8');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#8aa06a';
  g.beginPath();
  g.ellipse(w * 0.3, h * 1.1, w * 0.6, h * 0.34, 0, 0, 7);
  g.ellipse(w * 0.85, h * 1.12, w * 0.5, h * 0.42, 0, 0, 7);
  g.fill();
  g.strokeStyle = '#6b4a33';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(0, h * 0.66);
  g.quadraticCurveTo(w * 0.5, h * 0.52, w, h * 0.62);
  g.stroke();
  const colors = ['#c9634a', '#4f7fa3', '#e0b04a'];
  colors.forEach((c, i) => {
    const fly = (t * 0.13 + i * 0.37) % 1;
    const away = fly > 0.72;
    const k = away ? (fly - 0.72) / 0.28 : 0;
    const x = w * (0.24 + i * 0.26) + (away ? Math.sin(k * Math.PI) * w * 0.12 : 0);
    const y = h * 0.555 - (away ? Math.sin(k * Math.PI) * h * 0.4 : Math.max(0, Math.sin(t * 5 + i * 2)) * 5);
    const flap = away ? Math.sin(t * 26) * 22 : 0;
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, 26, 19, -0.2, 0, 7);
    g.ellipse(x + 20, y - 17, 13, 12, 0, 0, 7);
    g.fill();
    g.beginPath();
    g.moveTo(x - 20, y);
    g.lineTo(x - 48, y + 9);
    g.lineTo(x - 18, y + 11);
    g.fill();
    g.globalAlpha = 0.45;
    g.fillStyle = '#22252a';
    g.beginPath();
    g.ellipse(x - 4, y - 2 - flap * 0.4, 17, 8 + Math.abs(flap) * 0.4, -0.2, 0, 7);
    g.fill();
    g.globalAlpha = 1;
    g.beginPath();
    g.arc(x + 24, y - 19, 2.2, 0, 7);
    g.fill();
    g.fillStyle = '#e0913a';
    g.beginPath();
    g.moveTo(x + 32, y - 19);
    g.lineTo(x + 43, y - 15);
    g.lineTo(x + 31, y - 12);
    g.fill();
  });
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = '600 20px sans-serif';
  g.fillText('CAT TV', 22, 36);
}

const LINES = [
  ['kw', 'export class ', 'fn', 'Cat ', 'tx', '{'], ['tx', '  mood = ', 'st', "'sleepy'", 'tx', ';'], [],
  ['tx', '  ', 'fn', 'nap', 'tx', '(place) {'], ['kw', '    if ', 'tx', '(place.', 'fn', 'isLaptop', 'tx', '())'], ['tx', '      ', 'kw', 'return ', 'fn', 'sitOnKeyboard', 'tx', '();'],
  ['kw', '    await ', 'fn', 'purr', 'tx', '({ minutes: ', 'nu', '90', 'tx', ' });'], ['tx', '  }'], [], ['cm', '  // TODO: teach cat to use a scratching post'], ['tx', '  ', 'fn', 'scratch', 'tx', '(sofa) {'],
  ['kw', '    throw new ', 'fn', 'Error', 'tx', '(', 'st', "'not again'", 'tx', ');'], ['tx', '  }'], ['tx', '}'], [], ['fn', 'test', 'tx', '(', 'st', "'cat lands on its feet'", 'tx', ', () => {'],
  ['tx', '  expect(cat.paws).', 'fn', 'toBe', 'tx', '(', 'nu', '4', 'tx', ');'], ['tx', '});'],
];
const INK = { kw: '#c98fb0', fn: '#8fb7d9', st: '#a9c777', nu: '#e0a65c', cm: '#7b8576', tx: '#d9d6cc' };

// An editor that types itself.
function editor(g, t, w, h) {
  g.fillStyle = '#23262a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1b1d20';
  g.fillRect(0, 0, w, 26);
  g.fillRect(0, 0, 44, h);
  g.fillStyle = '#d9d6cc';
  g.font = '13px monospace';
  g.fillText('cat.js', 58, 18);
  let left = Math.floor((t * 9) % 620);
  g.font = '15px monospace';
  LINES.forEach((parts, i) => {
    let x = 58;
    const y = 50 + i * 17;
    g.fillStyle = '#5b605c';
    g.fillText(String(i + 1).padStart(2), 14, y);
    for (let k = 0; k < parts.length && left > 0; k += 2) {
      const text = parts[k + 1].slice(0, left);
      left -= text.length;
      g.fillStyle = INK[parts[k]];
      g.fillText(text, x, y);
      x += g.measureText(text).width;
      if (left <= 0 && Math.sin(t * 7) > -0.2) g.fillRect(x + 1, y - 12, 8, 15);
    }
  });
}

export function buildScreens(apartment) {
  const meshes = (test) => {
    const out = [];
    apartment.root.traverse((o) => { if (o.isMesh && test(o)) out.push(o); });
    return out;
  };
  return {
    tv: new Screen(640, 368, meshes((o) => o.userData.mat === 'screen'), new THREE.Vector3(0, 0, -1), birds),
    computer: new Screen(640, 362, meshes((o) => o.userData.mat === 'monitor'), new THREE.Vector3(1, 0, 0), editor),
  };
}
