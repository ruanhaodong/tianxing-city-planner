import { network } from "./network";
import { type Town } from "./city";
import { type NodeRole, type Settings, periods, valid } from "./history";
import { S, W, H, N, X, Y, at, cells, inside, type Land } from "./terrain";
import { randFor } from "../model";
export const layers = ["城郭", "地势", "分坊", "生计", "守望", "年轮"] as const;
export type Mode = (typeof layers)[number];
export const tint: Record<NodeRole, string> = {
  起源: "#a14c34",
  仓运: "#4e837e",
  集市: "#c57c38",
  宗祠: "#ab5b36",
  工坊: "#796892",
  民坊: "#8c995b",
  书院: "#8e6956",
  驻防: "#6b8699",
  山门: "#9b5453",
  田庄: "#cba749",
  林场: "#4e7c51",
  石场: "#7c746d",
  渡口: "#397889",
  驿路: "#867868",
};
export const times = ["#803e2e", "#bd7534", "#3d7976", "#596888"];
const { round, abs, min, max } = Math;
const f = (n: number) => round(n * 10) / 10;
const xy = (i: number) => X(i) * S + "," + (H - 1 - Y(i)) * S;
const point = (x: number, y: number) => f(x * S) + "," + f((H - 1 - y) * S);
type XY = [number, number];
function curve(path: XY[], close = false) {
  if (path.length < 2) return "";
  const m = (a: XY, b: XY) => point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  const first = path[0],
    last = path.at(-1)!;
  let d = "M" + (close ? m(first, last) : point(...first));
  for (let j = close ? 0 : 1; j < path.length - (close ? 0 : 1); j++) {
    const p = path[j];
    d += "Q" + point(...p) + " " + m(p, path[(j + 1) % path.length]);
  }
  return d + (close ? "Z" : "L" + point(...last));
}
// Trace boundaries of connected raster regions and round only the display geometry.
export function contours(hit: (i: number) => boolean, smooth = true) {
  const lines = new Map<number, number[]>(),
    stride = W + 1;
  const add = (a: number, b: number) => {
    if (!lines.has(a)) lines.set(a, []);
    lines.get(a)!.push(b);
  };
  for (let i = 0; i < N; i++)
    if (hit(i)) {
      const x = X(i),
        y = Y(i),
        u = i + y;
      if (!y || !hit(i - W)) add(u, u + 1);
      if (x === W - 1 || !hit(i + 1)) add(u + 1, u + stride + 1);
      if (y === H - 1 || !hit(i + W)) add(u + stride + 1, u + stride);
      if (!x || !hit(i - 1)) add(u + stride, u);
    }
  let d = "";
  while (lines.size) {
    const start = lines.keys().next().value!,
      p: XY[] = [];
    let a = start;
    do {
      const list = lines.get(a)!;
      if (!list) break;
      const b = list.pop()!;
      if (!list.length) lines.delete(a);
      p.push([(a % stride) - 0.5, Math.floor(a / stride) - 0.5]);
      a = b;
    } while (a !== start);
    const simple = p.filter(([x, y], i) => {
      const [u, v] = p[(i + p.length - 1) % p.length],
        [s, t] = p[(i + 1) % p.length];
      return !((u === x && s === x) || (v === y && t === y));
    });
    if (simple.length < 3) continue;
    d += smooth
      ? curve(simple, true)
      : "M" + simple.map(([x, y]) => point(x, y)).join("L") + "Z";
  }
  return d;
}
const area = (
  d: string,
  fill: string,
  stroke: string,
  width: number,
  opacity = 1,
) =>
  '<path d="' +
  d +
  '" fill="' +
  fill +
  '" stroke="' +
  stroke +
  '" stroke-width="' +
  width +
  '" opacity="' +
  opacity +
  '" fill-rule="evenodd" stroke-linejoin="round"/>';
export function relief(t: Land) {
  const out = [
      '<rect x="-3000" y="-3000" width="8000" height="8000" fill="#e9e3c8"/>',
    ],
    r = randFor(t.seed);
  const stops = [
    "#e8e0bf",
    "#e4dfbf",
    "#e0dfbd",
    "#dadcba",
    "#d1d7b4",
    "#c6d1a9",
    "#bcca9f",
    "#abc199",
    "#a2b894",
    "#98b18b",
    "#89a788",
    "#799c81",
    "#6a8e79",
    "#628875",
    "#628173",
    "#647c71",
    "#5c766a",
    "#557068",
  ];
  const levels = [
    2, 4, 6, 8, 10, 12, 15, 18, 22, 27, 35, 45, 58, 75, 95, 120, 155, 190, 225,
    260, 300,
  ];
  for (const [j, h] of levels.entries())
    out.push(
      area(
        contours((i) => !!(t.z[i] >= h && !t.water[i])),
        stops[min(j, stops.length - 1)],
        "#607653",
        j % 4 === 0 ? 0.88 : 0.46,
        0.78,
      ),
    );
  for (const sign of [1, -1])
    for (const g of [1, 4, 13]) {
      out.push(
        area(
          contours(
            (i) =>
              !t.water[i] &&
              inside(X(i), Y(i), 1) &&
              (t.z[i + 1 - W] - t.z[i - 1 + W]) * sign > g,
          ),
          sign > 0 ? "#fff9d1" : "#213d38",
          "none",
          0,
          0.115,
        ),
      );
    }
  for (const i of cells) {
    if (t.water[i] || r() > 0.28 * t.timber[i] || t.slope[i] > 0.56) continue;
    const x = X(i) * S + r() * 10 - 5,
      y = (H - 1 - Y(i)) * S + r() * 11 - 5,
      s = f(r() * 3.6 + 2.6);
    out.push(
      '<circle cx="' +
        round(x) +
        '" cy="' +
        round(y) +
        '" r="' +
        s +
        '" fill="#38664d" opacity=".3" stroke="#284e3c" stroke-width=".45"/>',
    );
  }
  const bank = (sign: number) =>
    t.course.map(([x, w], y) => [x + sign * w, y] as XY);
  const west = bank(-1),
    east = bank(1);
  out.push(
    area(curve([...west, ...east.reverse()], true), "#649fa5", "#547e79", 1.7),
  );
  for (const s of [-0.89, -0.7, 0.72, 0.88])
    out.push(area(curve(bank(s)), "none", "#d0e2d2", 1.05, 0.65));
  for (let i = 0; i < 115; i++) {
    const y = r() * (H - 1),
      [x, w] = t.course[round(y)];
    out.push(
      '<path d="M' +
        point(x + w * (r() - 0.5), y) +
        "h" +
        f(w * 1.3) +
        '" stroke="#daf1db" opacity=".59" stroke-width="1.2"/>',
    );
  }
  return out.join("");
}
export function draw(
  c: Town,
  age: number,
  mode: Mode,
  labels: boolean,
  selected = -1,
) {
  const {
    m: { t, sites, roads },
    districts,
    patch,
    resource,
    f: fort,
    buildings,
  } = c;
  const out: string[] = [],
    terrain = mode === "地势",
    economy = mode === "生计",
    look = mode === "守望";
  if (!terrain) {
    for (const [j, s] of sites.entries())
      if (s.age <= age && s.role !== "驿路") {
        const path = contours((i) => districts[i] === j && patch[i] <= age);
        const zone = mode === "分坊" || (j === selected && j !== 0);
        out.push(
          area(
            path,
            zone ? tint[s.role] : "#f6e8c2",
            j === selected && j !== 0
              ? "#542617"
              : zone
                ? "#50412a"
                : "#b8a979",
            j === selected && j !== 0 ? 2.8 : 1,
            zone ? 0.61 : s.outer ? 0.12 : 0.44,
          ),
        );
      }
    for (const [j, i] of c.m.resourceIds.slice(0, 3).entries()) {
      if (sites.find((s) => s.cell === i)!.age > age) continue;
      const shade = ["#c8ab55", "#558157", "#928579"][j];
      out.push(
        area(
          contours((k) => resource[k] === j + 1, false),
          shade,
          "#78683d",
          1,
          0.82,
        ),
      );
      for (const k of cells)
        if (resource[k] === j + 1) {
          const p = xy(k);
          out.push(
            j === 0
              ? '<path d="M' +
                  p +
                  'm-5,-4h10m0,4h-10m0,4h10" stroke="#ffecaa" stroke-width="1.3" opacity=".8"/>'
              : j === 1
                ? '<path d="M' +
                  p +
                  'm0,-6l-5,9h10Z" fill="#305440" stroke="#9cb179" stroke-width=".8"/>'
                : '<path d="M' +
                  p +
                  'm-6,4l5,-7l5,7" fill="none" stroke="#ded1b5"/>',
          );
        }
    }
  }
  if (look && age >= 2)
    out.push(
      area(
        contours((i) => !!fort.coverage[i]),
        "#749b85",
        "#476a63",
        1.2,
        0.48,
      ),
    );
  const on = roads
    .filter((r) => r.age <= age)
    .sort((a, b) => +(b.kind === "坊巷") - +(a.kind === "坊巷"));
  const bridges = new Set<number>();
  for (const layer of [0, 1])
    for (const r of on) {
      const major = r.kind === "驿道",
        freight = r.kind === "货道",
        lane = r.kind === "坊巷";
      const width = lane ? 3 : major ? 7 : 5;
      const cl = mode === "年轮" ? times[r.age] : major ? "#ffe9ac" : "#fff9e7";
      const path = curve(r.cells.map((i) => [X(i), Y(i)]));
      out.push(
        '<path d="' +
          path +
          '" fill="none" stroke="' +
          (layer ? cl : "#907653") +
          '" stroke-linejoin="round" stroke-linecap="round" stroke-width="' +
          (width + (layer ? 0 : 1.9)) +
          '" opacity="' +
          (terrain ? 0.34 : 1) +
          '"/>',
      );
      for (const i of r.cells) if (t.water[i]) bridges.add(Y(i));
    }
  if (economy)
    for (const job of network(c, age).jobs) {
      out.push(
        area(
          curve(job.path.map((i) => [X(i), Y(i)])),
          "none",
          "#aa4a25",
          4.6,
          0.95,
        ),
      );
    }
  const port = sites.find((p) => p.role === "渡口")!;
  if (!terrain && age >= port.age) {
    const y = Y(port.cell),
      x = X(port.cell),
      [mid, w] = t.course[y],
      s = Math.sign(mid - x);
    out.push(
      area(
        "M" + point(x, y) + "H" + f((mid - s * w * 0.42) * S),
        "none",
        "#6f492e",
        6,
      ),
    );
    for (const k of [-1, 1]) {
      const [a, b] = t.course[y + k * 2];
      out.push(
        '<ellipse cx="' +
          f((a - s * b * 0.52) * S) +
          '" cy="' +
          (H - 1 - y - k * 2) * S +
          '" rx="3.4" ry="9.4" fill="#77472d" stroke="#f4d69c" stroke-width="1.3"/>',
      );
    }
  }
  for (const y of bridges) {
    const [x, w] = t.course[y];
    const d = "M" + point(x - w - 0.42, y) + "H" + f((x + w + 0.42) * S);
    out.push(area(d, "none", "#524637", 10), area(d, "none", "#d9a674", 6));
  }
  if (age >= 2 && !terrain) {
    const remain = new Map(
      fort.wall.map((e) => [e[0] + "," + e[1], e] as const),
    );
    const targets = new Set(fort.wall.map((e) => e[2] + "," + e[3]));
    let d = "";
    for (const first of [...remain.keys()].sort(
      (a, b) => +targets.has(a) - +targets.has(b),
    )) {
      let seg = remain.get(first);
      if (!seg) continue;
      const pts: XY[] = [[seg[0], seg[1]]];
      while (seg) {
        const [x, y, u, v] = seg;
        remain.delete(x + "," + y);
        pts.push([u, v]);
        seg = remain.get(u + "," + v);
      }
      d += curve(pts);
    }
    out.push(
      '<g stroke-linecap="square">' +
        area(d, "none", "#303e39", 6.5) +
        area(d, "none", "#858477", 3.2) +
        "</g>",
    );
    for (const p of fort.gates)
      out.push(
        '<circle cx="' +
          X(p) * S +
          '" cy="' +
          (H - 1 - Y(p)) * S +
          '" r="5.4" fill="#f9dc99" stroke="#81432a" stroke-width="2"/>',
      );
    for (const p of fort.towers)
      out.push(
        '<path d="M' +
          xy(p) +
          'm-7,-7h14v14h-14Z" fill="#774630" stroke="#fae8ae" stroke-width="2.4"/>',
      );
  }
  if (!terrain)
    for (const b of buildings)
      if (b.age <= age) {
        const {
          xyz: [x, y, z],
          w,
          d,
          model,
          district,
        } = b;
        const color =
          mode === "分坊"
            ? tint[sites[district].role]
            : mode === "年轮"
              ? times[b.age]
              : b.landmark
                ? "#9b3822"
                : ["商铺", "客栈", "会馆"].includes(model)
                  ? "#a45535"
                  : ["作坊", "粮仓", "船行"].includes(model)
                    ? "#755240"
                    : "#43595a";
        out.push(
          '<g data-house="' +
            b.id +
            '" data-model="' +
            b.model +
            '" data-z="' +
            z +
            '" data-heading="' +
            b.heading +
            '" transform="translate(' +
            x +
            " " +
            (S * (H - 1) - y) +
            ") rotate(" +
            (-b.angle * 180) / Math.PI +
            ')"><rect x="' +
            f(-w / 2 + 1.8) +
            '" y="' +
            f(-d / 2 + 2.7) +
            '" width="' +
            f(w) +
            '" height="' +
            f(d) +
            '" fill="#473521" opacity=".33"/><rect x="' +
            f(-w / 2) +
            '" y="' +
            f(-d / 2) +
            '" width="' +
            f(w) +
            '" height="' +
            f(d) +
            '" fill="' +
            color +
            '" stroke="#382b23" stroke-width=".66"/><path d="M' +
            f(-w / 2) +
            ",0h" +
            f(w) +
            "M-1.7 " +
            f(d / 2 - 1) +
            'h3.4" stroke="#efdca8" stroke-width="1.2"/></g>',
        );
      }
  if (labels) {
    const placed: number[][] = [];
    const candidates = [...sites.entries()].filter(
      ([j, s]) =>
        s.age <= age &&
        (!terrain || j === 0) &&
        (!economy ||
          s.outer ||
          ["仓运", "工坊", "集市", "起源"].includes(s.role)) &&
        (!look || ["驻防", "驿路", "起源"].includes(s.role)),
    );
    candidates.sort(
      ([a], [b]) => +(b === selected) - +(a === selected) || a - b,
    );
    for (const [j, s] of candidates) {
      const core = j === 0 || j === selected,
        x = X(s.cell) * S,
        y = (H - 1 - Y(s.cell)) * S,
        font = core ? 23 : 17,
        w = s.name.length * font + 16;
      let px = 0,
        py = 0,
        ok = false;
      for (const [dx, dy] of [
        [0, -27],
        [0, 26],
        [56, 0],
        [-56, 0],
        [0, -52],
        [0, 48],
      ]) {
        px = min(S * (W - 1) - w / 2 - 4, max(w / 2 + 4, x + dx));
        py = max(18, min((H - 1) * S - 20, y + dy));
        if (
          placed.every(
            ([u, v, l]) => abs(px - u) > (w + l) * 0.5 + 7 || abs(py - v) > 34,
          )
        ) {
          ok = true;
          break;
        }
      }
      if (!ok) continue;
      placed.push([px, py, w]);
      const ink = core ? "#8f3420" : s.outer ? "#344e43" : "#5e3726";
      out.push(
        '<g data-site="' +
          j +
          '" style="cursor:pointer"><path d="M' +
          x +
          " " +
          y +
          "L" +
          px +
          " " +
          py +
          '" stroke="' +
          ink +
          '" stroke-width="1.6"/><circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="4.1" fill="' +
          ink +
          '" stroke="#fcf0c4" stroke-width="1.6"/><rect x="' +
          (px - w / 2) +
          '" y="' +
          (py - font * 0.74) +
          '" width="' +
          w +
          '" height="' +
          font * 1.45 +
          '" rx="3" fill="' +
          (core ? ink : "#fbf5de") +
          '" stroke="' +
          ink +
          '" stroke-width="1.2"/><text x="' +
          px +
          '" y="' +
          (py + font * 0.33) +
          '" text-anchor="middle" fill="' +
          (core ? "#fff5da" : ink) +
          '" font-family="Songti SC,serif" font-size="' +
          font +
          '" font-weight="bold">' +
          s.name +
          "</text></g>",
      );
    }
  }
  return out.join("");
}
