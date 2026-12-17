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
