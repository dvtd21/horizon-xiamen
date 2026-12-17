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
