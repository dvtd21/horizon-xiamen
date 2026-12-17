# docs/HANDOFF.md — 双 Agent 交接日志

> 每次 Gemini 或 Codex 完成一个阶段任务后，在此追加一条简明记录，确保双方零上下文损耗接力。

---

## [M1] 项目骨架、团队宪章与共享契约 — Gemini（Antigravity）
- **状态**：进行中（即将完成）
- **产物**：
  - `AGENTS.md`：明确 Gemini 与 Codex（GPT-6.3 Astra）的目录所有权、代码规范与验证命令。
  - `docs/GDD.md`：完整《地平线：鹭岛极速》设计文档。
  - `prompts/`：提示词工程版本库（含第一棒派给 Codex 的标准高密度指令模板）。
  - `src/types/game.ts`：物理、渲染、UI、赛道、车辆、天气、圈速纪录的唯一类型契约。
  - `src/data/tracks.ts`、`src/data/vehicles.ts`、`src/data/weather.ts`：三赛道样条控制点、三台超跑物理参数、四种天气视觉+物理联动参数。
- **下一棒交接给 Codex（GPT-6.3 Astra）**：
  - 任务单位置：`prompts/04_collab_templates/codex_m2_physics_v1.md`
  - 目标：在 `src/physics/` 下实现完整的 3D 车辆动力学、样条赛道采样与护栏碰撞、天气摩擦联动、检查点计圈、最快圈速存储，并跑通 `npm.cmd run typecheck` 与 `npm.cmd run test`。

## [M2] 3D 车辆物理与多赛道计圈 — Codex（2026-12-17）

- **已完成**　`src/physics/` 实现闭合 Catmull-Rom 样条、弧长采样与投影、四轮悬挂、坡度与侧倾、天气抓地力与风阻、漂移回氮、跳台与护栏碰撞。无 Three.js 或 DOM 依赖，共享契约未变。
- **入口**　从 `src/physics/index.ts` 导入 `createPhysicsWorld(options)`，返回完整 `PhysicsWorldAPI`。每帧调用 `step(dtSec, input)`，内部固定 120 Hz，单帧最多 0.25 秒。用 `getVehicleState()`、`getLapProgress()` 读取快照。另导出 `SplineTrack` 和类型 `TrackProjection`，可用 `sampleAt(t)`、`project(x, z)`、`getSamples(count)` 单独查询。
- **M3 路面与车模**　`getTrackSamples(count)` 默认 1024 点，末点接首点。两侧路缘为 `position ± right × width / 2`。Y 向上，车头方向为 `(sin heading, 0, cos heading)`，面朝 −Z 时右方为 +X。车辆位置取轮下路面基准，悬挂顺序为左前、右前、左后、右后。建议按 `getTrackLengthMeters()` 显示实长，演武、鼓浪、霓虹约为 2198、1482、2383 米，与数据表预估值有差异。
- **操控**　`setWeather` 即时生效，`setTrack`、`setVehicle`、`resetRace` 重新发车。按住刹车可停稳，松开再按倒车。`input.reset` 在 0.25 秒内回中，`resetVehicleToTrack()` 立即回中，均保留计时和氮气。
- **计圈与纪录**　12 个顺序检查点含终点，完赛冻结。用 `getTrackRecord(id)`、`getAllTrackRecords()` 查询。每圈写入 `horizon-xiamen:v1:<trackId>`，存储不可用时回退到内存。车型、天气和时间戳对应最快圈，首次完赛前 `bestRaceTimeMs` 为 0。现有契约按赛道合并不同总圈数的总用时，建议大厅优先展示最快单圈。
- **验收与调优**　`npm.cmd run typecheck` 通过，`npm.cmd run test` 27/27 通过，含三赛道实跑整圈、逆行漏点、双跳台和存储异常。GT 同初速刹停约为晴天 12.4 米、暴雨 17.1 米。M3 接镜头后建议先试驾鼓浪发卡弯和霓虹双跳台，再调高速转向衰减与落地阻尼。

## [M2 调优] 连续贴墙减速 — Codex（2026-12-17）

- `VehiclePhysics` 保留单次碰撞反弹，累计接触超过 0.4 秒后渐增摩擦，驶离护栏时快速恢复。接口、计圈规则和存档格式未变。
- 鹭影 GT-R 晴天无氮气，仅按油门的单圈用时从演武 51.3、鼓浪 36.4、霓虹 54.6 秒分别增至 100.1、70.1、103.8 秒。持续贴墙仍能完赛，但慢于主动转向的对照驾驶。已补两侧脱困、三条赛道整圈对照断言，`npm.cmd run typecheck` 与 `npm.cmd run test`（27/27）通过。下一步在追尾视角下复核轻擦和连续蹭墙的反馈。

## [M3 画面复核] 海滨光影与实机交互 — Codex（2026-12-17）

- 经制作人授权接手画面修正。修复路面朝向、车灯遮挡和菜单暂停后计时继续的问题，更新海天反射、天气光照、双塔与沿岸景观、车模及展车构图。保留 Gemini 原画、M2 物理参数和共享接口，无新增运行时依赖。
- 大厅和比赛中按 H 隐藏或显示界面，比赛中按 C 切镜头，1 至 4 切天气。详见[同机位对比、四种天气截图与验收报告](M3_VISUAL_REVIEW.md)。
- 类型检查、Vitest 27/27、生产构建通过。Chrome 生产版实测发车、暂停恢复、切天气和镜头、换车换赛道再发车通过。仍有主包体积与 FXAA 编译警告。下一步优先精修演武首弯近景植被、材质和车型轮廓，并在演示机测 1080p 帧耗时。

## [M3 驾驶复核] 车型、驾驶声、卡顿和海岸背景 — Codex（2026-12-17）

- 三台车接入各自的 GLB 车身与独立轮组。重做六缸和电机声，调整换挡转速及降挡阈值，电台默认关，M 可切换。引入本地 CC0 天空、地表和怠速采样，补沿岸建筑立面、帆船与树影。共享物理 API 和存档格式未变。
- 渲染层新增 setQuality 和 clearTrails。按 Esc 可选择自动、流畅优先、画质优先。AMD 610M 集显同一 1080p 窗口加速对照从 39.9 降至 20.5 ms/帧，自动档采样结束时内部尺寸 1200×675。请勿将此数据表述为原生 1080p 稳定 60 FPS。
- 类型检查、Vitest 28/28、构建和 Chrome 生产版交互通过。主包大小仍有警告。详见[车型截图、驾驶声试听、性能数据及素材来源](M3_DRIVING_REVIEW.md)。建议下一轮优先验证独显帧率，并精修车窗、建筑与植被。


## [M3.5 写实厦门地标、PBR 车窗与双旗舰合流] — Gemini × Codex（2026-12-17）

- **地标与海岸线写实重构（`src/render/coastline.ts`、`src/render/xiamenWorld.ts`、`src/render/roadside.ts`）**：
  - **世茂海峡大厦双子塔**：修正此前横向 S 形弯曲变形，重建为 100% 铅垂笔直主脊 + 单侧风帆抛物线收尖截面 + 顶部尖塔与 4 道避难层深色腰线幕墙。
  - **厦门大学建南大会堂楼群**：构建对称五馆嘉庚建筑群（花岗岩拱券基座、红砖白石窗框立面、闽南重檐歇山凹曲飞檐绿琉璃顶与燕尾正脊），背靠五老峰实景山林（`photoDistrict.ts` `yanwu.jpg` 森林投影），前临白城连续金沙滩；同步融合思明/万石山实景建筑立面贴图（`siming.jpg`、`wanshi.jpg`）。
  - **环岛路与演武大桥**：升级为 1024×2048 双向四车道双黄中心线市政沥青路面 + 16x 各向异性过滤、演武大桥双层粗白圆管防撞护栏、精细镂空厦门市花三角梅花带、红色慢行骑行道与银灰环纹大王椰（含防台风三角木支架），彻底移除旧版几何绿球树。
- **GLB 超跑 PBR 材质分离（`src/render/supercarBuilder.ts`）**：
  - 接入三台 GLB 模型内嵌 `ORM` 贴图通道，自动分离**深色镜面钢化玻璃车窗**（`roughness = 0.025`）、碳纤维格栅底盘与高清漆金属车漆（含车身接缝 AO 阴影），并换装 `闽D` 厦门蓝牌/新能源绿牌。
- **导航与碰撞特效合流（`racingLine.ts`、`routeGuide.ts`、`navigation.ts`、`contactEffects.ts`）**：
  - 完整合流 3D 动态入弯刹车引导线、弯道车速提示雷达小地图与护栏擦碰飞溅火花，支持画质优先档开启 WebGL2 4x MSAA。
- **验收**：`npm.cmd run build` 0 报错，`npm.cmd run test` 38/38 全部通过，Chrome 1440×900 实机浏览器试驾验收 0 控制台报错。
