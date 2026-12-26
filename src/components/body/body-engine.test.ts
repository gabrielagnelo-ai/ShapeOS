import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { buildPositions, jointAt, loadBodyModel, measureRing, poseBody, posePoint, solveBodyShape, type BodyMeasureKey, type BodyModel, type Sex } from "./body-engine";
import { createGarmentFitter, liftOverCloth } from "./body-garment";
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from "three";

afterEach(() => vi.unstubAllGlobals());

// serve os arquivos do modelo como o navegador faria
function stubModelFiles() {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const data = readFileSync(`public${url}`);
    return url.endsWith(".json")
      ? { json: async () => JSON.parse(data.toString("utf8")) }
      : { arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) };
  }));
}

describe("pose do modelo corporal", () => {
  it.each(["male", "female"] as const)("preserva orientação e área das faces do ombro: %s", async (sex) => {
    stubModelFiles();
    const model = await loadBodyModel();
    const shape = solveBodyShape(model, { sex, heightCm: 180, weightKg: 80, leanMassKg: 68.2, measures: { waist: 84 } });
    const rest = buildPositions(model, shape, new Float32Array(model.n * 3));
    const posed = poseBody(model, rest, shape.height, new Float32Array(rest.length));
    const normal = (p: Float32Array, a: number, b: number, c: number) => {
      const u = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]);
      const v = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]);
      return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    };
    // Com o braço abaixado, a pele do fundo da axila se junta, como na pessoa real, e a do topo do
    // ombro estica. O que não pode haver é pele virada do avesso nem dobra visível.
    let checked = 0, flipped = 0, squeezed = 0;
    for (let t = 0; t < model.tris.length; t += 3) {
      const [a, b, c] = [model.tris[t], model.tris[t + 1], model.tris[t + 2]];
      const y = rest[a * 3 + 1] / shape.height;
      if (y < .69 || y > .86 || Math.abs(rest[a * 3]) / shape.height < .055) continue;
      const before = normal(rest, a, b, c), after = normal(posed, a, b, c);
      if (before.reduce((sum, value, k) => sum + value * after[k], 0) <= 0) flipped++;
      const ratio = Math.hypot(...after) / Math.hypot(...before);
      if (ratio < .5) squeezed++;
      expect(ratio).toBeLessThan(2.5);
      checked++;
    }
    expect(checked).toBeGreaterThan(1000);
    expect(flipped).toBeLessThanOrEqual(2);
    expect(squeezed / checked).toBeLessThan(0.02);
    expect(rest).toEqual(buildPositions(model, shape, new Float32Array(rest.length)));
  });

  it("baixa os braços para perto do corpo e mantém as mãos fora das coxas", async () => {
    stubModelFiles();
    const model = await loadBodyModel();
    const shape = solveBodyShape(model, { sex: "male", heightCm: 180, weightKg: 80, leanMassKg: 68.2, measures: {} });
    const rest = buildPositions(model, shape, new Float32Array(model.n * 3));
    const posed = poseBody(model, rest, shape.height, new Float32Array(rest.length));
    const H = shape.height;
    // a mão: os vértices desenhados do braço mais próximos da articulação do punho
    const handOf = (side: string, pos: Float32Array) => {
      const joint = jointAt(model, rest, `${side}-hand`);
      const ids = [...Array(model.n).keys()]
        .filter((i) => model.part[i] === 1 && model.rig.vertex.includes(i))
        .sort((a, b) => Math.hypot(rest[a * 3] - joint[0], rest[a * 3 + 1] - joint[1], rest[a * 3 + 2] - joint[2]) - Math.hypot(rest[b * 3] - joint[0], rest[b * 3 + 1] - joint[1], rest[b * 3 + 2] - joint[2]))
        .slice(0, 24);
      return [0, 1, 2].map((a) => ids.reduce((sum, i) => sum + pos[i * 3 + a], 0) / ids.length);
    };
    for (const side of ["l", "r"]) {
      const [shoulder, hand, handPosed] = [jointAt(model, rest, `${side}-shoulder`), handOf(side, rest), handOf(side, posed)];
      // na pose em A a mão fica à frente e longe do tronco; na pose ela desce e se aproxima
      expect(handPosed[1]).toBeLessThan(hand[1]);
      expect(Math.abs(handPosed[0])).toBeLessThan(Math.abs(hand[0]));
      expect(Math.abs(handPosed[2] - shoulder[2]) / H).toBeLessThan(0.06);
      // nenhum vértice da mão entra na coxa: a mão fica mais afastada do centro que o quadril
      let hipWidth = 0;
      for (let i = 0; i < model.n; i++) {
        const y = rest[i * 3 + 1] / H;
        if (model.part[i] !== 1 && y > 0.44 && y < 0.5) hipWidth = Math.max(hipWidth, Math.abs(rest[i * 3]));
      }
      expect(Math.abs(handPosed[0])).toBeGreaterThan(hipWidth);
    }
  });
});

describe("shorts acompanha as medidas e o peso", () => {
  it.each(["male", "female"] as const)("mantém folga fora da pele em corpos leves e pesados: %s", async (sex) => {
    stubModelFiles();
    const model = await loadBodyModel();
    const fit = createGarmentFitter(model);
    const widths: number[] = [];
    for (const [weightKg, waist, hip] of [[55, 68, 86], [80, 84, 98], [110, 102, 114], [145, 130, 136]]) {
      const shape = solveBodyShape(model, { sex, heightCm:180, weightKg, leanMassKg:weightKg * .73, measures:{waist,hip} });
      const rest = buildPositions(model, shape, new Float32Array(model.n * 3));
      const skin = poseBody(model, rest, shape.height, new Float32Array(rest.length));
      const original = skin.slice();
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(skin,3));
      geometry.setIndex(new BufferAttribute(model.tris,1));
      geometry.computeVertexNormals();
      const normals = geometry.attributes.normal.array;
      const cloth = fit(rest,skin,normals,shape.height,new Float32Array(rest.length));
      let maxX = 0, count = 0;
      for (let i=0; i<model.n; i++) {
        const o=i*3, y=rest[o+1]/shape.height;
        if (model.part[i]===1 || y<.38 || y>.55) continue;
        const normalLength=Math.hypot(normals[o],normals[o+2]);
        if (normalLength>.1) {
          const outward=((cloth[o]-skin[o])*normals[o]+(cloth[o+2]-skin[o+2])*normals[o+2])/normalLength;
          expect(outward).toBeGreaterThan(.8);
          expect(outward).toBeLessThan(3);
          count++;
        }
        expect(cloth[o+1]).toBe(skin[o+1]);
        maxX=Math.max(maxX,Math.abs(cloth[o]));
      }
      expect(count).toBeGreaterThan(100);
      expect(skin).toEqual(original);
      widths.push(maxX);
      geometry.dispose();
    }
    expect(widths[3]).toBeGreaterThan(widths[0]*1.15);
  });
});

const solved = (model: BodyModel, sex: Sex, measures: Partial<Record<BodyMeasureKey, number>>) => {
  const shape = solveBodyShape(model, { sex, heightCm: 192, weightKg: 100, leanMassKg: 74, measures });
  const rest = buildPositions(model, shape, new Float32Array(model.n * 3));
  return { shape, rest, girth: (key: BodyMeasureKey) => measureRing(model, rest, shape.height, key)!.girth };
};

describe("antebraço e quadril acompanham a medida informada", () => {
  it.each(["male", "female"] as const)("antebraço: %s", async (sex) => {
    stubModelFiles();
    const model = await loadBodyModel();
    const plain = solved(model, sex, {});
    const natural = plain.girth("forearm");
    expect(natural).toBeGreaterThan(18);
    expect(natural).toBeLessThan(40);
    for (const goal of [natural - 3, natural + 3]) {
      const fit = solved(model, sex, { forearm: goal });
      expect(Math.abs(fit.girth("forearm") - goal)).toBeLessThan(0.5);
      // cotovelo, punho, mãos e o resto do corpo ficam como estavam
      for (const joint of ["l-elbow", "l-hand", "r-elbow", "r-hand"]) {
        const a = jointAt(model, plain.rest, joint), b = jointAt(model, fit.rest, joint);
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.6);
      }
      expect(Math.abs(fit.girth("arm") - plain.girth("arm"))).toBeLessThan(0.3);
      for (let i = 0; i < model.n; i++) {
        if (model.part[i] !== 1) for (let k = 0; k < 3; k++) expect(fit.rest[i * 3 + k]).toBe(plain.rest[i * 3 + k]);
      }
    }
  });

  it("quadril masculino", async () => {
    stubModelFiles();
    const model = await loadBodyModel();
    const narrow = solved(model, "male", { waist: 107, hip: 100 }), wide = solved(model, "male", { waist: 107, hip: 120 });
    expect(Math.abs(narrow.girth("hip") - 100)).toBeLessThan(1);
    expect(Math.abs(wide.girth("hip") - 120)).toBeLessThan(1);
  });
});

describe("fitas sobre o short", () => {
  // short de mentira: um tubo de 24 lados, com um anel de vértices por linha [altura, raio]
  function tube(rows: [number, number][]) {
    const sides = 24;
    const cloth = new Float32Array(rows.flatMap(([y, r]) => Array.from({ length: sides }, (_, i) => [r * Math.cos((i / sides) * 2 * Math.PI), y, r * Math.sin((i / sides) * 2 * Math.PI)]).flat()));
    const tris: number[] = [];
    for (let row = 0; row < rows.length - 1; row++) {
      for (let i = 0; i < sides; i++) {
        const a = row * sides + i, b = row * sides + ((i + 1) % sides);
        tris.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    const model = { tris: new Uint16Array(tris), part: new Uint8Array(cloth.length / 3) } as unknown as BodyModel;
    return (y: number, radius: number) => {
      const ring = Array.from({ length: 48 }, (_, i) => [radius * Math.cos((i / 48) * 2 * Math.PI), y, radius * Math.sin((i / 48) * 2 * Math.PI)] as [number, number, number]);
      return liftOverCloth(model, ring, cloth, cloth, 175).map((p) => Math.hypot(p[0], p[2]));
    };
  }

  // altura 175: o short é visível de 65,6 (barra) a 99,1 (cós)
  it.each([["cós", 98, [[91, 10], [105, 24]], 17], ["barra", 67, [[60, 24], [74, 10]], 17]] as const)("conta a parte visível de um triângulo que cruza a borda: %s", (_, y, rows, visible) => {
    const radii = tube(rows as unknown as [number, number][])(y, 9);
    expect(Math.min(...radii)).toBeGreaterThan(visible);
    // sem contar o trecho que o short não desenha
    expect(Math.max(...radii)).toBeLessThan(19);
  });

  it("enxerga um vértice saliente entre duas alturas", () => {
    const radii = tube([[80, 10], [91, 10], [91.5, 14], [92, 10], [99, 10]])(91, 9.5);
    expect(Math.min(...radii)).toBeGreaterThan(13.9);
  });

  const bodies = [
    ["male", 175, 62, 54, 74, undefined], ["male", 192, 100, 74, 107, 108], ["male", 180, 130, 84, 125, undefined],
    ["female", 165, 52, 42, 64, undefined], ["female", 165, 65, 47, 76, undefined], ["female", 168, 100, 58, 100, undefined],
    ["female", 192, 100, 74, 107, 108], ["female", 165, 100, 58, 96, 124],
  ] as const;
  it.each(bodies)("quadril e coxa ficam por fora do tecido, sem folga nem degrau: %s %i cm %i kg", async (sex, heightCm, weightKg, leanMassKg, waist, hip) => {
    stubModelFiles();
    const model = await loadBodyModel();
    const shape = solveBodyShape(model, { sex, heightCm, weightKg, leanMassKg, measures: { waist, hip } });
    const rest = buildPositions(model, shape, new Float32Array(model.n * 3));
    const skin = poseBody(model, rest, shape.height, new Float32Array(rest.length));
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(skin, 3));
    geometry.setIndex(new BufferAttribute(model.tris, 1));
    geometry.computeVertexNormals();
    const cloth = createGarmentFitter(model)(rest, skin, geometry.attributes.normal.array, shape.height, new Float32Array(rest.length));
    // o short inteiro, menos os braços; o que aparece é decidido no ponto atingido, como o shader faz
    const body: number[] = [];
    for (let t = 0; t < model.tris.length; t += 3) {
      const tri = [model.tris[t], model.tris[t + 1], model.tris[t + 2]];
      if (tri.every((i) => model.part[i] !== 1)) body.push(...tri);
    }
    const shorts = new BufferGeometry();
    shorts.setAttribute("position", new BufferAttribute(cloth, 3));
    shorts.setIndex(body);
    const mesh = new Mesh(shorts, new MeshBasicMaterial({ side: DoubleSide }));
    const ray = new Raycaster();
    const drawn = (hit: { point: Vector3; face?: { a: number; b: number; c: number } | null }) => {
      const ids = [hit.face!.a, hit.face!.b, hit.face!.c];
      const [a, b, c] = ids.map((i) => new Vector3(cloth[i * 3], cloth[i * 3 + 1], cloth[i * 3 + 2]));
      const weight = Triangle.getBarycoord(hit.point, a, b, c, new Vector3())!.toArray();
      const at = (k: number) => ids.reduce((sum, i, j) => sum + rest[i * 3 + k] * weight[j], 0) / shape.height;
      const rise = Math.min(1, Math.max(0, (Math.abs(at(0)) - 0.025) / 0.055));
      const lo = 0.375 + 0.004 * rise * rise * (3 - 2 * rise), hi = sex === "female" ? 0.566 : 0.553;
      return at(1) >= lo && at(1) <= hi;
    };
    for (const [key, parts] of [["hip", [0, 2]], ["thigh", [2]]] as const) {
      const ring = measureRing(model, rest, shape.height, key)!.ring.map((p) => posePoint(model, rest, skin, p, [...parts]));
      const lifted = liftOverCloth(model, ring, rest, cloth, shape.height);
      const center = [0, 2].map((k) => lifted.reduce((sum, p) => sum + p[k], 0) / lifted.length);
      // raios saindo de cada ponto da fita (e do meio entre dois), em toda a espessura do tubo
      let hidden = 0, loose = 0, step = 0;
      lifted.forEach((point, index) => {
        const next = lifted[(index + 1) % lifted.length];
        const out = (p: number[]) => new Vector3(p[0] - center[0], 0, p[2] - center[1]).normalize();
        for (const p of [point, point.map((v, k) => (v + next[k]) / 2)]) {
          for (const dy of [-0.32, -0.16, 0, 0.16, 0.32]) {
            ray.set(new Vector3(p[0], p[1] + dy, p[2]), out(p));
            if (ray.intersectObject(mesh).some((hit) => drawn(hit) && (key === "hip" || hit.point.x * center[0] > 0))) hidden++;
          }
        }
        // quanto a fita passa da pele e quanto pula de um ponto para o outro
        const radius = (p: number[]) => Math.hypot(p[0] - center[0], p[2] - center[1]);
        ray.set(new Vector3(center[0], point[1], center[1]), out(point));
        const skinHit = ray.intersectObject(new Mesh(geometry, mesh.material)).filter((hit) => hit.distance <= radius(point));
        if (skinHit.length) loose = Math.max(loose, radius(point) - skinHit[skinHit.length - 1].distance);
        step = Math.max(step, Math.abs(radius(point) - radius(next)));
      });
      expect(hidden).toBe(0);
      expect(loose).toBeLessThan(5);
      expect(step).toBeLessThan(1.2);
    }
    geometry.dispose();
  });
});

describe("altura da fita do quadril", () => {
  const bodies = [
    ["male", 175, 62, 54, 74], ["male", 192, 100, 74, 107], ["male", 180, 130, 84, 125],
    ["female", 165, 52, 42, 64], ["female", 165, 65, 47, 76], ["female", 168, 100, 58, 100],
  ] as const;
  it.each(bodies)("passa na saliência dos glúteos: %s %i cm %i kg", async (sex, heightCm, weightKg, leanMassKg, waist) => {
    stubModelFiles();
    const model = await loadBodyModel();
    const shape = solveBodyShape(model, { sex, heightCm, weightKg, leanMassKg, measures: { waist } });
    const rest = buildPositions(model, shape, new Float32Array(model.n * 3));
    // o vértice mais para trás entre a coxa e a lombar, achado sem passar pela medição
    let glute = -1;
    for (let i = 0; i < model.n; i++) {
      const y = rest[i * 3 + 1] / heightCm;
      if (model.part[i] !== 1 && y > 0.44 && y < 0.56 && (glute < 0 || rest[i * 3 + 2] < rest[glute * 3 + 2])) glute = i;
    }
    const hip = measureRing(model, rest, heightCm, "hip")!;
    expect(Math.abs(hip.ring[0][1] - rest[glute * 3 + 1])).toBeLessThan(0.02 * heightCm);
    expect(Math.min(...hip.ring.map((p) => p[2])) - rest[glute * 3 + 2]).toBeLessThan(0.3);
    // bem separada da fita da coxa
    expect(hip.ring[0][1] - measureRing(model, rest, heightCm, "thigh")!.ring[0][1]).toBeGreaterThan(0.06 * heightCm);
  });
});

describe("forma do antebraço", () => {
  it.each(["male", "female"] as const)("engrossa no terço de cima e afina aos poucos até o punho: %s", async (sex) => {
    stubModelFiles();
    const model = await loadBodyModel();
    const plain = solved(model, sex, {});
    const goal = plain.girth("forearm") * 1.25;
    const fit = solved(model, sex, { forearm: goal });
    const E = jointAt(model, plain.rest, "l-elbow"), W = jointAt(model, plain.rest, "l-hand");
    const axis = [0, 1, 2].map((k) => W[k] - E[k]), length = Math.hypot(...axis);
    const n = axis.map((v) => v / length);
    // quanto do engrossamento pedido chegou a cada vértice, pela distância dele ao osso
    const share: { t: number; value: number }[] = [];
    for (let i = 0; i < model.n; i++) {
      if (model.part[i] !== 1 || plain.rest[i * 3] * E[0] <= 0) continue;
      const away = (pos: Float32Array, joint: number[]) => {
        const d = [0, 1, 2].map((k) => pos[i * 3 + k] - joint[k]);
        const along = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
        return { along, radius: Math.hypot(...d.map((v, k) => v - n[k] * along)) };
      };
      const before = away(plain.rest, E);
      if (before.radius < 1 || before.radius > 0.07 * 192) continue;
      share.push({ t: before.along / length, value: (away(fit.rest, E).radius / before.radius - 1) / fit.shape.forearm });
    }
    const at = (from: number, to: number) => {
      const found = share.filter((v) => v.t >= from && v.t < to);
      expect(found.length).toBeGreaterThan(3);
      return found.reduce((sum, v) => sum + v.value, 0) / found.length;
    };
    expect(at(0.1, 0.2)).toBeGreaterThan(0.85);
    expect(at(0.2, 0.35)).toBeGreaterThan(0.85);
    expect(at(0.6, 0.7)).toBeGreaterThan(0.35);
    expect(at(0.6, 0.7)).toBeLessThan(0.75);
    expect(at(0.9, 1)).toBeGreaterThan(0.05);
    expect(at(0.9, 1)).toBeLessThan(0.3);
    expect(Math.abs(fit.girth("forearm") - goal)).toBeLessThan(0.5);
  });
});
