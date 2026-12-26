import { meshNeighbors, type BodyModel } from "./body-engine";

/** Fits clothing to the current morphed body, never to the reference weight. */
export function createGarmentFitter(model: BodyModel) {
  const neighbors = meshNeighbors(model);
  const scratch = new Float32Array(model.n * 3);
  return (rest: Float32Array, posed: Float32Array, normals: ArrayLike<number>, height: number, out: Float32Array) => {
    out.set(posed);
    for (let pass = 0; pass < 5; pass++) {
      scratch.set(out);
      for (let i = 0; i < model.n; i++) {
        const y = rest[i * 3 + 1] / height;
        if (y < .34 || y > .6 || model.part[i] === 1 || !neighbors[i].length) continue;
        for (const k of [0, 2]) {
          const avg = neighbors[i].reduce((sum, j) => sum + out[j * 3 + k], 0) / neighbors[i].length;
          scratch[i * 3 + k] = out[i * 3 + k] * .6 + avg * .4;
        }
      }
      out.set(scratch);
    }
    for (let i = 0; i < model.n; i++) {
      const o = i * 3, y = rest[o + 1] / height;
      if (y < .34 || y > .6 || model.part[i] === 1) {
        for (let k = 0; k < 3; k++) out[o + k] += normals[o + k] * .28 * height / 175;
        continue;
      }
      // Smoothing alone shrinks cloth into the abdomen on heavier morphs.
      // Project back outside the CURRENT skin normal, keeping a level hem.
      const length = Math.hypot(normals[o], normals[o + 2]);
      const nx = length > .01 ? normals[o] / length : 0;
      const nz = length > .01 ? normals[o + 2] / length : Math.sign(posed[o + 2]);
      const drop = Math.max(0, Math.min(1, (.56 - y) / .16));
      const fold = Math.sin(rest[o] * 1.3 + rest[o + 2] * .5) * .13 * drop;
      const clearance = (.95 + 1.1 * drop + fold) * height / 175;
      const current = (out[o] - posed[o]) * nx + (out[o + 2] - posed[o + 2]) * nz;
      const lift = Math.max(0, clearance - current);
      out[o] += nx * lift;
      out[o + 2] += nz * lift;
      out[o + 1] = posed[o + 1];
    }
    return out;
  };
}

type Point3 = [number, number, number];

// Leva a fita para fora da roupa. A volta é subdividida (um trecho reto cortaria o tecido curvo) e
// cada ponto vai até o raio do tecido mais saliente na mesma altura e direção, com uma pequena sobra.
export function liftOverCloth(model: BodyModel, ring: Point3[], rest: Float32Array, cloth: Float32Array, height: number): Point3[] {
  const unit = height / 175;
  const points = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (1.5 * unit)));
    return Array.from({ length: steps }, (_, s) => a.map((v, k) => v + (b[k] - v) * (s / steps)) as Point3);
  });
  const cx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const cz = points.reduce((sum, p) => sum + p[2], 0) / points.length;
  const reach = Math.max(...points.map((p) => Math.hypot(p[0] - cx, p[2] - cz))) * 1.4;
  // volta de uma perna só (coxa): o tecido da outra perna não conta
  const side = points.every((p) => p[0] * cx > 0) ? Math.sign(cx) : 0;
  const near: number[] = [];
  for (let i = 0; i < model.n; i++) {
    const y = rest[i * 3 + 1] / height;
    if (model.part[i] === 1 || y < 0.375 || y > 0.566 || (side && Math.sign(cloth[i * 3]) !== side)) continue;
    if (Math.hypot(cloth[i * 3] - cx, cloth[i * 3 + 2] - cz) <= reach) near.push(i);
  }
  return points.map(([x, y, z]) => {
    const radius = Math.hypot(x - cx, z - cz) || 1;
    const dx = (x - cx) / radius, dz = (z - cz) / radius;
    let outer = 0;
    for (const i of near) {
      if (Math.abs(cloth[i * 3 + 1] - y) > 2 * unit) continue;
      const px = cloth[i * 3] - cx, pz = cloth[i * 3 + 2] - cz;
      const along = px * dx + pz * dz;
      if (along > outer && Math.abs(px * dz - pz * dx) < 2 * unit) outer = along;
    }
    const lifted = Math.max(radius, outer + 0.45 * unit);
    return [cx + dx * lifted, y, cz + dz * lifted];
  });
}
