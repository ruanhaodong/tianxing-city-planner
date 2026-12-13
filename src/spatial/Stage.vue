<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Scene } from "./graph";
import { drawing, type Options } from "./draw";
const props = defineProps<{ scene: Scene; opts: Options }>();
const el = ref<HTMLDivElement>(),
  failed = ref(false);
let close = () => {},
  reset = () => {},
  redraw = () => {};
onMounted(() => {
  const host = el.value!;
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
  } catch {
    failed.value = true;
    return;
  }
  host.appendChild(renderer.domElement);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const stage = new T.Scene();
  stage.background = new T.Color("#e6e8df");
  const camera = new T.OrthographicCamera(-40, 40, 40, -40, 0.1, 1500);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI * 0.49;
  const sky = new T.HemisphereLight(0xfff6e8, 0xadbfc6, 1.65);
  sky.position.set(0, 0, 1);
  const sun = new T.DirectionalLight(0xffedcc, 2.3);
  sun.position.set(-45, -65, 88);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  stage.add(sky, sun);
  const group = new T.Group();
  stage.add(group);
  function render() {
    renderer.render(stage, camera);
  }
  controls.addEventListener("change", render);
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    const half = Math.max(
      25,
      (props.scene.extent * 1.28 * h) / w,
      props.scene.extent * 0.43 + 14,
    );
    camera.top = half;
    camera.bottom = -half;
    camera.left = (-half * w) / h;
    camera.right = -camera.left;
    camera.updateProjectionMatrix();
    render();
  }
  function release() {
    for (const obj of group.children) {
      if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
        obj.geometry.dispose();
        obj.material.dispose();
        if (obj instanceof T.InstancedMesh) obj.dispose();
      }
    }
    group.clear();
  }
  reset = () => {
    const z = props.scene.q.rise * 0.65;
    camera.position.set(61, -112, z + 54);
    controls.target.set(0, 0, z);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.update();
    resize();
  };
  redraw = () => {
    release();
    const s = props.scene,
      rad = Math.max(45, s.extent * 1.2);
    Object.assign(sun.shadow.camera, {
      left: -rad,
      right: rad,
      top: rad,
      bottom: -rad,
      far: 550,
    });
    sun.shadow.camera.updateProjectionMatrix();
    const boxes = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshStandardMaterial({ roughness: 0.87 }),
      s.parts.length,
    );
    const mat = new T.Matrix4();
    for (const [i, b] of s.parts.entries()) {
      boxes.setMatrixAt(i, mat.makeScale(...b.size).setPosition(...b.pos));
      boxes.setColorAt(
        i,
        new T.Color(s.hits.includes(b) ? "#ff4030" : b.color),
      );
    }
    boxes.castShadow = boxes.receiveShadow = true;
    group.add(boxes);
    if (props.opts.clearance) {
      const g = new T.BoxGeometry(...s.clearance.size),
        color = s.hits.length ? 0xc22f1d : 0x007978;
      const b = new T.Mesh(
        g,
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        }),
      );
      const l = new T.LineSegments(
        new T.EdgesGeometry(g),
        new T.LineBasicMaterial({ color }),
      );
      b.position.set(...s.clearance.pos);
      l.position.copy(b.position);
      group.add(b, l);
    }
    if (props.opts.paths)
      for (const p of s.paths) {
        const points = p.points.map(
          ([x, y, z]) => new T.Vector3(x, y, z + 0.3),
        );
        const path = new T.CurvePath<T.Vector3>();
        for (let i = 1; i < points.length; i++)
          path.add(new T.LineCurve3(points[i - 1], points[i]));
        const tube = new T.Mesh(
          new T.TubeGeometry(path, 180, 0.104, 6, false),
          new T.MeshBasicMaterial({
            color: !p.open
              ? 0xe22e19
              : p.from === "south"
                ? 0x046b98
                : 0xffad18,
            depthTest: false,
            depthWrite: false,
            transparent: true,
            opacity: 0.92,
          }),
        );
        tube.renderOrder = 5;
        group.add(tube);
      }
    render();
  };
  redraw();
  reset();
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  close = () => {
    observer.disconnect();
    controls.dispose();
    release();
    renderer.dispose();
    renderer.domElement.remove();
  };
});
watch(
  () => [props.scene, props.opts.paths, props.opts.clearance],
  () => redraw(),
);
watch(
  () => props.scene.q.anchor.length,
  () => reset(),
);
onUnmounted(() => close());
</script>
<template>
  <div class="stage" ref="el">
    <template v-if="failed"
      ><div v-html="drawing(scene, { ...opts, view: '正立面' })"></div>
      <p>当前环境无法使用 WebGL，已显示正立面。</p></template
    ><button v-else @click="reset()">复位视角</button>
  </div>
</template>
<style scoped>
.stage {
  position: absolute;
  inset: 0;
}
.stage button {
  position: absolute;
  right: 12px;
  top: 12px;
  background: #fffdefdd;
  font-size: 12px;
}
.stage :deep(canvas) {
  display: block;
}
</style>
