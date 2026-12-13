# 城舆 · 城市布局实验室

独立的 Vue + TypeScript 城市规划工具。生成道路、街区、建筑占地和摆放数据，供后续装配工具使用。独立运行，无需天星城源工程、山体仓库或 Blender。

双击 [城舆.html](城舆.html) 可离线使用。先选城市，调整种子和参数，再按「按参数重建」。点击街区空地可改变用途。点选房屋可修改 X、Y、Z 和朝向。滚轮缩放，拖动平移，点百分比复位。修改后保存为工程 JSON，切换预设、整体重建或关闭页面不会自动保存。

![山麓古镇](preview/organic.png)

| 默认方案 | 种子 | 街区 | 临街实例 | 桥 | 布局与工程 |
|---|---:|---:|---:|---:|---|
| 天星环岛 | 23656 | 192 | 1139 | 16 | [SVG](examples/island-23656.svg) · [JSON](examples/island-23656.json) |
| 中轴坊城 | 1729 | 36 | 352 | 0 | [SVG](examples/axis-1729.svg) · [JSON](examples/axis-1729.json) |
| 双岸水城 | 1729 | 36 | 307 | 3 | [SVG](examples/river-1729.svg) · [JSON](examples/river-1729.json) |
| 山麓古镇 | 1729 | 49 | 334 | 0 | [SVG](examples/organic-1729.svg) · [JSON](examples/organic-1729.json) |

[环岛预览](preview/island.png)　[坊城预览](preview/axis.png)　[水城预览](preview/river.png)　[手机预览](preview/mobile.png)

## 复现与批量使用

使用 Node 22.15 或更新的 Node 22 版本。常用命令如下。

```sh
npm ci
npm run dev
npm test
npm run build
npm run generate
npm run generate -- river 20261213 custom
npm run generate -- examples/organic-1729.svg - custom
```

开发地址为 http://127.0.0.1:5198/ 。构建输出 dist/城舆.html 。发布离线版时将它复制到仓库根目录。无参数生成会刷新 examples 目录的四份默认样例。单独生成用「类型或文件路径、种子或 -、输出目录」三个位置参数。导入文件时使用文件内种子。批量生成时可以循环调用 generate，或在终端中逐种子执行。

```sh
for seed in 321 322 323 324
do
  npm run generate -- organic "$seed" custom
done
```

npm test 包括天星城原始数据摘要核对、确定性、四种方案的双格式回读、三个新方案共 180 组参数检查、局部改用途、碰撞与无效输入。浏览器回归测试需要先构建，再运行 npx playwright install chromium 和 npm run test:ui，也支持用 CHROME_BIN 指定已有无界面 Chromium。测试以离线模式操作真实导出页面。

## 规划算法

- [原城](src/island.ts) 从天星城全岛的 build.ts、core.ts 和 coast.ts 提取极坐标变形、八环三十二向路网、港口与沿街排列。保留装饰物随机调用次序以复现标识和位置。18 种原型的外接尺寸存于 [sizes.json](src/sizes.json)。回归测试对原始世界数据中全部临街实例的编号、模型、分区、XYZ、旋转和缩放，按五位小数做 SHA-256 核对。保留主街级路网和圣山预留范围，不含山道、建筑网格、装饰或原城门前逐户寻路节点。
- [新城](src/plan.ts) 以米为单位划分 360 至 900 米宽的城区。中轴坊城围绕两条轴线生成街网。双岸水城按曲线中心线分割两岸，保留水面，单独插入带标高的桥边。山麓古镇在切角边界内裁剪 Voronoi 单元，再将种子向多边形顶点均值移动一次。当前地形是函数高度场，尚未读入独立山体的真实高程。
- 合并共边和公共路口，求对向城门间的最短路作为主街，再通过多源 Dijkstra 计算街区角点至最近城门的最短路程。近门或沿主街街区优先商用，北部选礼制区，坡度较大的街区留作山林。园林比例是候选概率。手工改用途只重建选中街区，山林保护优先。新城的分区密度、宽度和起伏参数变化会重新规划。原城固定街网，只开放种子重排。
- 由道路宽度和退界值确定可建范围。递归二分临街区间，按用途确定建筑进深。检查占地的全部角点、地面高差和区内分离轴相交，跳过放不下的候选。新城候选四角地面高差超过 2.6 米时跳过。用地标高取建筑中心的地面高度。分区种子相互独立。
- [检查器](src/check.ts) 对街路连通、道路端点、旋转矩形之间的平面相交和新城建筑超出分配占地进行检查。原版保留原始位置且无额外独立地块边界。手调引发的冲突会标红，仍允许导出用于调试。手调不会重算道路、重新挂接沿街关系或检查三维净空。默认图的浅色三角形表示建筑正面。

## 数据接口

- [model.ts](src/model.ts) 定义数据结构。[plan.ts](src/plan.ts) 的 generate(preset('river')) 返回同一份 City 数据，含 outline、water、walls、nodes、roads、blocks、houses、gates 和 reserve。道路 path 以 XYZ 点列表示，width 表示宽度。建筑包含模型键、占地、位置、所属街区、临街道路 ID 和旋转。
- [svg.ts](src/svg.ts) 提供 svg、json 和 readPlan。JSON 中的 instances 是装配清单，key 表示待匹配的资产键，size 表示目标宽深高。新城中 hall、house、pavilion、teahouse、shop 是逻辑占位键，需由下游资产库映射。新城 scale 默认为 1，原城保留原型实际缩放。尚未绑定三级模型库。
- 世界坐标 X 东、Y 北、Z 向上。正门默认沿局部负 Y。rotationZ 是绕正 Z 逆时针旋转的弧度，heading 为从正北顺时针量取的角度。
- SVG 以 metadata 中的配方重建道路与地块，再回读每个建筑组的 transform="translate(X -Y) rotate(-角度)" 与 data-z。data-heading 仅为显示值。修改时保留 data-house 和配方。JSON 回读以 recipe 和 houses 中的位置、旋转为准，instances 为导出副本。两个格式都不解析任意手绘道路或新增实例。外部 SVG 只读取数据，界面从生成器重新绘制图形。
- 编辑器、测试和样例均在本仓库中。主场景不会自动使用这些导出文件。
