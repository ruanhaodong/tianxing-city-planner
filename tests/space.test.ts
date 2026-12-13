import assert from "node:assert/strict";
import test from "node:test";
import { plan } from "../src/region/plan";
import { initial } from "../src/region/fields";
import {
  anchors,
  compose,
  connected,
  preset,
  world,
} from "../src/spatial/graph";
import { cut, drawing, project, start, unpack } from "../src/spatial/draw";
const p = plan(initial),
  a = anchors(p, p.cores[0].cell);
const bridge = preset("bridge", a.bridge),
  gate = preset("gate", a.gate);
test("同 XY 不同高程的路网不自动连通", () => {
  const s = compose(bridge);
  assert.ok(!connected(s, "west", "south"));
  assert.ok(connected(s, "west", "east") && connected(s, "south", "north"));
  assert.equal(
    s.surfaces.filter((f) => f.center[0] === 0 && f.center[1] === 0).length,
    5,
  );
  assert.equal(s.bottom, 4.95);
  assert.ok(Math.abs(s.q.anchor.yaw) > 1);
  assert.ok(Math.abs(world(a.bridge, [0, 0, 6])[2] - 9.18) < 0.001);
});
test("门洞净空不改变独立的墙顶通行，楼梯显式连接且不穿过墙体和格窗", () => {
  for (const rise of [3, 5.4, 9, 12, 14]) {
    const s = compose({ ...gate, rise });
    assert.equal(connected(s, "south", "north"), s.bottom >= gate.clear);
    assert.ok(connected(s, "street", "east"));
    assert.ok(
      !connected(compose({ ...gate, rise, stairs: false }), "south", "east"),
    );
    assert.equal(s.steps, Math.ceil(rise / 0.18));
    const stairs = s.paths.find((p) => p.from === "street")!;
    assert.deepEqual(stairs.points[0], s.nodes.street);
    assert.deepEqual(stairs.points.at(-1), s.nodes.upper);
    for (let k = 1; k < stairs.points.length; k++)
      for (let j = 0; j <= 10; j++) {
        const point = stairs.points[k].map(
          (v, i) => (v * j) / 10 + stairs.points[k - 1][i] * (1 - j / 10),
        );
        point[2] += 0.9;
        for (const b of s.parts.filter((v) =>
          ["格窗", "木柱", "平台矮墙", "墙身", "墙脚"].includes(v.type),
        ))
          assert.ok(
            !b.size.every((v, i) => Math.abs(b.pos[i] - point[i]) < v / 2),
            b.type,
          );
      }
    for (const b of s.parts)
      assert.ok(Math.abs(b.pos[0]) + b.size[0] / 2 <= s.extent + 0.01);
    assert.equal(s.levels.at(-1)?.origin[2], rise + gate.room);
  }
});
test("净空临界值与导出数据一致", () => {
  const s = compose({ ...bridge, rise: 4 });
  assert.equal(s.hits[0].type, "桥身");
  assert.ok(!connected(s, "south", "north") && connected(s, "west", "east"));
  assert.equal(compose({ ...bridge, clear: 4.95 }).hits.length, 0);
  for (const raw of [
    project(s, start),
    drawing(s, { ...start, view: "剖面" }),
  ]) {
    const d = unpack(raw);
    assert.deepEqual(d.q, s.q);
    assert.equal(compose(d.q).hits.length, s.hits.length);
  }
  assert.throws(() =>
    unpack(project(s, start).replace('"rise":4', '"rise":-1')),
  );
});
test("斜切面与构件包围盒求交", () => {
  assert.deepEqual(cut([0, 0, 0], [4, 2, 1], 0, 0), [-2, 2]);
  assert.equal(cut([0, 0, 0], [4, 2, 1], 0, 1.1), undefined);
  const r = cut([0, 0, 0], [4, 2, 1], 45, 0)!;
  assert.ok(Math.abs(r[1] - Math.SQRT2) < 0.00001);
});
