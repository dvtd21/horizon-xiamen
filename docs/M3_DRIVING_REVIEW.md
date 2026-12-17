# 鹭岛极速 · 车辆、声音、海岸与帧率复核

2026-12-17 · Codex · 本轮接续[上一版画面对比](M3_VISUAL_REVIEW.md)。制作人反馈集中在车模、驾驶声、卡顿和背景真实感。

## 实机变化

| [上一版演武右弯](m3-visuals/after.jpg) | [新版演武右弯](m3-driving/sunset.jpg) |
| --- | --- |
| ![上一版日落](m3-visuals/after.jpg) | ![新版日落](m3-driving/sunset.jpg) |

两张图使用相同的赛道进度 14%、日落、GT 和追尾机位。下方的大厅、驾驶界面和暂停菜单来自生产版浏览器实际操作。其他场景为固定机位渲染，用来对比车型与天气。

![新版大厅](m3-driving/garage.jpg)

| 晴天 · 电动超跑 | 暴雨 · 漂移车 |
| --- | --- |
| ![电动超跑](m3-driving/volt.jpg) | ![鼓浪发卡弯](m3-driving/storm.jpg) |
| **演武海岸 · 晴天** | **跨海大桥 · 星夜** |
| ![晴天](m3-driving/day.jpg) | ![夜景](m3-driving/night.jpg) |
| **发车界面** | **Esc 暂停与画质选项** |
| ![驾驶界面](m3-driving/hud.jpg) | ![暂停菜单](m3-driving/settings.jpg) |

- **车辆**　为三辆车接入不同的 GLB 外壳。按车身尺寸重新定位车轴，裁掉模型烘焙的静态轮胎，安装可转向、旋转和随悬挂运动的车轮。按照外壳曲面布置灯带、圆灯和车牌。高速追尾镜头随车辆平移，消除额外的速度相关滞后。
- **声音**　[试听 9 秒 GT 怠速、加速、换挡和收油](m3-driving/gt.wav)。由浏览器离线运行游戏物理和新版动力声模块生成，未混入电台、领航语音或雨声。测试峰值约 0.26，未发生数字削波。两款燃油车以怠速采样、不同的六缸脉冲、负载进气、风噪和轮胎声混音，电动车音调由车速驱动。电台默认关闭，可按 M 恢复。
- **换挡**　原来每增加 46 km/h 转速就回到 900。现在升降挡使用不同阈值，转速平滑过渡。仪表与动力声共用同一组物理转速。新增首挡升挡、保持转速和防反复跳挡的 Vitest 检查。
- **背景**　实拍天空与模拟光源对齐，沥青使用实拍颜色与法线纹理，沙滩、坡地、草坪使用独立贴图。增加住宅阳台、玻璃幕墙、不同楼高、帆船和棕榈树投影。
- **性能**　减少天空和海面的重复计算，按负载调节内部渲染分辨率、泛光、边缘抗锯齿和海面反射频率。胎痕使用实例绘制，重新发车清除胎痕和喷雾。HUD 约每 32 毫秒更新一次，物理维持 120 Hz 固定步长。

## 运行数据

在同一台电脑用无头 Chrome 的 WebGL2 运行，ANGLE 实际选择 AMD Radeon 610M 集显。窗口 1920×1080、设备像素比 1。日落对照采用相同的演武赛道和 GT，持续按油门，跳过前 21 帧后统计 279 个浏览器动画帧间隔。数字包含自动画质切换。

| 日落对照 | 平均帧耗时 | 第 95 百分位耗时 | 折算平均帧率 | 采样结束内部尺寸 | 每帧绘制调用中位数 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 上一版 | 39.9 ms | 45.9 ms | 25.1 FPS | 1920×1080 | 224 |
| 本轮自动画质 | 20.5 ms | 37.5 ms | 48.8 FPS | 1200×675 | 144 |

另在启用声音模块、关闭外放的持续加速测试中，跳过前 216 帧后各采样约 12 秒。演武日落平均 19.2 ms、P95 为 29.0 ms，鼓浪暴雨平均 19.8 ms、P95 为 29.2 ms。测试仅按油门，会撞护栏，未覆盖所有弯道、完整比赛或多人场景。

性能收益包含内部降分辨率，画面会稍软。**尚未验证原生 1080p 稳定 60 FPS 或 RTX 4060 独显表现。** 按 Esc 可选自动、流畅优先或画质优先。流畅档降低倒影刷新率并关闭泛光和后期抗锯齿，画质档保留较高分辨率与完整后期。选择在当前会话内有效。

## 资源与许可

以下资源的发布页均标明 CC0。运行文件在 `public/coast/`，不需连接素材站点。未使用参考游戏的模型、贴图或录音。

- Mint 的 [Silver Sports Car](https://mint.gg/free-3d-models/silver-sports-car)、[JDM Tuner Sports Car](https://mint.gg/free-3d-models/jdm-tuner-sports-car) 和 [Electric Hypercar](https://mint.gg/free-3d-models/electric-hypercar) 分别对应 GT、漂移车和纯电车。保留原始 GLB，改色、灯组、车轮和缩放在运行时完成。
- [Poly Haven 资产许可](https://polyhaven.com/license)。天空来自 [Belfast Sunset](https://polyhaven.com/a/belfast_sunset_puresky)、[Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)、[Kloofendal Overcast](https://polyhaven.com/a/kloofendal_overcast_puresky)，采用色调映射后的上半球 JPG。地表来自 [Clean Asphalt](https://polyhaven.com/a/clean_asphalt)、[Grass Ground](https://polyhaven.com/a/grass_ground)、[Coast Sand 01](https://polyhaven.com/a/coast_sand_01)、[Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock)。
- domasx2 的 [Racing car engine sound loops](https://opengameart.org/content/racing-car-engine-sound-loops) 中的 `loop_0.wav` 作为怠速层，项目文件名为 `idle.wav`。

## 验收与下一步

`npm.cmd run typecheck`、`npm.cmd run test`（28/28）、`npm.cmd run build` 通过。Chrome 生产版通过发车、加速、暂停计时冻结、三种画质切换、恢复、天气、镜头、隐藏界面、换车换赛道再发车。未捕获页面或 WebGL 错误。Vite 仍提示主脚本约 742 kB，gzip 后约 200 kB。

**后续建议**　先在演示电脑的独显路径录制相同路线并测帧，再精修仍显重复的树冠和楼群，补足车身接缝、内饰和车窗反射。燃油声仍有合成成分，若要进一步接近实车，优先收集同一车型不同负载及转速下的独立授权录音。
