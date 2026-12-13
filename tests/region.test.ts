import test from "node:test";
import assert from "node:assert/strict";
import { plan } from "../src/region/plan";
import { parse, svg, json } from "../src/region/maps";
import { allowed, initial } from "../src/region/fields";
import { cells, dist, Y, S } from "../src/growth/terrain";
test("过境交通改变选址，地形资源保持不变", () => {
  const a = plan(initial),
    b = plan({ ...initial, flow: 3 }, a.t);
  assert.equal(a.t, b.t);
  for (const k of [
    "build",
    "farm",
    "forest",
    "stone",
    "fish",
    "water",
  ] as const)
    assert.ok(a.fields[k].every((v, i) => v === b.fields[k][i]));
  assert.ok(b.fields.access.every((v) => !v));
  assert.equal(a.cores[0].driver, "商贸");
  assert.equal(b.cores[0].driver, "耕作");
  assert.ok(dist(a.cores[0].cell, b.cores[0].cell) * S > 200);
  assert.equal(b.routes.length, b.cores.length - 1);
  const c = plan({ ...initial, farm: 0, trade: 0 });
  assert.ok(c.cores.every((v) => !["耕作", "商贸"].includes(v.driver)));
});
for (const basin of ["foothill", "delta", "gorge"] as const)
  test(basin + " 通道连通、过河约束、选址竞争与发展方向", () => {
    for (const [j, seed] of [0, 83, 999999, 478, 1729, 99, 211].entries()) {
      const flow = [0, 0, 1, 2, 3, 0, 0][j];
      const p = plan({
        ...initial,
        basin,
        seed,
        flow,
        relief: j < 4 ? 320 : 60,
        spacing: j % 2 ? 240 : 390,
      });
      const { t, cores, routes, owner } = p;
      assert.ok(cores.length > 0);
      for (const v of Object.values(p.fields))
        assert.ok(v.every((n) => n >= 0 && n <= 1));
      const network = new Set<number>(flow === 3 ? [cores[0].cell] : []);
      for (const r of routes) {
        if (network.size)
          assert.ok(r.path.some((i) => network.has(i) && !t.water[i]));
        for (const [k, i] of r.path.entries()) {
          network.add(i);
          if (!k) continue;
          const prev = r.path[k - 1];
          assert.ok(dist(prev, i) <= Math.SQRT2);
          if (t.water[i] || t.water[prev])
            assert.ok(Y(prev) === Y(i) && t.crossings.includes(Y(i)));
        }
      }
      for (const [k, c] of cores.entries()) {
        assert.ok(network.has(c.cell) && allowed(t, c.cell));
        assert.equal(owner[c.cell], k);
        assert.equal(owner[c.target], k);
        assert.equal(c.size, cells.filter((i) => owner[i] === k).length);
      }
      for (const i of cells)
        if (owner[i] >= 0)
          assert.ok(!t.water[i] && t.slope[i] <= 0.22 && t.wet[i] <= 0.35);
    }
  });
test("手动选址、参数回读与非法输入", () => {
  const a = plan(initial),
    pin = a.cores[1].cell;
  const b = plan({ ...initial, pin }, a.t);
  assert.equal(b.cores[0].cell, pin);
  for (const raw of [svg(b, "build"), json(b, "build")]) {
    const saved = parse(raw);
    assert.equal(saved.mode, "build");
    assert.deepEqual(plan(saved.recipe).cores, b.cores);
  }
  assert.throws(() =>
    plan({ ...initial, pin: cells.find((i) => a.t.water[i]) }),
  );
  assert.throws(() => parse('{"version":3,"mode":"total","recipe":{}}'));
  assert.throws(() => parse("<!DOCTYPE svg><svg/>"));
});
