import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { generate, preset, names } from "../src/plan";
import { type Kind } from "../src/model";
import { svg, json, readPlan } from "../src/svg";
import { audit } from "../src/check";
const [input, seed, dir = "examples"] = process.argv.slice(2);
const all = Object.keys(names) as Kind[];
mkdirSync(dir, { recursive: true });
for (const key of input ? [input] : all) {
  const c = Object.hasOwn(names, key)
    ? generate({
        ...preset(key as Kind),
        ...(seed && seed !== "-" ? { seed: Number(seed) } : {}),
      })
    : readPlan(readFileSync(key, "utf8"));
  const base = dir + "/" + c.recipe.kind + "-" + c.recipe.seed;
  const a = audit(c);
  console.log(
    base,
    c.blocks.length,
    "街区",
    c.houses.length,
    "建筑",
    a.bridges,
    "桥",
    a.metres,
    "m",
    a.overlapPairs,
    "重叠",
    a.outside.length,
    "越界",
  );
  if (a.disconnected.length || a.badEdges.length) throw Error("路网断开");
  writeFileSync(base + ".svg", svg(c));
  writeFileSync(base + ".json", json(c));
}
