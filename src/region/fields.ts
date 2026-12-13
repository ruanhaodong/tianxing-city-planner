import {
  type Land,
  type Basin,
  at,
  inside,
  X,
  Y,
  W,
  H,
  N,
  S,
  cells,
  travel,
} from "../growth/terrain";

export const flows = [
  "双向通行",
  "仅东西通行",
  "仅南北通行",
  "无过境交通",
] as const;
export type Recipe = {
  seed: number;
  basin: Basin;
  relief: number;
  flow: number;
  trade: number;
  farm: number;
  spacing: number;
  pin?: number;
};
export const initial: Recipe = {
  seed: 1729,
  basin: "foothill",
  relief: 190,
  flow: 0,
  trade: 100,
  farm: 100,
  spacing: 390,
};
export function check(q: Recipe) {
  const ranges = {
    seed: [0, 999999],
    relief: [60, 320],
    flow: [0, 3],
    trade: [0, 180],
    farm: [0, 180],
    spacing: [240, 550],
  };
  for (const [k, [lo, hi]] of Object.entries(ranges)) {
    const n = q[k as keyof typeof ranges];
    if (!Number.isInteger(n) || n < lo || n > hi)
      throw Error("规划参数超出范围 · " + k);
  }
  if (!["foothill", "delta", "gorge"].includes(q.basin))
    throw Error("未知地貌");
  if (
    q.pin !== undefined &&
    (!Number.isInteger(q.pin) || q.pin < 0 || q.pin >= N)
  )
    throw Error("无效选址");
}
export const names = {
  build: "建设适宜度",
  water: "淡水可达性",
  farm: "耕作潜力",
  forest: "木材潜力",
  stone: "石材潜力",
  fish: "渔业潜力",
  access: "交通便利度",
  hub: "交通集散潜力",
  fitness: "聚落适宜度",
  pressure: "扩张潜力",
};
export type Layer = keyof typeof names;
export const field = (f: (i: number) => number) =>
  Float32Array.from(cells, (i) => Math.min(1, Math.max(0, f(i))));
// Summarise the usable hinterland on the same river bank. Water and the far bank do not contribute.
export function local(t: Land, v: Float32Array, r: number) {
  const side = (i: number) => X(i) < t.course[Y(i)][0];
  const sums = [new Float64Array(N), new Float64Array(N)];
  for (const [s, a] of sums.entries()) {
    const get = (x: number, y: number): number =>
      x < 0 || y < 0 ? 0 : a[at(x, y)];
    for (const i of cells) {
      const x = X(i),
        y = Y(i);
      a[i] =
        get(x - 1, y) +
        get(x, y - 1) -
        get(x - 1, y - 1) +
        (!t.water[i] && +side(i) === s ? v[i] : 0);
    }
  }
  return field((i) => {
    if (t.water[i]) return 0;
    const a = sums[+side(i)];
    const get = (x: number, y: number): number =>
      x < 0 || y < 0 ? 0 : a[at(Math.min(W - 1, x), Math.min(H - 1, y))];
    const x = X(i),
      y = Y(i),
      u = x - r - 1,
      b = y - r - 1;
    return (
      (get(x + r, y + r) - get(u, y + r) - get(x + r, b) + get(u, b)) /
      (2 * r + 1) ** 2
    );
  });
}
export function nature(t: Land) {
  const shore = cells.filter((i) => !t.water[i] && t.bank[i] <= 1.05);
  const inland = travel(t, shore, undefined, -1, undefined, false).cost;
  const water = field((i) => Math.exp(-inland[i] / 26));
  const build = field((i) =>
    t.water[i]
      ? 0
      : Math.exp(-((t.slope[i] / 0.178) ** 2)) * (1 - t.wet[i]) ** 1.65,
  );
  const farm = field((i) => t.soil[i] * (1 - 0.35 * t.timber[i]));
  const forest = field((i) => t.timber[i] * Math.exp(-t.slope[i] * 1.2));
  const stone = field((i) =>
    t.water[i]
      ? 0
      : (1 - t.soil[i]) *
        (1 - 0.7 * t.timber[i]) *
        Math.min(1, t.z[i] / 26) *
        Math.exp(-(((t.slope[i] - 0.32) / 0.34) ** 2)),
  );
  const fish = field(
    (i) => Math.exp(-inland[i] / 6) * Math.min(1, 0.44 + t.course[Y(i)][1] / 8),
  );
  return { build, water, farm, forest, stone, fish };
}
export type Route = {
  kind: "东西通道" | "南北通道" | "聚落连接";
  path: number[];
  metres: number;
};
export function trace(
  prev: Int32Array,
  end: number,
  kind: Route["kind"],
): Route {
  const path: number[] = [];
  let metres = 0;
  for (let i = end; i >= 0; i = prev[i]) {
    if (path.length >= N) throw Error("路径循环");
    const j = prev[i];
    if (j >= 0) metres += S * Math.hypot(X(i) - X(j), Y(i) - Y(j));
    path.push(i);
  }
  return { kind, path: path.reverse(), metres: Math.round(metres) };
}
// External corridors are chosen before settlements. Entry regions are broad windows, not fixed nodes.
export function corridors(t: Land, q: Recipe) {
  const roads: Route[] = [],
    mask = new Uint8Array(N);
  for (const axis of [1, 2]) {
    if (q.flow !== 0 && q.flow !== axis) continue;
    const ew = axis === 1,
      along = ew ? X : Y,
      cross = ew ? Y : X,
      span = ew ? H : W,
      last = ew ? W - 1 : H - 1;
    function terminal(n: number) {
      const cost = (i: number) =>
        t.slope[i] * 70 +
        t.wet[i] * 8 +
        t.z[i] * 0.25 +
        Math.abs(cross(i) - span * 0.5) * 0.22;
      return cells
        .filter(
          (i) =>
            along(i) === n &&
            cross(i) > span * 0.22 &&
            cross(i) < span * 0.78 &&
            !t.water[i] &&
            t.bank[i] > 2,
        )
        .sort((a, b) => cost(a) - cost(b))[0];
    }
    const a = terminal(0),
      b = terminal(last);
    if (a === undefined || b === undefined)
      throw Error("此地图缺少可通行的边界");
    const search = travel(t, [a], mask, b);
    let route = trace(search.prev, b, ew ? "东西通道" : "南北通道");
    // Two diagonal edges may intersect between samples. Require a shared land node.
    if (roads.length && !route.path.some((i) => mask[i] && !t.water[i])) {
      const reverse = travel(t, [b], mask);
      const score = (i: number) => search.cost[i] + reverse.cost[i];
      const j = roads[0].path
        .filter((i) => !t.water[i])
        .sort((a, b) => score(a) - score(b))[0];
      const left = trace(search.prev, j, route.kind),
        right = trace(reverse.prev, j, route.kind);
      route = {
        kind: route.kind,
        path: left.path.concat(right.path.reverse().slice(1)),
        metres: left.metres + right.metres,
      };
    }
    if (route.path[0] !== a) throw Error("外部通道不可达");
    for (const i of route.path) mask[i] = 1;
    roads.push(route);
  }
  const costs = roads.map(
    (r) =>
      travel(
        t,
        r.path.filter((i) => !t.water[i]),
      ).cost,
  );
  const access = field((i) =>
    t.water[i] ? 0 : Math.exp(-Math.min(...costs.map((c) => c[i])) / 12),
  );
  const hub = field((i) =>
    t.water[i] ? 0 : costs.reduce((v, c) => v + Math.exp(-c[i] / 9), 0) / 2,
  );
  return { mask, roads, access, hub };
}
export function allowed(t: Land, i: number) {
  return (
    inside(X(i), Y(i), 9) &&
    !t.water[i] &&
    t.slope[i] < 0.14 &&
    t.bank[i] > 2.2 &&
    t.wet[i] < 0.24
  );
}
