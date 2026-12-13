import {
  type Land,
  landscape,
  cells,
  travel,
  N,
  S,
  X,
  Y,
  dist,
  W,
  H,
} from "../growth/terrain";
import {
  type Recipe,
  type Layer,
  type Route,
  nature,
  local,
  field,
  corridors,
  check,
  trace,
  allowed,
} from "./fields";
export const factors = ["耕作", "林业", "采石", "渔业", "商贸"] as const;
export type Core = {
  cell: number;
  driver: string;
  value: number;
  target: number;
  link: number;
  size: number;
};
export type Plan = ReturnType<typeof plan>;
export function plan(input: Recipe, cache?: Land) {
  const q = { ...input };
  check(q);
  const t =
    cache &&
    cache.seed === q.seed &&
    cache.basin === q.basin &&
    cache.relief === q.relief
      ? cache
      : landscape(q.seed, q.basin, q.relief);
  const env = nature(t),
    { mask, roads, access, hub } = corridors(t, q);
  const area = local(t, env.build, 4);
  const hinterland = [
    local(t, env.farm, 8),
    local(t, env.forest, 9),
    local(t, env.stone, 10),
  ];
  const factorsAt = (i: number) => [
    (hinterland[0][i] * q.farm) / 100,
    hinterland[1][i] * 1.48,
    hinterland[2][i] * 1.8,
    env.fish[i] * 1.49,
    ((hub[i] * 1.12 + access[i] * 0.16) * q.trade) / 100,
  ];
  const fitness = field((i) => {
    if (t.water[i]) return 0;
    const a = factorsAt(i).sort((a, b) => b - a);
    return (
      (0.25 * env.build[i] +
        0.15 * area[i] +
        0.14 * env.water[i] +
        0.31 * a[0] +
        0.15 * a[1]) *
      (0.32 + 0.68 * env.build[i])
    );
  });
  const candidates = cells.filter((i) => allowed(t, i) && !mask[i]);
  if (q.pin !== undefined && !candidates.includes(q.pin))
    throw Error("请在离开道路、河滩与陡坡的内陆平地选址");
  const cores: Core[] = [];
  const separation = new Float64Array(N).fill(Infinity);

  for (let k = 0; k < 8; k++) {
    let cell = -1,
      value = -1;
    for (const i of candidates) {
      const gap = (separation[i] * S) / q.spacing;
      if (gap < 1 || cores.some((c) => dist(i, c.cell) * S < q.spacing * 0.65))
        continue;
      const v =
        fitness[i] *
        Math.min(
          1,
          (Math.min(X(i), Y(i), W - 1 - X(i), H - 1 - Y(i)) + 6) / 24,
        ) *
        Math.min(1, 0.62 + 0.29 * (gap - 1));
      if (v > value) {
        value = v;
        cell = i;
      }
    }
    if (!k && q.pin !== undefined) cell = q.pin;
    if (cell < 0 || (k > 0 && value < 0.415)) break;
    const scores = factorsAt(cell),
      driver = factors[scores.indexOf(Math.max(...scores))];
    cores.push({
      cell,
      driver,
      value: fitness[cell],
      target: cell,
      link: -1,
      size: 0,
    });
    const d = travel(t, [cell]).cost;
    for (const i of cells) separation[i] = Math.min(separation[i], d[i]);
  }
  if (!cores.length) throw Error("找不到适建位置");
  // Each new settlement connects to the existing graph. The counterfactual with no external trade starts at the first core.
  const routes: Route[] = [...roads],
    links = mask.slice();
  for (const c of cores) {
    const prior = cells.filter((i) => links[i] && !t.water[i]);
    if (prior.length) {
      const p = trace(travel(t, prior, links, c.cell).prev, c.cell, "聚落连接");
      if (!prior.includes(p.path[0])) throw Error("聚落无法接入区域道路");
      c.link = routes.length;
      routes.push(p);
      for (const i of p.path) links[i] = 1;
    }
    links[c.cell] = 1;
  }
  const d = travel(
    t,
    cells.filter((i) => links[i] && !t.water[i]),
  ).cost;
  const pressure = field(
    (i) =>
      env.build[i] *
      (0.4 * Math.exp(-d[i] / 7) +
        0.26 * area[i] +
        0.19 * env.water[i] +
        0.15 * fitness[i]) *
      (1 - 0.28 * env.farm[i]) *
      (1 - 0.25 * t.timber[i]),
  );
  // Cost of preparing ground and extending service from the core. Roads aid growth, crossings never seed development on the other bank.
  const penalty = Float32Array.from(
    pressure,
    (p, i) => 2.5 * (1 - p) ** 2 + 6 * t.wet[i],
  );
  const excluded = Uint8Array.from(
    cells,
    (i) => +(!!t.water[i] || t.slope[i] > 0.22 || t.wet[i] > 0.35),
  );
  const owner = new Int16Array(N).fill(-1),
    cost = new Float64Array(N).fill(Infinity);
  for (const [k, c] of cores.entries()) {
    const reach = travel(
      t,
      [c.cell],
      links,
      -1,
      excluded,
      false,
      undefined,
      penalty,
    );
    const budget = 8 + 16 * c.value;

    for (const i of cells) {
      const fraction = reach.cost[i] / budget;
      if (fraction < 1 && fraction < cost[i]) {
        cost[i] = fraction;
        owner[i] = k;
      }
    }
  }
  // Decide the direction only after all cores have competed for land.
  // Avoid arrows that point across ridges, channels or another settlement.
  for (const [k, c] of cores.entries()) {
    let best = 0;
    for (const i of cells) {
      if (owner[i] !== k || links[i]) continue;
      const fraction = cost[i];
      const length = dist(i, c.cell);
      if (length < 4 || length > 16) continue;
      let clear = true;
      for (let j = 1; j < length; j++) {
        const u = j / length;
        const a =
          Math.round(X(c.cell) * (1 - u) + X(i) * u) +
          W * Math.round(Y(c.cell) * (1 - u) + Y(i) * u);
        if (owner[a] !== k) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      const rank = (pressure[i] * length ** 0.6) / (0.4 + fraction);
      if (rank > best) {
        best = rank;
        c.target = i;
      }
    }
  }
  for (const k of owner) if (k >= 0) cores[k].size++;
  const fields: Record<Layer, Float32Array> = {
    ...env,
    access,
    hub,
    fitness,
    pressure,
  };
  return { q, t, cores, fields, routes, owner, links, factorsAt, cost };
}
export function bearing(a: number, b: number) {
  if (a === b) return "受限";
  const yaw = Math.atan2(Y(b) - Y(a), X(b) - X(a));
  return ["东", "东北", "北", "西北", "西", "西南", "南", "东南"][
    (Math.round((yaw * 4) / Math.PI) + 8) % 8
  ];
}
