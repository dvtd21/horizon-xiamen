# 《地平线：鹭岛极速》 | Horizon: Xiamen Coast

> 厦门大学人工智能课程期末多模态原创 3D 竞速游戏作品  
> Inspired by **Xiamen University Coastal Line** & **Forza Horizon**

## 项目亮点
- **绝美 3D 厦门海滨多赛道**：基于 3D 闭合样条构建「演武 · 环岛海滨」「鼓浪 · 山海发卡弯」「鹭岛 · 霓虹跨海夜环」三条特色赛道，融合白城沙滩、演武贴海高架、凤凰木与椰林大道、穿山霓虹隧道、远景双子塔与 GLSL 动态海面。
- **真实 3D 车辆物理 + 动态天气联动**：四轮悬挂起伏、加速抬头/刹车点头、手刹漂移积攒氮气、飞跃腾空落地；晴空碧海 / 橘子海日落 / 热带骤雨 / 霓虹星夜实时切换，视觉与路面摩擦系数物理双联动。
- **《地平线》风格 3D 展车大厅与图鉴**：实时 3D 展车、3 台特性超跑（含现实超跑原型灵感档案）、可视化键位操控指南、每条赛道独立本地最快圈速纪录（Best Lap）。
- **多模态融合 + 双旗舰 AI 协同开发**：文本 + AI 图像 + 语音/实时引擎音效融合；采用 **人类制作人 + Gemini 4（Antigravity）+ Codex（GPT-6.3 Astra）** 规范分工，并在 `prompts/` 目录完整沉淀提示词工程迭代记录。

## 快速开始
```bash
# Windows PowerShell 推荐使用 npm.cmd
npm.cmd install
npm.cmd run dev
```

## 常用开发与验证命令
```bash
npm.cmd run typecheck   # TypeScript 严格类型检查
npm.cmd run test        # Vitest 核心物理与计圈自动化测试
npm.cmd run build       # 生产环境构建
```

## 项目结构
- `AGENTS.md` — 双 Agent 协作宪章（目录所有权、解耦规范与验收标准）
- `docs/GDD.md` — 游戏设计文档
- `docs/HANDOFF.md` — Gemini ↔ Codex 阶段交接日志
- `prompts/` — 提示词工程资产与迭代对比记录库
- `src/types/game.ts` — 全局共享类型与物理引擎接口契约
- `src/data/` — 3 条赛道样条、3 台超跑参数与原型档案、4 种天气联动参数
- `src/physics/` — 核心 3D 车辆物理引擎与多赛道计圈系统（Codex 主责）
- `src/render/` — Three.js 3D 场景、GLSL 动态海面、天气特效与第三人称镜头（Gemini 主责）
- `src/ui/` — 3D 展车入口大厅、地平线操控/车型图鉴、驾驶 HUD 与物理遥测面板
- `src/audio/` — Web Audio 实时引擎转速合成、漂移/雨雷音效与 AI 领航员语音
