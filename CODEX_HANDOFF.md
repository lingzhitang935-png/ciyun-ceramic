# 《瓷韵 · 一窑天青》Antigravity → Codex 协作交接指南

本项目采用 **视觉渲染层（Antigravity 主导）** 与 **工程逻辑/音效/持久化层（Codex 协作扩展）** 解耦的架构设计。

---

## 一、已完成模块（Phase 1 · Antigravity 视觉与交互画面）

| 目录 / 文件 | 职责说明 |
| :--- | :--- |
| `src/types/ceramic.ts` | 全项目共享类型与三大扩展接口契约（`CeramicAudioAdapter`、`CeramicHistoryAdapter`、`CeramicStorageAdapter`） |
| `src/data/presets.ts` | 5 种传统古器轮廓（梅瓶、玉壶春瓶、莲花茶盏、青花赏瓶、大吉葫芦瓶）与 Catmull-Rom 平滑重采样 |
| `src/data/glazes.ts` | 5 种传世名釉 PBR 参数（青花白瓷、汝窑天青、钧窑窑变、永乐霁红、曜变天目）与 3 种天然矿料生熟发色映射 |
| `src/data/motifs.ts` | 5 种非遗环带纹样程序化绘制（回纹、缠枝莲、海水江崖、冰梅折枝、如意云纹） |
| `src/visuals/StudioEnvironment.ts` | 程序化 `PMREMGenerator` 暗调博物馆柔光棚反射贴图（支持展馆追光 / 天光清影 / 暖烛夜赏 3 套光影） |
| `src/visuals/CeramicGeometry.ts` | 带真实壁厚、口沿圆弧、露胎圈足（`圈足`）的 3D `BufferGeometry` 车削网格与高斯核拉坯变形算法 |
| `src/visuals/TextureComposer.ts` | 3 独立矿料通道离屏画布、无缝跨缝描青、窑变生熟色转变、动态“金丝铁线”冰裂开片动画、底部朱红印章生成 |
| `src/visuals/KilnEffects.ts` | 3D 柴窑火星上升粒子、拉坯水雾微粒、火膛发光与跳动点光源 |
| `src/visuals/CeramicStage.tsx` | 四幕 3D 舞台总控（拉坯交互、3D 表面射线描青、黑体高温辉光、360° 赏鉴与翻转观底款） |
| `src/components/*.tsx` | 极简暗调博物馆风格悬浮控制面板与四幕导航 |

---

## 二、建议 Codex 接手推进的 Phase 2 协作任务

所有扩展点均已在 `src/engine/` 下留好标准接口，**无需重写 `src/visuals/` 渲染核心**，直接替换或增强适配器即可：

### 1. 程序化 Web Audio 音效引擎（`src/engine/audioAdapter.ts`）
`CeramicStage.tsx` 已在所有关键交互帧实时调用 `CeramicAudioAdapter` 的 7 个语义事件，目前默认为空实现，可直接用 Web Audio API 补全：
- `setWheelSpin(speed, isSculpting)`：低频陶轮转动嗡鸣 + 拉坯湿润摩擦过滤白噪
- `onClayDeform(intensity, normalizedHeight)`：泥坯挤压手感水声微调
- `onBrushStroke(intensity, wetness)`：毛笔擦过干燥素坯的细腻沙沙声
- `onMotifStamp(motifId)`：古雅木印/落墨轻响
- `setKilnAmbience(temperature, isStoking)`：柴窑炉火低频呼啸 + 风箱鼓风气流 + 随机木柴噼啪爆裂声
- `onCracklePop(intensity)`：汝窑/钧窑冷却开片时清脆的高 Q 值玻璃瓷裂“叮”声（2.8kHz–6.2kHz）
- `onPorcelainTap(normalizedHeight, radius)`：第四幕轻点瓷身不同高度时，依据当前半径与高度合成不同音高的**“击瓷清越声”**

### 2. 完整撤销/重做与快捷键（`src/engine/historyAdapter.ts`）
- 当前已实现拉坯轮廓（`CeramicProfile`）的基础撤销/重做。
- 可扩展：接入 `TextureComposer` 绘画图层快照的撤销/重做，以及 `Ctrl+Z` / `Ctrl+Shift+Z` / `Space`（按住临时旋转视角）全局快捷键。

### 3. 私人瓷器展馆与高级藏品导出（`src/engine/storageAdapter.ts`）
- 将轻量 `localStorage` 升级为 **IndexedDB**，新增「我的典藏阁」抽屉，支持重新加载历史烧制作品并在 3D 舞台中再次赏玩。
- 升级 `exportSnapshotPng` 为带竖排诗句、器型尺寸标注与可分享短链/二维码的高清博物馆展签海报。

### 4. 移动端触控与单元测试
- 补充双指捏合缩放与单指拉坯/绘画的手势防冲突调优。
- 为 `CeramicGeometry.ts`（轮廓边界安全、平滑算法）、`presets.ts` 与 `Kiln` 温度状态机补充 Vitest 单元测试。
