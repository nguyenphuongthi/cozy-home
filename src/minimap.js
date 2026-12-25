import { FURNITURE, ROOMS, WALLS, wallBoxes } from './layout.js';

const NS = 'http://www.w3.org/2000/svg';
const make = (name, attributes, parent) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
  parent?.append(e);
  return e;
};

// Where quick travel puts the visitor in every room.
export const ARRIVALS = {
  master: { x: 3.3, z: 3.0, yaw: 0.9 }, wcMaster: { x: 1.1, z: 4.75, yaw: 2.9 }, wc: { x: 3.35, z: 5.4, yaw: 1.2 }, balcony: { x: 4.85, z: 0.75, yaw: -0.9 },
  living: { x: 5.3, z: 4.9, yaw: 0 }, storage: { x: 8.35, z: 3.4, yaw: -0.3 }, kitchen: { x: 7.4, z: 5.4, yaw: -1.9 },
};

export class Minimap {
  constructor(svg, onTravel) {
    this.svg = svg;
    svg.setAttribute('viewBox', '-0.3 -0.3 10.6 7.6');
    for (const [i, r] of ROOMS.entries()) {
      const g = make('g', { class: 'map-room', role: 'button', tabindex: 0, 'aria-label': `Go to ${r.name}` }, svg);
      make('rect', { x: r.x[0], y: r.z[0], width: r.x[1] - r.x[0], height: r.z[1] - r.z[0] }, g);
      make('title', {}, g).textContent = `${r.name} (${i + 1})`;
      g.addEventListener('click', () => onTravel(r.id));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') onTravel(r.id); });
    }
    const items = make('g', { class: 'map-items' }, svg);
    for (const f of FURNITURE) {
      if (f.solid === false || f.y[0] > 0.3) continue;
      make('rect', { x: f.x[0], y: f.z[0], width: f.x[1] - f.x[0], height: f.z[1] - f.z[0], rx: 0.06 }, items);
    }
    const walls = make('g', { class: 'map-walls' }, svg);
    for (const b of WALLS.flatMap(wallBoxes)) {
      if (b.y[0] > 0.1) continue;
      make('rect', { x: b.x[0], y: b.z[0], width: b.x[1] - b.x[0], height: b.z[1] - b.z[0], class: b.kind }, walls);
    }
    this.cat = make('g', { class: 'map-cat' }, svg);
    make('path', { d: 'M-.17 .02 L-.19 -.24 L-.06 -.15 A.2 .2 0 0 1 .06 -.15 L.19 -.24 L.17 .02 A.18 .18 0 1 1 -.17 .02Z' }, this.cat);
    this.me = make('path', { class: 'map-me', d: 'M0 -.32 L.21 .24 L0 .13 L-.21 .24Z' }, svg);
  }

  update(me, cat) {
    this.me.setAttribute('transform', `translate(${me.x.toFixed(2)} ${me.z.toFixed(2)}) rotate(${((-me.yaw * 180) / Math.PI).toFixed(0)}) scale(1.5)`);
    this.cat.setAttribute('transform', `translate(${cat.x.toFixed(2)} ${cat.z.toFixed(2)}) scale(1.35)`);
  }
}
