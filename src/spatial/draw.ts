import { DOMParser } from "@xmldom/xmldom";
import { type Scene, type V, type Settings, world, validate } from "./graph";
export type View = "三维" | "俯视" | "正立面" | "侧立面" | "剖面" | "切片";
export type Options = {
  view: View;
  angle: number;
  shift: number;
  z: number;
  paths: boolean;
  clearance: boolean;
};
export const start: Options = {
  view: "三维",
  angle: 0,
  shift: 0,
  z: 0,
  paths: true,
  clearance: true,
};
export function cut(pos: V, size: V, angle: number, shift: number) {
  const a = (angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  let lo = -Infinity,
    hi = Infinity;
  for (const [j, u, v] of [
    [0, c, -s],
    [1, s, c],
  ]) {
    const o = pos[j] - shift * v,
      h = size[j] / 2;
    if (Math.abs(u) < 1e-9) {
      if (Math.abs(o) > h) return;
      continue;
    }
    const x = (o - h) / u,
      y = (o + h) / u;
    lo = Math.max(lo, Math.min(x, y));
    hi = Math.min(hi, Math.max(x, y));
  }
  if (hi <= lo) return;
  return [lo, hi];
}
export function drawing(s: Scene, opt: Options) {
  const { view, angle, shift, z, paths, clearance } = opt;
  const above = view === "俯视" || view === "切片",
    side = view === "侧立面";
  const end = Math.max(...s.parts.map((b) => b.pos[2] + b.size[2] / 2));
  const xlim = side
    ? 16
    : view === "剖面"
      ? Math.hypot(s.extent, 16)
      : s.extent;
  const k = Math.min(890 / (2 * xlim), 438 / (above ? 32 : end + 4));
  const x = (a: number) => 500 + k * a,
    y = (a: number) => (above ? 290 - k * a : 494 - k * (a + 4));
  const out: string[] = [];
  const text = (u: number, v: number, t: string, size = 14) =>
    '<text x="' +
    u +
    '" y="' +
    v +
    '" font-family="system-ui,sans-serif" font-size="' +
    size +
    '" fill="#36524c">' +
    t +
    "</text>";
  const rect = (
    l: number,
    r: number,
    b: number,
    t: number,
    fill: string,
    stroke = "#2226",
    attr = "",
  ) =>
    '<rect x="' +
    x(l) +
    '" y="' +
    y(t) +
    '" width="' +
    (r - l) * k +
    '" height="' +
    (t - b) * k +
    '" fill="' +
    fill +
    '" stroke="' +
    stroke +
    '" stroke-width=".6" ' +
    attr +
    "/>";
  const tick = xlim > 60 ? 20 : 5;
  for (let i = -Math.floor(xlim / tick) * tick; i <= xlim; i += tick) {
    out.push(
      '<path d="M' + x(i) + ' 65V507" stroke="#cbd5c9" stroke-width=".6"/>',
      text(x(i) - 5, 531, String(i)),
    );
  }
  for (let i = above ? -15 : 0; i <= (above ? 15 : end); i += above ? 5 : 2) {
    out.push(
      '<path d="M50 ' + y(i) + 'H950" stroke="#c6cdbf" stroke-width=".7"/>',
      text(18, y(i) + 4, String(i)),
    );
  }
  const depth = (p: V) => (above ? p[2] : side ? p[0] : -p[1]);
  for (const b of [...s.parts].sort(
    (a, b) =>
      (a.type === "河道" ? -1e4 : depth(a.pos)) -
      (b.type === "河道" ? -1e4 : depth(b.pos)),
  )) {
    const [u, v, w] = b.pos,
      [a, d, h] = b.size;
    if (view === "切片" && (z < w - h / 2 - 1e-6 || z >= w + h / 2 - 1e-6))
      continue;
    const range =
      view === "剖面"
        ? cut(b.pos, b.size, angle, shift)
        : side
          ? [v - d / 2, v + d / 2]
          : [u - a / 2, u + a / 2];
    if (!range) continue;
    out.push(
      rect(
        range[0],
        range[1],
        above ? v - d / 2 : w - h / 2,
        above ? v + d / 2 : w + h / 2,
        s.hits.includes(b) ? "#c34e33" : b.color,
        "#272a2940",
        'data-level="' + b.level + '"',
      ),
    );
  }
  if (clearance) {
    const { pos, size } = s.clearance;
    const [a, b, h] = size;
    const span =
      view === "剖面"
        ? cut(pos, size, angle, shift)
        : side
          ? [-b / 2, b / 2]
          : [-a / 2, a / 2];
    if (span && (view !== "切片" || (z >= 0 && z < h)))
      out.push(
        rect(
          span[0],
          span[1],
          above ? -b / 2 : 0,
          above ? b / 2 : h,
          s.hits.length ? "#d1262144" : "#00a19833",
          s.hits.length ? "#ca2517" : "#047866",
          'stroke-dasharray="5 3"',
        ),
      );
  }
  if (paths && view !== "剖面")
    for (const p of s.paths) {
      for (let i = 1; i < p.points.length; i++) {
        const a = p.points[i - 1],
          b = p.points[i];
        if (
          view === "切片" &&
          (Math.min(a[2], b[2]) > z + 0.08 || Math.max(a[2], b[2]) < z - 0.08)
        )
          continue;
        const pt = (p: V) => x(p[side ? 1 : 0]) + "," + y(above ? p[1] : p[2]);
        out.push(
          '<path d="M' +
            pt(a) +
            " L" +
            pt(b) +
            '" fill="none" stroke="' +
            (!p.open ? "#ce3124" : p.from === "south" ? "#056992" : "#d97114") +
            '" stroke-width="3.6" stroke-linecap="round"/>',
        );
      }
    }
  if (view === "俯视") {
    const a = (angle * Math.PI) / 180,
      c = Math.cos(a),
      d = Math.sin(a);
    const span = cut([0, 0, 0], [s.extent * 2, 32, 1], angle, shift);
    if (span)
      out.push(
        '<polyline points="' +
          span
            .map((t) => x(t * c - d * shift) + "," + y(t * d + c * shift))
            .join(" ") +
          '" stroke="#902041" stroke-width="2" stroke-dasharray="9 4" />',
      );
  }
  out.push(
    text(
      48,
      35,
      (s.q.kind === "bridge" ? "廊桥" : "城楼") +
        "  /  " +
        view +
        (view === "切片"
          ? "　Z " + z.toFixed(1) + " m"
          : view === "剖面"
            ? "　" + angle + "°  偏移 " + shift + " m"
            : "") +
        "　 ·　局部坐标（米）",
      18,
    ),
  );
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 555" width="1000" height="555"><metadata>' +
    JSON.stringify({ version: 4, q: s.q, opt })
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;") +
    '</metadata><rect width="1000" height="555" fill="#f3f2e9"/>' +
    out.join("") +
    "</svg>"
  );
}
export function project(s: Scene, opt: Options) {
  const at = (p: V) => world(s.q.anchor, p);
  return JSON.stringify({
    version: 4,
    q: s.q,
    opt,
    units: "m",
    axes: "local x along structure, z up, yaw degrees CCW",
    levels: s.levels.map((l) => ({ ...l, xyz: at(l.origin) })),
    surfaces: s.surfaces.map((b) => ({ ...b, xyz: at(b.center) })),
    parts: s.parts,
    nodes: s.nodes,
    edges: s.edges,
    paths: s.paths.map((p) => ({ ...p, xyz: p.points.map(at) })),
    clearance: s.clearance,
    freeHeight: s.bottom,
    conflicts: s.hits.map((p) => s.parts.indexOf(p)),
  });
}
export function unpack(raw: string): { q: Settings; opt: Options } {
  if (raw.length > 4000000 || /<!DOCTYPE|<!ENTITY/i.test(raw))
    throw Error("不支持的文件");
  const { version, q, opt } = JSON.parse(
    raw.trim().startsWith("<")
      ? new DOMParser()
          .parseFromString(raw, "image/svg+xml")
          .getElementsByTagName("metadata")[0]?.textContent || "{}"
      : raw,
  );
  if (
    version !== 4 ||
    !q ||
    !opt ||
    !["三维", "俯视", "正立面", "侧立面", "剖面", "切片"].includes(opt.view) ||
    !Number.isFinite(opt.z) ||
    Math.abs(opt.z) > 45 ||
    !Number.isFinite(opt.angle) ||
    opt.angle < 0 ||
    opt.angle > 180 ||
    !Number.isFinite(opt.shift) ||
    Math.abs(opt.shift) > 250 ||
    typeof opt.paths !== "boolean" ||
    typeof opt.clearance !== "boolean"
  )
    throw Error("请使用空间设计导出的 SVG 或 JSON");
  validate(q);
  return { q, opt };
}
