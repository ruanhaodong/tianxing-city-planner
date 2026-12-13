<script setup lang="ts">
import Studio from "../spatial/Studio.vue";
import { anchors } from "../spatial/graph";
import { ref, shallowRef, computed } from "vue";
import { X, Y, W, H, S, at, dist } from "../growth/terrain";
import { relief } from "../growth/atlas";
import { initial, flows, type Recipe, names, type Layer } from "./fields";
import { plan, bearing, factors } from "./plan";
import {
  overlay,
  svg,
  json,
  parse,
  width,
  height,
  palette,
  modes,
  type Mode,
} from "./maps";
const space = ref(false);
const doc = shallowRef(plan(initial)),
  q = ref<Recipe>({ ...initial }),
  mode = ref<Mode>("total");
const selected = ref(doc.value.cores[0].cell),
  busy = ref(false),
  notice = ref(""),
  pinning = ref(false),
  file = ref<HTMLInputElement>();
const base = computed(() => relief(doc.value.t)),
  art = computed(() => overlay(doc.value, mode.value));
const site = computed(() =>
  doc.value.cores.find((c) => c.cell === selected.value),
);
const ranking = computed(() =>
  doc.value
    .factorsAt(selected.value)
    .map((v, k) => ({ name: factors[k], score: Math.round(v * 100) }))
    .sort((a, b) => b.score - a.score),
);
const summary = ref(""),
  comparison = ref<Recipe>();
const sliders = [
  ["trade", "商贸权重", 0, 180],
  ["farm", "农业权重", 0, 180],
  ["spacing", "聚落间距参考", 240, 550],
] as const;
const labels = ["山前河谷", "冲积水乡", "峡口山道"];
const percent = (v: number) => Math.round(v * 100);
const land = computed(() => doc.value.t);
const main = computed(() => doc.value.cores[0]);
const scale = ref(1);
const view = computed(() => {
  const w = width / scale.value,
    h = height / scale.value;
  return [
    Math.max(0, Math.min(width - w, X(selected.value) * S - w / 2)),
    Math.max(0, Math.min(height - h, height - Y(selected.value) * S - h / 2)),
    w,
    h,
  ].join(" ");
});
function run(next: Recipe, layer: Mode = mode.value, compare = false) {
  if (busy.value) return;
  busy.value = true;
  notice.value = "";
  pinning.value = false;
  const copy = { ...next };
  setTimeout(() => {
    try {
      const old = doc.value,
        cur = plan(copy, old.t);
      const a = old.cores[0],
        b = cur.cores[0];
      comparison.value = compare ? old.q : undefined;
      summary.value = compare
        ? "首选点从「" +
          a.driver +
          "」到「" +
          b.driver +
          "」，位移 " +
          Math.round(dist(a.cell, b.cell) * S) +
          " 米。聚落 " +
          old.cores.length +
          " → " +
          cur.cores.length +
          " 处。"
        : "";
      q.value = { ...copy };
      mode.value = layer;
      doc.value = cur;
      selected.value = b.cell;
      scale.value = 1;
    } catch (e) {
      notice.value = (e as Error).message;
      q.value = { ...doc.value.q };
    } finally {
      busy.value = false;
    }
  }, 35);
}
function compare() {
  run(
    comparison.value ?? {
      ...doc.value.q,
      flow: doc.value.q.flow === 3 ? 0 : 3,
    },
    "total",
    true,
  );
}
function inspect(e: MouseEvent) {
  const el = e.currentTarget as SVGSVGElement;
  const m = el.getScreenCTM();
  if (!m || busy.value) return;
  const a = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  if (a.x < 0 || a.y < 0 || a.x > width || a.y > height) return;
  const k = (e.target as Element)
    .closest("[data-core]")
    ?.getAttribute("data-core");
  const i =
    k != null
      ? doc.value.cores[Number(k)].cell
      : at(a.x / S, (height - a.y) / S);
  if (pinning.value) {
    run({ ...q.value, pin: i }, "total");
    return;
  }
  selected.value = i;
}
function go(hash: string) {
  location.hash = hash;
  location.reload();
}
function save(ext: "svg" | "json") {
  const a = document.createElement("a");
  const source =
    ext === "svg" ? svg(doc.value, mode.value) : json(doc.value, mode.value);
  a.href = URL.createObjectURL(
    new Blob([source], {
      type: ext === "svg" ? "image/svg+xml" : "application/json",
    }),
  );
  a.download =
    "区域规划-" + doc.value.q.seed + "-" + modes[mode.value] + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function read() {
  const f = file.value?.files?.[0];
  if (!f) return;
  try {
    const d = parse(await f.text());
    run(d.recipe, d.mode);
  } catch (e) {
    notice.value = (e as Error).message;
  } finally {
    if (file.value) file.value.value = "";
  }
}
</script>
<template>
  <Studio
    v-if="space"
    :locations="anchors(doc, selected)"
    @close="space = false"
  />
  <div class="region" v-else>
    <div class="top">
      <strong><i>城</i> 城舆</strong><span>区域规划</span>
      <div class="flex"></div>
      <button class="chosen" @click="space = true" :disabled="busy">
        空间设计
      </button>
      <a href="#growth" @click.prevent="go('growth')">旧版演化</a>
      <a href="#classic" @click.prevent="go('classic')">原版布局</a>
      <input type="file" hidden ref="file" accept=".svg,.json" @change="read" />
      <button @click="file?.click()">导入</button
      ><button @click="save('json')">工程 JSON</button
      ><button class="accent" @click="save('svg')">导出 SVG ↗</button>
    </div>
    <div class="shell">
      <div class="panel controls">
        <div class="hd">
          区域条件
          <button class="reset" @click="run(initial, 'total')">恢复默认</button>
        </div>
        <fieldset :disabled="busy">
          <div class="pair">
            <label
              >地貌<select
                v-model="q.basin"
                @change="run({ ...q, pin: undefined })"
              >
                <option
                  v-for="(b, k) in ['foothill', 'delta', 'gorge']"
                  :value="b"
                >
                  {{ labels[k] }}
                </option>
              </select></label
            >
            <label
              >地形种子<input
                type="number"
                v-model.number="q.seed"
                min="0"
                max="999999"
                @change="run({ ...q, pin: undefined })"
            /></label>
          </div>
          <label
            >山体起伏 <b>{{ q.relief }} m</b
            ><input
              type="range"
              min="60"
              max="320"
              step="5"
              v-model.number="q.relief"
              @change="run({ ...q, pin: undefined })"
          /></label>
          <div class="divider"></div>
          <label>过境交通</label>
          <div class="tiles">
            <button
              v-for="(n, k) in flows"
              :class="{ chosen: q.flow === k }"
              @click="run({ ...q, flow: k })"
            >
              {{ n }}
            </button>
          </div>
          <label v-for="[key, title, lo, hi] in sliders"
            >{{ title }}<b>{{ q[key] }}{{ key === "spacing" ? " m" : "%" }}</b
            ><input
              type="range"
              v-model.number="q[key]"
              :min="lo"
              :max="hi"
              step="5"
              @change="run(q)"
          /></label>
          <div class="divider"></div>
          <button
            class="full"
            :class="{ chosen: pinning }"
            @click="
              q.pin != null
                ? run({ ...q, pin: undefined })
                : (pinning = !pinning)
            "
          >
            {{
              q.pin != null
                ? "解除首选点锁定"
                : pinning
                  ? "取消指定"
                  : "在图上指定首选点"
            }}
          </button>
          <button class="accent full" @click="compare">
            {{
              comparison
                ? "切回对照方案"
                : q.flow === 3
                  ? "对照双向通行"
                  : "对照无过境交通"
            }}
          </button>
        </fieldset>
        <p class="summary">
          {{
            summary ||
            "保留地形与资源，只切换交通条件，比较聚落选址和发展方向。"
          }}
        </p>
      </div>
      <div class="center">
        <div class="tabs">
          <button
            v-for="m in ['total', 'natural', 'roads'] as const"
            :class="{ chosen: mode === m }"
            @click="mode = m"
          >
            {{ modes[m] }}
          </button>
          <select
            aria-label="空间分析"
            :value="mode in names ? mode : ''"
            @change="mode = ($event.target as HTMLSelectElement).value as Layer"
            :class="{ tinted: mode in names }"
          >
            <option disabled value="">空间分析 · 10 层</option>
            <option v-for="(name, key) in names" :value="key">
              {{ name }}
            </option>
          </select>
          <div class="flex"></div>
          <button @click="scale = scale === 1 ? 2 : 1">
            {{ scale === 1 ? "放大" : "全图" }}
          </button>
        </div>
        <div class="sheet2">
          <svg
            :viewBox="view"
            @click="inspect"
            :aria-label="modes[mode]"
            class="sheetmap"
          >
            <g v-html="base" />
            <g v-html="art" />
            <circle
              v-if="(mode !== 'natural' && mode !== 'roads') || !site"
              :cx="X(selected) * S"
              :cy="height - Y(selected) * S"
              r="24"
              fill="none"
              stroke="white"
              stroke-width="7"
              pointer-events="none"
            />
            <circle
              v-if="(mode !== 'natural' && mode !== 'roads') || !site"
              :cx="X(selected) * S"
              :cy="height - Y(selected) * S"
              r="24"
              fill="none"
              stroke="#973b20"
              stroke-width="3"
              pointer-events="none"
            />
          </svg>
          <div class="north">北<br />▲</div>
          <div
            class="message"
            v-if="notice || busy || pinning"
            @click="
              notice = '';
              pinning = false;
            "
          >
            {{
              busy
                ? "正在计算选址与路径…"
                : notice || "请点击内陆平地指定首选点"
            }}
            {{ busy ? "" : "×" }}
          </div>
        </div>
        <div class="legend">
          <template v-if="mode in names"
            ><span>低</span>
            <div
              class="gradient"
              :style="{
                background:
                  'linear-gradient(to right,' + palette.join(',') + ')',
              }"
            ></div>
            <span>高</span>　{{ modes[mode] }} · 点选地块查看数值</template
          >
          <template v-else-if="mode === 'total'"
            ><b>● 首选点</b><span>● 次级聚落</span><span>→ 扩张方向</span
            ><span>橙色 · 潜在建设范围</span></template
          >
          <template v-else-if="mode === 'natural'"
            >地形高程与水系　·　每格 12 米</template
          >
          <template v-else
            >仅显示选址前的过境通道　·　{{ flows[q.flow] }}</template
          >
        </div>
      </div>
      <div class="panel details2">
        <div class="hd">
          聚落选址 <small>{{ doc.cores.length }} 处</small>
        </div>
        <div class="sites">
          <button
            v-for="(c, k) in doc.cores"
            :class="{ current: selected === c.cell }"
            @click="
              selected = c.cell;
              mode = 'total';
            "
          >
            <span>0{{ k + 1 }}</span
            ><b>{{ c.driver }}</b
            ><span>{{ ((c.size * S * S) / 10000).toFixed(1) }} ha</span
            ><span
              >向{{
                bearing(c.cell, c.target) === "受限"
                  ? "—"
                  : bearing(c.cell, c.target)
              }}</span
            >
          </button>
        </div>
        <div class="divider"></div>
        <div class="hd">
          {{ site ? (main === site ? "首选点" : "次级聚落") : "地块采样" }}
          <small>{{
            land.water[selected]
              ? "河道"
              : "海拔 " + land.z[selected].toFixed(1) + " m"
          }}</small>
        </div>
        <div class="coords">
          X {{ X(selected) * S }}　Y {{ Y(selected) * S }}　坡度
          {{ percent(land.slope[selected]) }}%
        </div>
        <p v-if="!land.water[selected]">当地发展条件 · 加权得分</p>
        <div v-if="!land.water[selected]" v-for="r in ranking" class="rank">
          <span>{{ r.name }}</span>
          <div><i :style="{ width: Math.min(100, r.score) + '%' }"></i></div>
          <b>{{ r.score }}</b>
        </div>
        <div class="divider"></div>
        <div class="readings">
          <button
            v-for="(name, key) in names"
            :class="{ chosen: mode === key }"
            @click="mode = key"
          >
            {{ name
            }}<b>{{
              land.water[selected] ? "—" : percent(doc.fields[key][selected])
            }}</b>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.region {
  font-size: 14px;
  color: #203f36;
  --line: #dcdcd0;
  background: #faf9f3;
}
.top,
.top strong,
.hd,
.pair,
.legend,
.tabs,
.rank {
  display: flex;
  align-items: center;
  gap: 10px;
}
.top {
  height: 66px;
  padding: 0 22px;
  border-bottom: 1px solid var(--line);
}
.top strong,
.hd {
  font:
    700 21px Songti SC,
    serif;
  letter-spacing: 2px;
}
.top i {
  background: #9d482a;
  color: white;
  font: normal 20px serif;
  border-radius: 5px;
  padding: 6px;
}
.top span {
  border-left: 1px solid #ccc;
  padding-left: 14px;
  margin-left: 8px;
}
.top a,
.reset {
  color: #69766d;
  font: 13px system-ui;
  margin-right: 4px;
}
.flex {
  flex: 1;
}
.shell {
  display: grid;
  grid-template-columns: 246px minmax(0, 1fr) 253px;
  height: calc(100dvh - 66px);
}
.panel {
  padding: 21px 17px;
  overflow: auto;
}
.hd {
  font-size: 18px;
  justify-content: space-between;
}
.hd small,
.coords,
p,
.legend {
  color: #66746a;
  font: 13px/1.65 system-ui;
  letter-spacing: 0;
}
.reset {
  padding: 3px 0;
  border: 0;
  text-decoration: underline;
}
fieldset {
  padding: 0;
  border: 0;
  margin: 0;
  min-width: 0;
}
.pair label {
  min-width: 0;
  flex: 1;
}
.pair label:first-child {
  flex: 1.3;
}
.region select,
input[type="number"] {
  font: inherit;
  color: inherit;
  background: #fffcf6;
  border: 1px solid #ced3c9;
  border-radius: 5px;
  padding: 7px 4px;
}
label {
  display: block;
  margin-top: 17px;
}
label b,
.readings b {
  float: right;
  color: #92462a;
}
label input,
label select {
  display: block;
  width: 100%;
  margin: 7px 0 0;
}
.divider {
  margin: 19px 0 15px;
  border-top: 1px solid var(--line);
}
.tiles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-top: 8px;
}
.tiles button,
.tabs button {
  padding: 7px;
  font-size: 13px;
}
.full {
  width: 100%;
  margin: 5px 0;
}
.summary {
  padding: 11px;
  background: #eeeee2;
  border-radius: 5px;
}
.center {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-inline: 1px solid var(--line);
  background: #ebe9db;
}
.tabs,
.legend {
  padding: 11px 15px;
  gap: 7px;
  flex-wrap: wrap;
  background: #f4f3ea;
}
.tabs select {
  font-size: 13px;
}
.tabs .tinted {
  background: #dce8da;
}
.sheet2 {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
}
.sheetmap {
  width: 100%;
  height: 100%;
  position: absolute;
  cursor: crosshair;
}
.north,
.message {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 5px 9px;
  text-align: center;
  background: #fffceecc;
  border-radius: 4px;
  font-weight: bold;
  font-size: 12px;
  pointer-events: none;
}
.message {
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: 88%;
  font-size: 14px;
  color: white;
  background: #204c42;
  padding: 10px;
  pointer-events: auto;
  cursor: pointer;
}
.legend {
  justify-content: center;
  gap: 13px;
  min-height: 48px;
}
.legend b {
  color: #993f24;
}
.gradient {
  width: 25%;
  height: 9px;
  border-radius: 3px;
}
.sites {
  margin-top: 12px;
}
.sites button {
  width: 100%;
  display: grid;
  grid-template-columns: 26px 40px 1fr 51px;
  text-align: left;
  padding: 7px;
  border: 0;
  font-size: 13px;
  color: #627164;
}
.sites b {
  color: #214639;
}
.sites span:last-child {
  text-align: right;
}
.sites .current,
.sites .current b {
  background: #225447;
  color: white;
}
.coords {
  margin-top: 6px;
}
.rank {
  font-size: 13px;
  margin: 4px 0;
}
.rank div {
  flex: 1;
  background: #e9e9dd;
  height: 6px;
}
.rank i {
  display: block;
  background: #478678;
  height: 100%;
}
.rank b {
  min-width: 27px;
  text-align: right;
  font-weight: 500;
}
.rank:first-of-type i {
  background: #a65231;
}
.readings {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}
.readings button {
  border: 0;
  text-align: left;
  font-size: 12px;
  padding: 5px;
}
@media (max-width: 1120px) {
  .shell {
    grid-template-columns: 220px minmax(0, 1fr) 225px;
  }
  .panel {
    padding: 15px 10px;
  }
  .tabs {
    padding: 9px;
    gap: 5px;
  }
  .tabs button {
    padding: 5px;
  }
  .readings {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 940px) {
  .shell {
    display: grid;
    grid-template-columns: 1fr 1fr;
    height: auto;
  }
  .center {
    grid-column: 1/-1;
    grid-row: 1;
  }
  .sheet2 {
    aspect-ratio: 136/108;
    flex: none;
  }
  .top {
    flex-wrap: wrap;
    height: auto;
    padding: 10px;
    gap: 7px;
  }
  .details2 {
    border-left: 1px solid var(--line);
  }
  .readings {
    grid-template-columns: 1fr 1fr;
  }
}
@media (max-width: 550px) {
  .shell {
    display: flex;
    flex-direction: column;
  }
  .center {
    order: -1;
  }
  .top .flex {
    display: none;
  }
  .top strong {
    font-size: 17px;
  }
  .top span {
    margin: 0;
    padding-left: 8px;
  }
  .top a {
    font-size: 12px;
  }
  .top button {
    font-size: 12px;
  }
  .legend {
    font-size: 11px;
    gap: 6px;
    padding: 5px;
  }
  .tabs select {
    max-width: 108px;
  }
  .tabs button,
  .tabs select {
    font-size: 11px;
  }
  .panel {
    padding: 14px 18px;
  }
  .pair label {
    margin-top: 8px;
  }
  .panel label {
    margin-top: 10px;
  }
}
</style>
