<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  compose,
  preset,
  connected,
  type Anchor,
  type Settings,
} from "./graph";
import { start, drawing, project, unpack, type Options } from "./draw";
import Stage from "./Stage.vue";
const props = defineProps<{ locations: { bridge: Anchor; gate: Anchor } }>();
defineEmits(["close"]);
const q = ref<Settings>(preset("bridge", props.locations.bridge));
const opt = ref<Options>({ ...start }),
  file = ref<HTMLInputElement>(),
  msg = ref("");
const scene = computed(() => compose(q.value)),
  bridge = computed(() => q.value.kind === "bridge");
const view = computed(() => drawing(scene.value, opt.value));
const tower = computed(() => scene.value.levels.at(-1)!.origin[2]);
const highest = computed(() => Math.ceil(tower.value + 3.3));
const test = computed(() => connected(scene.value, "south", "north"));
function pick(kind: Settings["kind"]) {
  q.value = preset(kind, props.locations[kind]);
  opt.value = { ...start, view: opt.value.view };
  msg.value = "";
}
watch(highest, (h) => {
  opt.value.z = Math.min(h, opt.value.z);
});
function save(fmt: string) {
  const a = document.createElement("a");
  const raw =
    fmt === "svg"
      ? drawing(
          scene.value,
          opt.value.view === "三维"
            ? { ...opt.value, view: "剖面" }
            : opt.value,
        )
      : project(scene.value, opt.value);
  a.href = URL.createObjectURL(
    new Blob([raw], {
      type: fmt === "svg" ? "image/svg+xml" : "application/json",
    }),
  );
  a.download = (bridge.value ? "廊桥" : "城楼") + "-空间设计." + fmt;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function load() {
  const f = file.value?.files?.[0];
  if (!f) return;
  try {
    const d = unpack(await f.text());
    q.value = d.q;
    opt.value = d.opt;
    msg.value = "已恢复文件中的位置和空间参数。";
  } catch (e) {
    msg.value = (e as Error).message;
  } finally {
    file.value!.value = "";
  }
}
</script>
<template>
  <div class="studio">
    <div class="head">
      <button @click="$emit('close')">← 区域规划</button
      ><strong>空间设计</strong><em></em>
      <input type="file" hidden ref="file" accept=".json,.svg" @change="load" />
      <button @click="file?.click()">导入</button
      ><button @click="save('json')">空间 JSON</button
      ><button class="accent" @click="save('svg')">
        {{ opt.view === "三维" ? "导出剖面 SVG" : "导出 SVG" }}
      </button>
    </div>
    <div class="workspace3">
      <div class="panel3">
        <h3>建筑组合</h3>
        <div class="pair3">
          <button :class="{ chosen: bridge }" @click="pick('bridge')">
            廊桥</button
          ><button :class="{ chosen: !bridge }" @click="pick('gate')">
            城墙塔楼
          </button>
        </div>
        <p class="note">
          {{ q.anchor.source }}　·　轴向 {{ q.anchor.yaw.toFixed(1) }}°<br />X
          {{ q.anchor.x.toFixed(1) }}　Y {{ q.anchor.y.toFixed(1)
          }}<br />基准高程 {{ q.anchor.z.toFixed(2) }} m<br />{{
            bridge ? "估算河宽" : "墙段长度"
          }}
          {{ q.anchor.length }} m
        </p>
        <h3>垂直尺寸</h3>
        <label
          >{{ bridge ? "桥面高度" : "城墙高度" }}<b>{{ q.rise.toFixed(1) }} m</b
          ><input
            aria-label="平台高度"
            type="range"
            min="3"
            max="14"
            step=".1"
            v-model.number="q.rise"
        /></label>
        <label
          >{{ bridge ? "廊柱高度" : "塔楼层高" }}<b>{{ q.room.toFixed(1) }} m</b
          ><input
            aria-label="上层高度"
            type="range"
            min="2.5"
            max="6"
            step=".1"
            v-model.number="q.room"
        /></label>
        <label v-if="!bridge"
          >门洞目标高度<b>{{ q.opening.toFixed(1) }} m</b
          ><input
            type="range"
            min="3"
            max="7"
            step=".1"
            v-model.number="q.opening"
        /></label>
        <label
          >下层净空要求<b>{{ q.clear.toFixed(1) }} m</b
          ><input
            aria-label="净空要求"
            type="range"
            min="2"
            max="8"
            step=".1"
            v-model.number="q.clear"
        /></label>
        <label v-if="!bridge"
          ><input type="checkbox" v-model="q.stairs" /> 连接地面与墙顶　{{
            scene.steps
          }}
          级</label
        >
        <label
          ><input type="checkbox" v-model="opt.paths" /> 显示通行路线</label
        >
        <label
          ><input type="checkbox" v-model="opt.clearance" /> 显示净空范围</label
        >
        <button class="reset3" @click="pick(q.kind)">恢复当前地图参数</button>
        <p role="status">{{ msg }}</p>
      </div>
      <div class="middle3">
        <div class="modes3">
          <button
            v-for="v in [
              '三维',
              '俯视',
              '正立面',
              '侧立面',
              '剖面',
              '切片',
            ] as const"
            :class="{ chosen: opt.view === v }"
            @click="opt.view = v"
          >
            {{ v }}
          </button>
        </div>
        <div class="preview3">
          <Stage v-if="opt.view === '三维'" :scene="scene" :opts="opt" />
          <div v-else class="svg3" v-html="view"></div>
        </div>
        <div class="tools3">
          <template v-if="opt.view === '剖面' || opt.view === '俯视'">
            <label
              >剖面角 {{ opt.angle }}°<input
                type="range"
                min="0"
                max="180"
                v-model.number="opt.angle"
            /></label>
            <label
              >偏移 {{ opt.shift }} m<input
                type="range"
                min="-15"
                max="15"
                step=".1"
                v-model.number="opt.shift"
            /></label>
          </template>
          <label v-else-if="opt.view === '切片'"
            >局部 Z {{ opt.z.toFixed(1) }} m　·　地图高程
            {{ (opt.z + q.anchor.z).toFixed(2) }} m<input
              type="range"
              :min="bridge ? -3 : -1"
              :max="highest"
              step=".1"
              v-model.number="opt.z"
          /></label>
          <p v-else>
            {{
              opt.view === "三维"
                ? "拖动旋转 · 滚轮缩放 · 右键平移"
                : "局部坐标，单位米"
            }}　<span style="color: #186e8a">━ 下层</span>　<span
              style="color: #c07812"
              >━ 上层与楼梯</span
            >　红色表示净空冲突
          </p>
        </div>
      </div>
      <div class="panel3">
        <h3>结构层级</h3>
        <p>点选层级查看相应高度的切片</p>
        <button
          v-for="l in scene.levels"
          class="level3"
          @click="
            opt.view = '切片';
            opt.z =
              l.origin[2] +
              (l.id === 'hall'
                ? 1.5
                : l.id === 'platform'
                  ? 1.7
                  : l.id === 'roof'
                    ? 0.2
                    : l.id === 'top'
                      ? -0.12
                      : 0);
          "
        >
          <b>{{ l.origin[2].toFixed(1) }} m</b>{{ l.name }}
        </button>
        <h3>通行检查</h3>
        <p class="result3" :class="{ bad: !test }">
          {{ test ? "满足净空" : "净空不足" }} ·
          {{ scene.bottom.toFixed(2) }} m<br />{{ test ? "剩余" : "缺少" }}
          {{ Math.abs(scene.bottom - q.clear).toFixed(2) }} m
          <span v-if="!test"><br />相交构件 · {{ scene.hits[0].type }}</span>
        </p>
        <p v-for="p in scene.paths" class="route3">
          <b>{{ p.open ? "连通" : "受阻" }}</b
          >{{ p.name }}
        </p>
        <p class="route3">
          <b>{{ connected(scene, "south", "west") ? "楼梯连接" : "独立" }}</b
          >上下层
        </p>
        <p class="note">
          局部零点取{{
            bridge ? "水面" : "地面"
          }}。路线叠加在模型前方。净空检查仅覆盖{{
            bridge ? "中央通航孔" : "城门通道"
          }}，用于场景规划。
        </p>
      </div>
    </div>
  </div>
</template>
<style scoped>
.studio {
  color: #224539;
  font-size: 14px;
}
.head,
.pair3,
.modes3,
.tools3 {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.head {
  padding: 12px 20px;
  min-height: 65px;
  border-bottom: 1px solid var(--line);
}
.head strong,
h3 {
  font:
    700 19px Songti SC,
    serif;
  letter-spacing: 2px;
}
.head strong {
  margin-left: 9px;
}
em,
.pair3 button,
.tools3 label {
  flex: 1;
}
.workspace3 {
  display: grid;
  grid-template-columns: 238px minmax(0, 1fr) 224px;
  height: calc(100dvh - 65px);
}
.panel3 {
  padding: 6px 18px;
  overflow: auto;
}
label {
  display: block;
  margin: 14px 0;
}
label b,
.level3 b,
.route3 b {
  float: right;
  color: #994727;
}
input[type="range"] {
  display: block;
  width: 100%;
  margin: 6px 0 0;
}
p {
  font-size: 13px;
  line-height: 1.8;
  color: #566960;
}
.note,
.result3 {
  background: #f0efe4;
  padding: 11px;
  border-radius: 5px;
}
.note {
  margin: 17px 0 21px;
}
.result3 {
  background: #e1ecdc;
  color: #205944;
  font-weight: 600;
}
.bad {
  background: #f5e0d1;
  color: #9e3923;
}
.middle3 {
  display: flex;
  flex-direction: column;
  border-inline: 1px solid var(--line);
  background: #f0f0e5;
  min-width: 0;
}
.modes3,
.tools3 {
  justify-content: center;
  padding: 11px;
  background: #f5f5ed;
}
.preview3 {
  position: relative;
  flex: 1;
  min-height: 0;
}
.svg3 {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
}
.preview3 :deep(svg) {
  width: 100%;
  height: auto;
  max-height: 100%;
}
.tools3 {
  min-height: 74px;
  gap: 22px;
}
.tools3 label,
.tools3 p {
  margin: 0;
}
.level3 {
  width: 100%;
  text-align: left;
  border: 0;
  border-radius: 0;
  padding: 9px 2px;
  border-bottom: 1px solid var(--line);
}
.reset3 {
  margin-top: 8px;
  width: 100%;
}
.route3 {
  margin: 7px 0;
}
@media (max-width: 1040px) {
  .workspace3 {
    height: auto;
    grid-template-columns: 1fr 1fr;
  }
  .middle3 {
    grid-column: 1/-1;
    grid-row: 1;
  }
  .preview3 {
    flex: none;
    height: 53vw;
  }
  .panel3 {
    padding: 4px 12px;
  }
  .modes3 button,
  .head button {
    font-size: 12px;
    padding: 7px;
  }
  .modes3 {
    gap: 4px;
  }
  .head {
    padding: 10px;
  }
}
@media (max-width: 550px) {
  .workspace3 {
    display: flex;
    flex-direction: column;
  }
  .middle3 {
    order: -1;
  }
  .preview3 {
    height: 71vw;
  }
  .head strong {
    font-size: 16px;
  }
  .tools3 {
    font-size: 12px;
  }
  .panel3 {
    padding: 4px 18px;
  }
}
</style>
