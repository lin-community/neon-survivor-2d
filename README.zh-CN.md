# neon-survivor-2d

[English](README.md) | 简体中文

Wave 3 独立 2D 旗舰 Showcase，在 `MidnightDark` 暗色霓虹主题下串联 **13 个纯 Lin 游戏包**（要求 **Lin `>=0.22.0`**），支持固定 `60 Hz` 同屏 **1,000+ 活跃实体**压测与双端运行：

- **原生桌面端**（`cmd/desktop`）：基于 `window@0.1.0` 的零 SDL 跨平台窗口，已接入 `GameEngine` 主循环与 `PresentRgba`（CI 通过 `Window.OpenMock` 无头验证）
- **浏览器 WASM 端**（`src/client` + `web/`）：`wasm32-none` 线性内存导出 `RGBA8888` 帧缓冲 + 非阻塞 Web Audio 环形缓冲
- **无头 600 帧回归**（`cmd/headless`）：确定性 `LREP` 录像（`stress_600.lrep`）、黄金 PNG 校验以及 Native 与 WASM 末帧 `FNV-1a 64-bit` `stateHash` 逐位一致验证

> 本仓库为独立 Wave 3 演示仓，**不注册**至 `linlang-dev/packages`。

## 架构与包依赖矩阵

`src/core/` 下全部模拟与渲染代码均为 **100% 纯 Lin**（零 `std.ffi` / `core.ffi` / `@Extern` / `@Link` / `unsafe` / `std.process` / `curl` / `stty`）。

| 包 | 职责 |
| :--- | :--- |
| `ecs >=0.1.3` | 稀疏集组件存储（`Pos`、`Vel`、`Hp`、`EnemyTag`、`ProjTag`、`GemTag`） |
| `physics2d >=0.1.3` | 静态墙体、`World2d.Raycast`（`Raycast2dHit`）、`World2d.QueryAabb`、`Body.sleeping` |
| `pathfinding >=0.1.3` | 单目标 Dijkstra `FlowField`（每 15 帧或玩家跨格重建） |
| `tilemap >=0.1.2` | 内嵌 `64×64` 正交 Tiled JSON 竞技场地图（`floor`、`walls`、`spawns`） |
| `anim >=0.1.2` | `Tween` 与 `ApplyEasing` 受击缩放、经验磁吸与脉冲光环缓动 |
| `draw2d >=0.2.2` | `960×540` `RGBA8888` 画布、静态底图 `BlitRgbaBuffer` 拷贝与抗锯齿霓虹绘制 |
| `font >=0.1.6` | 内嵌 Apache-2.0 TrueType 子集（`hud_subset.ttf`）、`RasterWorkspace` + `RasterizeGlyphInto` |
| `text >=0.1.2` | 多线程目标下使用 `GlyphAtlas` 与 `LayoutText` 渲染中英文 HUD |
| `gui >=0.2.1` | `UiContext` + `GuiInput` `MidnightDark` 实时遥测浮层面板 |
| `audio-mixer >=0.1.3` | `44,100 Hz` 立体声程序化音效混音（每帧 `735` 帧采样、`SetSoftClip(true)`） |
| `audio >=0.1.8` | 程序化 `AudioBuffer` 波形合成 |
| `input >=0.1.2` | 确定性键鼠动作映射状态机 |
| `replay >=0.1.2` | `LREP` 600 帧二进制录像录制、回放与 CRC32 校验 |
| `image >=0.2.3` | 无头黄金 PNG 编解码与像素容差比对 |
| `window >=0.1.0` | 仅隔离于 `cmd/desktop/lin.toml`（零 SDL） |

## 快速开始

```lin
import src
import src.core

pub fun Example() -> U64 ! String {
    let eng = try core.GameEngine.New(core.STRESS_SEED, src.ARENA_MAP_JSON, src.HUD_FONT_TTF, true)
    eng.Step()
    .Ok(eng.StateHash())
}
```

### 构建与验证

```bash
# 根纯包门禁与测试
lin fetch .
lin fmt --check .
lin check --deny-warnings .
lin test --no-cache -v .
lin test --no-cache --race -v .

# 无头 600 帧回放与黄金 PNG 校验
lin run cmd/headless -- --verify-golden

# WASM 构建与跨端哈希一致性校验
lin build src/client --target wasm32-none -o web/site/build/engine.wasm
node tests/wasm_smoke.mjs

# 桌面外壳子包验证（使用 Window.OpenMock，无需显示器）
cd cmd/desktop
lin fetch .
lin fmt --check .
lin check --deny-warnings .
lin test --no-cache -v .
lin test --no-cache --race -v .
```

## 离线资产

- `assets/arena_64x64.json`（17.9 KB）：确定性生成的正交 Tiled JSON 竞技场地图。
- `assets/hud_subset.ttf`（42.2 KB）：自研确定性 Apache-2.0 TrueType 子集字体（`cmap` format 4），涵盖可打印 ASCII（`0x20..=0x7E`）与 208 个 HUD 中文字符的矢量轮廓，零系统专有字体、零外网下载。

## Performance Baselines

历史基线，空闲 `aarch64-macos` 机器单队列串行实测（`Lin 0.21.3`，`lin bench . --samples 5 --time 200ms`；近期 `0.22.0` 更新已改用 `mem.Set` 清空 `64×64` 敌人空间网格）：

| 基准项 | 优化前 | 优化后 | 提速 | Allocs / op（前 -> 后） | 说明 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `BenchStep1000Entities` | `1.3 ms` | `1.3 ms` | `1.00x` | `11.3 KB / 5` -> `11.5 KB / 5` | 1,000+ 实体固定 60 Hz 模拟步进 |
| `BenchRender960x540` | `4.8 ms` | `1.3 ms` | **`3.69x`** | `290.7 KB / 169` -> **`0 B / 0`** | `GlyphAtlas` 直绘、遥测面板零分配快路径、跳过冗余 `ClearAll` |
| `BenchFlowFieldRebuild` | `535.5 us` | `477.8 us` | `1.12x` | `0 B / 0` -> `0 B / 0` | `64×64` Dijkstra 流场重建 |
| `BenchHashState64` | `44.3 us` | `38.3 us` | `1.16x` | `0 B / 0` -> `0 B / 0` | 确定性 `FNV-1a 64-bit` 状态哈希 |

**600 帧 `stress_600.lrep` 无头回放**（`cmd/headless -- --verify-golden`）：

- 总耗时：`1093.887 ms`（约 `1.82 ms/frame`）
- 实体规模：`activeEntities=1286`、`peakEntities=1339`（`enemies=650`、`projectiles=283`、`gems=233`、`particles=119`）
- 物理与寻路：`sleepingBodies=149`、`flowRebuilds=92`、`raycastHits=585`
- 确定性：`stateHash=0x99016a1ca8c4dc58`，3/3 黄金 PNG 校验通过（`over2=0`，`max_ch_diff=1` LSB），与 `wasm32-none`（`node tests/wasm_smoke.mjs`）逐位一致

## Known Limitations

- **`text@0.1.2` 在 `wasm32-none` 的线程限制**：`text.GlyphAtlas` 无条件调用了需 `BuildTarget.HAS_THREADS` 的 `Channel[Bool].New(1)`。本仓通过 `@file:When` 隔离：`hud_text_atlas.lin` 在多线程目标下使用完整 `text.GlyphAtlas`，`hud_text_wasm.lin` 在 `wasm32-none` 上直接调用 `font.RasterWorkspace` + `font.RasterizeGlyphInto`。
- **自研子集字体外观**：`assets/hud_subset.ttf` 为确定性矢量笔画字体（Apache-2.0），确保离线可复现且零版权风险；实际发布时可替换为任意 SIL OFL 中文字体。
- **CI 无 GPU/显示器**：`cmd/desktop` 通过 `window.Window.OpenMock` 验证事件泵与 `PresentRgbaU32`。
- **`@Embed` 资产镜像**：Lin `@Embed` 相对当前源文件（`src/assets.lin`）解析且禁止 `..`，故在 `src/assets/` 保留一份镜像以确保跨平台无符号链接构建。

## 许可证

Apache-2.0
