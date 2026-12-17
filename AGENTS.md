# AGENTS.md — 《地平线：鹭岛极速》（Horizon: Xiamen Coast）团队协作宪章

> 本文件是 **人类制作人（你）+ Gemini（Antigravity）+ Codex（GPT-6.3 Astra）** 共同遵守的单一事实来源（SSOT）。任何 Agent 在修改代码前，**必须先阅读本文件与 `src/types/game.ts`**。

---

## 1. 项目定位与质量目标
- **项目名称**：《地平线：鹭岛极速》（Horizon: Xiamen Coast）
- **背景与用途**：厦门大学人工智能课程期末项目（项目二：大模型多模态作品），最终交付可运行的 3D 竞速游戏（WebGL2 GPU 硬件渲染 + 后期打包为 Windows 本地 `.exe` 桌面软件）、全流程提示词工程记录、PPT 与 3–5 分钟演示视频。
- **质量准则**：**效果优先，绝不凑合**。
  - **视觉目标**：电影级风格化写实厦门海滨（演武贴海高架、环岛路椰林与凤凰木、白城沙滩、远景双子塔、穿山霓虹隧道、GLSL 动态海面、ACES Filmic + HDR Bloom、4 种动态物理天气）。
  - **物理目标**：真实感与爽感兼具的 3D 车辆动力学（四轮悬挂、加速抬头/刹车点头、手刹漂移侧滑、氮气加速、飞跃腾空落地、护栏碰撞、**天气路面摩擦系数实时物理联动**）。
  - **核心体验**：3D 实时展车入口大厅（选赛道 / 选车 / 选初始天气）→ 第三人称追尾视角驾驶 → 每条赛道独立最快圈速持久化记录（`localStorage` / 桌面本地存储）。

---

## 2. 技术栈与运行约定
- **核心栈**：Vite + TypeScript (`strict: true`) + Three.js (WebGL2) + Vitest
- **包管理**：在 Windows PowerShell 下统一使用 `npm.cmd`（避免 `.ps1` 执行策略报错）
- **常用命令**：
  - `npm.cmd run dev` — 启动本地开发服务器
  - `npm.cmd run typecheck` — TypeScript 严格类型检查
  - `npm.cmd run test` — 运行物理与核心逻辑单元测试（Vitest）
  - `npm.cmd run build` — 类型检查 + 生产构建

---

## 3. 目录所有权与双 Agent 分工（严禁互相覆盖）

| 目录 / 文件 | 主责 Agent | 职责说明 |
| :--- | :--- | :--- |
| `AGENTS.md`, `docs/`, `prompts/` | **Gemini（Antigravity）** | 策划蓝图、交接单、提示词工程版本库与 PPT 素材沉淀 |
| `src/types/game.ts` | **共享契约（变更需双方对齐）** | 车辆、赛道、天气、输入、遥测、圈速纪录等核心类型定义 |
| `src/data/` | **共享数据（Gemini 起草 / Codex 校验）** | 赛道 3D 样条控制点、车辆物理参数表、天气物理与视觉参数表 |
| `src/physics/` | **Codex（GPT-6.3 Astra）** | **核心 3D 车辆物理引擎**：动力学积分、悬挂/俯仰/侧倾、漂移侧滑模型、天气摩擦联动、样条赛道地面高度/法线/护栏碰撞、检查点与防作弊计圈、圈速排行榜存储、Vitest 单元测试 |
| `src/render/` | **Gemini（Antigravity）** | **Three.js 3D 渲染引擎**：场景、GLSL 动态海面、动态大气与 4 种天气特效（雨/闪电/湿滑反射/夜灯）、程序化赛道网格与厦门地标建模、风格化超跑 3D 模型、第三人称弹性镜头、HDR Bloom 后期与粒子（胎烟/尾焰/胎痕） |
| `src/audio/` | **Gemini（Antigravity）** | Web Audio 实时引擎转速合成、漂移胎噪、雨声雷声、AI 领航员语音播放与车载 BGM |
| `src/ui/` | **Gemini（Antigravity）** | 3D 展车入口大厅（选赛道/选车/选天气/看最快纪录）、驾驶 HUD（时速/转速/氮气/天气切换/小地图/物理遥测开关）、冲线结算与新纪录动效 |
| `src/app/` | **Gemini 整合 / Codex 审查** | 游戏主循环桥接（连接 `physics` ↔ `render` ↔ `ui` ↔ `audio`） |

### 协作铁律
1. **严格接口解耦**：`src/physics/` **禁止直接依赖 DOM、浏览器渲染上下文或 Three.js 场景对象**（仅可使用纯数学/向量类型），确保所有物理和计圈逻辑都能在 Node/Vitest 下秒级运行自动化测试！
2. **改完必验证**：
   - Codex 改动 `src/physics/` 后，必须跑通 `npm.cmd run typecheck` 和 `npm.cmd run test`。
   - Gemini 改动 `src/render/` / `src/ui/` 后，必须跑通 `npm.cmd run build` 并使用浏览器子代理实测截屏验收。
3. **交接留痕**：每完成一个阶段，在 `docs/HANDOFF.md` 追加简明交接记录（改了什么、暴露了什么 API、下一步待办）。
