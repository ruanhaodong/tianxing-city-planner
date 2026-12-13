<script setup lang="ts">
import { computed, ref, shallowRef, onMounted } from "vue";
import {
  type Settings,
  defaults,
  periods,
  basins,
  cultures,
  valid,
} from "./history";
import { type Town, build } from "./city";
import { type Mode, layers, tint, times, draw, relief } from "./atlas";
import { S, W, H, X, Y, at, inside } from "./terrain";
import { network } from "./network";
import { snapshot, exportMap, restore } from "./files";
import "./growth.css";
const q = ref<Settings>({ ...defaults }),
  town = shallowRef<Town>();
const age = ref(3),
  mode = ref<Mode>("城郭"),
  labels = ref(true),
  chosen = ref(0),
  home = ref(false),
  msg = ref(""),
  busy = ref(false);
const file = ref<HTMLInputElement>(),
  svg = ref<SVGSVGElement>(),
  zoom = ref(1);
const width = S * (W - 1),
  height = S * (H - 1);
const eye = ref([width / 2, height / 2]);
const view = computed(() =>
  [
    eye.value[0] - width / zoom.value / 2,
    eye.value[1] - height / zoom.value / 2,
    width / zoom.value,
    height / zoom.value,
  ].join(" "),
);
const base = computed(() => (town.value ? relief(town.value.m.t) : ""));
const art = computed(() =>
  town.value
    ? draw(town.value, age.value, mode.value, labels.value, chosen.value)
    : "",
);
const site = computed(() => town.value?.m.sites[chosen.value]);
const live = computed(
  () => town.value?.buildings.filter((b) => b.age <= age.value) ?? [],
);
const focus = computed(() =>
  town.value?.m.sites.find((s) => s.cell === town.value?.m.focus),
);
const local = computed(() =>
  live.value.filter((b) => b.district === chosen.value),
);
const selected = ref("");
const house = computed(() => live.value.find((h) => h.id === selected.value));
const supply = computed(() =>
  town.value ? network(town.value, age.value) : undefined,
);
const reason = computed(() => {
  if (!town.value) return "";
  const m = town.value.m,
    s = m.sites[0],
    p = focus.value!;
  return [
    s.name +
      "先落在标高 " +
      m.t.z[m.core].toFixed(1) +
      " 米的缓坡上，最早的往来方向指向" +
      p.name +
      "。",
    "驿道和货路在旧市交会，商户沿街开店，仓运靠近河岸。",
    m.q.fortify
      ? "沿旧城陆路可达范围围合城垣，旧路穿越处开门，按视域选择望楼。"
      : "开放聚落沿旧路扩建，未围合城垣。",
    "新增街巷优先通向" + p.name + "，新市和工坊沿运输通道向外延伸。",
  ][age.value];
});
const legend = computed(
  () =>
    ({
      城郭: "墨青民居　赭红商铺　白线为街巷",
      地势: "浅黄低地　深绿高地　蓝色水系",
      分坊: "各片区由中心沿可达地面扩展，点击查看归属",
      生计: "金色田庄　深绿林场　灰色石场　红线货道",
      守望:
        age.value < 2
          ? "筑城后可查看城门与视域"
          : town.value?.m.q.fortify
            ? "青色为望楼可见地面　金点为城门"
            : "当前未设城防",
      年轮: "屋顶颜色表示最初建造阶段",
    })[mode.value],
);
function reset() {
  zoom.value = 1;
  eye.value = [width / 2, height / 2];
}
function choose(i: number, h = "") {
  chosen.value = i;
  selected.value = h;
}
function step(i: number) {
  age.value = i;
  if ((site.value?.age ?? 0) > i) choose(0);
}
function rebuild(change = false) {
  if (busy.value) return;
  busy.value = true;
  msg.value = "";
  home.value = false;
  if (change) delete q.value.origin;
  const next = { ...q.value };
  setTimeout(() => {
    try {
      valid(next);
      const old = town.value?.m.t;
      town.value = build(
        next,
        old &&
          old.seed === next.seed &&
          old.basin === next.basin &&
          old.relief === next.relief
          ? old
          : undefined,
      );
      choose(0);
      reset();
    } catch (e) {
      msg.value = String(e);
      q.value = { ...(town.value?.m.q ?? defaults) };
    } finally {
      busy.value = false;
    }
  }, 45);
}
onMounted(() => rebuild());
function locationRegion() {
  location.hash = "";
  location.reload();
}
function locationClassic() {
  location.hash = "classic";
  location.reload();
}
function save(ext: "json" | "svg") {
  if (!town.value) return;
  const text =
    ext === "json"
      ? snapshot(town.value, age.value)
      : exportMap(town.value, age.value, mode.value, labels.value);
  const a = document.createElement("a");
  const p = town.value.m.q;
  a.download =
    cultures[p.culture] + "-" + p.seed + "-" + periods[age.value] + "." + ext;
  a.href = URL.createObjectURL(
    new Blob([text], {
      type: ext === "svg" ? "image/svg+xml" : "application/json",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1600);
}
async function load() {
  const f = file.value?.files?.[0];
  if (!f) return;
  try {
    const doc = restore(await f.text());
    q.value = doc.settings;
    age.value = doc.age;
    rebuild();
  } catch (e) {
    msg.value = String(e);
  }
  file.value!.value = "";
}
function cursor(e: MouseEvent) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
    svg.value!.getScreenCTM()!.inverse(),
  );
  return [p.x, p.y];
}
let drag: number[] | undefined,
  target: Element | null = null;
function down(e: PointerEvent) {
  target = e.target as Element;
  drag = [e.clientX, e.clientY, ...eye.value];
  svg.value!.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  if (!drag) return;
  const s = svg.value!.getScreenCTM()!.a;
  eye.value = [
    drag[2] - (e.clientX - drag[0]) / s,
    drag[3] - (e.clientY - drag[1]) / s,
  ];
}
function up(e: PointerEvent) {
  if (!drag) return;
  const moved = Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) > 5;
  drag = undefined;
  if (moved || !town.value) return;
  const [x, y] = cursor(e),
    p = at(x / S, (height - y) / S);
  if (!inside(x / S, (height - y) / S)) return;
  if (home.value) {
    q.value.origin = p;
    rebuild();
    return;
  }
  const site = target?.closest("[data-site]")?.getAttribute("data-site");
  const h = target?.closest("[data-house]")?.getAttribute("data-house");
  const b = live.value.find((b) => b.id === h);
  if (site) choose(+site);
  else if (b) choose(b.district, b.id);
  else if (town.value.patch[p] <= age.value) choose(town.value.districts[p]);
  else choose(0);
}
function scale(f: number, e?: WheelEvent) {
  const old = zoom.value,
    z = Math.min(10, Math.max(1, old * f));
  if (z === 1) {
    reset();
    return;
  }
  if (e) {
    const p = cursor(e);
    eye.value = p.map((a, i) => a + ((eye.value[i] - a) * old) / z);
  }
  zoom.value = z;
}
</script>
<template>
  <div class="atlas">
    <header>
      <strong><i>城</i> 城舆</strong><span>聚落演化</span><em></em>
      <a href="#" @click.prevent="locationRegion">区域规划</a>
      <a href="#classic" @click.prevent="locationClassic">原版布局</a
      ><input
        hidden
        type="file"
        ref="file"
        accept=".svg,.json"
        @change="load"
      />
      <button @click="file?.click()">导入</button
      ><button @click="save('json')">工程 JSON</button
      ><button class="accent" @click="save('svg')">导出 SVG ↗</button>
    </header>
    <div class="workspace">
      <div class="left">
        <div class="title">自然地理</div>
        <div class="row">
          <select v-model="q.basin" @change="rebuild(true)">
            <option v-for="(n, k) in basins" :value="k">{{ n }}</option></select
          ><input
            type="number"
            min="0"
            max="9999999"
            v-model.number="q.seed"
            aria-label="地形种子"
            @change="rebuild(true)"
          /><button
            @click="
              q.seed = Math.floor(Math.random() * 999999);
              rebuild(true);
            "
            title="切换地形种子"
          >
            换图
          </button>
        </div>
        <label class="param"
          >山体起伏 <b>{{ q.relief }} m</b
          ><input
            type="range"
            min="60"
            max="320"
            step="5"
            v-model.number="q.relief"
            @change="rebuild(true)"
        /></label>
        <div class="title lined">立城之本</div>
        <div class="types">
          <button
            v-for="(n, k) in cultures"
            :class="{ chosen: q.culture === k }"
            @click="
              q.culture = k;
              rebuild(true);
            "
          >
            {{ n }}
          </button>
        </div>
        <div class="notes">
          {{
            q.origin !== undefined ? "已指定起源位置" : town?.m.sites[0].why
          }}。切换起源保留地形，重新推演发展。
        </div>
        <div class="row">
          <button @click="home = !home" :class="{ chosen: home }">
            {{ home ? "取消选址" : "在图上选址" }}</button
          ><button @click="rebuild(true)">自动选址</button>
        </div>
        <label class="param"
          >扩张需求 <b>{{ q.demand }}%</b
          ><input
            type="range"
            min="50"
            max="170"
            step="10"
            v-model.number="q.demand"
            @change="rebuild()"
        /></label>
        <label class="param"
          >城防规模 <b>{{ ["开放", "紧凑", "常规", "扩围"][q.fortify] }}</b
          ><input
            type="range"
            min="0"
            max="3"
            v-model.number="q.fortify"
            @change="rebuild()"
        /></label>
        <div class="place" v-if="mode === '生计' && supply">
          <strong>生产与运输</strong>
          <div class="details" v-for="j in supply.jobs">
            {{ j.goods }} · {{ j.from }} → {{ j.to }}<br />{{
              j.area ? (j.area / 10000).toFixed(2) + " 公顷　" : ""
            }}{{ j.metres }} 米
          </div>
        </div>
        <div class="place" v-else-if="town && site">
          <div class="cap">{{ site.role }}　 /　 {{ periods[site.age] }}期</div>
          <strong>{{ site.name }}</strong>
          <p>{{ site.why }}</p>
          <div class="details">
            标高 {{ town.m.t.z[site.cell].toFixed(1) }} m　·　{{ local.length }}
            栋建筑
          </div>
          <div v-if="house" class="details">
            {{ house.model }}　{{ house.w.toFixed(1) }} ×
            {{ house.d.toFixed(1) }} m<br />朝向
            {{ house.heading.toFixed(1) }}°　Z {{ house.xyz[2].toFixed(1) }} m
          </div>
          <div class="details" v-else-if="site.parent >= 0">
            关联　{{ town.m.sites.find((s) => s.cell === site?.parent)?.name }}
          </div>
        </div>
      </div>
      <div class="right">
        <div class="modes">
          <button
            v-for="n in layers"
            @click="mode = n"
            :class="{ chosen: mode === n }"
          >
            {{ n }}</button
          ><em></em
          ><label><input type="checkbox" v-model="labels" />地名</label>
        </div>
        <div class="sheet">
          <svg
            ref="svg"
            :viewBox="view"
            @wheel.prevent="scale(Math.exp(-$event.deltaY * 0.0018), $event)"
            @pointerdown="down"
            @pointermove="move"
            @pointerup="up"
            @pointercancel="drag = undefined"
            :class="{ pin: home }"
          >
            <g v-html="base" />
            <g v-html="art" />
            <g
              pointer-events="none"
              transform="translate(32 50)"
              fill="#273e32"
            >
              <path d="M0 -24L-7 7 0 2 7 7Z" />
              <text y="27" text-anchor="middle" font-size="18">北</text>
            </g>
            <g
              pointer-events="none"
              transform="translate(35 1265)"
              fill="#273e32"
            >
              <path
                d="M0 -9V0H200V-9 M100 0v-6"
                stroke="#273e32"
                stroke-width="3"
                fill="none"
              />
              <text x="100" y="-14" text-anchor="middle" font-size="19">
                200 m
              </text>
            </g>
          </svg>
          <div class="zoom">
            <button @click="scale(1.45)">＋</button
            ><button @click="reset()">{{ Math.round(zoom * 100) }}%</button
            ><button @click="scale(0.7)">−</button>
          </div>
          <div v-if="busy" class="busy">正在推演城镇发展…</div>
          <button
            v-if="msg || home"
            class="notice"
            @click="
              msg = '';
              home = false;
            "
          >
            {{ msg || "点击河岸以外的缓坡，指定建城起点" }}　×
          </button>
        </div>
        <div class="caption">
          <div v-if="mode === '年轮'">
            <span v-for="(n, i) in periods" :style="{ color: times[i] }"
              >● {{ n }}　</span
            >
          </div>
          <span v-else>{{ legend }}</span
          ><em></em>
          <b v-if="town && mode === '守望' && age >= 2 && q.fortify"
            >{{ town.f.towers.length }} 望楼 · 外路可见
            {{ town.f.coveragePct }}%</b
          >
          <b v-else
            >{{ live.length }} 栋　{{
              town?.m.sites.filter((s) => s.age <= age && s.role !== "驿路")
                .length
            }}
            片区</b
          >
        </div>
        <div class="timeline">
          <div class="ages">
            <button
              v-for="(n, i) in periods"
              @click="step(i)"
              :class="{ active: age === i }"
            >
              <span>0{{ i + 1 }}</span> {{ n }}
            </button>
          </div>
          <p>{{ reason }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
