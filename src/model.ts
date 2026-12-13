export type Point = [number, number, number];
export type Polygon = Point[];
export type Kind = "island" | "axis" | "river" | "organic";
export const names = {
  island: "天星环岛",
  axis: "中轴坊城",
  river: "双岸水城",
  organic: "山麓古镇",
};
export const uses = ["商市", "民居", "礼制", "园林"] as const;
export interface Recipe {
  zones?: Record<string, (typeof uses)[number]>;
  kind: Kind;
  seed: number;
  size: number;
  divisions: number;
  density: number;
  setback: number;
  relief: number;
  green: number;
}
export function preset(kind: Kind): Recipe {
  return {
    kind,
    seed: kind === "island" ? 23656 : 1729,
    size: kind === "island" ? 1080 : 540,
    divisions: kind === "organic" ? 7 : 6,
    density: 0.82,
    setback: 2,
    relief: kind === "organic" ? 32 : 4,
    green: 0.12,
  };
}
export type RoadType = "街巷" | "主街" | "桥" | "城门" | "港道";
export type Road = {
  id: string;
  from: string;
  to: string;
  path: Point[];
  width: number;
  kind: RoadType;
};
export type Block = { id: string; ring: Polygon; zone: string; access: number };
export type House = {
  id: string;
  asset: string;
  block: string;
  pos: Point;
  angle: number;
  width: number;
  depth: number;
  height: number;
  scale: Point;
  road: string;
  plot: Polygon;
};
export type City = {
  recipe: Recipe;
  outline: Polygon;
  water: Polygon[];
  walls: Point[][];
  reserve: { center: Point; radius: number }[];
  nodes: Record<string, Point>;
  gates: string[];
  roads: Road[];
  blocks: Block[];
  houses: House[];
};
export const tau = 2 * Math.PI;
export const randFor = (seed: number) => () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
export function valid(q: Recipe) {
  if (
    q.zones &&
    Object.entries(q.zones).some(
      ([k, v]) => !/^b[0-9]{1,3}$/.test(k) || !uses.includes(v),
    )
  )
    throw Error("分区无效");
  if (typeof q.kind !== "string" || !Object.hasOwn(names, q.kind))
    throw Error("未知城市类型");
  for (const [key, min, max, integer] of [
    ["seed", 0, 4294967295, true],
    ["size", 360, 900, true],
    ["divisions", 4, 10, true],
    ["density", 0.2, 1, false],
    ["green", 0, 0.4, false],
    ["setback", 1, 6, false],
    ["relief", 0, 65, false],
  ] as const) {
    const x = q[key];
    if (key === "size" && q.kind === "island" && x === 1080) continue;
    if (
      !Number.isFinite(x) ||
      x < min ||
      x > max ||
      (integer && !Number.isInteger(x))
    )
      throw Error("参数越界 " + key);
  }
}
export function empty(recipe: Recipe): City {
  return {
    recipe: { ...recipe },
    nodes: {},
    outline: [],
    walls: [],
    water: [],
    reserve: [],
    gates: [],
    roads: [],
    blocks: [],
    houses: [],
  };
}
export const distance = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const length = (points: Point[]) =>
  points.slice(1).reduce((l, b, i) => l + distance(points[i], b), 0);
export const between = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export function shift(p: Point, a: number, u: number, v = 0): Point {
  return [
    p[0] + u * Math.cos(a) - v * Math.sin(a),
    p[1] + u * Math.sin(a) + v * Math.cos(a),
    p[2],
  ];
}
export function rect(p: Point, a: number, w: number, d: number): Polygon {
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, v]) => shift(p, a, (u * w) / 2, (v * d) / 2));
}
export const footprint = (b: House) => rect(b.pos, b.angle, b.width, b.depth);
export const heading = (b: House) =>
  (180 - (((b.angle * 180) / Math.PI) % 360) + 360) % 360;
export const pairs = (p: Polygon) =>
  p.map((a, i) => [a, p[(i + 1) % p.length]] as const);
export const center = (p: Polygon): Point =>
  p.reduce<Point>(
    (m, a) => [
      m[0] + a[0] / p.length,
      m[1] + a[1] / p.length,
      m[2] + a[2] / p.length,
    ],
    [0, 0, 0],
  );
export const side = (p: Point, a: Point, b: Point) =>
  (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
export function inside(p: Point, ring: Polygon) {
  return pairs(ring).every(([a, b]) => side(p, a, b) >= -1e-5);
}
// Separating axis test for convex footprints, allowing shared parcel edges.
export function overlaps(a: Polygon, b: Polygon) {
  return [a, b].every((poly, i) =>
    pairs(poly).every(([x, y]) =>
      (i ? a : b).some((p) => side(p, x, y) > 1e-5),
    ),
  );
}
export function road(
  c: City,
  from: string,
  to: string,
  width: number,
  kind: RoadType,
  path = [c.nodes[from], c.nodes[to]],
) {
  const e = { id: "e" + c.roads.length, from, to, path, width, kind };
  c.roads.push(e);
  return e;
}
export function shortest(c: City, starts: string[]) {
  const adj = new Map<string, Road[]>(),
    dist: Record<string, number> = {},
    via: Record<string, Road> = {};
  const todo = new Set(Object.keys(c.nodes));
  for (const id of todo) {
    adj.set(id, []);
    dist[id] = Infinity;
  }
  for (const e of c.roads) {
    adj.get(e.from)!.push(e);
    adj.get(e.to)!.push(e);
  }
  for (const id of starts) dist[id] = 0;
  while (todo.size) {
    let id = "",
      best = Infinity;
    for (const k of todo)
      if (dist[k] < best) {
        id = k;
        best = dist[k];
      }
    if (!id) break;
    todo.delete(id);
    for (const e of adj.get(id)!) {
      const other = e.from === id ? e.to : e.from,
        d = best + length(e.path);
      if (d < dist[other]) {
        dist[other] = d;
        via[other] = e;
      }
    }
  }
  return { dist, via };
}
export function route(c: City, a: string, b: string) {
  const { dist, via } = shortest(c, [a]),
    ids: string[] = [];
  let p = b;
  while (p !== a && via[p]) {
    const e = via[p];
    ids.push(e.id);
    p = e.from === p ? e.to : e.from;
  }
  return { ids, distance: dist[b] };
}
