import {
  type City,
  type Point,
  type Polygon,
  type Road,
  type Recipe,
  empty,
  center,
  randFor,
  road,
  valid,
  shortest,
  route,
  between,
  pairs,
  rect,
  overlaps,
  shift,
  distance,
} from "./model";
import { island } from "./island";
export { preset, names } from "./model";
const { sin, cos, abs, hypot, PI } = Math;
export function height(q: Recipe, x: number, y: number) {
  if (q.kind === "island") return 6;
  const u = x / q.size,
    v = y / q.size,
    t = q.seed % 37;
  if (q.kind === "river") return 6 + q.relief * (0.5 + v);
  return (
    6 +
    q.relief *
      (0.57 +
        0.69 * v +
        0.13 * sin(8 * u + t) * cos(4 * v) +
        0.08 * cos(9 * v + 4 * u))
  );
}
// Keep the half-plane nearer to the generator a than b.
function clip(p: Polygon, a: Point, b: Point): Polygon {
  const f = ([x, y]: Point) =>
    (x - (a[0] + b[0]) / 2) * (a[0] - b[0]) +
    (y - (a[1] + b[1]) / 2) * (a[1] - b[1]);
  const out: Polygon[] = [];
  for (const [u, v] of pairs(p)) {
    const i = f(u),
      j = f(v);
    if (i >= 0) out.push([u]);
    if (i < 0 !== j < 0) out.push([between(u, v, i / (i - j))]);
  }
  return out.flat();
}
function partition(q: Recipe, rand: () => number) {
  const n = q.divisions,
    h = q.size / 2,
    k = q.size / n;
  const xy = (x: number, y: number): Point => [x, y, height(q, x, y)];
  const box = rect([0, 0, 0], 0, 2 * h, 2 * h),
    water: Polygon[] = [],
    cells: Polygon[] = [],
    bridges: Polygon[] = [];
  let outline = box;
  if (q.kind === "organic") {
    // Clip the town perimeter at four independent distances from its corners.
    outline = pairs(box).flatMap(([a, b]) => [
      between(a, b, 0.09 + rand() * 0.17),
      between(a, b, 0.77 + rand() * 0.15),
    ]);
    // Jittered generators, then one damped Lloyd relaxation toward each cell centre.
    let seeds = Array.from({ length: n * n }, (_, i) =>
      xy(
        -h + k * ((i % n) + 0.08 + rand() * 0.84),
        -h + k * (Math.floor(i / n) + 0.08 + rand() * 0.84),
      ),
    );
    const tessellate = () =>
      seeds.map((a) =>
        seeds.reduce((p, b) => (a === b ? p : clip(p, a, b)), outline),
      );
    seeds = tessellate().flatMap((p, i) =>
      p.length >= 3 ? [between(seeds[i], center(p), 0.32)] : [],
    );
    for (const cell of tessellate())
      if (cell.length >= 3) cells.push(cell.map(([x, y]) => xy(x, y)));
  } else {
    const river = q.kind === "river",
      phase = rand() * 2 * PI;
    const mid = Math.floor(n / 2),
      x0 = Array.from({ length: n + 1 }, (_, i) =>
        i === mid
          ? 0
          : i === 0
            ? -h
            : i === n
              ? h
              : ((i - mid) * h) / (i < mid ? mid : n - mid) +
                (rand() - 0.5) * 0.36 * k,
      );
    const ys = Array.from({ length: n + 1 }, (_, i) =>
      i === 0
        ? -h
        : i === n
          ? h
          : i === mid
            ? 0
            : ((i - mid) * h) / (i < mid ? mid : n - mid) +
              (rand() - 0.5) * 0.29 * k,
    );
    const bands = ys.map((y, j) => {
      if (!river) return x0.map((x) => xy(x, y));
      const east =
          h *
          (0.19 * sin((7 * y) / q.size + phase) +
            0.085 * sin((13 * y) / q.size + phase / 2)),
        half = h * 0.078;
      const bank = (s: number) => xy(east + s * half, y);
      const row = x0.flatMap((x) =>
        x === 0
          ? [bank(-1), bank(1)]
          : [xy(x + (east + Math.sign(x) * half) * (1 - abs(x) / h), y)],
      );
      if (j % 3 === 1 || j === n - 1) bridges.push([row[mid], row[mid + 1]]);
      return row;
    });
    for (let j = 0; j < n; j++)
      for (let i = 0; i < bands[j].length - 1; i++) {
        const p = [
          bands[j][i],
          bands[j][i + 1],
          bands[j + 1][i + 1],
          bands[j + 1][i],
        ];
        if (river && i === mid) water.push(p);
        else cells.push(p);
      }
  }
  return { cells, water, bridges, box, outline };
}
export function generate(input: Recipe): City {
  valid(input);
  if (input.kind === "island") return island({ ...input, size: 1080 });
  const q = { ...input },
    rand = randFor(q.seed),
    c = empty(q),
    { cells, water, bridges, box, outline } = partition(q, rand);
  c.water = water;
  c.outline = outline.map(([x, y]) => [x, y, height(q, x, y)]);
  const lookup = new Map<string, string>(),
    edges = new Map<string, Road>(),
    sides: Road[][] = [];
  function node(p: Point) {
    const key = p
      .slice(0, 2)
      .map((x) => Math.round(x * 1e6))
      .join(",");
    if (!lookup.has(key)) {
      const id = "v" + lookup.size;
      lookup.set(key, id);
      c.nodes[id] = p;
    }
    return lookup.get(key)!;
  }
  function connect(a: Point, b: Point, bridge = false) {
    const u = node(a),
      v = node(b),
      key = [u, v].sort().join("/");
    let e = edges.get(key);
    if (!e) {
      const path = bridge
        ? [a, between(a, b, 0.35), between(a, b, 0.65), b]
        : [a, b];
      if (bridge)
        for (const i of [1, 2])
          path[i][2] += Math.min(1.25, distance(a, b) * 0.03);
      e = road(c, u, v, bridge ? 9 : 4, bridge ? "桥" : "街巷", path);
      edges.set(key, e);
    }
    return e;
  }
  for (const [i, ring] of cells.entries()) {
    c.blocks.push({ id: "b" + i, ring, zone: "民居", access: 0 });
    sides.push(pairs(ring).map(([a, b]) => connect(a, b)));
  }
  for (const [a, b] of bridges) connect(a, b, true);
  const h = q.size / 2;
  for (const [i, [a, b]] of pairs(box).entries()) {
    const mid = between(a, b, 0.5),
      onX = i % 2 === 1;
    const boundary = Object.keys(c.nodes).filter(
      (id) => abs(c.nodes[id][onX ? 0 : 1] - mid[onX ? 0 : 1]) < 1e-5,
    );
    const gate = boundary.sort(
      (x, y) => distance(c.nodes[x], mid) - distance(c.nodes[y], mid),
    )[0];
    if (!c.gates.includes(gate)) c.gates.push(gate);
  }
  // Select through streets by actual shortest paths between entrances.
  const trunk = new Set<string>();
  for (let i = 0; i < 2; i++)
    for (const id of route(c, c.gates[i], c.gates[i + 2]).ids) trunk.add(id);
  const boundaries = new Set<Road>();
  for (const group of sides)
    for (const e of group)
      if (boundaries.has(e)) boundaries.delete(e);
      else boundaries.add(e);
  for (const e of c.roads)
    if (e.kind !== "桥") {
      const a = c.nodes[e.from],
        b = c.nodes[e.to];
      if (trunk.has(e.id)) {
        e.kind = "主街";
        e.width = 10;
      }
      if (q.kind !== "river" && boundaries.has(e)) {
        const gap = Math.min(0.4, 7 / distance(a, b));
        c.walls.push([
          between(a, b, c.gates.includes(e.from) ? gap : 0),
          between(a, b, c.gates.includes(e.to) ? 1 - gap : 1),
        ]);
      }
    }
  const { dist } = shortest(c, c.gates);
  const parks = randFor(q.seed ^ 0x5037);
  const civic = c.blocks
    .map((b, i) => ({ i, d: distance(center(b.ring), [0, h * 0.32, 10]) }))
    .sort((a, b) => a.d - b.d)[0].i;
  for (const [i, b] of c.blocks.entries()) {
    b.access = Math.min(...b.ring.map((p) => dist[node(p)]));
    const slope = Math.max(
      ...pairs(b.ring).map(
        ([a, b]) => abs(a[2] - b[2]) / (distance(a, b) || 1),
      ),
    );
    b.zone =
      slope > 0.205
        ? "山林"
        : i === civic
          ? "礼制"
          : parks() < q.green
            ? "园林"
            : sides[i].some((e) => e.kind === "主街") ||
                b.access < q.size * 0.16
              ? "商市"
              : "民居";
    if (b.zone !== "山林" && q.zones?.[b.id]) b.zone = q.zones[b.id];
    if (!b.zone.endsWith("林")) populate(c, i, sides[i]);
  }
  return c;
}
// Recursively split street frontage. Use separate streams per block so a local edit does not reshuffle neighbours.
function populate(c: City, index: number, edges: Road[]) {
  const q = c.recipe,
    b = c.blocks[index],
    rand = randFor(q.seed + 7919 * index);
  const publicHall = b.zone === "礼制",
    commercial = b.zone === "商市";
  const made: Polygon[] = [],
    intervals: { u: number; v: number }[] = [];
  const min = publicHall ? 24 : commercial ? 11 : 14;
  function split(u: number, v: number) {
    if (v - u < min) return;
    if (v - u < min * 2.18) {
      intervals.push({ u, v });
      return;
    }
    const m = u + (v - u) * (0.46 + rand() * 0.08);
    split(u, m);
    split(m, v);
  }
  const border = pairs(b.ring).map(([a, z], i) => {
    const dir = Math.atan2(z[1] - a[1], z[0] - a[0]),
      off = edges[i].width / 2 + q.setback;
    return {
      a,
      dir,
      edge: edges[i],
      len: hypot(z[0] - a[0], z[1] - a[1]),
      p: shift(a, dir, 0, off),
    };
  });
  for (const { a, dir, edge, len } of [...border].sort(
    (a, b) => b.edge.width - a.edge.width || b.len - a.len,
  )) {
    intervals.length = 0;
    split(3, len - 3);
    for (const { u, v } of intervals) {
      const chance = rand(),
        type = rand(),
        depth = publicHall ? 16 : commercial ? 9 + rand() * 3 : 10 + rand() * 4;
      const width = Math.min(v - u - 1, publicHall ? 23 : commercial ? 14 : 16);
      if (chance > q.density) continue;
      const p = shift(
        a,
        dir,
        (u + v) / 2,
        edge.width / 2 + q.setback + depth / 2 + 0.4,
      );
      p[2] = height(q, p[0], p[1]);
      const plot = rect(p, dir, width + 0.7, depth + 0.7);
      if (
        !plot.every((v) =>
          border.every(
            (s) =>
              (v[0] - s.p[0]) * -Math.sin(s.dir) +
                (v[1] - s.p[1]) * Math.cos(s.dir) >=
              -1e-7,
          ),
        )
      )
        continue;
      if (made.some((other) => overlaps(plot, other))) continue;
      const heights = plot.map(([x, y]) => height(q, x, y));
      if (Math.max(...heights) - Math.min(...heights) > 2.6) continue;
      made.push(plot);
      const asset = publicHall
        ? "hall"
        : commercial
          ? type < 0.7
            ? "shop"
            : "teahouse"
          : type < 0.8
            ? "house"
            : "pavilion";
      c.houses.push({
        id: b.id + "-" + made.length,
        asset,
        block: b.id,
        pos: p,
        angle: dir,
        width,
        depth,
        height: publicHall ? 19 : commercial ? 11 : 7,
        scale: [1, 1, 1],
        road: edge.id,
        plot,
      });
    }
  }
}
