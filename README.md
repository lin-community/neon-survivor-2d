# neon-survivor-2d

English | [简体中文](README.zh-CN.md)

Wave 3 standalone 2D showcase uniting **13 pure-Lin game packages** (requires **Lin `>=0.22.0`**) in a high-density `MidnightDark` neon survivor demo (`1,000+` active entities at fixed `60 Hz`), with dual targets:

- **Native desktop** (`cmd/desktop`): zero-SDL cross-platform window via `window@0.1.0` wired to the `GameEngine` loop + `PresentRgba` (`Window.OpenMock` tested headlessly in CI)
- **Browser WASM** (`src/client` + `web/`): `wasm32-none` linear-memory `RGBA8888` frame output + non-blocking Web Audio ring buffer
- **Headless 600-frame regression** (`cmd/headless`): deterministic `LREP` replay (`stress_600.lrep`), golden PNG verification, and bit-for-bit Native vs WASM `FNV-1a 64-bit` `stateHash` parity

> This repository is a standalone Wave 3 showcase and is **not** registered in `linlang-dev/packages`.

## Architecture & Pure-Lin Package Matrix

All simulation and rendering code under `src/core/` is **100% pure Lin** (zero `std.ffi`, `core.ffi`, `@Extern`, `@Link`, `unsafe`, `std.process`, `curl`, or `stty`).

| Package | Role |
| :--- | :--- |
| `ecs >=0.1.3` | Sparse-set component storages (`Pos`, `Vel`, `Hp`, `EnemyTag`, `ProjTag`, `GemTag`) |
| `physics2d >=0.1.3` | Static wall bodies, `World2d.Raycast` (`Raycast2dHit`), `World2d.QueryAabb`, `Body.sleeping` |
| `pathfinding >=0.1.3` | Single-target Dijkstra `FlowField` rebuilt every 15 frames or tile transition |
| `tilemap >=0.1.2` | Embedded `64×64` orthogonal Tiled JSON arena (`floor`, `walls`, `spawns`) |
| `anim >=0.1.2` | `Tween` & `ApplyEasing` for hit-flash bounce, XP magnet pull, and nova ring |
| `draw2d >=0.2.2` | `960×540` `RGBA8888` canvas, pre-baked static map blit via `BlitRgbaBuffer`, AA neon layers |
| `font >=0.1.6` | Embedded Apache-2.0 TrueType subset (`hud_subset.ttf`), `RasterWorkspace` + `RasterizeGlyphInto` |
| `text >=0.1.2` | `GlyphAtlas` & `LayoutText` CJK+ASCII HUD rendering on threaded targets |
| `gui >=0.2.1` | `UiContext` + `GuiInput` `MidnightDark` real-time telemetry panel |
| `audio-mixer >=0.1.3` | `44,100 Hz` stereo procedural SFX (`735` frames/tick, `SetSoftClip(true)`) |
| `audio >=0.1.8` | Procedural `AudioBuffer` waveforms |
| `input >=0.1.2` | Deterministic keyboard/mouse action state machine |
| `replay >=0.1.2` | `LREP` 600-frame binary replay recording & playback with CRC32 |
| `image >=0.2.3` | Headless golden PNG encoding & verification |
| `window >=0.1.0` | Isolated in `cmd/desktop/lin.toml` only (zero SDL) |

## Quick Start

```lin
import src
import src.core

pub fun Example() -> U64 ! String {
    let eng = try core.GameEngine.New(core.STRESS_SEED, src.ARENA_MAP_JSON, src.HUD_FONT_TTF, true)
    eng.Step()
    .Ok(eng.StateHash())
}
```

### Build & Verify

```bash
# Root pure package checks & tests
lin fetch .
lin fmt --check .
lin check --deny-warnings .
lin test --no-cache -v .
lin test --no-cache --race -v .

# Headless 600-frame replay + golden PNG verification
lin run cmd/headless -- --verify-golden

# Browser WASM build + bit-for-bit hash parity check
lin build src/client --target wasm32-none -o web/site/build/engine.wasm
node tests/wasm_smoke.mjs

# Desktop window sub-package (Window.OpenMock headless tests)
cd cmd/desktop
lin fetch .
lin fmt --check .
lin check --deny-warnings .
lin test --no-cache -v .
lin test --no-cache --race -v .
```

## Offline Assets

- `assets/arena_64x64.json` (17.9 KB): deterministically generated orthogonal Tiled JSON arena.
- `assets/hud_subset.ttf` (42.2 KB): self-authored Apache-2.0 TrueType subset covering printable ASCII (`0x20..=0x7E`) and 208 HUD Chinese characters with vector outlines (`cmap` format 4). Zero proprietary OS fonts and zero network downloads.

## Performance Baselines

Historical baseline measured serially on an idle `aarch64-macos` machine (`Lin 0.21.3`, `lin bench . --samples 5 --time 200ms`; recent `0.22.0` update clears the `64×64` enemy spatial grid with `mem.Set`):

| Benchmark | Before | After | Speedup | Allocs / op (Before -> After) | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `BenchStep1000Entities` | `1.3 ms` | `1.3 ms` | `1.00x` | `11.3 KB / 5` -> `11.5 KB / 5` | Fixed 60 Hz tick at 1,000+ active entities |
| `BenchRender960x540` | `4.8 ms` | `1.3 ms` | **`3.69x`** | `290.7 KB / 169` -> **`0 B / 0`** | Direct `GlyphAtlas` blit, zero-alloc telemetry fast path, redundant `ClearAll` skipped |
| `BenchFlowFieldRebuild` | `535.5 us` | `477.8 us` | `1.12x` | `0 B / 0` -> `0 B / 0` | `64×64` Dijkstra flow field rebuild |
| `BenchHashState64` | `44.3 us` | `38.3 us` | `1.16x` | `0 B / 0` -> `0 B / 0` | Deterministic `FNV-1a 64-bit` state hash |

**600-frame `stress_600.lrep` headless replay** (`cmd/headless -- --verify-golden`):

- Total elapsed: `1093.887 ms` (~`1.82 ms/frame`)
- Entities: `activeEntities=1286`, `peakEntities=1339` (`enemies=650`, `projectiles=283`, `gems=233`, `particles=119`)
- Physics & AI: `sleepingBodies=149`, `flowRebuilds=92`, `raycastHits=585`
- Determinism: `stateHash=0x99016a1ca8c4dc58`, 3/3 golden PNGs verified (`over2=0`, `max_ch_diff=1` LSB), bit-for-bit parity with `wasm32-none` (`node tests/wasm_smoke.mjs`)

## Known Limitations

- **`text@0.1.2` on `wasm32-none`**: `text.GlyphAtlas` unconditionally calls `Channel[Bool].New(1)` which requires `BuildTarget.HAS_THREADS`. `src/core/hud_text_atlas.lin` uses full `text.GlyphAtlas` on threaded targets while `src/core/hud_text_wasm.lin` (`@file:When(!BuildTarget.HAS_THREADS)`) rasterizes directly via `font.RasterWorkspace` + `font.RasterizeGlyphInto` on `wasm32-none`.
- **Self-authored HUD font**: `assets/hud_subset.ttf` uses stylized deterministic vector strokes (Apache-2.0) to guarantee offline reproducibility with zero proprietary fonts. Swap in any SIL OFL CJK TTF for production typography.
- **No GPU/display in CI**: `cmd/desktop` verifies event pumping and `PresentRgbaU32` using `window.Window.OpenMock`.
- **Mirrored `@Embed` assets**: Lin's `@Embed` resolves relative to the declaring source file (`src/assets.lin`) and forbids `..`, so `assets/*` are mirrored under `src/assets/` for cross-platform builds without symlinks.

## License

Apache-2.0
