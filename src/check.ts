import {
  type City,
  type House,
  shortest,
  footprint,
  inside,
  overlaps,
  heading,
  distance,
  length,
} from "./model";
export function audit(c: City) {
  const { dist } = shortest(c, [c.gates[0]]);
  const disconnected = Object.keys(dist).filter(
    (k) => !Number.isFinite(dist[k]),
  );
  const seen = new Map<
    string,
    { h: House; ring: ReturnType<typeof footprint> }[]
  >();
  const conflicts = new Set<string>(),
    outside: string[] = [];
  const roads = new Map(c.roads.map((r) => [r.id, r]));
  let pairs = 0;
  for (const h of c.houses) {
    const ring = footprint(h);
    const e = roads.get(h.road);
    if (
      !e ||
      ![heading(h), ...h.pos, h.width, h.depth, h.height].every(Number.isFinite)
    )
      throw Error("实例数据无效 " + h.id);
    if (c.recipe.kind !== "island" && !ring.every((p) => inside(p, h.plot)))
      outside.push(h.id);
    const x = ring.map((p) => p[0]),
      y = ring.map((p) => p[1]);
    const checked = new Set<string>();
    for (
      let i = Math.floor(Math.min(...x) / 24);
      i <= Math.floor(Math.max(...x) / 24);
      i++
    )
      for (
        let j = Math.floor(Math.min(...y) / 24);
        j <= Math.floor(Math.max(...y) / 24);
        j++
      ) {
        const key = i + "/" + j,
          group = seen.get(key) ?? [];
        for (const other of group)
          if (!checked.has(other.h.id)) {
            checked.add(other.h.id);
            if (overlaps(ring, other.ring)) {
              pairs++;
              conflicts.add(h.id);
              conflicts.add(other.h.id);
            }
          }
        group.push({ h, ring });
        seen.set(key, group);
      }
  }
  const badEdges = c.roads.filter(
    (e) =>
      !length(e.path) ||
      distance(c.nodes[e.from], e.path[0]) > 0.0001 ||
      distance(c.nodes[e.to], e.path.at(-1)!) > 0.0001,
  );
  return {
    disconnected,
    conflicts: [...conflicts],
    overlapPairs: pairs,
    outside,
    badEdges: badEdges.map((e) => e.id),
    bridges: c.roads.filter((e) => e.kind === "桥").length,
    metres: Math.round(c.roads.reduce((s, e) => s + length(e.path), 0)),
  };
}
