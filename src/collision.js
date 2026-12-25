// Circle versus rectangle collision on the floor plan.

export function isBlocked(x, z, radius, rects) {
  return rects.some((r) => {
    const dx = x - Math.min(Math.max(x, r.x[0]), r.x[1]);
    const dz = z - Math.min(Math.max(z, r.z[0]), r.z[1]);
    return dx * dx + dz * dz < radius * radius - 1e-9;
  });
}

function pushOut(p, radius, rects) {
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const r of rects) {
      const cx = Math.min(Math.max(p.x, r.x[0]), r.x[1]);
      const cz = Math.min(Math.max(p.z, r.z[0]), r.z[1]);
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d = Math.hypot(dx, dz);
      if (d === 0 || d >= radius) continue;
      p.x = cx + (dx / d) * radius;
      p.z = cz + (dz / d) * radius;
      moved = true;
    }
    if (!moved) return;
  }
}

// Sub-steps prevent tunneling; push-out makes the player slide along walls.
export function moveCircle(pos, dx, dz, radius, rects) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.4)));
  let cur = { x: pos.x, z: pos.z };
  for (let i = 0; i < steps; i++) {
    const next = { x: cur.x + dx / steps, z: cur.z + dz / steps };
    pushOut(next, radius, rects);
    if (isBlocked(next.x, next.z, radius - 1e-3, rects)) break; // wedged in a corner
    cur = next;
  }
  return cur;
}
