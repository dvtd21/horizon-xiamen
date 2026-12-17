# 生图提示词工程迭代记录（`v1 → v2 → v3`：从朴素短句、风格锁到厦门实地地貌考据去失真）

> 本文件完整记录《地平线：鹭岛极速》视觉资产的三轮真实提示词迭代过程，是期末汇报 PPT **「2. 提示词设计及优化过程」与「4. 大模型局限与解决方案」** 的一手实证案例。

---

## 一、`v1` 基线测试：朴素短句导致地域特征完全丢失
- **提示词**：`A sports car driving on a road next to the ocean.`
- **产物**：`prompts/02_art_assets/samples/poster_v1_naive.jpg`
- **问题诊断**：完全丢失厦门特征（生成了欧美加州悬崖海岸），构图平淡。

---

## 二、`v2` 第一轮优化：模块化结构 + CG 画风锁，但暴露「地理幻觉与 CG 失真」
- **核心改进**：引入 `[主体动态] + [地标描述] + [Forza Horizon 5 illustration 画风锁] + [无文字负向约束]`。
- **人类制作人（厦大实地视角）审片发现的两大局限**：
  1. **地域植被密度幻觉（树木过多）**：模型对“海滨 + 凤凰木 + 棕榈树”过度泛化，在**演武大桥跨海桥面旁**画出了茂密大树，甚至把山海路段画成了东南亚热带雨林。而真实的演武大桥是**贴海仅 5 米的纯白低平跨海箱梁桥，跨海段视野极度通透、两侧完全没有树木遮挡**；真实的**环岛路椰风寨—黄厝段**也遵循“临海见海”原则，只有疏朗错落的单排高挑椰树、开阔草坪、红色慢行骑行道与低矮三角梅花带。
  2. **CG 插画塑料失真感 & 地标比例偏差**：`stylized illustration` 加上夸张霓虹灯带让画面偏“假 CG 感”；且双子塔被画得偏圆钝，不如真实的**世茂海峡大厦（300 米不对称单侧锋利收尖的“双子帆 / 大尖刀”）**锐利真实。

---

## 三、`v3` 第二轮优化：实地建筑地貌考据（Grounding）+ 真实单反光学摄影去 CG 化

### 核心调优策略
1. **用真实光学摄影参数替代 CG 插画词**：移除 `illustration / stylized / neon LED accents`，改用 `Authentic real-world DSLR automotive panning photograph, shot on Sony A1 35mm f/2.8, 1/160s shutter panning blur, natural optical color science, zero CGI sheen`。
2. **注入厦门真实建筑与空间地理约束（精确到结构与负向排除）**：
   - **演武大桥 + 双子塔 + 厦大白城（`poster_yanwu_v3.jpg`）**：明确 `ultra-low pure-white streamlined box-girder sea bridge sitting just five meters above the ocean surface on elliptical piers, completely open over the sea with NO trees on the bridge`；背景明确 `two adjacent 300-meter asymmetrical pointed wind-sail skyscrapers tapering sharply to blade-like tips` + `crescent golden sand of Baicheng Beach` + `Xiamen University Tan Kah Kee style red-brick buildings with green Chinese hip roofs`。
   - **环岛路 · 椰风寨至黄厝段（`track_yefengzhai_v3.jpg`）**：明确开阔无遮挡海景、市政深灰沥青路面、中央低矮紫红**三角梅（magenta bougainvillea）**隔离花带、靠海侧**红色慢行骑行绿道（terracotta-red cycling greenway）**与平整绿草坪、**间距宽阔疏朗的少量高挑椰子树（spaced widely apart so the beach and sea remain completely open）**。
   - **环海暴雨段（`track_storm_coast_v3.jpg`）**：去除雨林密林，改为开阔礁石海岸与少量海风吹拂的木麻黄/椰树、真实湿滑市政沥青水雾与刹车灯自然光学倒影。
   - **海沧跨海悬索大桥夜景（`track_haicang_night_v3.jpg`）**：参考**厦门海沧大桥**真实门式双塔三跨连续悬索结构与暖白星光主缆灯饰，远景隔海呼应双子塔尖帆夜景，去除夸张科幻赛博光效。

---

## 四、同步反哺 3D 渲染引擎（`src/render/`）的建模准则
这套实地考据不仅用于 2D 视觉资产，更直接作为 **Three.js 3D 厦门海滨场景** 的硬性美术规范：
1. **演武大桥 3D 路段**：贴海低架纯白鱼腹箱梁 + 海中椭圆形桥墩 + 通透低护栏，**跨海段绝不种树**，保证 360° 无遮挡贴海飙车视野；
2. **世茂双子塔 & 厦大嘉庚建筑群 3D 远景**：精准构建两栋紧邻的不对称锋利尖帆玻璃幕墙双塔，并在白城山麓侧点缀红墙白石绿琉璃歇山顶的嘉庚风格建筑群；
3. **椰风寨 / 环岛路 3D 路段**：主路旁并行铺设标志性的**砖红色慢行骑行道 + 翠绿草坪 + 紫红三角梅低矮花丛 + 大间距疏朗高椰树 + 开阔金色沙滩**，一眼就能认出是真实的厦门环岛路！
