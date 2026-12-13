import { network } from "./network";
import { DOMParser } from "@xmldom/xmldom";
import { draw, relief, type Mode } from "./atlas";
import { valid, type Settings } from "./history";
import { type Town } from "./city";
import { S, W, H, X, Y } from "./terrain";
export function exportMap(
  town: Town,
  age: number,
  mode: Mode,
  labels: boolean,
) {
  const recipe = JSON.stringify({ settings: town.m.q, age })
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="2040" height="1620" viewBox="0 0 ' +
    S * (W - 1) +
    " " +
    S * (H - 1) +
    '"><metadata id="settlement">' +
    recipe +
    "</metadata>" +
    relief(town.m.t) +
    draw(town, age, mode, labels) +
    "</svg>"
  );
}
export function snapshot(town: Town, age: number) {
  const {
    m: { t, q, roads, core, sites, resourceIds },
    f,
    buildings,
    districts,
    resource,
    patch,
  } = town;
  return JSON.stringify({
    version: 2,
    network: network(town, age),
    settings: q,
    age,
    grid: {
      width: W,
      height: H,
      metres: S,
      origin: "SW",
      up: "Z",
      index: "y*width+x",
      z: [...t.z],
      water: [...t.water],
      slope: [...t.slope],
    },
    core,
    sites: sites.map((s) => (s.age <= age ? s : null)),
    roads: roads.filter((r) => r.age <= age),
    buildings: buildings.filter((h) => h.age <= age),
    districts: [...districts].map((d, i) => (patch[i] <= age ? d : -1)),
    production: [...resource].map((r) =>
      r && sites.find((s) => s.cell === resourceIds[r - 1])!.age <= age ? r : 0,
    ),
    defenses:
      age >= 2 && q.fortify
        ? {
            wall: f.wall,
            gates: f.gates,
            towers: f.towers,
            visibility: [...f.coverage],
            coverage: f.coveragePct,
          }
        : null,
  });
}
export function restore(source: string): { settings: Settings; age: number } {
  if (source.length > 12000000 || /<!DOCTYPE|<!ENTITY/i.test(source))
    throw Error("无法读取此文件");
  const doc = source.trimStart().startsWith("{")
    ? JSON.parse(source)
    : JSON.parse(
        new DOMParser()
          .parseFromString(source, "image/svg+xml")
          .getElementById("settlement")?.textContent ?? "{}",
      );
  if (!doc.settings || ![0, 1, 2, 3].includes(doc.age))
    throw Error("请选择城镇演化版导出的工程或 SVG");
  valid(doc.settings);
  return { settings: doc.settings, age: doc.age };
}
