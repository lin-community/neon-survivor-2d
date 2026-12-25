import { AudioRing } from "./audio.mjs";

const VIEW_W = 960;
const VIEW_H = 540;
const FIXED_DT = 1000 / 60;

const KEY_MAP = {
  KeyA: 65, ArrowLeft: 256,
  KeyD: 68, ArrowRight: 257,
  KeyW: 87, ArrowUp: 258,
  KeyS: 83, ArrowDown: 259,
  Space: 32,
  KeyP: 80,
  KeyM: 77,
  KeyF: 70,
};

function u64Hex(lo, hi) {
  const v = (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
  return "0x" + v.toString(16).padStart(16, "0");
}

async function boot() {
  const canvas = document.getElementById("game");
  const ctx2d = canvas.getContext("2d", { alpha: false });
  const imgData = ctx2d.createImageData(VIEW_W, VIEW_H);
  const statFrame = document.getElementById("stat-frame");
  const statEntities = document.getElementById("stat-entities");
  const statHash = document.getElementById("stat-hash");

  const audio = new AudioRing(44100);
  document.getElementById("btn-audio").addEventListener("click", () => audio.enable());

  const resp = await fetch("./site/build/engine.wasm");
  const bytes = await resp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const ex = instance.exports;

  let stressMode = 1;
  ex.Init(stressMode);

  document.getElementById("btn-reset").addEventListener("click", () => ex.Reset(stressMode));
  document.getElementById("btn-stress").addEventListener("click", () => {
    stressMode = stressMode ? 0 : 1;
    ex.Reset(stressMode);
  });

  window.addEventListener("keydown", (ev) => {
    const k = KEY_MAP[ev.code];
    if (k !== undefined) {
      ev.preventDefault();
      ex.SetKey(k, 1);
    }
  });
  window.addEventListener("keyup", (ev) => {
    const k = KEY_MAP[ev.code];
    if (k !== undefined) {
      ex.SetKey(k, 0);
    }
  });

  let last = performance.now();
  let acc = 0;

  function frame(now) {
    acc += Math.min(now - last, 100);
    last = now;
    while (acc >= FIXED_DT) {
      ex.Tick();
      const aLen = ex.AudioLen();
      if (aLen > 0) {
        const aPtr = ex.AudioPtr();
        audio.pushInterleaved(new Float32Array(ex.memory.buffer, aPtr, aLen));
      }
      acc -= FIXED_DT;
    }

    ex.Render();
    const ptr = ex.RgbaPtr();
    const src = new Uint8ClampedArray(ex.memory.buffer, ptr, VIEW_W * VIEW_H * 4);
    imgData.data.set(src);
    ctx2d.putImageData(imgData, 0, 0);

    const fi = ex.FrameIndex();
    if ((fi % 6) === 0) {
      statFrame.textContent = String(fi);
      statEntities.textContent = String(ex.EntityCount());
      statHash.textContent = u64Hex(ex.StateHashLo(), ex.StateHashHi());
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error("Failed to boot Neon Survivor 2D WASM:", err);
});
