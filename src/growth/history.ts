import {
  type Land,
  type Basin,
  landscape,
  travel,
  W,
  H,
  N,
  S,
  X,
  Y,
  at,
  near,
  cells,
  inside,
  dist,
  sight,
} from "./terrain";
import { randFor } from "../model";
export const cultures = {
  trade: "漕运商埠",
  clan: "宗族农城",
  sect: "山门道城",
  pass: "关隘驿镇",
};
export const basins = {
  foothill: "山前河谷",
  delta: "冲积水乡",
  gorge: "峡口山道",
};
export type Culture = keyof typeof cultures;
export type Settings = {
  seed: number;
  basin: Basin;
  culture: Culture;
  relief: number;
  demand: number;
  fortify: number;
  origin?: number;
};
export const defaults: Settings = {
  seed: 1729,
  basin: "foothill",
  culture: "trade",
  relief: 190,
  demand: 100,
  fortify: 2,
};
export const periods = ["立埠", "成街", "筑城", "外拓"];
export type NodeRole =
  | "起源"
  | "仓运"
  | "集市"
  | "宗祠"
  | "工坊"
  | "民坊"
  | "书院"
  | "驻防"
  | "山门"
  | "田庄"
  | "林场"
  | "石场"
  | "渡口"
  | "驿路";
export type Site = {
  cell: number;
  name: string;
  role: NodeRole;
  why: string;
  age: number;
  parent: number;
  outer: boolean;
};
export type Road = {
  age: number;
  kind: "驿道" | "货道" | "坊巷" | "市街";
  from: number;
  to: number;
  cells: number[];
};
const { abs, max, min, round, exp, hypot } = Math;
const mid = at(W / 2, H / 2);
export const best = (arr: number[], fn: (i: number) => number) => {
  let winner = -1,
    top = -Infinity;
  for (const i of arr) {
    const v = fn(i);
    if (v > top) {
      top = v;
      winner = i;
    }
  }
  return winner;
};
export function valid(q: Settings) {
  if (
    !Object.hasOwn(cultures, q.culture) ||
    !Object.hasOwn(basins, q.basin) ||
    !Number.isInteger(q.seed) ||
    q.seed < 0 ||
    q.seed > 9999999 ||
    !Number.isInteger(q.relief) ||
    q.relief < 60 ||
    q.relief > 320 ||
    !Number.isInteger(q.demand) ||
    q.demand < 50 ||
    q.demand > 170 ||
    ![0, 1, 2, 3].includes(q.fortify)
  )
    throw Error("参数超出可用范围");
}
export function history(
  q: Settings,
  t: Land = landscape(q.seed, q.basin, q.relief),
) {
  valid(q);
  const r = randFor(q.seed + 121),
    jitter = Float32Array.from(cells, () => r()),
    { z, bank, water, soil, slope, timber, wet } = t;
  const land = cells.filter((i) => !water[i] && inside(X(i), Y(i), 3));
  const sites: Site[] = [],
    roads: Road[] = [],
    network = new Uint8Array(N);
  const site = (
    cell: number,
    name: string,
    role: NodeRole,
    why: string,
    age: number,
    parent = -1,
    outer = false,
  ) => {
    if (cell < 0) throw Error("没有足够的可用建设用地");
    sites.push({ cell, name, role, why, age, parent, outer });
    return cell;
  };
  const fit = land.filter((i) => slope[i] < 0.18 && bank[i] > 2.4);
  const flank = (i: number) => X(i) - t.course[Y(i)][0];
  const viable = fit.filter((i) => dist(i, mid) < 34 && wet[i] < 0.4);
  const level = (i: number) => slope[i] * 27 + wet[i] * 12;
  const bridge = (i: number) =>
    min(...t.crossings.map((y) => hypot(Y(i) - y, bank[i])));
  const score = (i: number) => {
    const center = dist(i, mid) * 0.34 + level(i) + jitter[i] * 0.4;
    if (q.culture === "trade")
      return -center - 0.87 * bridge(i) - 0.45 * bank[i];
    if (q.culture === "clan")
      return -center + soil[i] * 17 - 0.48 * abs(bank[i] - 19) - 0.12 * Y(i);
    if (q.culture === "sect")
      return (
        -center +
        min(z[i], 32) * 0.6 +
        timber[i] * 7 +
        0.25 * Y(i) -
        0.21 * abs(bank[i] - 25)
      );
    return (
      -center +
      0.34 * Y(i) +
      min(z[i], 27) * 0.38 -
      0.29 * abs(bank[i] - 12) -
      0.18 * bridge(i)
    );
  };
  const origins = {
    trade: ["津市会馆", "渡口附近的平地，便于转运和结市"],
    clan: ["宗族祖祠", "邻接沃土、水源和适宜聚居的缓坡"],
    sect: ["开山祖庭", "较高且平缓的山麓，邻近林地"],
    pass: ["镇关驿城", "北行通道旁的高地，接近山口与渡点"],
  };
  const [coreName, why] = origins[q.culture];
  if (q.origin !== undefined && !fit.includes(q.origin))
    throw Error("起源点需在图内缓坡，并离开水岸至少 30 米");
  const core = site(
    q.origin ?? best(viable, score),
    coreName,
    "起源",
    q.origin !== undefined ? "手工选定的建城起点" : why,
    0,
  );
  const travelTime = travel(t, [core]).cost;
  const innerCost = travel(t, [core], undefined, -1, undefined, false).cost;
  const wallLimit = 22 + q.fortify * 1.9;
  function connect(
    a: number,
    b: number,
    age: number,
    kind: Road["kind"],
    reuse = true,
  ) {
    if (a === b) return;
    const existing = new Uint8Array(N);
    if (reuse)
      for (const e of roads)
        if (e.age <= age) for (const i of e.cells) existing[i] = 1;
    const { prev } = travel(t, [a], reuse ? existing : undefined, b);
    const path = [b];
    while (path.at(-1) !== a) {
      const j = prev[path.at(-1)!];
      if (j < 0 || path.length > N) throw Error("未找到通道");
      path.push(j);
    }
    path.reverse();
    roads.push({ from: a, to: b, age, kind, cells: path });
    for (const j of path) network[j] = 1;
  }
  const space = (i: number) => min(...sites.map((a) => dist(a.cell, i)));
  function resource(
    role: NodeRole,
    name: string,
    why: string,
    age: number,
    score: (i: number) => number,
    area = land,
  ) {
    const j = best(area, (i) =>
      space(i) < 8 || (role !== "渡口" && innerCost[i] < wallLimit + 6)
        ? -Infinity
        : score(i) - travelTime[i] * 0.106 - level(i) * 0.62 + jitter[i] * 0.4,
    );
    const target = site(j, name, role, why, age, core, true);
    connect(core, target, age, "货道");
    return target;
  }
  const port = resource(
    "渡口",
    "南浦渡",
    "河岸可装卸，货路在此接入水运",
    q.culture === "trade" ? 0 : 1,
    (i) =>
      -abs(bank[i] - 1.4) * 4 - 0.29 * Y(i) - abs(dist(i, core) - 26) * 0.19,
    land.filter((i) => bank[i] < 3 && slope[i] < 0.28),
  );
  const farm = resource(
    "田庄",
    "丰禾庄",
    "水源附近的连片低坡耕地",
    q.culture === "clan" ? 0 : 1,
    (i) => soil[i] * 24 - abs(dist(i, core) - 39) * 0.52,
    fit,
  );
  const wood = resource(
    "林场",
    "松溪林场",
    "在可通行林缘伐木，给作坊供应木料",
    q.culture === "sect" ? 0 : 2,
    (i) =>
      timber[i] * 17 + min(30, z[i]) * 0.13 - abs(dist(i, core) - 40) * 0.42,
    fit,
  );
  const stone = resource(
    "石场",
    "斫石场",
    "岩坡边缘的石料集散点，货道通往城内",
    2,
    (i) =>
      min(45, z[i]) * 0.3 +
      min(0.23, slope[i]) * 46 -
      abs(dist(i, core) - 44) * 0.44,
    land.filter((i) => slope[i] < 0.29),
  );
  const passes: number[] = [];
  for (const [axis, name] of [
    ["n", "北岭关"],
    ["w", "西行驿"],
    ["e", "东津驿"],
    ["s", "南乡道"],
  ] as const) {
    const edge =
      axis === "n"
        ? cells.filter((i) => Y(i) === H - 2)
        : axis === "s"
          ? cells.filter((i) => Y(i) === 1)
          : cells.filter((i) => X(i) === (axis === "w" ? 1 : W - 2));
    const n = best(
      edge.filter((i) => !water[i] && bank[i] > 2 && space(i) > 3),
      (i) => -travelTime[i] - 0.36 * dist(i, mid) - level(i) * 2,
    );
    const age = axis === "n" && q.culture === "pass" ? 0 : axis === "s" ? 2 : 1;
    site(
      n,
      name,
      "驿路",
      "按到城成本与边缘坡度选择的对外出口",
      age,
      core,
      true,
    );
    passes.push(n);
    connect(core, n, age, "驿道");
  }
  const focus = { trade: port, clan: farm, sect: wood, pass: passes[0] }[
    q.culture
  ];
  const main = roads.find((r) => r.to === focus)!;
  // The old axis is the route to the settlement's first source of livelihood.
  const axis = main.cells[Math.min(main.cells.length - 1, 22)];
  const resourceIds = [farm, wood, stone, port];
  const inTown = fit.filter((i) => travelTime[i] < 86);
  const flows = new Int16Array(N);
  for (const e of roads) if (e.age <= 1) for (const i of e.cells) flows[i]++;
  const traffic = (i: number) => {
    let m = 0;
    for (let yy = -3; yy <= 3; yy++)
      for (let xx = -3; xx <= 3; xx++) m += flows[i + xx + yy * W];
    return min(28, m);
  };
  const scale = q.demand / 100;
  const anchor = (
    role: NodeRole,
    name: string,
    age: number,
    why: string,
    target: number,
    goal: number,
  ) => {
    const a = best(inTown, (i) => {
      const free = space(i);
      if (role === "民坊" && age === 3 && flank(i) * flank(core) > 0)
        return -Infinity;
      if (
        free < 4 ||
        network[i] ||
        (age === 3 && role === "集市" && innerCost[i] < wallLimit + 1)
      )
        return -Infinity;
      const d = travelTime[i],
        affinity = dist(i, target);
      const craft = role === "工坊",
        stall = role === "集市";
      return (
        -abs(d - goal) * 0.77 -
        0.5 * affinity +
        0.6 * min(12, free) -
        level(i) +
        jitter[i] * 1.3 +
        (stall
          ? traffic(i) * 0.45
          : role === "仓运"
            ? -bank[i] * 1.45
            : role === "书院" || role === "山门"
              ? min(22, z[i]) * 0.54
              : craft
                ? min(d, 30) * 0.31
                : 0)
      );
    });
    if (a < 0) return core;
    const choices = sites.filter(
      (s) => s.age <= age && (!s.outer || s.cell === target),
    );
    const neighbors = choices
      .map((s) => s.cell)
      .sort((u, v) => dist(a, u) - dist(a, v));
    const parent = neighbors[0] ?? core;
    site(a, name, role, why, age, parent);
    connect(parent, a, age, "市街", false);
    if (neighbors.length > 1) connect(a, neighbors[1], age, "坊巷", false);
    return a;
  };
  const old = anchor(
    q.culture === "sect" ? "山门" : q.culture === "pass" ? "驻防" : "宗祠",
    q.culture === "sect"
      ? "外山门"
      : q.culture === "pass"
        ? "巡检司"
        : "先贤祠",
    0,
    "沿最早的往来路径集聚",
    axis,
    7,
  );
  const bazaar = anchor(
    "集市",
    "旧街市",
    1,
    "偏向货路汇合处，连接早期聚落",
    old,
    11,
  );
  const hub = anchor("仓运", "漕仓", 1, "靠岸，并接通货运与集市", port, 19);
  anchor("民坊", "同乡里", 1, "邻近旧市和祖居，容纳首批迁入人口", bazaar, 15);
  anchor(
    "书院",
    q.culture === "sect" ? "传经院" : "松风书院",
    2,
    "在居民区附近寻找较高缓坡",
    core,
    16,
  );
  anchor(
    "工坊",
    "匠作坊",
    2,
    "靠近原料来路，避开起源中心",
    q.culture === "trade" ? port : wood,
    24,
  );
  anchor("驻防", "城守署", 2, "联系进城驿道与旧街", passes[0], 20);
  anchor("集市", "关外新市", 3, "向主导产业方向外扩，形成第二市集", focus, 39);
  anchor("工坊", "外窑场", 3, "就近接收山地石材", stone, 40);
  anchor(
    "民坊",
    flank(core) < 0 ? "河东里" : "河西里",
    3,
    "利用对岸桥头缓坡扩张",
    flank(core) < 0 ? passes[2] : passes[1],
    47,
  );
  // New lanes link emerging quarters to the two closest older centres.
  for (let age = 0; age < 4; age++) {
    const count = round([4, 9, 11, 14][age] * scale);
    const prev = sites
      .filter((s) => s.age <= age && !s.outer)
      .map((s) => s.cell);
    for (let j = 0; j < count; j++) {
      const target = best(inTown, (i) => {
        if (network[i] || space(i) < 3) return -Infinity;
        const gap = min(...prev.map((k) => dist(k, i)));
        if (gap < 4.1) return -Infinity;
        const d = travelTime[i],
          reach = [10, 19, 29, 46][age];
        if (d > reach + 5 || d < reach * 0.34) return -Infinity;
        return (
          min(gap, 8) * 1.6 -
          abs(gap - 8) * 0.55 -
          level(i) -
          abs(d - reach * 0.79) * 0.41 -
          0.16 * dist(axis, i) +
          jitter[i] * 3
        );
      });
      if (target < 0) break;
      prev.sort((a, b) => dist(target, a) - dist(target, b));
      connect(prev[0], target, age, "坊巷", false);
      if (prev[1] !== undefined) connect(target, prev[1], age, "坊巷", false);
      prev.push(target);
    }
  }
  // Labels and weights for selecting the next trade corridor survive in the exported data.
  return {
    t,
    q,
    core,
    sites,
    roads,
    network,
    travelTime,
    innerCost,
    wallLimit,
    focus,
    axis,
    resourceIds,
    passes,
  };
}
export type History = ReturnType<typeof history>;
