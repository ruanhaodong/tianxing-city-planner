import {
  type Land,
  S,
  X,
  Y,
  at,
  N,
  W,
  H,
  near,
  cells,
  inside,
  dist,
  sight,
  travel,
} from "./terrain";
import {
  type Settings,
  history,
  type History,
  best,
  type Site,
  type NodeRole,
} from "./history";
import { type Polygon, type Point, randFor, overlaps, rect } from "../model";
export const point = (i: number, z = 0): Point => [X(i) * S, Y(i) * S, z];
const { min, max, abs, round, hypot } = Math;
export const uses: Record<NodeRole, string> = {
  起源: "正殿",
  宗祠: "祠堂",
  山门: "山门",
  驻防: "城楼",
  工坊: "作坊",
  仓运: "粮仓",
  集市: "商铺",
  书院: "学舍",
  民坊: "民居",
  渡口: "船行",
  田庄: "农舍",
  林场: "木场",
  石场: "料棚",
  驿路: "驿舍",
};
export type Building = {
  id: string;
  xyz: Point;
  angle: number;
  heading: number;
  w: number;
  d: number;
  h: number;
  model: string;
  district: number;
  age: number;
  entry: number;
  landmark: boolean;
};
function curtain(m: History) {
  const { innerCost: cost, wallLimit: limit, t, network } = m;
  const wall: [number, number, number, number][] = [],
    buffer = new Uint8Array(N),
    gates: number[] = [],
    towers: number[] = [],
    coverage = new Uint8Array(N);
  const boundary = cells.filter((i) => cost[i] <= limit);
  const mask = new Uint8Array(N);
  for (const i of boundary) mask[i] = 1;
  // Remove enclosed raster holes and one-cell notches before deriving the old perimeter.
  for (let s = 0; s < 3; s++) {
    const src = mask.slice();
    for (const i of cells)
      if (!t.water[i] && inside(X(i), Y(i), 1)) {
        const n = near.filter((d) => src[i + d]).length;
        if (n >= 5) mask[i] = 1;
        if (n <= 2) mask[i] = 0;
      }
  }
  if (!m.q.fortify)
    return {
      wall,
      buffer,
      gates,
      towers,
      coverage,
      mask: new Uint8Array(N),
      coveragePct: 0,
    };
  // Preserve historic trunk crossings. Later lanes must use a gate when possible.
  const perimeter = { mask, doors: [] as number[] };
  const crossingCells = new Set<number>();
  network.fill(0);
  for (const r of [...m.roads].sort(
    (a, b) => +(a.kind === "坊巷") - +(b.kind === "坊巷") || a.age - b.age,
  )) {
    const crosses = r.cells.some(
      (p, j) => j && mask[p] !== mask[r.cells[j - 1]],
    );
    if (
      crosses &&
      perimeter.doors.length &&
      (r.kind === "坊巷" || r.age === 3)
    ) {
      const { prev } = travel(
        t,
        [r.from],
        network,
        r.to,
        undefined,
        true,
        perimeter,
      );
      if (prev[r.to] >= 0) {
        const path = [r.to];
        while (path.at(-1) !== r.from) path.push(prev[path.at(-1)!]);
        if (path.length < r.cells.length * 3 + 8) r.cells = path.reverse();
      }
    }
    for (const [j, i] of r.cells.entries()) {
      network[i] = 1;
      if (!j || mask[i] === mask[r.cells[j - 1]]) continue;
      const p = mask[i] ? i : r.cells[j - 1];
      if (perimeter.doors.every((g) => dist(g, p) > 2.3))
        perimeter.doors.push(p);
      crossingCells.add(i);
      crossingCells.add(r.cells[j - 1]);
    }
  }
  gates.push(...perimeter.doors);
  const rims: number[] = [],
    traffic = new Uint8Array(N);
  for (const r of m.roads)
    if (r.kind !== "坊巷") for (const i of r.cells) traffic[i] = 1;
  for (const i of cells)
    if (mask[i])
      for (const e of near.slice(0, 4))
        if (!mask[i + e] || !inside(X(i), Y(i), 1)) {
          if (!inside(X(i), Y(i), 1)) continue;
          const a = X(i + e) - X(i),
            b = Y(i + e) - Y(i),
            x = X(i) + a * 0.5,
            y = Y(i) + b * 0.5;
          const gap = crossingCells.has(i) || crossingCells.has(i + e);
          if (!gap) {
            wall.push([x - b * 0.5, y + a * 0.5, x + b * 0.5, y - a * 0.5]);
            rims.push(i);
          }
          buffer[i] = buffer[i + e] = 1;
        }
  const approaches = cells.filter(
    (i) => traffic[i] && !mask[i] && !t.water[i] && dist(i, m.core) < 55,
  );
  const points = [
    ...new Set([
      ...rims,
      ...cells.filter(
        (i) =>
          mask[i] && t.z[i] > t.z[m.core] + 2 && i % 3 === 0 && !network[i],
      ),
    ]),
  ].filter((i) => !t.water[i] && !network[i] && t.slope[i] < 0.32);
  // Greedy marginal coverage over the historic approaches, with terrain occlusion.
  const visible = new Map(
    points.map((i) => [
      i,
      approaches.filter((j) => dist(i, j) < 33 && sight(t, i, j, 13)),
    ]),
  );
  for (let n = 0; n < 2 * m.q.fortify + 1; n++) {
    const p = best(points, (i) =>
      towers.some((k) => dist(k, i) < 7)
        ? -Infinity
        : visible.get(i)!.filter((j) => !coverage[j]).length + 0.06 * t.z[i],
    );
    if (p < 0) break;
    towers.push(p);
    for (const j of cells)
      if (dist(p, j) < 33 && sight(t, p, j, 13)) coverage[j] = 1;
  }
  const coveragePct = round(
    (100 * approaches.filter((i) => coverage[i]).length) /
      max(1, approaches.length),
  );
  return { wall, buffer, gates, towers, coverage, mask, coveragePct };
}
export function build(q: Settings, base?: Land) {
  const m = history(q, base),
    t = m.t,
    f = curtain(m),
    { sites, roads, network } = m;
  const rand = randFor(q.seed ^ 8723),
    occupied = new Uint8Array(N),
    buildings: Building[] = [];
  const street = new Uint8Array(N),
    since = new Uint8Array(N).fill(5);
  const districts = new Int16Array(N).fill(-1),
    patch = new Uint8Array(N).fill(5);
  const blocks = new Map<number, Polygon[]>();
  for (const r of roads)
    for (const i of r.cells) {
      since[i] = min(r.age, since[i]);
      street[i] = max(
        street[i],
        r.kind === "坊巷" ? 1 : r.kind === "驿道" ? 3 : 2,
      );
    }
  const nodes = cells.filter((i) => network[i]);
  const roadsides = nodes
    .filter((i) => !t.water[i] && inside(X(i), Y(i), 2))
    .map((i) => {
      const possible = roads.filter((r) => r.cells.includes(i));
      const trunk = possible.sort(
        (a, b) => a.age - b.age || +(a.kind === "坊巷") - +(b.kind === "坊巷"),
      )[0];
      const k = trunk.cells.indexOf(i),
        u = trunk.cells[max(0, k - 2)],
        v = trunk.cells[min(trunk.cells.length - 1, k + 2)];
      const a = Math.atan2(Y(v) - Y(u), X(v) - X(u));
      return { i, a };
    });
  // Anchors compete over walkable land. New districts can occupy only unclaimed ground.
  const fields = sites.map((s) =>
    s.role === "驿路"
      ? null
      : travel(t, [s.cell], network, -1, undefined, false).cost,
  );
  const influence = (s: Site) =>
    s.outer
      ? s.role === "渡口"
        ? 10
        : 7
      : s.role === "起源"
        ? 17
        : s.role === "民坊"
          ? 14
          : 12;
  const population = q.demand / 100;
  const density = Float32Array.from(cells, () => rand());
  for (let age = 0; age < 4; age++) {
    const limit = [11, 21, 31, 60][age] * Math.sqrt(population);
    for (const i of cells) {
      if (
        districts[i] >= 0 ||
        !inside(X(i), Y(i), 2) ||
        t.water[i] ||
        t.slope[i] > 0.26 ||
        t.wet[i] > 0.8
      )
        continue;
      let top = Infinity,
        found = -1;
      for (const [j, s] of sites.entries()) {
        if (
          s.age > age ||
          !fields[j] ||
          (!s.outer && m.travelTime[i] > limit && dist(i, s.cell) > 5)
        )
          continue;
        const v =
          fields[j]![i] /
          (influence(s) *
            (0.71 + 0.15 * (age - s.age)) *
            Math.sqrt(population));
        if (v <= 1 && v < top) {
          top = v;
          found = j;
        }
      }
      if (found !== -1) {
        districts[i] = found;
        patch[i] = age;
      }
    }
  }
  // Bounds are inflated by a half metre and tested against road segments and earlier houses.

  function keys(p: Polygon) {
    const x = p.map((v) => v[0]),
      y = p.map((v) => v[1]),
      ids: number[] = [];
    for (
      let i = Math.floor(min(...x) / 36);
      i <= Math.floor(max(...x) / 36);
      i++
    )
      for (
        let j = Math.floor(min(...y) / 36);
        j <= Math.floor(max(...y) / 36);
        j++
      )
        ids.push(i + 64 * j);
    return ids;
  }
  function mark(p: Polygon) {
    for (const id of keys(p)) {
      if (!blocks.has(id)) blocks.set(id, []);
      blocks.get(id)!.push(p);
    }
  }
  function segment(a: number, b: number, w: number) {
    const p = point(a),
      r = point(b);
    mark(
      rect(
        [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, 0],
        Math.atan2(r[1] - p[1], r[0] - p[0]),
        S * dist(a, b) + 0.55,
        w,
      ),
    );
  }
  const links = new Set<string>();
  for (const r of roads)
    for (let j = 1; j < r.cells.length; j++) {
      const a = r.cells[j - 1],
        b = r.cells[j],
        k = min(a, b) + "/" + max(a, b);
      if (!links.has(k)) segment(a, b, street[a] * 1.7 + 1.6);
      links.add(k);
    }
  for (const [x, y, u, v] of f.wall)
    mark(
      rect(
        [((x + u) * S) / 2, ((y + v) * S) / 2, 0],
        Math.atan2(v - y, u - x),
        S + 0.2,
        4,
      ),
    );
  for (const p of f.towers) mark(rect(point(p), 0, 10, 10));
  function place(
    i: number,
    a: number,
    offset: number,
    w: number,
    d: number,
    age: number,
    site = -1,
  ) {
    const x = X(i) * S + offset * Math.sin(a) * -1,
      y = Y(i) * S + offset * Math.cos(a),
      k = at(x / S, y / S);
    if (
      (site >= 0 && sites[site].age < since[i]) ||
      !inside(x / S, y / S, 2) ||
      t.water[k] ||
      t.slope[k] > 0.22 ||
      t.wet[k] > 0.78
    )
      return false;
    const j = site >= 0 ? site : districts[k],
      s = sites[j];
    if (
      !s ||
      s.age > age ||
      (site < 0 && (age < patch[k] || age < since[i])) ||
      (site < 0 && age === 2 && !s.outer && !f.mask[k] && q.fortify > 0)
    )
      return false;
    const poly = rect([x, y, 0], a, w + 1.2, d + 1.2),
      vs = poly.map(([u, v]) => at(u / S, v / S));
    if (vs.some((k) => t.water[k] || t.slope[k] > 0.31)) return false;
    const z = vs.map((i) => t.z[i]);
    if (
      max(...z) - min(...z) > 3.2 ||
      keys(poly).some((id) => blocks.get(id)?.some((p) => overlaps(p, poly)))
    )
      return false;
    const landmark = site >= 0;
    let model = uses[s.role];
    if (landmark && s.role === "起源")
      model = { trade: "会馆", sect: "祖殿", clan: "祖祠", pass: "关署" }[
        q.culture
      ];
    if (!landmark) {
      const v = rand();
      if (s.role === "起源" || s.role === "宗祠" || s.role === "山门")
        model = v < 0.65 ? "民居" : q.culture === "trade" ? "商铺" : "厢房";
      else if (s.role === "驻防") model = v < 0.55 ? "营房" : "民居";
      else if (s.outer) model = v < 0.55 ? "农舍" : model;
      else if (v < 0.36) model = "民居";
      else if (s.role === "集市" && v > 0.84) model = "客栈";
    }
    mark(poly);
    occupied[k] = 1;
    for (const v of vs) occupied[v] = 1;
    buildings.push({
      id: "h" + buildings.length,
      xyz: [x, y, t.z[k]],
      angle: a,
      heading: (540 - (a * 180) / Math.PI) % 360,
      w,
      d,
      h: landmark ? 16 : 4 + round(rand() * 3) * 2,
      model,
      district: j,
      age,
      entry: i,
      landmark,
    });
    return true;
  }
  for (let age = 0; age < 4; age++) {
    for (const [j, s] of sites.entries()) {
      if (s.age !== age || s.role === "驿路") continue;
      const options = roadsides
        .filter((k) => since[k.i] <= age && dist(s.cell, k.i) < 6)
        .sort((u, v) => dist(s.cell, u.i) - dist(s.cell, v.i));
      outer: for (const [w, d] of [
        [23, 16],
        [16, 12],
        [10, 9],
      ])
        for (const { i, a } of options)
          for (const b of [a, a + Math.PI])
            if (place(i, b, 5 + d / 2, w, d, age, j)) break outer;
    }
    const sorted = roadsides
      .filter(({ i }) => since[i] <= age)
      .sort((a, b) => density[a.i] - density[b.i]);
    for (const { i, a } of sorted) {
      for (const side of [0, Math.PI]) {
        const b = side + a;
        const out = at(X(i) - Math.sin(b), Y(i) + Math.cos(b));
        if (districts[out] < 0 || patch[out] > age) continue;
        const district = sites[districts[out]];
        const rate = district.outer ? 0.21 : 0.51 + 0.085 * age;
        if (rand() > rate * population) continue;
        const depth = 7 + rand() * 5;
        place(i, b, depth / 2 + 4.5 + rand() * 2, 7 + rand() * 6, depth, age);
      }
    }
  }
  // Connected cropland, timber plots and quarry benches expand from their respective depots.
  const resource = new Uint8Array(N);
  for (const [which, seed] of m.resourceIds.slice(0, 3).entries()) {
    const ranked = new Set([seed]),
      seen = new Set<number>();
    let count = 0;
    const score = (i: number) =>
      (which === 0
        ? t.soil[i]
        : which === 1
          ? t.timber[i]
          : min(0.25, t.slope[i]) * 3) *
        9 -
      dist(seed, i) +
      density[i] * 1.7;
    while (ranked.size && count < [round(160 * population), 100, 38][which]) {
      const i = best([...ranked], score);
      ranked.delete(i);
      seen.add(i);
      if (
        !inside(X(i), Y(i), 2) ||
        dist(i, seed) > 17 ||
        t.water[i] ||
        f.mask[i] ||
        resource[i]
      )
        continue;
      if (
        !occupied[i] &&
        !network[i] &&
        !f.buffer[i] &&
        t.wet[i] < 0.74 &&
        t.slope[i] < [0.12, 0.43, 0.52][which] &&
        (districts[i] < 0 || sites[districts[i]].outer)
      ) {
        resource[i] = which + 1;
        count++;
      }
      for (const k of near.slice(0, 4)) if (!seen.has(i + k)) ranked.add(i + k);
    }
  }
  return { m, f, districts, patch, resource, buildings, since };
}
export type Town = ReturnType<typeof build>;
