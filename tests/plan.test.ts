import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { generate, preset, names } from "../src/plan";
import {
  type City,
  type Kind,
  inside,
  footprint,
  route,
  heading,
} from "../src/model";
import { audit } from "../src/check";
import { svg, json, readPlan } from "../src/svg";

function clean(c: City) {
  const a = audit(c);
  assert.deepEqual(a.disconnected, []);
  assert.deepEqual(a.badEdges, []);
  assert.deepEqual(a.conflicts, []);
  assert.deepEqual(a.outside, []);
  assert.ok(c.houses.length > 0);
  assert.ok(c.gates.length >= 4);
  assert.equal(c.gates.length, new Set(c.gates).size);
  for (const h of c.houses) {
    const b = c.blocks.find((b) => b.id === h.block)!;
    if (c.recipe.kind !== "island") {
      assert.ok(footprint(h).every((v) => inside(v, b.ring)));
      assert.ok(!b.zone.endsWith("林"));
    }
    assert.ok(heading(h) >= 0 && heading(h) < 360);
  }
}
test("天星城原始临街布局 · 对照源工程的五位小数快照摘要", () => {
  const c = generate(preset("island"));
  assert.equal(c.houses.length, 1139);
  assert.equal(audit(c).bridges, 16);
  const rows = c.houses.map((h) =>
    [
      Number(h.id.slice(5)),
      h.asset,
      c.blocks.find((b) => b.id === h.block)!.zone,
      ...h.pos,
      h.angle,
      ...h.scale,
    ].map((x) => (typeof x === "number" ? +x.toFixed(5) : x)),
  );
  assert.equal(
    createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
    "cdbd61f1e9de7d09bcdf33a9e7136cba5e5da1edef8662fb0f1166114cab66d1",
  );
});
for (const k of Object.keys(names) as Kind[])
  test(k + " / 确定性、拓扑与 SVG、JSON 重读", () => {
    const c = generate(preset(k));
    clean(c);
    assert.deepEqual(c, generate(preset(k)));
    const viaSVG = readPlan(svg(c));
    const viaJSON = readPlan(json(c));
    for (const [i, b] of c.houses.entries()) {
      for (const source of [viaSVG, viaJSON]) {
        const h = source.houses[i];
        assert.equal(h.id, b.id);
        assert.ok(Math.abs(h.angle - b.angle) < 1e-10);
        assert.deepEqual(h.pos, b.pos);
      }
    }
  });
for (const kind of ["organic", "axis", "river"] as const)
  test(kind + " / 60 组路网及地块压力检查", () => {
    for (let seed = 0; seed < 60; seed++) {
      const c = generate({
        ...preset(kind),
        seed,
        size: seed % 2 ? 360 : 900,
        divisions: 4 + (seed % 7),
        density: 1,
        relief: seed % 3 ? 0 : 65,
      });
      try {
        clean(c);
      } catch (error) {
        throw new Error("seed=" + seed, { cause: error });
      }
      if (kind === "river") {
        const cross = route(c, c.gates[1], c.gates[3]);
        assert.ok(
          c.roads.some((e) => e.kind === "桥" && cross.ids.includes(e.id)),
        );
      }
    }
  });
test("更换用途不扰动其他街区", () => {
  const q = preset("organic"),
    a = generate(q),
    id = a.houses[0].block;
  const b = generate({ ...q, zones: { [id]: "园林" } });
  assert.deepEqual(
    b.houses,
    a.houses.filter((h) => h.block !== id),
  );
});
test("SVG 手调坐标、转角、Z 与碰撞告警", () => {
  const a = generate(preset("axis"));
  const output = svg(a)
    .replace(/(<g id="b[^>]*?)data-z="[^"]+"/, '$1data-z="88"')
    .replace(/transform="[^"]+"/, 'transform="translate(2 -4) rotate(15)"');
  const c = readPlan(output);
  assert.deepEqual(c.houses[0].pos, [2, 4, 88]);
  assert.equal(heading(c.houses[0]), 195);
  assert.ok(audit(c).outside.includes(c.houses[0].id));
  c.houses[0].pos = c.houses[1].pos;
  assert.ok(audit(c).overlapPairs > 0);
});
test("拒绝越界参数与未识别格式", () => {
  assert.throws(() => generate({ ...preset("axis"), divisions: 777 }));
  assert.throws(() => readPlan("<svg/>"));
  assert.throws(() => readPlan('{"kind":"unknown"}'));
  assert.throws(() => readPlan("<!DOCTYPE foo><svg/>"));
});
