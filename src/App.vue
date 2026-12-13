<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { generate, preset, names } from "./plan";
import { type Recipe, type Kind, uses, route, heading, center } from "./model";
import {
  type Zone,
  frame,
  svg,
  layers,
  readPlan,
  json,
  basic,
  palette,
} from "./svg";
import { audit } from "./check";
import "./style.css";
function back() {
  location.hash = "growth";
  location.reload();
}
const keys = Object.keys(names) as Kind[];
const initial = keys.find((k) => location.hash === "#" + k) ?? "organic";
const city = shallowRef(generate(preset(initial))),
  q = ref({ ...city.value.recipe }),
  view = ref({ ...basic });
const stats = computed(() => audit(city.value)),
  legacy = computed(() => q.value.kind === "island");
const descriptions = {
  island: "原城 · 八环三十二向",
  axis: "主街十字交汇，方整街坊",
  river: "两岸沿河展开，桥梁缝合路网",
  organic: "顺坡分区，保留陡坡山林",
};
const fields = [
  ["size", "城区宽度", 360, 900, 10, "m"],
  ["divisions", "每向分区", 4, 10, 1, ""],
  ["density", "住宅与商铺密度", 0.2, 1, 0.02, "%"],
  ["setback", "建筑退界", 1, 6, 0.5, "m"],
  ["green", "园林比例", 0, 0.4, 0.02, "%"],
  ["relief", "地形起伏参数", 0, 65, 1, "m"],
] as const;
const modes: [Zone, string][] = [
  ["zones", "分区"],
  ["elevation", "地势"],
  ["access", "到城门距离"],
];
const file = ref<HTMLInputElement>(),
  msg = ref(""),
  routing = ref(false);
const path = computed(() => {
  const c = city.value;
  return route(c, c.gates[0], c.gates[c.gates.length / 2]);
});
const auditIds = computed(() => [
  ...stats.value.conflicts,
  ...stats.value.outside,
]);
const art = computed(() =>
  layers(city.value, {
    ...view.value,
    issues: auditIds.value,
    route: routing.value ? path.value.ids : [],
  }),
);
const full = computed(() => frame(city.value));
const zoom = ref(1),
  offset = ref([0, 0]);
const box = computed(() => {
  const size = full.value[2] / zoom.value;
  return [
    offset.value[0] - size / 2,
    offset.value[1] - size / 2,
    size,
    size,
  ].join(" ");
});
const selected = computed(() =>
  city.value.houses.find((h) => h.id === view.value.selected),
);
const ward = computed(() =>
  city.value.blocks.find(
    (b) => b.id === (selected.value?.block ?? view.value.selected),
  ),
);
const draft = ref({ x: 0, y: 0, z: 0, heading: 0 });
function select(id: string) {
  view.value.selected = id;
  msg.value = "";
  const h = selected.value;
  if (h)
    draft.value = {
      x: +h.pos[0].toFixed(3),
      y: +h.pos[1].toFixed(3),
      z: +h.pos[2].toFixed(3),
      heading: +heading(h).toFixed(2),
    };
}
function adjust() {
  const d = draft.value,
    h = selected.value;
  if (
    !h ||
    Object.values(d).some((x) => !Number.isFinite(x) || Math.abs(x) > 3000)
  ) {
    msg.value = "请输入有效数值";
    return;
  }
  const pos: [number, number, number] = [d.x, d.y, d.z];
  const next = { ...h, pos, angle: ((180 - d.heading) * Math.PI) / 180 };
  city.value = {
    ...city.value,
    houses: city.value.houses.map((o) => (o === h ? next : o)),
  };
  msg.value = "已更新实例，路网保持原位";
}
function fit() {
  offset.value = [0, 0];
  zoom.value = 1;
}
function run(keep = false) {
  try {
    const recipe = JSON.parse(JSON.stringify(q.value)) as Recipe;
    if (
      recipe.divisions !== city.value.recipe.divisions ||
      recipe.kind !== city.value.recipe.kind
    )
      delete recipe.zones;
    city.value = generate(recipe);
    q.value = { ...recipe };
    if (!keep) {
      select("");
      fit();
    }
    msg.value = "";
  } catch (e) {
    msg.value = String(e);
  }
}
function zone(use: (typeof uses)[number] | "自动") {
  if (!ward.value) return;
  const zones = { ...city.value.recipe.zones },
    id = ward.value.id;
  if (use === "自动") delete zones[id];
  else zones[id] = use;
  const current = city.value;
  q.value = { ...current.recipe, zones };
  run(true);
  const edited = new Map(
    current.houses.filter((h) => h.block !== id).map((h) => [h.id, h]),
  );
  city.value = {
    ...city.value,
    houses: city.value.houses.map((h) => edited.get(h.id) ?? h),
  };
  select(id);
}
function switchTo(k: Kind) {
  q.value = preset(k);
  routing.value = false;
  view.value = { ...basic };
  run();
}
function save(ext: "svg" | "json") {
  const c = city.value,
    url = URL.createObjectURL(
      new Blob([ext === "svg" ? svg(c) : json(c)], {
        type: ext === "svg" ? "image/svg+xml" : "application/json",
      }),
    );
  const a = document.createElement("a");
  a.href = url;
  a.download = names[c.recipe.kind] + "-" + c.recipe.seed + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
async function load() {
  const f = file.value?.files?.[0];
  if (!f) return;
  try {
    if (f.size > 15000000) throw Error("文件过大");
    const c = readPlan(await f.text());
    city.value = c;
    q.value = { ...c.recipe };
    select("");
    fit();
    msg.value = "已载入 " + f.name;
  } catch (e) {
    msg.value = "导入失败 " + String(e);
  }
  if (file.value) file.value.value = "";
}
const map = ref<SVGSVGElement>();
let drag: { x: number; y: number; id: string; start: number[] } | null = null;
function down(e: PointerEvent) {
  const el = (e.target as Element).closest("[data-house],[data-block]");
  drag = {
    x: e.clientX,
    y: e.clientY,
    id: el?.getAttribute("data-house") ?? el?.getAttribute("data-block") ?? "",
    start: offset.value,
  };
  map.value?.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  if (!drag || !map.value) return;
  const s =
    full.value[2] /
    zoom.value /
    Math.min(map.value.clientWidth, map.value.clientHeight);
  offset.value = [
    drag.start[0] - (e.clientX - drag.x) * s,
    drag.start[1] - (e.clientY - drag.y) * s,
  ];
}
function up(e: PointerEvent) {
  if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4)
    select(drag.id);
  drag = null;
}
function magnify(f: number, e?: WheelEvent) {
  const old = zoom.value,
    next = Math.max(0.75, Math.min(18, old * f));
  if (e && map.value) {
    const m = map.value.getBoundingClientRect(),
      s = (full.value[2] * (1 / old - 1 / next)) / Math.min(m.width, m.height);
    offset.value = [
      offset.value[0] + s * (e.clientX - m.left - m.width / 2),
      offset.value[1] + s * (e.clientY - m.top - m.height / 2),
    ];
  }
  zoom.value = next;
}
</script>
<template>
  <header>
    <strong><i>城</i> 城舆</strong><span>城市布局实验室</span
    ><a href="./城舆.html" @click.prevent="back">聚落演化</a><em></em>
    <input type="file" hidden ref="file" accept=".json,.svg" @change="load" />
    <button @click="file?.click()">导入</button
    ><button @click="save('json')">工程 JSON</button
    ><button class="accent" @click="save('svg')">导出 SVG ↗</button>
  </header>
  <main>
    <aside>
      <h3>城市形态</h3>
      <div class="choices">
        <button
          v-for="k in keys"
          :key="k"
          @click="switchTo(k)"
          :class="{ chosen: q.kind === k }"
        >
          {{ names[k] }}
        </button>
      </div>
      <p>{{ descriptions[q.kind] }}</p>
      <h3>布局参数</h3>
      <div class="seed">
        <label for="seed">种子</label
        ><input
          id="seed"
          type="number"
          min="0"
          v-model.number="q.seed"
        /><button
          title="更换种子并生成"
          @click="
            q.seed = Math.floor(Math.random() * 999999);
            run();
          "
        >
          换一张
        </button>
      </div>
      <p v-if="legacy">
        保留天星城原有街网，换种子可重排沿街建筑。中心为圣山预留范围。
      </p>
      <template v-else
        ><label
          v-for="[k, label, min, max, step, unit] in fields"
          class="field"
          :key="k"
          >{{ label
          }}<b>{{ unit === "%" ? Math.round(q[k] * 100) : q[k] }} {{ unit }}</b
          ><input
            type="range"
            :min="min"
            :max="max"
            :step="step"
            v-model.number="q[k]" /></label
      ></template>
      <div class="buttons">
        <button @click="switchTo(q.kind)">还原</button
        ><button class="accent" @click="run()">按参数重建</button>
      </div>
      <p>重建会重新排布建筑。请先导出需要保留的手工调整。</p>
      <div
        class="audit"
        :class="{
          fail:
            stats.disconnected.length ||
            auditIds.length ||
            stats.badEdges.length,
        }"
      >
        {{ stats.disconnected.length ? "路网不连通" : "路网连通" }} ·
        {{ stats.overlapPairs }} 对重叠
        <span v-if="!legacy">· {{ stats.outside.length }} 越界</span>
      </div>
    </aside>
    <section>
      <div class="bar">
        <strong>{{ names[city.recipe.kind] }}</strong
        ><span
          >{{ city.blocks.length }} 街区　{{ city.houses.length }} 建筑　{{
            stats.bridges
          }}
          桥</span
        ><em></em
        ><button
          v-for="[k, title] in modes"
          :class="{ chosen: view.zone === k }"
          @click="view.zone = k"
        >
          {{ title }}
        </button>
      </div>
      <div class="canvas" :class="{ sea: legacy }">
        <svg
          ref="map"
          :viewBox="box"
          @pointerdown="down"
          @pointermove="move"
          @pointerup="up"
          @pointercancel="drag = null"
          @wheel.prevent="magnify(Math.exp(-$event.deltaY * 0.0018), $event)"
          v-html="art"
        ></svg>
        <div class="compass">北<br />▲</div>
        <div class="zoom">
          <button @click="magnify(1.4)">＋</button
          ><button @click="fit()">{{ Math.round(zoom * 100) }}%</button
          ><button @click="magnify(0.714)">−</button>
        </div>
        <div class="key" v-if="!legacy && view.zone === 'zones'">
          <span v-for="(cl, n) in palette"
            ><i :style="{ background: cl }"></i>{{ n }}</span
          >
        </div>
        <div class="key" v-else>
          {{
            view.zone === "access"
              ? "青绿近 · 赭黄远"
              : view.zone === "elevation"
                ? "青绿低 · 赭黄高"
                : "浅色三角指向正门"
          }}　金色圆点为城门
        </div>
        <article v-if="ward">
          <button class="x" @click="select('')">×</button>
          <h3>{{ ward.zone }} · {{ ward.id }}</h3>
          <p>至最近城门 {{ Math.round(ward.access) }} m</p>
          <template v-if="selected">
            <strong>{{ selected.asset }}　{{ selected.id }}</strong>
            <div class="grid">
              <label v-for="(_, k) in draft"
                >{{ k === "heading" ? "朝向 °" : k.toUpperCase() + " m"
                }}<input type="number" step=".1" v-model.number="draft[k]"
              /></label>
            </div>
            <button class="accent" @click="adjust">更新位置与朝向</button>
            <p v-if="auditIds.includes(selected.id)" class="fail">
              此建筑与其他占地重叠或超出原地块
            </p>
            <button @click="select(ward.id)">查看所属街区</button>
          </template>
          <template v-else>
            <p>
              区内
              {{ city.houses.filter((h) => h.block === ward?.id).length }}
              栋建筑 · 平均标高 {{ center(ward.ring)[2].toFixed(1) }} m
            </p>
            <template v-if="!legacy && ward.zone !== '山林'">
              <p>更换用途只重建选中街区。</p>
              <div class="choices">
                <button
                  v-for="u in uses"
                  @click="zone(u)"
                  :class="{ chosen: u === ward.zone }"
                >
                  {{ u }}</button
                ><button @click="zone('自动')">自动</button>
              </div></template
            >
          </template>
        </article>
      </div>
      <footer>
        <label><input type="checkbox" v-model="view.roads" />路网</label
        ><label><input type="checkbox" v-model="view.buildings" />建筑</label
        ><label><input type="checkbox" v-model="view.plots" />占地</label
        ><label><input type="checkbox" v-model="routing" />跨城寻路</label
        ><em></em
        ><span>{{
          routing
            ? "城门之间 " + Math.round(path.distance) + " m"
            : "点击建筑或街区编辑 · 拖动平移 · 滚轮缩放"
        }}</span>
      </footer>
    </section>
  </main>
  <button class="message" v-if="msg" @click="msg = ''">{{ msg }}　×</button>
</template>
