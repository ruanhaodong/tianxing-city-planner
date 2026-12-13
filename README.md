# 城舆 · 城市布局实验室

独立的 Vue + TypeScript 城市规划工具。生成道路、街区、建筑占地和摆放数据，供后续装配工具使用。独立运行，无需天星城源工程、山体仓库或 Blender。

## 聚落演化

先打开 [一地四城](examples/growth/一地四城.html)，在立埠、成街、筑城、外拓之间切换。四种方案共用同一个山前河谷、种子 1729、扩张需求 100。地图可点开放大，对照页需保留同目录下的 SVG 和 JSON 文件。

| 起源 | 第一条发展轴 | 立埠 | 成街 | 筑城 | 外拓 |
| --- | --- | ---: | ---: | ---: | ---: |
| 漕运商埠 | 津市会馆 → 南浦渡 | 21 | 100 | 195 | 401 |
| 宗族农城 | 宗族祖祠 → 丰禾庄 | 31 | 121 | 218 | 437 |
| 山门道城 | 开山祖庭 → 松溪林场 | 27 | 105 | 203 | 414 |
| 关隘驿镇 | 镇关驿城 → 北岭关 | 17 | 111 | 214 | 435 |

表中数字为各期累计建筑实例。双击 [城舆.html](城舆.html) 单文件离线使用。先保持地形不动，切换立城动因，点选节点和建筑查看用途、位置及发展关系。再更改地貌、种子、起伏、需求、城防或手动指定起源，比较各期地图。离开前保存工程 JSON。

![聚落演化](preview/town.png)

### 从地形到街坊

1. [地形](src/growth/terrain.ts) 在 137 × 109 个采样点上求高程、坡度、水系、湿度、土壤和林地条件。采样间距 12 米。山前河谷、冲积水乡、峡口山道提供不同盆地。山脊与侵蚀代码来自本地 tianxing-massif 的 986f0b8 快照，保存在 [relief](src/growth/relief)，运行时无需访问外部仓库。
2. [起源与路径](src/growth/history.ts) 根据立城动因选择核心和发展目标。田庄、林场、石场、渡口与对外驿道参与选线。八邻域最小代价搜索考虑坡度、水域和可用渡河位置，后期支路优先经已有城门连接。
3. [街坊与城郭](src/growth/city.ts) 按可达成本划城界，保留道路交汇口。功能节点在同岸争取用地，临街地块安排建筑，检查旋转占地是否冲突。分坊看用途，年轮看形成时期，守望看虚构场景的地形可见性。可见率的分母是核心周边抽样的外路点，未计建筑和树木遮挡。
4. [路网与生计](src/growth/network.ts) 把共享路段合并为图，计算生产节点到对应消费或集散节点的货运路线。生计图层显示田地、林场、石场与货道。连通性检查覆盖节点和建筑对应的道路入口格，尚未验证三维模型门洞。
5. [工程交换](src/growth/files.ts) 导出阶段 JSON，包括地形、道路图、货运、生产地、区块、城防及建筑。西南为原点，X 向东、Y 向北、Z 向上，单位米。数组索引为 y × width + x。建筑包含 xyz、朝向、宽深高、模型类别、所属区和出现期。SVG 保存当前图层与生成参数。此版导入 JSON 或 SVG 会按参数和阶段重新生成，手改图元或 JSON 对象坐标不会回写。单体手动调整请使用下方原版布局。

本版按规则分期生成，预留了后期通道。需求控制建设规模，未模拟真实人口、地价、产量或拆迁。四种起源仍共享街巷和宅地生成规则。交付为二维规划与三维摆放数据，未生成 Blender 模型。

### 开发与复现

使用 Node.js 22，在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
npm run growth
npm run growth -- 394 gorge custom
npm run build
npm test
npm run test:growth-ui
npm run test:ui
```

growth 的参数依次为种子、地貌（foothill、delta、gorge）、输出目录，默认覆盖 examples/growth 下的四组示例。build 输出 dist/城舆.html。两个界面测试使用 Playwright，先生成默认示例并构建，再使用本地 Chromium，可指定 CHROME_BIN。预览见 [一地四城](preview/compare.png)、[生计](preview/cargo.png)、[守望](preview/viewshed.png)、[移动端](preview/growth-mobile.png)。

---

## 原版布局

点击右上角「原版布局」或用 #classic 打开旧工作流。以下说明仅适用于原版。

先选城市，调整种子和参数，再按「按参数重建」。点击街区空地可改变用途。点选房屋可修改 X、Y、Z 和朝向。滚轮缩放，拖动平移，点百分比复位。修改后保存为工程 JSON，切换预设、整体重建或关闭页面不会自动保存。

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
