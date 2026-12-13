import { contours, relief } from "../growth/atlas";
import { W, H, S, X, Y, cells } from "../growth/terrain";
import { names, type Layer, check, type Recipe } from "./fields";
import { type Plan, bearing } from "./plan";
import { DOMParser } from "@xmldom/xmldom";
export const width = (W - 1) * S,
  height = (H - 1) * S;
export const modes = {
  total: "区域总图",
  natural: "自然地形",
  roads: "区域交通",
  ...names,
};
export type Mode = keyof typeof modes;
export const palette = [
  "#24495c",
  "#347379",
  "#76a38b",
  "#c4c989",
  "#f7d375",
  "#ef9344",
  "#b93e1e",
];
const px = (i: number) => X(i) * S,
  py = (i: number) => height - Y(i) * S;
const xy = (i: number) => px(i) + "," + py(i);
const poly = (d: string, fill: string, stroke: string, w: number, a: number) =>
  '<path fill-rule="evenodd" d="' +
  d +
  '" fill="' +
  fill +
  '" stroke="' +
  stroke +
  '" stroke-width="' +
  w +
  '" opacity="' +
  a +
  '"/>';
export function overlay(p: Plan, mode: Mode) {
  const out: string[] = [];
  if (mode === "natural") return "";
  if (mode === "total") {
    for (const [k, c] of p.cores.entries()) {
      const main = k === 0;
      out.push(
        poly(
          contours((i) => p.owner[i] === k),
          main ? "#da7438" : "#e6b45e",
          main ? "#a04b1b" : "#9b6724",
          2.4,
          0.54,
        ),
      );
      out.push(
        poly(
          contours((i) => p.owner[i] === k && p.cost[i] < 0.56),
          main ? "#b23b26" : "#ba7e32",
          "none",
          0,
          0.54,
        ),
      );
    }
  } else if (mode !== "roads") {
    const v = p.fields[mode];
    for (const [j, color] of palette.entries()) {
      out.push(
        poly(
          contours(
            (i) => !p.t.water[i] && Math.min(6, Math.floor(v[i] * 7)) === j,
            false,
          ),
          color,
          color,
          0.4,
          0.76,
        ),
      );
    }
  }
  const active = mode === "total" || mode === "roads";
  const routes =
    mode === "roads" ? p.routes.filter((r) => r.kind !== "聚落连接") : p.routes;
  for (const bold of [true, false]) {
    for (const r of [...routes].reverse()) {
      const main = r.kind !== "聚落连接";
      out.push(
        '<polyline points="' +
          r.path.map(xy).join(" ") +
          '" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="' +
          (bold ? "#fffae3" : main ? "#994126" : "#76523c") +
          '" opacity="' +
          (active ? 1 : 0.6) +
          '" stroke-width="' +
          ((main ? 6 : 3) + (bold ? 5 : 0)) +
          '"/>',
      );
    }
  }
  if (mode === "roads") {
    for (const r of routes) {
      const i = r.path[Math.floor(r.path.length * 0.31)];
      out.push(
        '<text x="' +
          px(i) +
          '" y="' +
          (py(i) - 24) +
          '" text-anchor="middle" font-size="30" fill="#8f4029" font-weight="bold" stroke="#fffae6" stroke-width="8" paint-order="stroke">' +
          r.kind +
          " · " +
          r.metres +
          " m</text>",
      );
    }
    return out.join("");
  }
  for (const [k, c] of p.cores.entries()) {
    const i = c.cell,
      x = px(i),
      y = py(i),
      dx = px(c.target) - x,
      dy = py(c.target) - y;
    const color = k === 0 ? "#902e1c" : "#173f39";
    if (mode === "total" && (dx || dy)) {
      const len = Math.hypot(dx, dy);
      out.push(
        '<g transform="translate(' +
          x +
          " " +
          y +
          ") rotate(" +
          (Math.atan2(dy, dx) * 180) / Math.PI +
          ')"><path d="M22 0 H' +
          (len - 13) +
          '" stroke="#fff7da" stroke-width="10"/><path d="M22 0 H' +
          (len - 13) +
          '" stroke="' +
          color +
          '" stroke-width="5"/><path transform="translate(' +
          len +
          ' 0)" d="M2 0L-25 -12L-20 0L-25 12Z" fill="' +
          color +
          '" stroke="#fff7da" stroke-width="2"/></g>',
      );
    }
    const ty = dy < 0 ? 54 : -36;
    out.push(
      '<g data-core="' +
        k +
        '" transform="translate(' +
        x +
        " " +
        y +
        ')" style="cursor:pointer"><circle r="17" fill="' +
        color +
        '" stroke="#fff7e4" stroke-width="5"/><circle r="6" fill="#fff8da"/><rect x="-72" y="' +
        (ty - 29) +
        '" rx="6" width="144" height="40" fill="' +
        color +
        '"/><text font-family="system-ui,sans-serif" fill="#fff9e6" font-size="28" text-anchor="middle" font-weight="600" y="' +
        ty +
        '">0' +
        (k + 1) +
        " · " +
        c.driver +
        "</text></g>",
    );
  }
  return out.join("");
}
export function svg(p: Plan, mode: Mode) {
  const meta = JSON.stringify({ version: 3, recipe: p.q, mode })
    .replaceAll("<", "&lt;")
    .replaceAll("&", "&amp;");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    width +
    " " +
    height +
    '" width="' +
    width +
    '" height="' +
    height +
    '"><metadata id="region">' +
    meta +
    "</metadata>" +
    relief(p.t) +
    overlay(p, mode) +
    "</svg>"
  );
}
export function json(p: Plan, mode: Mode) {
  const map = (v: Float32Array) =>
    Array.from(v, (v) => Math.round(v * 10000) / 10000);
  return JSON.stringify({
    version: 3,
    recipe: p.q,
    mode,
    grid: {
      width: W,
      height: H,
      stepMetres: S,
      origin: "SW",
      index: "y*width+x",
      z: map(p.t.z),
      slope: map(p.t.slope),
      water: [...p.t.water],
      wet: map(p.t.wet),
      crossings: p.t.crossings,
    },
    fields: Object.fromEntries(
      Object.entries(p.fields).map(([key, v]) => [key, map(v)]),
    ),
    routes: p.routes,
    owner: [...p.owner],
    cores: p.cores.map((c) => ({
      ...c,
      xyz: [px(c.cell), Y(c.cell) * S, p.t.z[c.cell]],
      factors: p.factorsAt(c.cell),
      direction: bearing(c.cell, c.target),
    })),
  });
}
export function parse(text: string): { recipe: Recipe; mode: Mode } {
  if (text.length > 8000000 || /<!ENTITY|<!DOCTYPE/i.test(text))
    throw Error("区域文件格式错误");
  const data = JSON.parse(
    text.trimStart().startsWith("<")
      ? new DOMParser()
          .parseFromString(text, "image/svg+xml")
          .getElementsByTagName("metadata")[0]?.textContent || "{}"
      : text,
  );
  if (
    data.version !== 3 ||
    !data.recipe ||
    typeof data.mode !== "string" ||
    !Object.hasOwn(modes, data.mode)
  )
    throw Error("请导入区域规划版本的工程");
  const { seed, basin, relief, flow, trade, farm, spacing, pin } = data.recipe;
  const recipe = { seed, basin, relief, flow, trade, farm, spacing, pin };
  check(recipe);
  return { recipe, mode: data.mode };
}
