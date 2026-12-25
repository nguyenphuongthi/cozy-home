// Floor plan in meters, shared by rendering and collision.
// x: left to right, z: balcony to entrance, y: up.

export const HEIGHT = 2.7;
export const EYE = { default: 1.45, min: 1.0, max: 1.8 };
export const PLAYER_RADIUS = 0.22;
export const DOOR_HEIGHT = 2.1;

export const START = { x: 5.05, z: 6.3, yaw: 0 }; // entrance, facing the balcony

export const ROOMS = [
  { id: 'master', name: 'Master bedroom', x: [0, 3.8], z: [0, 4.2], floor: 'wood' },
  { id: 'wcMaster', name: 'Master bathroom', x: [0, 1.8], z: [4.2, 7], floor: 'tile' },
  { id: 'wc', name: 'Bathroom and laundry', x: [1.8, 3.8], z: [4.2, 7], floor: 'tile' },
  { id: 'balcony', name: 'Balcony', x: [3.8, 7], z: [0, 1.2], floor: 'deck' },
  { id: 'living', name: 'Living room', x: [3.8, 7], z: [1.2, 7], floor: 'wood' },
  { id: 'storage', name: 'Storage room', x: [7, 10], z: [0, 4], floor: 'wood' },
  { id: 'kitchen', name: 'Kitchen and dining', x: [7, 10], z: [4, 7], floor: 'wood' },
];

const IN = 0.1; // inner walls, centered on the grid line
const OUT = 0.2; // outer walls, outside the 10 x 7 footprint

// 'at' is the wall center on the other axis. Only 'door' openings are walkable.
export const WALLS = [
  // Outer walls
  { axis: 'x', at: -OUT / 2, from: -OUT, to: 3.8, t: OUT, openings: [
    { type: 'window', from: 0.4, to: 3.4, bottom: 0.85, top: 2.35 }] },
  { axis: 'x', at: -0.05, from: 3.8, to: 7, t: IN, openings: [
    { type: 'rail', from: 3.85, to: 6.95, bottom: 0, top: HEIGHT }] },
  { axis: 'x', at: -OUT / 2, from: 7, to: 10 + OUT, t: OUT, openings: [
    { type: 'window', from: 7.9, to: 9.1, bottom: 0.95, top: 2.25 }] },
  { axis: 'z', at: 10 + OUT / 2, from: 0, to: 7, t: OUT, openings: [
    { type: 'window', from: 5.0, to: 6.3, bottom: 1.1, top: 2.2 }] },
  { axis: 'z', at: -OUT / 2, from: 0, to: 7, t: OUT },
  { axis: 'x', at: 7 + OUT / 2, from: -OUT, to: 10 + OUT, t: OUT, openings: [
    { type: 'closedDoor', from: 4.6, to: 5.5, bottom: 0, top: DOOR_HEIGHT }] },
  // Inner walls
  { axis: 'z', at: 3.8, from: 0, to: 7, t: IN, openings: [
    { type: 'door', from: 2.6, to: 3.4, bottom: 0, top: DOOR_HEIGHT },
    { type: 'door', from: 5.0, to: 5.8, bottom: 0, top: DOOR_HEIGHT }] },
  { axis: 'x', at: 4.2, from: 0, to: 3.75, t: IN, openings: [
    { type: 'door', from: 0.5, to: 1.3, bottom: 0, top: DOOR_HEIGHT }] },
  { axis: 'z', at: 1.8, from: 4.25, to: 7, t: IN },
  { axis: 'x', at: 1.2, from: 3.85, to: 6.95, t: IN, openings: [
    { type: 'door', from: 4.4, to: 5.4, bottom: 0, top: 2.35 },
    { type: 'glass', from: 5.4, to: 6.9, bottom: 0, top: 2.35 }] },
  { axis: 'z', at: 7, from: 0, to: 4.05, t: IN },
  { axis: 'x', at: 4, from: 7.05, to: 10, t: IN, openings: [
    { type: 'door', from: 8.6, to: 9.4, bottom: 0, top: DOOR_HEIGHT }] },
];

// x and z are footprints. solid: false means walkable.
const f = (name, room, x, z, h, color, extra = {}) => ({ name, room, x, z, y: [0, h], color, ...extra });

export const FURNITURE = [
  // Master
  f('Bed', 'master', [0, 2.1], [0.1, 1.7], 0.5, 'linen'),
  f('Headboard', 'master', [0, 0.08], [0.1, 1.7], 1.0, 'oak'),
  f('Nightstand', 'master', [0, 0.4], [1.75, 2.15], 0.5, 'oak'),
  f('Standing desk', 'master', [2.3, 3.7], [0, 0.7], 0.74, 'oak'),
  f('Left monitor', 'master', [2.42, 2.98], [0.18, 0.22], 0, 'dark', { y: [0.86, 1.2] }),
  f('Right monitor', 'master', [3.02, 3.58], [0.18, 0.22], 0, 'dark', { y: [0.86, 1.2] }),
  f('Ergonomic chair', 'master', [2.75, 3.3], [0.72, 1.27], 1.1, 'olive'),
  f('Wardrobe', 'master', [1.95, 3.75], [3.55, 4.15], HEIGHT, 'white'),
  f('Bookshelf', 'master', [0, 0.3], [2.6, 3.6], 1.9, 'oak'),
  // WC master
  f('Washbasin', 'wcMaster', [1.35, 1.75], [4.35, 4.95], 0.85, 'white'),
  f('Toilet', 'wcMaster', [0, 0.65], [5.4, 5.8], 0.42, 'white'),
  f('Bathtub', 'wcMaster', [0.02, 1.73], [6.25, 6.98], 0.56, 'white'),
  f('Bath screen', 'wcMaster', [0.02, 0.72], [6.25, 6.27], 0, 'glass', { y: [0.56, 2.0] }),
  // Shared WC
  f('Washing machine', 'wc', [1.85, 2.45], [4.25, 4.85], 0.85, 'white'),
  f('Washbasin', 'wc', [2.55, 3.2], [4.25, 4.65], 0.85, 'white'),
  f('Litter box', 'wc', [3.27, 3.75], [4.25, 4.65], 0.2, 'olive'),
  f('Toilet', 'wc', [1.85, 2.5], [5.2, 5.6], 0.42, 'white'),
  f('Shower screen', 'wc', [1.85, 2.9], [6.0, 6.02], 2.0, 'glass'),
  // Living, entrance
  f('TV stand', 'living', [3.85, 4.2], [1.42, 2.52], 0.45, 'oak'),
  f('TV', 'living', [3.86, 3.9], [1.43, 2.51], 0, 'dark', { y: [0.75, 1.38] }),
  f('Rug', 'living', [4.4, 6.3], [1.95, 3.75], 0.012, 'rug', { solid: false }),
  f('Sofa', 'living', [6.05, 6.95], [1.85, 3.85], 0.42, 'olive'),
  f('Sofa back', 'living', [6.73, 6.95], [1.85, 3.85], 0.82, 'olive'),
  f('Round coffee table', 'living', [5.1, 5.7], [2.55, 3.15], 0.4, 'oak', { round: true }),
  f('Cat tree', 'living', [6.47, 6.92], [1.4, 1.84], 1.4, 'terracotta'),
  f('House plant', 'living', [3.87, 4.2], [3.5, 3.83], 1.5, 'plant', { round: true }),
  f('Shoe cabinet', 'living', [3.85, 4.2], [5.95, 6.95], 0.95, 'white'),
  f('Bag hooks', 'living', [3.85, 3.9], [6.05, 6.85], 0, 'oak', { y: [1.65, 1.75], solid: false }),
  // Kitchen
  f('Kitchen counter, right', 'kitchen', [9.4, 10], [4.9, 7], 0.88, 'olive'),
  f('Kitchen counter, bottom', 'kitchen', [7.75, 9.4], [6.4, 7], 0.88, 'olive'),
  f('Wall cabinets', 'kitchen', [7.75, 9.65], [6.65, 7], 0, 'white', { y: [1.5, 2.3] }),
  f('Fridge', 'kitchen', [7.08, 7.7], [6.35, 7], 1.8, 'metal'),
  f('Coffee machine', 'kitchen', [9.6, 9.9], [5.0, 5.25], 0, 'terracotta', { y: [0.88, 1.22] }),
  f('Dining table', 'kitchen', [7.15, 7.85], [4.08, 4.78], 0.68, 'oak'),
  f('Left dining chair', 'kitchen', [6.7, 7.13], [4.22, 4.65], 0.85, 'terracotta'),
  f('Right dining chair', 'kitchen', [7.87, 8.3], [4.22, 4.65], 0.85, 'terracotta'),
  f('Cat bowls', 'kitchen', [9.6, 9.95], [4.45, 4.65], 0.08, 'terracotta', { solid: false }),
  // Storage
  f('Single bed', 'storage', [9, 10], [0.05, 2.05], 0.45, 'linen'),
  f('Tall cabinet', 'storage', [7.05, 7.65], [0.1, 2.1], HEIGHT, 'white'),
  f('Shelf', 'storage', [7.05, 7.45], [2.3, 3.7], 1.8, 'oak'),
  f('Labeled boxes', 'storage', [9.45, 9.98], [2.2, 2.9], 0.8, 'box'),
  f('Suitcase', 'storage', [9.5, 9.95], [3.0, 3.28], 0.68, 'terracotta'),
  // Balcony
  f('Lounge chair', 'balcony', [6.1, 6.85], [0.1, 0.85], 0.75, 'terracotta'),
  f('Plant stand, upper step', 'balcony', [3.86, 4.06], [0.08, 0.98], 0.28, 'oak'),
  f('Plant stand, lower step', 'balcony', [4.06, 4.28], [0.08, 0.98], 0.12, 'oak'),
];

// Flowering pots and vases; 'at' is the base center.
export const PLANTS = [
  { model: 'pot', kind: 'tulip', color: 0, seed: 1, pot: 0xf0e9dc, at: [3.96, 0.28, 0.32] },
  { model: 'pot', kind: 'rose', color: 0, seed: 2, pot: 0xc0714e, at: [3.96, 0.28, 0.74] },
  { model: 'pot', kind: 'daisy', color: 0, seed: 3, pot: 0x8a9468, at: [4.17, 0.12, 0.22], radius: 0.06 },
  { model: 'pot', kind: 'rose', color: 1, seed: 4, pot: 0xf0e9dc, at: [4.17, 0.12, 0.53], radius: 0.06 },
  { model: 'pot', kind: 'tulip', color: 1, seed: 5, pot: 0xc0714e, at: [4.17, 0.12, 0.84], radius: 0.06 },
  { model: 'vase', kind: 'tulip', colors: [0, 2], seed: 6, height: 0.21, stems: 9, glaze: [0xf5efe4, 0xe4dac8], at: [5.4, 0.4, 2.85] },
  { model: 'vase', kind: 'rose', colors: [1, 2, 0], seed: 7, height: 0.2, stems: 8, glaze: [0x98a274, 0x6f7a4c], at: [7.5, 0.68, 4.4] },
  { model: 'vase', kind: 'daisy', colors: [0], seed: 8, height: 0.14, stems: 9, glaze: [0xd08e6a, 0xb8694a], at: [0.2, 0.5, 1.95] },
];

// Curtains are drawn open for now; 'at' is the depth of the fabric.
export const CURTAINS = [
  { room: 'master', panels: [[0.12, 0.6], [3.2, 3.68]], y: [0.78, 2.5], at: 0.06, rod: [0.06, 3.73], color: 0xdfd3bd },
  { room: 'living', panels: [[3.9, 4.4], [6.48, 6.92]], y: [0.02, 2.5], at: 1.32, rod: [3.87, 6.94], color: 0xe9dfcc },
  { room: 'storage', panels: [[7.68, 7.98], [9.02, 9.32]], y: [0.75, 2.4], at: 0.06, rod: [7.66, 9.36], color: 0xaab08a },
  { room: 'kitchen', type: 'blind', along: [4.95, 6.35], y: [1.72, 2.3], at: 9.965, color: 0xe4d8c0 },
];

// Drying rack on the balcony ceiling, above head height.
export const LAUNDRY = {
  x: [4.5, 6.05],
  y: 2.32,
  ceiling: HEIGHT,
  bars: [0.22, 0.5],
  shirts: [
    { x: 5.05, color: 0xf4f1ea }, { x: 5.25, color: 0x7b8450 },
    { x: 5.47, color: 0xc77a56 }, { x: 5.7, color: 0x8fa3ad },
  ],
  towels: [{ x: [4.72, 5.12], color: 0xefe6d6 }, { x: [5.25, 5.55], color: 0xd9a58a }],
};

// Splits a wall into boxes around its openings.
export function wallBoxes(wall) {
  const boxes = [];
  const add = (from, to, y0, y1, kind = 'wall') => {
    if (to - from < 1e-6 || y1 - y0 < 1e-6) return;
    const along = [from, to];
    const across = [wall.at - wall.t / 2, wall.at + wall.t / 2];
    boxes.push({
      kind,
      x: wall.axis === 'x' ? along : across,
      z: wall.axis === 'x' ? across : along,
      y: [y0, y1],
      axis: wall.axis,
    });
  };
  let cursor = wall.from;
  for (const o of [...(wall.openings ?? [])].sort((a, b) => a.from - b.from)) {
    add(cursor, o.from, 0, HEIGHT);
    add(o.from, o.to, 0, o.bottom);
    add(o.from, o.to, o.top, HEIGHT);
    if (o.type !== 'door') add(o.from, o.to, o.bottom, o.top, o.type);
    cursor = o.to;
  }
  add(cursor, wall.to, 0, HEIGHT);
  return boxes;
}

const BODY_TOP = 1.75;

// Blocking footprints; anything above head height is ignored.
export function colliders() {
  return [
    ...WALLS.flatMap(wallBoxes),
    ...FURNITURE.filter((i) => i.solid !== false),
  ].filter((b) => b.y[0] < BODY_TOP).map(({ x, z }) => ({ x, z }));
}

export function roomAt(x, z) {
  return ROOMS.find((r) => x >= r.x[0] && x < r.x[1] && z >= r.z[0] && z < r.z[1]) ?? null;
}
