# Codex（GPT-6.3 Astra）任务单 M2 — 核心 3D 车辆物理引擎与多赛道计圈系统

> **建议 Codex 思考强度**：`High`（本任务是整款游戏的手感地基，追求工业级手感和零 Bug！）
> **如何使用**：直接复制下方「给 Codex 的完整指令」发送给 Codex 即可。

---

## 给 Codex 的完整指令（直接复制）

请先完整阅读仓库根目录的 `AGENTS.md` 以及 `src/types/game.ts`、`src/data/tracks.ts`、`src/data/vehicles.ts`、`src/data/weather.ts`，然后完成 **M2 里程碑：核心 3D 车辆物理与赛道规则引擎**。

### 1. 目标（Goal）
在 `src/physics/` 目录下实现一套手感扎实、类似《极限竞速：地平线》街机偏拟真风格的 3D 车辆物理与计圈引擎，并完整实现 `src/types/game.ts` 中定义的 `PhysicsWorldAPI` 接口，同时补齐全面的 Vitest 自动化单元测试。

### 2. 需要创建的核心模块（全部位于 `src/physics/`）
1. `src/physics/splineTrack.ts`
   - 基于 `TrackSpec.controlPoints` 构建 3D 闭合 Catmull-Rom 样条曲线采样器（预采样高密度 LUT 查找表，保证每帧查询 O(1) 或极快局部搜索）。
   - 提供查询方法：给定任意世界坐标 `(x, z)`，返回最近赛道中心点、路面高度 `y`、路面法线 `normal`、切线方向 `tangent`、横向偏移 `lateralOffset`、当前路段宽度 `roadWidth`、倾斜角 `bankingRad`、路段类型 `zone`、赛道进度 `t ∈ [0, 1)`。
   - 提供赛道中心线均匀采样点导出（供渲染层直接生成 3D 路面、护栏和小地图，保证物理与视觉 100% 对齐）。
2. `src/physics/vehiclePhysics.ts`
   - 实现四轮街机拟真 3D 车辆动力学：
     - 支持 `VehicleSpec` 中的极速、加速、转向、重量、抓地力、漂移特性与氮气参数差异化（确保 3 台车开起来手感明显不同）。
     - **物理天气实时联动**：读取当前 `WeatherConfig` 的 `gripMultiplier`、`dragMultiplier`、`windLateralForce`，在 `storm` 暴雨天气下抓地力明显下降、更容易起漂甩尾且刹车距离更长。
     - **立体感姿态输出**：真实计算车身俯仰角 `pitch`（加速抬头、刹车点头、上下坡贴合路面法线）、侧倾角 `roll`（高速过弯侧倾）、四轮独立悬挂压缩量 `suspensionCompression[4]`、滞空重力抛物线与落地压缩缓冲（经过 `jump` 飞跃坡道能真正腾空飞跃并平滑落地）。
     - **爽快的手刹漂移与氮气闭环**：按下手刹 + 转向进入漂移状态，计算漂移侧滑角 `driftAngleDeg`，持续漂移累积 `driftScoreCurrent`、`driftCombo` 并自动回复 `nitroAmount`；按 `Shift` 消耗氮气获得强力推进。
     - **柔和防卡死护栏碰撞**：当 `|lateralOffset|` 超过道路半宽减车体半宽时，产生真实的速度切向保留 + 法向弹性反弹与轻微减速，严禁穿透护栏或卡死原地。
     - **一键复位（`reset`）**：将车辆平滑复位到当前最近赛道中心点正前方并清零横向速度。
3. `src/physics/raceManager.ts`
   - 基于赛道进度 `t` 划分有序检查点（Checkpoints），严格防止逆行作弊或漏点计圈。
   - 追踪每圈用时、当前圈数、完赛状态，并通过纯逻辑存储适配层（支持浏览器 `localStorage` 与 Node 测试内存回退）实现**每条赛道独立的最快圈速纪录（`TrackRecord`）读写与破纪录判定**。
4. `src/physics/createPhysicsWorld.ts` & `src/physics/index.ts`
   - 组装上述模块，导出 `createPhysicsWorld(options)` 工厂函数，严格满足 `PhysicsWorldAPI` 契约。
5. `src/physics/__tests__/physics.test.ts`
   - 编写严谨的 Vitest 单元测试，至少覆盖：
     - 3 条赛道样条闭合连续性、无 NaN、高度与法线合法；
     - 车辆全油门加速达到合理极速、刹车减速至静止；
     - **天气物理联动验证**：同等速度和转向/刹车输入下，`storm` 天气的侧滑角更大、刹车距离显著长于 `sunny`；
     - 漂移积攒氮气与漂移分、开启氮气速度提升；
     - 撞击护栏不会越界穿墙且不会出现 NaN/无穷大；
     - 完整绕赛道检查点一圈正确计圈并刷新最快纪录（逆行不计圈）。

### 3. 严格约束（Constraints）
- **目录边界**：只允许创建/修改 `src/physics/` 下的文件以及在 `docs/HANDOFF.md` 追加你的交接记录；**不要修改 `src/render/`、`src/ui/`、`src/types/game.ts` 或 `package.json`**（如发现类型契约确有缺失，请在交接记录中说明或先告知）。
- **零 DOM / 零渲染依赖**：`src/physics/` 严禁 import `three` 或任何浏览器 `window/document` 强依赖（`localStorage` 需做 `typeof localStorage !== 'undefined'` 安全封装），确保在纯 Node/Vitest 下秒跑通过。
- **数值稳定性**：采用固定时间步长（如 `1/60`s 子步积分解算），对极大 `dt` 做上限保护（clamp），绝不允许产生 `NaN` 或车体飞出宇宙。

### 4. 验收标准（Definition of Done）
完成后你必须亲自运行并确保以下命令全部 0 报错通过：
1. `npm.cmd run typecheck`
2. `npm.cmd run test`
并在 `docs/HANDOFF.md` 末尾追加简明交接记录（列出导出的 API、测试通过数量及任何调优建议）。
