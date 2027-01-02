/* neon-survivor-2d v0.1.0 — Theme toggle, clipboard, and Fixed-Timestep Wave & ECS Budget Explorer */
(() => {
  const root = document.documentElement;
  const isZh = root.lang === "zh-CN" || root.dataset.defaultLang === "zh";

  // 1. Theme toggle persisted in localStorage["lin-doc-theme"]
  const themeBtn = document.getElementById("themeBtn");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try {
        localStorage.setItem("lin-doc-theme", next);
      } catch {}
    });
  }

  // 2. Mobile navigation drawer
  const menuBtn = document.getElementById("menuBtn");
  const mainNav = document.getElementById("mainNav");
  if (menuBtn && mainNav) {
    menuBtn.addEventListener("click", () => {
      const open = menuBtn.getAttribute("aria-expanded") === "true";
      menuBtn.setAttribute("aria-expanded", String(!open));
      mainNav.classList.toggle("open", !open);
    });
    mainNav.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        menuBtn.setAttribute("aria-expanded", "false");
        mainNav.classList.remove("open");
      });
    });
  }

  // 3. Clipboard helper with fallback
  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {}
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {}
    document.body.removeChild(ta);
    return ok;
  }

  function flashButton(btn, doneLabel) {
    const labelEl = btn.querySelector("[data-copy-label]") || btn;
    const prev = labelEl.textContent;
    labelEl.textContent = doneLabel;
    btn.classList.add("copied");
    setTimeout(() => {
      labelEl.textContent = prev;
      btn.classList.remove("copied");
    }, 1500);
  }

  const copiedText = isZh ? "已复制" : "Copied";

  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const txt = btn.getAttribute("data-copy") || "";
      if (await copyText(txt)) flashButton(btn, copiedText);
    });
  });

  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-copy-target");
      const el = id ? document.getElementById(id) : null;
      if (el && (await copyText(el.textContent || ""))) {
        flashButton(btn, copiedText);
      }
    });
  });

  // 4. Interactive Showcase Proof Block: Fixed-Timestep Wave & ECS Entity Budget Explorer
  const expRoot = document.getElementById("budgetExplorer");
  if (!expRoot) return;

  // Grounded constants from src/core/config.lin & src/core/spawn_ai.lin
  const CAPS = {
    enemies: 720,
    projectiles: 320,
    gems: 256,
    particles: 256,
    gridCells: 4096, // 64x64 tile cells
    sampleRate: 44100,
    flowInterval: 15,
    verifiedStepMs: 1.3, // BenchStep1000Entities at 1,286 entities
    verifiedRenderMs: 1.3, // BenchRender960x540 (0 B / 0 allocs)
    verifiedFlowMs: 0.478, // BenchFlowFieldRebuild (477.8 us)
  };

  const els = {
    stage: document.getElementById("expStage"),
    enemies: document.getElementById("expEnemies"),
    enemiesVal: document.getElementById("expEnemiesVal"),
    weapon: document.getElementById("expWeapon"),
    hz: document.getElementById("expHz"),
    target: document.getElementById("expTarget"),
    totalVal: document.getElementById("expTotalVal"),
    totalSub: document.getElementById("expTotalSub"),
    tickVal: document.getElementById("expTickVal"),
    tickSub: document.getElementById("expTickSub"),
    gridVal: document.getElementById("expGridVal"),
    gridSub: document.getElementById("expGridSub"),
    barEnemies: document.getElementById("barEnemies"),
    barProjs: document.getElementById("barProjs"),
    barGems: document.getElementById("barGems"),
    barParts: document.getElementById("barParts"),
    lblEnemies: document.getElementById("lblEnemies"),
    lblProjs: document.getElementById("lblProjs"),
    lblGems: document.getElementById("lblGems"),
    lblParts: document.getElementById("lblParts"),
    badges: document.getElementById("expBadges"),
    cmdOut: document.getElementById("expCmdOut"),
    presets: Array.from(expRoot.querySelectorAll("[data-preset]")),
  };

  const PRESETS = {
    opening: {
      stage: "wave1",
      enemies: 80,
      weapon: "auto-bolt",
      hz: 60,
      target: "headless-golden",
    },
    midwave: {
      stage: "wave5",
      enemies: 208,
      weapon: "bolt-nova",
      hz: 60,
      target: "desktop-mock",
    },
    stress600: {
      stage: "stress600",
      enemies: 650,
      weapon: "stress-barrage",
      hz: 60,
      target: "headless-golden",
    },
    ceiling: {
      stage: "ceiling",
      enemies: 720,
      weapon: "stress-barrage",
      hz: 120,
      target: "bench-suite",
    },
  };

  const STAGE_ENEMIES = {
    wave1: 80, // 48 + 1 * 32
    wave3: 144, // 48 + 3 * 32
    wave5: 208, // 48 + 5 * 32
    stress600: 650, // STRESS_TARGET_ENEMIES (verified 600f replay)
    ceiling: 720, // MAX_ENEMIES
  };

  function computeBudgets(stage, enemies, weapon, hz) {
    // Exact verified stress_600.lrep frame-599 breakdown when matching preset
    const isExactStress = stage === "stress600" && enemies === 650 && weapon === "stress-barrage";
    const isExactCeiling = stage === "ceiling" && enemies === 720 && weapon === "stress-barrage";

    let projs;
    let gems;
    let parts;
    let sleeping;

    if (isExactStress) {
      projs = 283;
      gems = 233;
      parts = 119;
      sleeping = 149;
    } else if (isExactCeiling) {
      projs = CAPS.projectiles;
      gems = CAPS.gems;
      parts = CAPS.particles;
      sleeping = 176;
    } else {
      if (weapon === "auto-bolt") {
        // PLAYER_FIRE_COOLDOWN = 3 frames, PROJ_TTL_FRAMES = 68 => ~22 bolts in flight
        projs = Math.min(CAPS.projectiles, Math.round(22 + enemies * 0.04));
      } else if (weapon === "bolt-nova") {
        // Auto-bolt + Pulse Nova (QueryAabb 175 px radius every 90 frames)
        projs = Math.min(CAPS.projectiles, Math.round(34 + enemies * 0.08));
      } else {
        // stressMode 6-way radial barrage targeting STRESS_TARGET_PROJECTILES = 250
        projs = Math.min(CAPS.projectiles, Math.round(160 + enemies * 0.19));
      }
      gems = Math.min(CAPS.gems, Math.round(18 + enemies * 0.33));
      parts = Math.min(
        CAPS.particles,
        Math.round((weapon === "bolt-nova" ? 36 : 16) + enemies * 0.16)
      );
      sleeping = Math.round(gems * 0.64);
    }

    const total = 1 + enemies + projs + gems + parts;
    const frameBudgetMs = 1000 / hz;
    // Scaled from verified aarch64-macos baselines: 1.3 ms step @ 1,286 entities + 1.3 ms 0-alloc render
    const estStepMs = 0.24 + (CAPS.verifiedStepMs - 0.24) * (total / 1286);
    const estFlowAmortMs = CAPS.verifiedFlowMs / CAPS.flowInterval;
    const estTotalMs = estStepMs + CAPS.verifiedRenderMs + estFlowAmortMs;
    const headroomPct = Math.max(0, ((frameBudgetMs - estTotalMs) / frameBudgetMs) * 100);
    const audioFrames = Math.round(CAPS.sampleRate / hz);

    // Spatial grid collision savings: naive O(P*E) vs 3x3 cells in 64x64 grid (9 / 4096 cells)
    const naiveChecks = projs * enemies;
    const gridAvgChecks = Math.max(projs, Math.round((naiveChecks * 9) / CAPS.gridCells));
    const savedPct = naiveChecks > 0 ? ((naiveChecks - gridAvgChecks) / naiveChecks) * 100 : 0;

    return {
      enemies,
      projs,
      gems,
      parts,
      sleeping,
      total,
      frameBudgetMs,
      estStepMs,
      estTotalMs,
      headroomPct,
      audioFrames,
      naiveChecks,
      gridAvgChecks,
      savedPct,
      isExactStress,
    };
  }

  function buildCliSnippet(target, b, hz, weapon) {
    const modeNote = b.isExactStress
      ? isZh
        ? "# 匹配实测 stress_600.lrep 末帧基线 (stateHash=0x99016a1ca8c4dc58)"
        : "# Matches verified stress_600.lrep frame-599 baseline (stateHash=0x99016a1ca8c4dc58)"
      : isZh
        ? `# 估算配置: ${b.total} 实体 (${b.enemies}E/${b.projs}P/${b.gems}G/${b.parts}Pt) @ ${hz} Hz (${weapon})`
        : `# Profile: ${b.total} entities (${b.enemies}E/${b.projs}P/${b.gems}G/${b.parts}Pt) @ ${hz} Hz (${weapon})`;

    if (target === "wasm-smoke") {
      return [
        modeNote,
        "lin build src/client --target wasm32-none -o web/site/build/engine.wasm",
        "node tests/wasm_smoke.mjs",
      ].join("\n");
    }
    if (target === "desktop-mock") {
      return [
        modeNote,
        "cd cmd/desktop",
        "lin fetch . && lin check --deny-warnings . && lin test --no-cache -v .",
      ].join("\n");
    }
    if (target === "bench-suite") {
      return [
        modeNote,
        "lin fetch . && lin check --deny-warnings .",
        "lin bench . --samples 5 --time 200ms",
      ].join("\n");
    }
    return [
      modeNote,
      "lin fetch . && lin test --no-cache --race -v .",
      "lin run cmd/headless -- --verify-golden",
    ].join("\n");
  }

  function render() {
    const stage = els.stage.value;
    const enemies = Math.min(CAPS.enemies, Math.max(48, parseInt(els.enemies.value, 10) || 80));
    const weapon = els.weapon.value;
    const hz = parseInt(els.hz.value, 10) || 60;
    const target = els.target.value;

    els.enemiesVal.textContent = `${enemies} / ${CAPS.enemies}`;
    const b = computeBudgets(stage, enemies, weapon, hz);

    els.totalVal.textContent = b.total.toLocaleString("en-US");
    els.totalSub.textContent = isZh
      ? `休眠经验球 ~${b.sleeping} · 上限 1,553`
      : `~${b.sleeping} sleeping gems · 1,553 cap`;

    els.tickVal.textContent = `${b.estTotalMs.toFixed(2)} / ${b.frameBudgetMs.toFixed(2)} ms`;
    els.tickSub.textContent = isZh
      ? `余量 ${b.headroomPct.toFixed(0)}% · 音频 ${b.audioFrames} 帧/步`
      : `${b.headroomPct.toFixed(0)}% headroom · ${b.audioFrames} PCM/tick`;

    els.gridVal.textContent = `${b.gridAvgChecks.toLocaleString("en-US")} vs ${b.naiveChecks.toLocaleString("en-US")}`;
    els.gridSub.textContent = isZh
      ? `3×3 网格剪枝 -${b.savedPct.toFixed(1)}% (0 B 分配)`
      : `3x3 grid prunes -${b.savedPct.toFixed(1)}% (0 B alloc)`;

    els.barEnemies.style.width = `${Math.round((b.enemies / CAPS.enemies) * 100)}%`;
    els.barProjs.style.width = `${Math.round((b.projs / CAPS.projectiles) * 100)}%`;
    els.barGems.style.width = `${Math.round((b.gems / CAPS.gems) * 100)}%`;
    els.barParts.style.width = `${Math.round((b.parts / CAPS.particles) * 100)}%`;

    els.lblEnemies.textContent = `${b.enemies} / ${CAPS.enemies}`;
    els.lblProjs.textContent = `${b.projs} / ${CAPS.projectiles}`;
    els.lblGems.textContent = `${b.gems} / ${CAPS.gems}`;
    els.lblParts.textContent = `${b.parts} / ${CAPS.particles}`;

    const badgeList = [
      { cls: "cyan", txt: `dt = ${b.frameBudgetMs.toFixed(2)} ms (${hz} Hz)` },
      { cls: "", txt: isZh ? "64×64 空间网格 0 B/帧" : "64x64 grid 0 B/frame" },
      { cls: "violet", txt: isZh ? "流场每 15 帧重建 (477.8 us)" : "FlowField /15f (477.8 us)" },
    ];
    if (b.isExactStress) {
      badgeList.push({
        cls: "amber",
        txt: isZh ? "实测基线: 1.82 ms/帧 · 0x99016a1ca8c4dc58" : "Verified: 1.82 ms/f · 0x99016a1ca8c4dc58",
      });
    } else if (weapon === "bolt-nova") {
      badgeList.push({
        cls: "amber",
        txt: isZh ? "Pulse Nova: QueryAabb 175 px" : "Pulse Nova: QueryAabb 175 px",
      });
    }

    els.badges.innerHTML = badgeList
      .map((item) => `<span class="posture-badge ${item.cls}">${item.txt}</span>`)
      .join("");

    els.cmdOut.textContent = buildCliSnippet(target, b, hz, weapon);
  }

  function applyPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    els.stage.value = p.stage;
    els.enemies.value = String(p.enemies);
    els.weapon.value = p.weapon;
    els.hz.value = String(p.hz);
    els.target.value = p.target;
    els.presets.forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-preset") === name);
    });
    render();
  }

  els.presets.forEach((btn) => {
    btn.addEventListener("click", () => applyPreset(btn.getAttribute("data-preset")));
  });

  els.stage.addEventListener("change", () => {
    const mapped = STAGE_ENEMIES[els.stage.value];
    if (mapped) els.enemies.value = String(mapped);
    els.presets.forEach((btn) => btn.classList.remove("active"));
    render();
  });

  [els.enemies, els.weapon, els.hz, els.target].forEach((ctrl) => {
    ctrl.addEventListener("input", () => {
      els.presets.forEach((btn) => btn.classList.remove("active"));
      render();
    });
    ctrl.addEventListener("change", () => {
      els.presets.forEach((btn) => btn.classList.remove("active"));
      render();
    });
  });

  applyPreset("stress600");
})();
