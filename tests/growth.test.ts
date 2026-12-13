import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  cultures,
  basins,
  type Settings,
} from "../src/growth/history";
import { build, type Town } from "../src/growth/city";
import { network } from "../src/growth/network";
import { S, at, landscape, dist, Y, X, sight } from "../src/growth/terrain";
import { exportMap, snapshot, restore } from "../src/growth/files";
import { overlaps, rect } from "../src/model";
function checks(c: Town) {
  const {
    m: { t, sites, core, roads },
    f,
  } = c;
  assert.ok(t.bank[core] > 2);
  for (const a of [0, 1, 2, 3]) {
    const g = network(c, a);
    assert.ok(g.connected, JSON.stringify([a, g.isolated, g.missing]));
    for (const j of g.jobs) {
      assert.ok(j.metres > 0 && Number.isFinite(j.metres));
      assert.equal(j.path[0], sites.find((s) => s.name === j.from)!.cell);
      assert.equal(j.path.at(-1), sites.find((s) => s.name === j.to)!.cell);
    }
  }
  for (const r of roads)
    for (let i = 1; i < r.cells.length; i++) {
      const a = r.cells[i - 1],
        b = r.cells[i];
      assert.ok(dist(a, b) <= Math.SQRT2);
      if (t.water[a] || t.water[b])
        assert.ok(Y(a) === Y(b) && t.crossings.includes(Y(a)));
    }
  for (const [i, u] of c.resource.entries())
    if (u) assert.ok(!t.water[i] && !f.mask[i] && !c.m.network[i]);
  for (const k of [1, 2, 3])
    assert.ok(c.resource.includes(k), "缺少城外生产区 " + k);
  for (const b of c.buildings) {
    const [x, y] = b.xyz;
    assert.ok(!t.water[at(x / S, y / S)]);
    assert.ok(b.heading >= 0 && b.heading < 360);
  }
  for (const i of f.towers) assert.ok(!t.water[i]);
}
const types = Object.keys(cultures) as (keyof typeof cultures)[];
test("同一高度场，四个建城核心与四个阶段，建设位置和物资运输", () => {
  const land = landscape(defaults.seed, defaults.basin, defaults.relief),
    origins = new Set<number>();
  for (const culture of types) {
    const c = build({ ...defaults, culture }, land);
    checks(c);
    origins.add(c.m.core);
    const shapes = c.buildings.map((b) => rect(b.xyz, b.angle, b.w, b.d));
    for (let i = 0; i < shapes.length; i++)
      for (let j = 0; j < i; j++) assert.ok(!overlaps(shapes[i], shapes[j]));
    assert.ok(c.f.gates.length > 0);
    for (const [j, on] of c.f.coverage.entries())
      if (on)
        assert.ok(
          c.f.towers.some((i) => dist(i, j) < 33 && sight(land, i, j, 13)),
        );
    assert.ok(
      c.buildings.some(
        (b) => b.age === 3 && !c.f.mask[at(b.xyz[0] / S, b.xyz[1] / S)],
      ),
    );
  }
  assert.equal(origins.size, 4);
});
for (const basin of Object.keys(basins) as (keyof typeof basins)[])
  test(basin + " / 不同种子、人口需求与城防", () => {
    for (const [j, culture] of types.entries()) {
      const q = {
        ...defaults,
        culture,
        basin,
        seed: [394, 83, 1203, 731][j],
        fortify: j,
        demand: [50, 80, 120, 170][j],
        relief: [120, 210, 260, 175][j],
      };
      checks(build(q));
    }
  });
test("演化工程、SVG、手选核心与阶段一致性", () => {
  const c = build(defaults),
    d = build({ ...defaults, origin: c.m.core }, c.m.t);
  assert.deepEqual(d.buildings, c.buildings);
  for (const age of [0, 1, 2, 3]) {
    const data = snapshot(c, age),
      j = JSON.parse(data);
    assert.deepEqual(restore(data), { age, settings: defaults });
    assert.deepEqual(restore(exportMap(c, age, "城郭", true)), {
      age,
      settings: defaults,
    });
    assert.ok(j.buildings.every((b: any) => b.age <= age));
    assert.equal(!!j.defenses, age >= 2);
  }
  assert.throws(() =>
    build({ ...defaults, origin: c.m.t.water.indexOf(1) }, c.m.t),
  );
});
