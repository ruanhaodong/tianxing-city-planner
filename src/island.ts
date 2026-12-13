import {
  type Point as V,
  type Recipe,
  empty,
  road,
  tau,
  randFor,
  distance as len,
  shift,
  between as mix,
  rect,
  shortest,
} from "./model";
import sizes from "./sizes.json";
const { sin, cos } = Math,
  unit = tau / 32;
const angle = (a: V, b: V) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const move = (p: V, t: number, d: number, h = 0): V => {
  const v = shift(p, t, d);
  v[2] += h;
  return v;
};
const z = 6,
  rings = [206, 251, 296, 341, 380, 425, 470, 515];
const wards = [
  "迎星坊",
  "百工里",
  "东药圃",
  "听雨里",
  "藏书坊",
  "松风里",
  "西海市",
  "宝船坊",
];
function pt(r: number, u: number, h = z): V {
  const a = u * unit,
    f = Math.max(0, (r - 200) / 340);
  const R =
    r +
    f *
      (34 * sin(3 * a + 0.4) +
        21 * cos(5 * a + 0.7) +
        19 * cos(2 * a) -
        9 * sin(8 * a));
  return [R * sin(a) * (1 + 0.12 * f), -R * cos(a) * (1 - 0.075 * f), h];
}
const id = (j: number, u: number) => "r" + j + "-" + (u % 32);
const ward = (u: number) => wards[Math.floor((u + 2) / 4) % 8];
const w = (u: number) =>
  u % 8 === 0 ? 15 : u % 4 === 0 ? 11 : u % 2 === 0 ? 8 : 5;
const axis = (r: number, u: number) =>
  angle(pt(r, u - 0.001), pt(r, u + 0.001));
const sample = (r: number, u: number, h = z) =>
  Array.from({ length: 9 }, (_, i) => pt(r, u + i / 8, h));

// Extracted from island/build.ts and coast.ts. Keep decoration draws in sequence
// so that the original house identifiers, scales and orientations are stable.
export function island(q: Recipe) {
  const c = empty(q),
    rand = randFor(q.seed),
    pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const loop = (r: number) =>
    Array.from({ length: 256 }, (_, i) => pt(r, i / 8));
  c.outline = loop(540);
  c.water.push([...loop(352), pt(352, 0), pt(369, 0), ...loop(369).reverse()]);
  c.reserve.push({ center: [0, 0, 6], radius: 174 });
  for (let u = 0; u < 32; u++)
    for (const [j, r] of rings.entries()) c.nodes[id(j, u)] = pt(r, u, 6.08);
  for (let u = 0; u < 32; u++) {
    for (const [j, r] of rings.entries()) {
      road(
        c,
        id(j, u),
        id(j, u + 1),
        [10, 6, 6, 8, 8, 6, 6, 10][j],
        "街巷",
        sample(r, u, 6.08),
      );
      if (j === 7 || (j === 3 && u % 2)) continue;
      const a = c.nodes[id(j, u)],
        b = c.nodes[id(j + 1, u)];
      if (j !== 3)
        road(c, id(j, u), id(j + 1, u), w(u), u % 4 ? "街巷" : "主街");
      else
        road(c, id(j, u), id(j + 1, u), w(u), "桥", [
          a,
          move(mix(a, b, 0.32), 0, 0, 1.12),
          move(mix(a, b, 0.68), 0, 0, 1.12),
          b,
        ]);
    }
    const line = sample(531, u);
    for (const k of [0, 8])
      if ((u + k / 8) % 2 === 0) {
        const p = line[k],
          n = line[k ? 7 : 1];
        line[k] = mix(p, n, ((u + k / 8) % 4 ? 2 : 7) / len(p, n));
      }
    c.walls.push(line);
    if (u % 2) continue;
    const g = "gate" + u,
      p = "pier" + u,
      big = u % 4 === 0,
      t = u * unit - tau / 4;
    c.gates.push(g);
    c.nodes[g] = pt(531, u, 6.1);
    c.nodes[p] = move(c.nodes[g], t, big ? 63 : 31, -3.3);
    road(c, id(7, u), g, big ? 12 : 3, "城门");
    road(c, g, p, big ? 12 : 3, "港道", [
      c.nodes[g],
      move(c.nodes[g], t, 11),
      c.nodes[p],
    ]);
    if (!big) continue;
    const L = 84 * [1, 0.63, 0.85, 0.48, 0.61, 0.49, 0.93, 0.75][u / 4];
    for (const side of [-1, 1]) {
      let prev = p;
      for (let j = 1; j <= Math.floor(L / 20); j++) {
        const k = p + "/" + side + "/" + j;
        c.nodes[k] = shift(c.nodes[p], u * unit, side * j * 20);
        c.nodes[k + "p"] = shift(c.nodes[k], t, 39);
        road(c, prev, k, 8, "港道");
        road(c, k, k + "p", 4, "港道");
        prev = k;
      }
      const end = p + "/" + side;
      c.nodes[end] = shift(c.nodes[p], u * unit, side * L);
      road(c, prev, end, 8, "港道");
    }
  }
  let block = "",
    seq = 0;
  const put = (..._props: unknown[]) => seq++;
  function house(
    asset: string,
    _ward: string,
    pos: V,
    a: number,
    s: number | V = 1,
  ) {
    const scale: V = typeof s === "number" ? [s, s, s] : s;
    const [width, depth, height] = sizes[asset as keyof typeof sizes].map(
      (n, i) => n * scale[i],
    );
    const [, j, u] = block.match(/^b(\d+)-(\d+)$/)!;
    const ring = +j + (Math.cos(a - axis(rings[+j], +u + 0.5)) > 0 ? 1 : 0);
    const e = c.roads.find(
      (r) => r.from === id(ring, +u) && r.to === id(ring, +u + 1),
    )!;
    c.houses.push({
      id: "house" + seq++,
      asset,
      block,
      pos,
      angle: a,
      scale,
      width,
      depth,
      height,
      road: e.id,
      plot: rect(pos, a, width, depth),
    });
  }
  for (let u = 0; u < 32; u++)
    for (let j = 0; j < 7; j++) {
      const g = ward(u),
        market = g === "西海市" || g === "迎星坊";
      block = "b" + j + "-" + u;
      if (j !== 3)
        c.blocks.push({
          id: block,
          zone: g,
          ring: [...sample(rings[j], u), ...sample(rings[j + 1], u).reverse()],
          access: 0,
        });
      if (j === 3) {
        for (let i = 1; i < 6; i++) {
          const t = u + i / 6;
          if (
            len(pt(360, t), pt(360, u)) > 10 &&
            len(pt(360, t), pt(360, u + 1)) > 10
          )
            put(
              "small-boat",
              g,
              pt(pick([356, 365]), t, 0.08),
              axis(360, t),
              [0.91, 0.95, 1],
            );
        }
        continue;
      }
      const R = rings[j],
        r2 = rings[j + 1],
        centre = (R + r2) / 2;
      const arc = len(pt(centre, u), pt(centre, u + 1));
      const start = (w(u) / 2 + 3) / arc,
        end = 1 - (w(u + 1) / 2 + 3) / arc;
      const grove = (j === 1 && u % 4 === 1) || (j === 5 && u % 8 === 6);
      const special =
        (j === 0 && u % 2 === 0) ||
        (j === 4 && u % 4 === 3) ||
        (j === 6 && u % 8 === 7);
      if (special) {
        const c = u + (start + end) / 2,
          p = pt(centre, c);
        const key =
          arc * (end - start) > 38
            ? pick(["经阁", "栖霞观", "摘星塔", "teahouse"])
            : "court-pavilion";
        house(
          key,
          g,
          p,
          axis(centre, c) + (j === 0 ? Math.PI : 0),
          key === "经阁" ? 1.16 : 1,
        );
        for (const s of [-1, 1])
          for (const h of [-1, 1]) {
            const q = pt(centre + s * 13, c + h * (end - start) * 0.425);
            put(
              pick(["maple1", "maple2", "market-foliage"]),
              g,
              q,
              rand() * tau,
              1.18,
            );
          }
        continue;
      }
      for (const sign of [-1, 1]) {
        const r = centre + sign * 8.4;
        const n = Math.max(
          1,
          Math.floor(((end - start) * len(pt(r, u), pt(r, u + 1))) / 13),
        );
        for (let i = 0; i < n; i++) {
          const t = u + start + ((end - start) * (i + 0.5)) / n,
            orient = axis(r, t) + (sign < 0 ? Math.PI : 0);
          const p = pt(r + rand() - 0.5, t);
          if (grove || rand() < 0.115) {
            for (let k = -1; k <= 1; k++)
              put(
                k
                  ? pick(["海松", "market-foliage", "maple1"])
                  : "market-foliage",
                g,
                move(p, orient, k * 3.65),
                rand() * tau,
                0.86 + rand() * 0.7,
              );
            if (i % 2 === 0)
              put("stones", g, move(p, orient + tau / 4, 3), orient, 1.23);
            continue;
          }
          const q = rand();
          const key =
            q < 0.048
              ? "purple-belfry"
              : q < 0.082
                ? "silk-roof"
                : q < 0.125
                  ? "purple-tea"
                  : q < 0.205
                    ? "red-roof"
                    : "shop" +
                      (Math.floor(rand() * 3) * 3 +
                        pick(market ? [1, 2, 2, 2] : [0, 0, 1, 1, 2]));
          house(key, g, p, orient, [
            0.91 + rand() * 0.13,
            0.96 + rand() * 0.15,
            0.92 + rand() * 0.23,
          ]);
          if (rand() < 0.88)
            put(
              pick(["海松", "market-foliage", "海松", "flowering-plum"]),
              g,
              pt(centre, t),
              rand() * tau,
              1.2 + rand() * 0.78,
            );
          if (market && rand() < 0.54)
            put(
              pick(["booth0", "tea-stand", "silk-stand"]),
              g,
              move(p, orient - tau / 4, 7.1),
              orient,
            );
          if (i % 3 === 0)
            put(
              "light",
              g,
              move(move(p, orient, 4.6), orient - tau / 4, 6.7),
              orient,
            );
          if (rand() < 0.55)
            put(
              "trader" + Math.floor(rand() * 7),
              g,
              pt(sign < 0 ? R + 2 : r2 - 2, t + 2.24 / arc),
              orient + rand(),
            );
        }
      }
    }

  const { dist } = shortest(c, c.gates);
  for (const b of c.blocks) b.access = dist["r" + b.id.slice(1)];
  return c;
}
