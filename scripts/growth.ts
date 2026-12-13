import { mkdirSync, writeFileSync } from "node:fs";
import { build } from "../src/growth/city";
import {
  defaults,
  cultures,
  type Culture,
  periods,
  valid,
} from "../src/growth/history";
import { exportMap, snapshot } from "../src/growth/files";
import { network } from "../src/growth/network";
import { landscape } from "../src/growth/terrain";
const [seed = "1729", basin = "foothill", dir = "examples/growth"] =
  process.argv.slice(2);
const config = {
  ...defaults,
  seed: +seed,
  basin: basin as typeof defaults.basin,
};
valid(config);
mkdirSync(dir, { recursive: true });
const land = landscape(config.seed, config.basin, config.relief);
const cards = [];
for (const culture of Object.keys(cultures) as Culture[]) {
  const c = build({ ...config, culture }, land);
  writeFileSync(dir + "/" + culture + ".json", snapshot(c, 3));
  const rows = [];
  for (let age = 0; age < 4; age++) {
    const net = network(c, age);
    if (!net.connected) throw Error(culture + " 断路");
    const file = culture + age + ".svg";
    writeFileSync(dir + "/" + file, exportMap(c, age, "城郭", true));
    rows.push({
      file,
      buildings: c.buildings.filter((b) => b.age <= age).length,
      metres: Math.round(net.segments.reduce((s, x) => s + x.metres, 0)),
      flows: net.jobs.length,
      gates: age >= 2 ? c.f.gates.length : 0,
    });
  }
  const focus = c.m.sites.find((s) => s.cell === c.m.focus)!;
  cards.push({
    type: culture,
    name: cultures[culture],
    site: c.m.sites[0].name,
    why: c.m.sites[0].why,
    axis: focus.name,
    rows,
  });
  console.log(
    culture,
    rows.map((r) => r.buildings),
    c.f.gates.length,
    c.f.coveragePct,
  );
}
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>一地四城 · 城舆</title>
<style>body{background:#f5f3eb;margin:0;font:15px system-ui;color:#24443a}main{max-width:1550px;margin:28px auto;padding:0 3%}h1,h2{font-family:Songti SC,serif;margin:0 0 9px}h1{font-size:36px}header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px}p{margin:5px 0 14px}section{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:20px}article{background:#fffcf4;padding:17px;border:1px solid #ddd9cb;border-radius:10px}img{display:block;width:100%;border-radius:4px}a{color:#21524c}span{font-size:14px;color:#6f5c49;float:right}button{padding:9px 14px;background:transparent;border:1px solid #a5b4a3;border-radius:6px;color:inherit;font:inherit;cursor:pointer;margin-right:4px}button.sel{background:#174c3e;color:white}footer{display:flex;flex-wrap:wrap;justify-content:space-between;gap:5px;padding-top:12px}b{color:#964325}nav{position:sticky;top:0;background:#f5f3eb;padding:10px 0;z-index:2}@media(max-width:820px){section{grid-template-columns:1fr}span{float:none;display:block}button{padding:7px 9px}}</style>
<main><header><div><h1>一地四城</h1><p>相同地形与扩张需求，分别从漕运、宗族、山门和关隘起步。点击地图放大。</p></div><b>地形种子 ${config.seed}　·　12 米网格</b></header>
<nav>${periods.map((p, i) => '<button onclick="show(' + i + ')">' + p + "</button>").join("")}</nav><section></section></main>
<script>const cards=${JSON.stringify(cards)};function show(i){document.querySelectorAll('button').forEach((b,j)=>b.classList.toggle('sel',j===i));document.querySelector('section').innerHTML=cards.map(c=>{const v=c.rows[i];return '<article><span>'+c.site+' → '+c.axis+'</span><h2>'+c.name+'</h2><p>'+c.why+'</p><a href="'+v.file+'"><img src="'+v.file+'" alt="'+c.name+'"></a><footer><b>'+v.buildings+' 栋 · '+v.gates+' 座城门</b> 路网 '+(v.metres/1000).toFixed(2)+' km · '+v.flows+' 条货运线 <a href="'+c.type+'.json">末期工程</a></footer></article>'}).join('')}show(3)</script></html>`;
writeFileSync(dir + "/一地四城.html", html);
