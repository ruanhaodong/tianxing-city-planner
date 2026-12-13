import { DOMParser } from "@xmldom/xmldom";
import { generate } from "./plan";
import {
  type City,
  type Polygon,
  type Point,
  type House,
  names,
  heading,
  center,
} from "./model";
import { audit } from "./check";

const f = (x: number) => Number(x.toFixed(5));
const pos = (p: Point) => f(p[0]) + "," + f(-p[1]);
const line = (p: Polygon, closed = true) =>
  "M" + p.map(pos).join("L") + (closed ? "Z" : "");
const path = (p: Polygon, color: string, more = "") =>
  '<path d="' + line(p) + '" fill="' + color + '" ' + more + "/>";
export const palette: Record<string, string> = {
  商市: "#e8c89a",
  民居: "#e8e0c8",
  礼制: "#e0b8a2",
  山林: "#8ba883",
  园林: "#adc49b",
};
const wardColors = [
  "#edd1a0",
  "#d8cbb7",
  "#c5cfaa",
  "#e8dbb6",
  "#d0d5bd",
  "#ccdbbc",
  "#e5bf9e",
  "#dec6a8",
];
export const colors: Record<string, string> = {
  hall: "#9e4435",
  shop: "#a76142",
  house: "#506366",
  pavilion: "#657961",
  teahouse: "#824839",
};
export type Zone = "zones" | "elevation" | "access";
export interface View {
  zone: Zone;
  roads: boolean;
  buildings: boolean;
  plots: boolean;
  route: string[];
  selected: string;
  issues: string[];
}
export const basic: View = {
  zone: "zones",
  buildings: true,
  roads: true,
  plots: false,
  route: [],
  selected: "",
  issues: [],
};
export function frame(c: City) {
  const pts = [...c.outline, ...Object.values(c.nodes)];
  const r = Math.ceil(
    Math.max(...pts.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1])))) *
      1.075,
  );
  return [-r, -r, 2 * r, 2 * r];
}
function glyph(h: House, selected: boolean, warn: boolean) {
  const w = h.width,
    d = h.depth;
  const ink = warn
    ? "#d31362"
    : selected
      ? "#f0441e"
      : (colors[h.asset] ??
        (h.asset.startsWith("shop")
          ? "#966343"
          : h.height >= 14
            ? "#823d30"
            : "#526365"));
  const attrs =
    'id="' +
    h.id +
    '" data-house="' +
    h.id +
    '" data-model="' +
    h.asset +
    '" data-z="' +
    h.pos[2] +
    '" data-heading="' +
    f(heading(h)) +
    '" data-scale="' +
    h.scale.join(" ") +
    '" data-block="' +
    h.block +
    '" data-road="' +
    h.road +
    '" transform="translate(' +
    h.pos[0] +
    " " +
    -h.pos[1] +
    ") rotate(" +
    (-h.angle * 180) / Math.PI +
    ')"';
  return (
    "<g " +
    attrs +
    ' style="cursor:pointer"><rect x="' +
    -w / 2 +
    '" y="' +
    -d / 2 +
    '" width="' +
    w +
    '" height="' +
    d +
    '" fill="' +
    ink +
    '" stroke="' +
    (selected ? "#ffeb6d" : "#342c24") +
    '" stroke-width="' +
    (selected ? 1.6 : 0.26) +
    '"/><path d="M' +
    -w / 2 +
    ",0h" +
    w +
    '" fill="none" stroke="#f4ebd4" stroke-width=".36"/><path d="M-1.55 ' +
    (d / 2 - 2) +
    "h3.1L0 " +
    (d / 2 + 0.36) +
    'Z" fill="#ffe9a7"/></g>'
  );
}
export function layers(c: City, v: View = basic) {
  const out = [
    '<rect x="-3000" y="-3000" width="6000" height="6000" fill="' +
      (c.recipe.kind === "island" ? "#90b9bc" : "#e6e8df") +
      '"/>',
    path(c.outline, "#d9d5bd"),
  ];
  const limit = Math.max(1, ...c.blocks.map((b) => b.access)),
    hill = Math.max(1, c.recipe.relief);
  const wards = [...new Set(c.blocks.map((b) => b.zone))];
  for (const b of c.blocks) {
    const cl =
      v.zone === "zones"
        ? (palette[b.zone] ?? wardColors[wards.indexOf(b.zone) % 8])
        : v.zone === "access"
          ? "hsl(" + f(163 - (140 * b.access) / limit) + ",32%,70%)"
          : "hsl(" +
            f(150 - (122 * (center(b.ring)[2] - 6)) / hill) +
            ",28%,69%)";
    out.push(
      path(
        b.ring,
        cl,
        'data-block="' +
          b.id +
          '" data-zone="' +
          b.zone +
          '" stroke="' +
          (v.selected === b.id ? "#bc3c19" : "#85795f") +
          '" stroke-width="1.25" style="cursor:pointer"',
      ),
    );
  }
  for (const {
    center: [x, y],
    radius,
  } of c.reserve) {
    out.push(
      '<circle cx="' +
        x +
        '" cy="' +
        -y +
        '" r="' +
        radius +
        '" fill="#a5b896"/>',
    );
    for (let j = 1; j < 11; j++) {
      const p: Polygon = Array.from({ length: 96 }, (_, i) => {
        const t = (i * Math.PI) / 48,
          r =
            radius *
            (1 - j / 12) *
            (0.87 + 0.08 * Math.sin(5 * t + j / 9) + 0.04 * Math.cos(8 * t));
        return [x + r * Math.cos(t), y + r * Math.sin(t), 0];
      });
      out.push(
        path(
          p,
          "hsl(138,16%," + (64 - j * 2) + "%)",
          'stroke="#647f6e" stroke-width=".6"',
        ),
      );
    }
    out.push(
      '<text text-anchor="middle" x="' +
        x +
        '" y="' +
        -y +
        '" font-size="22" fill="#f8f3d8">圣山预留</text>',
    );
  }
  for (const p of c.water)
    out.push(path(p, "#70aab3", 'stroke="#70aab3" stroke-width=".7"'));
  if (v.roads)
    for (const e of c.roads) {
      const cl =
        e.kind === "桥"
          ? "#a75035"
          : e.kind === "港道"
            ? "#836b4d"
            : e.kind === "主街"
              ? "#ffedb7"
              : "#fcf7e9";
      out.push(
        '<path id="' +
          e.id +
          '" data-z="' +
          e.path.map((p) => f(p[2])).join(" ") +
          '" data-ends="' +
          e.from +
          " " +
          e.to +
          '" data-kind="' +
          e.kind +
          '" d="' +
          line(e.path, false) +
          '" stroke-width="' +
          e.width +
          '" fill="none" stroke="' +
          cl +
          '" stroke-linejoin="round"/>',
      );
    }
  for (const p of c.walls)
    out.push(
      '<path d="' +
        line(p, false) +
        '" fill="none" stroke="#425657" stroke-width="' +
        (c.recipe.kind === "island" ? 6 : 3) +
        '"/>',
    );
  for (const e of c.roads)
    if (v.route.includes(e.id))
      out.push(
        '<path d="' +
          line(e.path, false) +
          '" stroke-width="4" fill="none" stroke="#cf421f" stroke-linecap="round"/>',
      );
  for (const id of c.gates)
    out.push(
      '<circle cx="' +
        c.nodes[id][0] +
        '" cy="' +
        -c.nodes[id][1] +
        '" r="' +
        (c.recipe.kind === "island" ? 7 : 4) +
        '" stroke="#702e21" stroke-width="1.4" fill="#f3ba61"/>',
    );
  for (const h of c.houses) {
    if (v.plots)
      out.push(path(h.plot, "none", 'stroke="#80472a" stroke-width=".56"'));
    if (v.buildings)
      out.push(glyph(h, h.id === v.selected, v.issues.includes(h.id)));
  }
  return out.join("\n");
}
export function svg(c: City) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1800" viewBox="' +
    frame(c).join(" ") +
    '" data-plan="1" data-up="Z" data-unit="m"><title>' +
    names[c.recipe.kind] +
    '</title><metadata id="recipe">' +
    JSON.stringify(c.recipe).replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
    "</metadata>" +
    layers(c) +
    "</svg>"
  );
}
export const instance = (h: House) => ({
  id: h.id,
  key: h.asset,
  position: h.pos,
  rotationZ: h.angle,
  heading: heading(h),
  scale: h.scale,
  size: [h.width, h.depth, h.height],
  block: h.block,
  street: h.road,
});
export function json(c: City) {
  return JSON.stringify({
    ...c,
    version: 1,
    units: "m",
    up: "Z",
    instances: c.houses.map(instance),
    audit: audit(c),
  });
}
// Only accept our own primitive data. Never inject imported XML or HTML into the viewer.
function apply(h: House, p: Point, a: number) {
  if (
    ![...p, a].every(Number.isFinite) ||
    p.some((n) => Math.abs(n) > 5000) ||
    Math.abs(a) > 1000
  )
    throw Error("实例坐标或角度无效");
  h.pos = p;
  h.angle = a;
}
export function readPlan(text: string) {
  if (text.length > 15000000) throw Error("文件太大");
  if (text.trimStart().startsWith("{")) {
    const data = JSON.parse(text);
    const c = generate(data.recipe ?? data);
    if (data.houses) {
      if (data.version !== 1 || data.houses.length !== c.houses.length)
        throw Error("城市版本或建筑数量不匹配");
      for (const [i, h] of c.houses.entries()) {
        const b = data.houses[i];
        if (b.id !== h.id || !Array.isArray(b.pos) || b.pos.length !== 3)
          throw Error("实例不匹配");
        apply(h, b.pos, b.angle);
      }
    }
    return c;
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error("仅支持规划器导出的 SVG");
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  if (doc.documentElement?.getAttribute("data-plan") !== "1")
    throw Error("不兼容的布局版本");
  const c = generate(
    JSON.parse(doc.getElementById("recipe")?.textContent ?? "{}"),
  );
  const groups = new Map(
    Array.from(doc.getElementsByTagName("g")).map((g) => [
      g.getAttribute("data-house"),
      g,
    ]),
  );
  for (const h of c.houses) {
    const g = groups.get(h.id),
      m = g
        ?.getAttribute("transform")
        ?.match(
          /^translate\(\s*([-+.\deE]+)[,\s]+([-+.\deE]+)\s*\)\s*rotate\(\s*([-+.\deE]+)\s*\)$/,
        );
    if (!g || !m || !g.hasAttribute("data-z"))
      throw Error("缺少实例或变换 " + h.id);
    apply(
      h,
      [+m[1], -m[2], Number(g.getAttribute("data-z"))],
      (-Number(m[3]) * Math.PI) / 180,
    );
  }
  return c;
}
