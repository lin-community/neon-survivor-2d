import fs from "node:fs";
import path from "node:path";

const WASM_PATH = path.resolve("web/site/build/engine.wasm");
const METRICS_PATH = path.resolve("out/2d/metrics.json");
const FRAMES = 600;

function u64Hex(lo, hi) {
  const v = (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
  return "0x" + v.toString(16).padStart(16, "0");
}

function feedStressScript(ex, f) {
  const phase = f % 240;
  if (f === 0) ex.SetKey(68, 1); // KEY_D down
  else if (phase === 60) { ex.SetKey(68, 0); ex.SetKey(83, 1); } // KEY_S
  else if (phase === 120) { ex.SetKey(83, 0); ex.SetKey(65, 1); } // KEY_A
  else if (phase === 180) { ex.SetKey(65, 0); ex.SetKey(87, 1); } // KEY_W
  else if (phase === 0 && f > 0) { ex.SetKey(87, 0); ex.SetKey(68, 1); }

  if (f === 90 || f === 210 || f === 330 || f === 450) ex.SetKey(32, 1); // SPACE
  if (f === 92 || f === 212 || f === 332 || f === 452) ex.SetKey(32, 0);
}

async function main() {
  if (!fs.existsSync(WASM_PATH)) {
    throw new Error(`Missing WASM build: ${WASM_PATH}`);
  }
  const bytes = fs.readFileSync(WASM_PATH);
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const ex = instance.exports;

  const ok = ex.Init(1);
  if (ok !== 1) throw new Error("WASM Init(1) failed");

  for (let f = 0; f < FRAMES; f++) {
    feedStressScript(ex, f);
    ex.Tick();
  }
  const hashHex = u64Hex(ex.StateHashLo(), ex.StateHashHi());
  const entities = ex.EntityCount();
  const frameIdx = ex.FrameIndex();
  console.log(`WASM frame=${frameIdx} entities=${entities} stateHash=${hashHex}`);

  if (frameIdx !== FRAMES) {
    throw new Error(`Expected frame=${FRAMES}, got ${frameIdx}`);
  }
  if (entities < 1000) {
    throw new Error(`Expected >= 1000 active entities at frame 600, got ${entities}`);
  }

  // Verify frame-599 / final render works cleanly
  ex.Render();
  const rgbaPtr = ex.RgbaPtr();
  if (rgbaPtr <= 0) throw new Error("RgbaPtr returned 0");

  if (fs.existsSync(METRICS_PATH)) {
    const metrics = JSON.parse(fs.readFileSync(METRICS_PATH, "utf8"));
    const nativeHash = metrics.stateHash;
    console.log(`Native stateHash=${nativeHash}`);
    if (hashHex !== nativeHash) {
      throw new Error(`StateHash mismatch! WASM=${hashHex} Native=${nativeHash}`);
    }
    console.log("PASS: WASM32 and Native frame-600 stateHash match bit-for-bit!");
  } else {
    console.log("NOTE: out/2d/metrics.json not found; skipping native hash comparison.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
