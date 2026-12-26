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

// parte do polígono onde `inside` é positivo (Sutherland-Hodgman)
function clip(polygon: number[][], inside: (v: number[]) => number) {
  return polygon.flatMap((v, i) => {
    const w = polygon[(i + 1) % polygon.length];
    const a = inside(v), b = inside(w);
    const kept = a >= 0 ? [v] : [];
    if (a >= 0 !== b >= 0) kept.push(v.map((value, k) => value + (w[k] - value) * (a / (a - b))));
    return kept;
  });
}

// Leva a fita para fora da roupa. A volta é subdividida (um trecho reto cortaria o tecido curvo) e
// cada ponto vai até o raio do tecido mais saliente na mesma altura e direção, com uma pequena sobra.
export function liftOverCloth(model: BodyModel, ring: Point3[], rest: Float32Array, cloth: Float32Array, height: number): Point3[] {
  const unit = height / 175;
  const points = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (0.6 * unit)));
    return Array.from({ length: steps }, (_, s) => a.map((v, k) => v + (b[k] - v) * (s / steps)) as Point3);
  });
  const cx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const cz = points.reduce((sum, p) => sum + p[2], 0) / points.length;
  // volta de uma perna só (coxa): o tecido da outra perna não conta
  const side = points.every((p) => p[0] * cx > 0) ? Math.sign(cx) : 0;
  // de cada triângulo conta só o pedaço que o short desenha (altura em repouso) e que está na espessura da
  // fita (altura na pose); o contorno desse pedaço inclui os vértices salientes que houver ali dentro
  const height0 = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  const limits: ((v: number[]) => number)[] = [
    (v) => v[3] - 0.375 * height,
    (v) => 0.566 * height - v[3],
    (v) => v[1] - (height0 - unit),
    (v) => height0 + unit - v[1],
  ];
  if (side) limits.push((v) => v[0] * side);
  const cuts: number[][] = []; // trechos [x1, z1, x2, z2] relativos ao centro
  for (let t = 0; t < model.tris.length; t += 3) {
    const tri = [model.tris[t], model.tris[t + 1], model.tris[t + 2]];
    if (tri.some((i) => model.part[i] === 1)) continue;
    // atalho: a maioria dos triângulos está inteira acima ou abaixo da fita
    if (tri.every((i) => cloth[i * 3 + 1] < height0 - unit) || tri.every((i) => cloth[i * 3 + 1] > height0 + unit)) continue;
    let piece = tri.map((i) => [cloth[i * 3], cloth[i * 3 + 1], cloth[i * 3 + 2], rest[i * 3 + 1]]);
    for (const inside of limits) piece = clip(piece, inside);
    piece.forEach((v, i) => {
      const w = piece[(i + 1) % piece.length];
      cuts.push([v[0] - cx, v[2] - cz, w[0] - cx, w[2] - cz]);
    });
  }
  return points.map(([x, y, z]) => {
    const radius = Math.hypot(x - cx, z - cz) || 1;
    const dx = (x - cx) / radius, dz = (z - cz) / radius;
    let outer = 0;
    // onde o raio desta direção atravessa o contorno do tecido, o ponto mais de fora
    for (const [x1, z1, x2, z2] of cuts) {
      const a = x1 * dz - z1 * dx, b = x2 * dz - z2 * dx;
      if (a > 0 === b > 0) continue;
      const k = a / (a - b);
      outer = Math.max(outer, (x1 + (x2 - x1) * k) * dx + (z1 + (z2 - z1) * k) * dz);
    }
    const lifted = Math.max(radius, outer + 0.45 * unit);
    return [cx + dx * lifted, y, cz + dz * lifted];
  });
}
