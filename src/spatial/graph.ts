import { type Plan } from "../region/plan";
import { S, X, Y, W } from "../growth/terrain";
export type V = [number, number, number];
export type Anchor = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  length: number;
  source: string;
};
export type Settings = {
  kind: "bridge" | "gate";
  anchor: Anchor;
  rise: number;
  room: number;
  opening: number;
  clear: number;
  stairs: boolean;
};
export function anchors(p: Plan, selected: number) {
  const i = p.t.water[selected] ? p.cores[0].cell : selected;
  const rows = [
    ...new Set(
      p.routes.flatMap((r) => r.path.filter((n) => p.t.water[n]).map(Y)),
    ),
  ];
  const y =
    rows.sort((a, b) => Math.abs(a - Y(i)) - Math.abs(b - Y(i)))[0] ??
    p.t.crossings[1];
  const t = p.t,
    [x, w] = t.course[y],
    slope = (t.course[y + 3][0] - t.course[y - 3][0]) / 6;
  const angle = -Math.atan(slope);
  return {
    gate: {
      x: X(i) * S,
      y: Y(i) * S,
      z: t.z[i],
      yaw: 0,
      length: 48,
      source: p.t.water[selected] ? "聚落首选点" : "当前陆地点",
    },
    bridge: {
      x: x * S,
      y: y * S,
      z: t.z[Math.round(x) + y * W],
      yaw: (angle * 180) / Math.PI,
      length: Math.max(18, Math.round(2 * w * S * Math.cos(angle) * 10) / 10),
      source: rows.length ? "道路过河点" : "候选过河点",
    },
  };
}
export const preset = (kind: Settings["kind"], anchor: Anchor): Settings => ({
  kind,
  anchor,
  rise: kind === "bridge" ? 6 : 9,
  room: 4.2,
  opening: 5,
  clear: 4,
  stairs: true,
});
export function validate(q: Settings) {
  const a = q.anchor;
  if (
    !a ||
    !["bridge", "gate"].includes(q.kind) ||
    typeof q.stairs !== "boolean" ||
    !["聚落首选点", "当前陆地点", "道路过河点", "候选过河点"].includes(a.source)
  )
    throw Error("无效空间工程");
  for (const [n, min, max] of [
    [a.x, 0, 2000],
    [a.y, 0, 2000],
    [a.z, -100, 2000],
    [a.yaw, -180, 180],
    [a.length, 18, 480],
    [q.rise, 3, 14],
    [q.room, 2.5, 6],
    [q.opening, 3, 7],
    [q.clear, 2, 8],
  ]) {
    if (!Number.isFinite(n) || n < min || n > max)
      throw Error("空间参数超出范围");
  }
  if (q.kind === "gate" && a.length !== 48) throw Error("无效城墙尺度");
}
export type Level = {
  id: string;
  name: string;
  parent: string | null;
  local: V;
  origin: V;
  walkable: boolean;
};
export type Part = {
  level: string;
  type: string;
  pos: V;
  size: V;
  color: string;
};
export type Path = {
  name: string;
  mode: "foot" | "boat";
  level: string;
  points: V[];
  from: string;
  to: string;
  open: boolean;
};
export const color = {
  ground: "#b6ab87",
  water: "#72afb5",
  stone: "#948975",
  tile: "#345159",
  wood: "#8f4027",
  beam: "#643c2f",
  gold: "#d99b4d",
  pale: "#dfc6a0",
};
export type Scene = ReturnType<typeof compose>;
export function world(a: Anchor, [x, y, z]: V): V {
  const b = (a.yaw * Math.PI) / 180;
  return [
    a.x + x * Math.cos(b) - y * Math.sin(b),
    a.y + x * Math.sin(b) + y * Math.cos(b),
    a.z + z,
  ];
}
export function compose(q: Settings) {
  validate(q);
  const bridge = q.kind === "bridge",
    len = q.anchor.length,
    half = len / 2,
    h = q.rise,
    r = q.room,
    op = q.opening;
  const levels: Level[] = [],
    parts: Part[] = [],
    paths: Path[] = [];
  function level(
    id: string,
    name: string,
    parent: Level | null,
    z: number,
    walkable = false,
    x = 0,
    y = 0,
  ) {
    const p = parent?.origin ?? [0, 0, 0];
    const value: Level = {
      id,
      name,
      parent: parent?.id ?? null,
      origin: [p[0] + x, p[1] + y, p[2] + z],
      local: [x, y, z],
      walkable,
    };
    levels.push(value);
    return value;
  }
  function add(
    s: Level,
    type: string,
    c: string,
    x: number,
    y: number,
    bottom: number,
    w: number,
    d: number,
    dz: number,
  ) {
    if (dz <= 0.00001 || w <= 0 || d <= 0) return;
    const [a, b, z] = s.origin;
    parts.push({
      level: s.id,
      type,
      color: c,
      pos: [a + x, b + y, z + bottom + dz / 2],
      size: [w, d, dz],
    });
  }
  function route(
    name: string,
    s: Level,
    points: V[],
    from: string,
    to: string,
    mode: Path["mode"] = "foot",
  ) {
    paths.push({
      name,
      level: s.id,
      from,
      to,
      mode,
      open: true,
      points: points.map(([x, y, z]) => [
        x + s.origin[0],
        y + s.origin[1],
        z + s.origin[2],
      ]),
    });
  }
  const base = level("base", bridge ? "河床" : "地基", null, bridge ? -3 : -1);
  const lower = level(
    "lower",
    bridge ? "水面航道" : "地面街道",
    base,
    bridge ? 3 : 1,
    !bridge,
  );
  const platform = level(
    "platform",
    bridge ? "桥墩与桥身" : "城墙与门洞",
    base,
    0,
  );
  const top = level(
    "top",
    bridge ? "桥面" : "城墙平台",
    platform,
    h - base.origin[2],
    true,
  );
  const hall = level("hall", bridge ? "廊柱与栏杆" : "塔楼与外廊", top, 0);
  const roof = level("roof", bridge ? "廊桥屋顶" : "塔楼屋顶", hall, r);
  const extent = half + 5;
  add(base, "地基", color.ground, 0, 0, -0.6, extent * 2, 32, 0.6);
  add(
    lower,
    bridge ? "河道" : "地面",
    bridge ? color.water : "#b7b495",
    0,
    0,
    bridge ? -3 : -1,
    bridge ? len : 2 * extent,
    32,
    bridge ? 3 : 1,
  );
  const scenarios = bridge ? Math.max(3, Math.ceil(len / 13)) : 1;
  const spans = scenarios % 2 ? scenarios : scenarios + 1;
  const gap = bridge ? len / spans - 1.65 : 7;
  const bottom = bridge ? h - 1.05 : Math.min(h - 0.8, op);
  const clearance = {
    pos: [0, 0, q.clear / 2] as V,
    size: [Math.min(4, gap - 0.2), bridge ? 10 : 13, q.clear] as V,
  };
  const steps = Math.ceil(h / 0.18);
  if (bridge) {
    for (const sign of [-1, 1]) {
      add(
        platform,
        "岸台",
        color.stone,
        sign * (half + 2.5),
        0,
        0,
        5,
        32,
        h + 3,
      );
      add(top, "桥头铺地", color.pale, sign * (half + 2.5), 0, 0, 5, 7.2, 0.06);
    }
    for (let i = 1; i < spans; i++) {
      const x = -half + (i * len) / spans;
      add(platform, "桥墩", color.stone, x, 0, 0, 1.65, 6.5, h + 3 - 1.05);
      add(platform, "墩脚", "#777567", x, 0, 2.65, 2.1, 7, 0.7);
      add(platform, "墩帽", color.pale, x, 0, h + 3 - 1.55, 2.35, 7, 0.5);
    }
    add(top, "桥身", color.stone, 0, 0, -1.05, len, 7.2, 1.05);
    add(top, "边梁", color.pale, 0, 0, -0.25, len, 7.55, 0.25);
  } else {
    add(lower, "街道", "#d9cbb0", 0, 0, 0, gap, 32, 0.04);
    for (const sign of [-1, 1]) {
      const width = half - gap / 2;
      add(
        platform,
        "墙身",
        color.stone,
        sign * (gap / 2 + width / 2),
        0,
        1,
        width,
        10,
        h,
      );
      add(
        platform,
        "墙脚",
        "#746f62",
        sign * (gap / 2 + width / 2),
        0,
        1,
        width,
        10.4,
        0.55,
      );
      for (const side of [-1, 1])
        add(
          platform,
          "门框",
          color.pale,
          sign * (gap / 2 + 0.3),
          side * 5,
          1,
          0.6,
          0.3,
          bottom,
        );
    }
    add(platform, "过梁", color.stone, 0, 0, bottom + 1, gap, 10, h - bottom);
    for (const sign of [-1, 1])
      add(
        platform,
        "门楣",
        color.pale,
        0,
        sign * 5,
        1 + bottom,
        gap + 1.2,
        0.35,
        0.45,
      );
    for (const side of [-1, 1]) {
      for (let j = 0; j < Math.floor((h - 0.9) / 0.52); j++) {
        const mid = 0.63 + j * 0.52;
        const minX = mid < bottom ? gap / 2 + 0.65 : 0;
        for (let i = 0; i < 42; i++) {
          const x = -24 + i * 1.2 + (j % 2) * 0.6;
          if (Math.abs(x) < minX + 0.55 || Math.abs(x) > 23.45) continue;
          add(
            platform,
            "砖面",
            ["#a09886", "#97917d", "#a09a88", "#938d7a"][
              (i * 17 + j * 7 + Math.floor((i * j) / 7)) % 4
            ],
            x,
            side * 5.02,
            1 + mid,
            1.17,
            0.05,
            0.49,
          );
        }
      }
    }
    add(top, "平台压顶", color.pale, 0, 0, -0.28, len, 10.25, 0.28);
    for (const side of [-1, 1]) {
      for (let x = -half + 0.5; x < half; x += 1.7) {
        if (side === -1 && Math.abs(x + 6) < 1.9) continue;
        add(top, "平台矮墙", color.stone, x, side * 4.66, 0, 1.7, 0.55, 0.57);
        add(top, "压顶石", color.pale, x, side * 4.66, 0.57, 1, 0.56, 0.48);
      }
    }
    if (q.stairs) {
      const start = -6 - steps * 0.27,
        end = -6;
      const pts: V[] = [
        [0, -10, 0],
        [start - 0.8, -10, 0],
        [start - 0.8, -7, 0],
      ];
      for (let j = 0; j < steps; j++) {
        const x = start + (j + 0.5) * 0.27,
          z = ((j + 1) * h) / steps;
        add(lower, "登阶", color.stone, x, -7, 0, 0.27, 2.1, z);
        pts.push([x, -7, z]);
      }
      add(lower, "阶顶平台", color.stone, end + 1, -6.5, 0, 2, 3, h);
      pts.push([-5, -7, h], [-5, 0, h]);
      route("登墙楼梯", lower, pts, "street", "upper");
    }
  }
  const cover = bridge ? len : 16,
    depth = bridge ? 6 : 7;
  const bays = Math.max(3, Math.round(cover / 4));
  const width = (cover - 0.8) / bays;
  for (const side of [-1, 1]) {
    const y = side * (depth / 2 - 0.3);
    for (let k = 0; k <= bays; k++) {
      const x = (k - bays / 2) * width;
      add(hall, "柱础", color.pale, x, y, 0, 0.59, 0.59, 0.42);
      add(hall, "木柱", color.wood, x, y, 0.42, 0.35, 0.35, r - 0.42);
      for (let j = 0; j < 3; j++)
        add(
          hall,
          "柱头",
          j === 1 ? color.gold : color.beam,
          x,
          y,
          r - 0.65 + j * 0.17,
          0.58 + j * 0.31,
          0.55 + j * 0.22,
          0.17,
        );
      if (k === bays) continue;
      if (bridge) {
        for (const z of [0.25, 0.97])
          add(hall, "栏杆", color.wood, x + width / 2, y, z, width, 0.17, 0.13);
        for (let j = 1; j <= 6; j++)
          add(
            hall,
            "栏杆",
            color.wood,
            x + (j * width) / 7,
            y,
            0.34,
            0.085,
            0.09,
            0.64,
          );
      } else {
        if (side === -1 && q.stairs && x < -5 && x + width > -5) continue;
        add(
          hall,
          "窗下墙",
          color.wood,
          x + width / 2,
          y,
          0,
          width - 0.35,
          0.17,
          1.1,
        );
        add(
          hall,
          "格窗",
          color.pale,
          x + width / 2,
          y,
          1.1,
          width - 0.35,
          0.15,
          r - 1.7,
        );
        for (let j = 1; j < 8; j++)
          add(
            hall,
            "窗棂",
            color.beam,
            x + (j * width) / 8,
            y,
            1.1,
            0.065,
            0.22,
            r - 1.7,
          );
      }
    }
    add(hall, "额枋", color.beam, 0, y, r - 0.35, cover, 0.44, 0.35);
    add(hall, "彩枋", color.gold, 0, y, r - 0.24, cover, 0.46, 0.07);
  }
  // Stepped tile courses narrow toward the ridge. Raised outer corners are generated per course.
  for (let k = 0; k <= bays; k++) {
    const x = (k - bays / 2) * width;
    add(hall, "横梁", color.beam, x, 0, r - 0.28, 0.32, depth + 0.88, 0.32);
    add(roof, "脊柱", color.wood, x, 0, 0, 0.24, 0.24, 2.4);
    for (let j = 1; j < 5; j++)
      add(
        roof,
        "梁架",
        color.beam,
        x,
        0,
        0.4 * j,
        0.29,
        depth * (1 - j * 0.18),
        0.21,
      );
  }
  add(roof, "脊檩", color.beam, 0, 0, 2.12, cover, 0.28, 0.29);
  const reach = depth / 2 + 1.05;
  for (const side of [-1, 1]) {
    for (let j = 0; j < 18; j++) {
      const v = j / 18,
        y = side * reach * (1 - v - 0.5 / 18),
        z = 2.4 * v ** 1.55;
      const l = cover + 2.5 - 3.1 * v;
      const intervals = [
        -l / 2,
        -l / 2 + 0.45,
        -l / 2 + 1,
        -l / 2 + 1.65,
        l / 2 - 1.65,
        l / 2 - 1,
        l / 2 - 0.45,
        l / 2,
      ];
      for (let n = 0; n < 7; n++) {
        const a = intervals[n],
          b = intervals[n + 1],
          lift = [0.54, 0.26, 0.1, 0, 0.1, 0.26, 0.54][n] * (1 - v);
        add(
          roof,
          "瓦面",
          j % 3 ? "#34545a" : "#416369",
          (a + b) / 2,
          y,
          z + lift,
          b - a,
          reach / 18 + 0.03,
          0.25,
        );
        if (j === 0)
          add(
            roof,
            "飞檐",
            color.wood,
            (a + b) / 2,
            y,
            lift - 0.24,
            b - a,
            0.31,
            0.24,
          );
      }
    }
  }
  add(roof, "正脊", color.tile, 0, 0, 2.38, cover, 0.48, 0.46);
  for (const s of [-1, 1])
    add(
      roof,
      "脊端",
      color.gold,
      s * (cover / 2 - 0.26),
      0,
      2.73,
      0.36,
      0.4,
      0.5,
    );
  route(
    bridge ? "桥下航线" : "门洞街道",
    lower,
    [
      [0, -15, 0],
      [0, -7, 0],
      [0, 0, 0],
      [0, 15, 0],
    ],
    "south",
    "street",
    bridge ? "boat" : "foot",
  );
  route(
    bridge ? "桥面步道" : "墙顶步道",
    top,
    [
      [-half, 0, 0],
      [-5, 0, 0],
      [0, 0, 0],
      [half, 0, 0],
    ],
    "west",
    "upper",
  );
  // Planar support patches are explicit, even when several occupy the same XY footprint.
  const surfaces: {
    id: string;
    level: string;
    kind: string;
    center: V;
    size: [number, number];
    children: string[];
  }[] = [];
  function surface(
    id: string,
    l: Level,
    kind: string,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    children: string[] = [],
  ) {
    surfaces.push({
      id,
      level: l.id,
      kind,
      center: [x, y, z],
      size: [w, d],
      children,
    });
  }
  surface("foundation", base, "support", 0, 0, base.origin[2], extent * 2, 32, [
    "lower",
    "platform",
  ]);
  surface(
    "under",
    lower,
    bridge ? "water" : "walk",
    0,
    0,
    0,
    clearance.size[0],
    32,
  );
  surface("deck", top, "support", 0, 0, h, len, bridge ? 7.2 : 10, ["hall"]);
  surface("walkway", top, "walk", 0, 0, h, len, 3);
  surface("beams", hall, "support", 0, 0, h + r, cover, depth, ["roof"]);
  if (!bridge && q.stairs) surface("landing", top, "walk", -5, -6.5, h, 2, 3);
  const hits = parts.filter(
    (b) =>
      b.level !== "base" &&
      b.level !== "lower" &&
      b.size.every(
        (w, j) =>
          Math.abs(b.pos[j] - clearance.pos[j]) <
          (w + clearance.size[j]) / 2 - 1e-6,
      ),
  );
  const nodes: Record<string, V> = {},
    edges: { a: string; b: string; via: number; open: boolean }[] = [];
  for (const [k, p] of paths.entries()) {
    if (p.from === "south" && hits.length) p.open = false;
    if (p.from === "street") {
      edges.push({ a: p.from, b: p.to, via: k, open: true });
      continue;
    }
    const joint = p.from === "south" ? "street" : "upper",
      end = p.from === "south" ? "north" : "east";
    p.to = end;
    if (joint === "street") p.points[1] = [0, -10, 0];
    nodes[p.from] = p.points[0];
    nodes[joint] = p.points[1];
    nodes[end] = p.points.at(-1)!;
    edges.push(
      { a: p.from, b: joint, via: k, open: true },
      { a: joint, b: end, via: k, open: p.open },
    );
  }
  return {
    q,
    surfaces,
    levels,
    parts,
    paths,
    nodes,
    edges,
    clearance,
    bottom,
    hits,
    steps: bridge || !q.stairs ? 0 : steps,
    extent,
  };
}

export function connected(s: Scene, start: string, end: string) {
  if (!(start in s.nodes) || !(end in s.nodes)) return false;
  const seen = new Set([start]);
  for (const i of seen)
    for (const e of s.edges)
      if (e.open) {
        if (e.a === i) seen.add(e.b);
        if (e.b === i) seen.add(e.a);
      }
  return seen.has(end);
}
