import { type Town } from "./city";
import { S, N, dist, X, Y, at } from "./terrain";
// Convert repeated walking paths to one shared, undirected segment network.
export function network(c: Town, age: number) {
  const m = c.m,
    t = m.t;
  const directed = new Map<number, Map<number, number>>(),
    segments = new Map<
      string,
      { a: number; b: number; bridge: boolean; metres: number; freight: number }
    >();
  function node(i: number) {
    if (!directed.has(i)) directed.set(i, new Map());
    return directed.get(i)!;
  }
  const key = (a: number, b: number) => Math.min(a, b) + "/" + Math.max(a, b);
  for (const r of m.roads)
    if (r.age <= age)
      for (let k = 1; k < r.cells.length; k++) {
        const a = r.cells[k - 1],
          b = r.cells[k],
          bridge = !!(t.water[a] || t.water[b]);
        const metres = Math.hypot(S * dist(a, b), t.z[a] - t.z[b]);
        node(a).set(b, metres);
        node(b).set(a, metres);
        segments.set(key(a, b), { a, b, bridge, metres, freight: 0 });
      }
  const reached = new Set([m.core]);
  for (const id of reached)
    for (const other of node(id).keys()) reached.add(other);
  const isolated = m.sites
    .filter((s) => s.age <= age && !reached.has(s.cell))
    .map((s) => s.name);
  const missing = c.buildings
    .filter((b) => b.age <= age && !reached.has(b.entry))
    .map((b) => b.id);
  const destinations = ["漕仓", "匠作坊", "外窑场", "旧街市"];
  const jobs = m.resourceIds.flatMap((start, i) => {
    const from = m.sites.find((s) => s.cell === start)!;
    if (from.age > age) return [];
    const target =
      m.sites.find((s) => s.age <= age && s.name === destinations[i]) ??
      m.sites[0];
    const d = new Float64Array(N).fill(Infinity),
      prev = new Int32Array(N).fill(-1);
    d[start] = 0;
    const queue = new Set([start]);
    for (; queue.size; ) {
      let u = -1,
        min = Infinity;
      for (const j of queue)
        if (d[j] < min) {
          min = d[j];
          u = j;
        }
      if (u === target.cell) break;
      queue.delete(u);
      for (const [j, len] of node(u))
        if (d[u] + len < d[j]) {
          d[j] = d[u] + len;
          prev[j] = u;
          queue.add(j);
        }
    }
    const path = [target.cell];
    while (path[0] !== start && prev[path[0]] >= 0) {
      const b = path[0],
        a = prev[b];
      segments.get(key(a, b))!.freight++;
      path.unshift(a);
    }
    const area =
      i === 3 ? 0 : c.resource.filter((k) => k === i + 1).length * S * S;
    return [
      {
        from: from.name,
        to: target.name,
        goods: ["粮", "木", "石", "船货"][i],
        metres: Math.round(d[target.cell]),
        area,
        path,
      },
    ];
  });
  return {
    segments: [...segments.values()],
    isolated,
    missing,
    jobs,
    nodes: directed.size,
    connected:
      reached.size === directed.size &&
      isolated.length === 0 &&
      missing.length === 0,
  };
}
