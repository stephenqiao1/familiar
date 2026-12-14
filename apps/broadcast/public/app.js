// Familiar TV — Live Broadcast Client (SSE Stream + 60 FPS Camera Director + Twitch HUD & Studio Controls)
import { createVoxelEngine } from "./engine3d.js";

const canvas = document.getElementById("gl-canvas");
const liveStreamImg = document.getElementById("mc-live-stream");
const mcBootPill = document.getElementById("mc-boot-pill");
const realSpeechToast = document.getElementById("real-speech-toast");
const overlay3d = document.getElementById("overlay-3d");
const engine = createVoxelEngine(canvas);

const state = {
  env: null,
  actorsById: new Map(),
  selectedActorName: null, // null = follow Auto-Director (`env.featuredActor`)
  viewSource: "real", // "real" (headless Minecraft 1.21.11 video) | "webgl" (interactive 3D WebGL)
  realVideoReady: false,
  realStreamAttached: false,
  nightVision: false,
  camMode: "director", // "director" | "pov" | "chase" | "orbit"
  orbitYaw: 0.7,
  orbitPitch: 0.42,
  orbitDist: 16,
  orbitPan: [0, 0, 0],
  camEyeSmooth: [0, 78, 16],
  camTargetSmooth: [0, 68, 0],
  feedIds: new Set(),
  managedBots: [],
  chests: [],
  invFilter: "all", // "all" | "chests" | "agents"
  focusedSpot: null,
  showcase: null,
};

const ACTOR_COLORS = ["#a855f7", "#38bdf8", "#22c55e", "#f59e0b", "#f43f5e", "#14b8a6"];
function colorForName(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return ACTOR_COLORS[Math.abs(h) % ACTOR_COLORS.length];
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

// Mouse Orbit & Zoom Controls
let dragging = false;
let lastMouse = [0, 0];
canvas.addEventListener("mousedown", (e) => {
  dragging = true;
  lastMouse = [e.clientX, e.clientY];
  if (state.camMode === "director") {
    setCameraMode("orbit");
  }
});
window.addEventListener("mouseup", () => {
  dragging = false;
});
window.addEventListener("mousemove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastMouse[0];
  const dy = e.clientY - lastMouse[1];
  lastMouse = [e.clientX, e.clientY];
  state.orbitYaw -= dx * 0.007;
  state.orbitPitch = Math.min(1.38, Math.max(0.06, state.orbitPitch + dy * 0.007));
});
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    state.orbitDist = Math.min(46, Math.max(4, state.orbitDist + e.deltaY * 0.02));
  },
  { passive: false },
);

// View Source (`🎮 Real MC` vs `🧊 3D Orbit`) & Camera Mode Switcher
function syncViewportLayers() {
  const showReal = state.viewSource === "real" && state.realVideoReady;
  liveStreamImg.classList.toggle("hidden", !showReal);
  overlay3d.classList.toggle("hidden", showReal);
  mcBootPill.classList.toggle("hidden", !(state.viewSource === "real" && !state.realVideoReady));
  if (!showReal) {
    realSpeechToast.classList.add("hidden");
  }
  document.querySelectorAll(".view-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === state.viewSource);
  });
}

function attachRealStream() {
  if (state.realStreamAttached) return;
  state.realStreamAttached = true;
  liveStreamImg.onload = () => {
    state.realVideoReady = true;
    syncViewportLayers();
  };
  liveStreamImg.onerror = () => {
    state.realStreamAttached = false;
    state.realVideoReady = false;
    syncViewportLayers();
  };
  liveStreamImg.src = `/api/mc-video/stream.mjpeg?t=${Date.now()}`;
}

function setViewSource(view) {
  state.viewSource = view;
  if (view === "real") {
    void pollRealVideoStatus();
  }
  syncViewportLayers();
}

document.querySelectorAll(".view-btn").forEach((btn) => {
  btn.addEventListener("click", () => setViewSource(btn.dataset.view));
});

function setCameraMode(mode) {
  state.camMode = mode;
  document.querySelectorAll(".cam-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.cam === mode);
  });
  if (mode === "orbit") {
    setViewSource("webgl");
  } else if (state.realVideoReady) {
    setViewSource("real");
  }
  document.getElementById("pov-reticle").classList.toggle("hidden", !(mode === "pov" && state.viewSource === "webgl"));
  fetch("/api/camera-mode", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode }),
  }).catch(() => {});
}

async function pollRealVideoStatus() {
  try {
    const res = await fetch("/api/mc-video/status");
    if (!res.ok) return;
    const st = await res.json();
    if (st.containerRunning && st.frameSeq > 0) {
      attachRealStream();
    } else if (st.available && !st.containerRunning) {
      await fetch("/api/mc-video/start", { method: "POST" }).catch(() => {});
    }
    syncViewportLayers();
  } catch {}
}

setInterval(pollRealVideoStatus, 2500);
void pollRealVideoStatus();

document.querySelectorAll(".cam-btn").forEach((btn) => {
  btn.addEventListener("click", () => setCameraMode(btn.dataset.cam));
});

const nvBtn = document.getElementById("night-vision-btn");
nvBtn.addEventListener("click", async () => {
  state.nightVision = !state.nightVision;
  nvBtn.classList.toggle("primary-btn", state.nightVision);
  nvBtn.classList.toggle("secondary-btn", !state.nightVision);
  await fetch("/api/night-vision", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled: state.nightVision }),
  }).catch(() => {});
});

// Right-Hand Dock Tabs
function openDockTab(tabName) {
  document.querySelectorAll(".dock-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
  document.querySelectorAll(".dock-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tabName}`));
}

document.querySelectorAll(".dock-tab").forEach((btn) => {
  btn.addEventListener("click", () => openDockTab(btn.dataset.tab));
});

const llmCostChip = document.getElementById("llm-cost-chip");
if (llmCostChip) {
  llmCostChip.addEventListener("click", () => openDockTab("brain"));
}

// Studio Modal Controls
const studioModal = document.getElementById("studio-modal");
document.getElementById("open-studio-btn").addEventListener("click", () => studioModal.classList.remove("hidden"));
document.getElementById("empty-open-studio").addEventListener("click", () => studioModal.classList.remove("hidden"));
document.getElementById("close-studio-btn").addEventListener("click", () => studioModal.classList.add("hidden"));
studioModal.addEventListener("click", (e) => {
  if (e.target === studioModal) studioModal.classList.add("hidden");
});

document.querySelectorAll(".quick-sim-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const stage = Number(btn.dataset.stage || 3);
    studioModal.classList.add("hidden");
    await fetch("/api/sim/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage }),
    }).catch(() => {});
  });
});

document.getElementById("spawn-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("spawn-name").value.trim() || "Origin";
  const track = document.getElementById("spawn-track").value;
  const [eng, planner] = document.getElementById("spawn-brain").value.split(":");
  await fetch("/api/cast/spawn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, track, engine: eng, planner }),
  }).catch(() => {});
});

document.getElementById("stop-all-btn").addEventListener("click", async () => {
  await fetch("/api/cast/stop", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ all: true }),
  }).catch(() => {});
});

async function selectActorChannel(actorName) {
  state.selectedActorName = actorName;
  await fetch("/api/focus", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ actor: actorName }),
  }).catch(() => {});
  updateHudAndPanels();
}

function getActiveSubject() {
  const all = [...state.actorsById.values()];
  const chars = all.filter((a) => a.category === "ai" || a.category === "human");
  if (state.selectedActorName) {
    const match = chars.find((a) => a.name.toLowerCase() === state.selectedActorName.toLowerCase());
    if (match) return match;
  }
  if (state.env?.featuredActor) {
    const feat = chars.find((a) => a.name === state.env.featuredActor);
    if (feat) return feat;
  }
  return chars[0] || null;
}

function formatMcTime(ticks = 4000) {
  const totalMinutes = Math.floor((((ticks + 6000) % 24000) / 1000) * 60);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mm = String(totalMinutes % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatUptime(sec = 0) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function appendFeedEvents(events) {
  const list = document.getElementById("feed-list");
  for (const ev of events) {
    if (state.feedIds.has(ev.id)) continue;
    state.feedIds.add(ev.id);
    const div = document.createElement("div");
    div.className = `feed-item ${ev.kind}`;
    const d = new Date(ev.at);
    const ts = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
    const color = colorForName(ev.actor);
    div.innerHTML = `<span class="feed-time">${ts}</span><span class="feed-actor" style="color:${color}">${escapeHtml(ev.actor)}</span><span>${escapeHtml(ev.text)}</span>`;
    list.appendChild(div);
  }
  while (list.children.length > 140) {
    list.removeChild(list.firstChild);
  }
  list.scrollTop = list.scrollHeight;
}

function formatUsd(val = 0) {
  const n = Number(val) || 0;
  if (n === 0) return "$0.0000";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  if (n < 1) return `$${n.toFixed(3)}`;
  return `$${n.toFixed(2)}`;
}

function formatTok(n = 0) {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(v);
}

function renderLlmCostPanel(env, cast, subject) {
  const agg = env?.llmCost || {
    costUsd: 0,
    burnPerHourUsd: 0,
    projectedDayUsd: 0,
    plannerCalls: 0,
    instinctCalls: 0,
    inputTokens: 0,
    cacheWriteTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    cacheHitPct: 0,
    model: null,
    byBot: {},
  };
  const activeCast = cast.filter((a) => a.category === "ai");
  const isIdle = activeCast.length === 0 || agg.burnPerHourUsd === 0;
  const rateStr = activeCast.length === 0 ? "$0.00/hr (idle)" : `$${agg.burnPerHourUsd.toFixed(2)}/hr`;

  const chip = document.getElementById("llm-cost-chip");
  if (chip) {
    chip.textContent = `💸 ${formatUsd(agg.costUsd)} · ${rateStr}`;
    chip.classList.toggle("idle", isIdle);
    chip.title = `Session Total: ${formatUsd(agg.costUsd)} | Est. 24h: $${agg.projectedDayUsd.toFixed(2)}/day | LLM plans: ${agg.plannerCalls} | Cache hit: ${agg.cacheHitPct}% (click for details)`;
  }

  document.getElementById("cost-total-val").textContent = formatUsd(agg.costUsd);
  document.getElementById("cost-rate-val").textContent = rateStr;
  document.getElementById("cost-day-val").textContent = activeCast.length === 0 ? "$0.00/day" : `~$${agg.projectedDayUsd.toFixed(2)}/day`;
  document.getElementById("cost-cache-val").textContent = `${agg.cacheHitPct}%`;

  const lines = [];
  const modelTag = agg.model ? ` (${agg.model})` : "";
  lines.push(`${agg.plannerCalls} LLM plans${modelTag} · ${agg.instinctCalls} Jev ticks`);
  const totalIn = (agg.inputTokens || 0) + (agg.cacheWriteTokens || 0);
  if (totalIn > 0 || agg.cacheReadTokens > 0 || agg.outputTokens > 0) {
    lines.push(
      `Tokens — in: ${formatTok(totalIn)} · cached: ${formatTok(agg.cacheReadTokens)} · out: ${formatTok(agg.outputTokens)}`,
    );
  }
  const byBotEntries = Object.entries(agg.byBot || {});
  if (byBotEntries.length > 0) {
    const botParts = byBotEntries.map(([bName, usd]) => {
      const mark = subject && subject.name === bName ? "▸" : "";
      return `${mark}${escapeHtml(bName)}: ${formatUsd(usd)}`;
    });
    lines.push(botParts.join(" · "));
  }
  document.getElementById("llm-cost-detail").innerHTML = lines.map((l) => `<div>${l}</div>`).join("");
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function updateActorsFromFrame(actors) {
  const seen = new Set();
  for (const a of actors) {
    seen.add(a.id);
    const prev = state.actorsById.get(a.id);
    if (prev) {
      Object.assign(prev, a);
    } else {
      state.actorsById.set(a.id, {
        ...a,
        renderX: a.x,
        renderY: a.y,
        renderZ: a.z,
        renderYaw: a.yaw,
        renderPitch: a.pitch,
      });
    }
  }
  for (const id of state.actorsById.keys()) {
    if (!seen.has(id)) state.actorsById.delete(id);
  }
}

function updateHudAndPanels() {
  const env = state.env;
  if (!env) return;

  const badge = document.getElementById("live-badge");
  badge.textContent = env.connected ? "● LIVE" : "OFFLINE";
  badge.classList.toggle("offline", !env.connected);
  document.getElementById("uptime-label").textContent = formatUptime(env.uptimeSec);

  const icon = env.isNight ? (env.moonPhase === 0 ? "🌕" : "🌙") : env.isRaining ? "🌧" : "☀";
  document.getElementById("world-clock").textContent = `${icon} Day ${env.day} · ${formatMcTime(env.timeOfDay)}`;
  document.getElementById("world-biome").textContent = `🌲 ${env.biome}`;

  const cast = [...state.actorsById.values()].filter((a) => a.category === "ai" || a.category === "human");
  document.getElementById("cast-count").textContent = `👥 ${cast.length} Cast Online`;

  const emptyBanner = document.getElementById("empty-cast-banner");
  emptyBanner.classList.toggle("hidden", cast.length > 0 || Boolean(state.showcase));

  const subject = getActiveSubject();
  renderLlmCostPanel(env, cast, subject);
  const dirText = state.showcase
    ? `Stage ${state.showcase.stage} Live Showcase · ${env.directorReason}`
    : subject
      ? `${state.selectedActorName ? "Pinned" : "Auto-Director"}: ${subject.name} — ${env.directorReason}`
      : env.directorReason;
  document.getElementById("director-caption").textContent = dirText;

  // Channel Switcher Tabs
  const tabsWrap = document.getElementById("actor-tabs");
  tabsWrap.innerHTML = "";
  const autoBtn = document.createElement("button");
  autoBtn.className = `actor-chip ${state.selectedActorName === null ? "active" : ""}`;
  autoBtn.textContent = "🎬 Auto";
  autoBtn.onclick = () => selectActorChannel(null);
  tabsWrap.appendChild(autoBtn);

  for (const c of cast) {
    const btn = document.createElement("button");
    const isSel = state.selectedActorName && state.selectedActorName.toLowerCase() === c.name.toLowerCase();
    btn.className = `actor-chip ${isSel ? "active" : ""}`;
    const col = colorForName(c.name);
    btn.innerHTML = `<span class="actor-dot" style="background:${col}"></span>${escapeHtml(c.name)}`;
    btn.onclick = () => selectActorChannel(c.name);
    tabsWrap.appendChild(btn);
  }

  // Lower-Third Streamer Card & Telemetry Dock
  if (subject) {
    const tel = subject.telemetry;
    const avatar = document.getElementById("hud-avatar");
    avatar.textContent = subject.name[0]?.toUpperCase() || "A";
    avatar.style.background = colorForName(subject.name);

    document.getElementById("hud-name").textContent = subject.name;
    document.getElementById("hud-skill").textContent =
      tel?.activeSkill || (subject.heldItem ? `holding ${subject.heldItem}` : "exploring");
    document.getElementById("hud-region").textContent = tel?.winningRegion || subject.category;
    document.getElementById("hud-feeling").textContent = `😌 ${tel?.feeling || "focused"}`;
    document.getElementById("hud-goal").textContent =
      tel?.goal ||
      (subject.speech ? `Speaking: "${subject.speech.text}"` : `At (${Math.round(subject.x)}, ${Math.round(subject.y)}, ${Math.round(subject.z)}) in ${env.biome}`);

    document.getElementById("hud-health").textContent = `❤ ${tel?.health ?? 20}/20`;
    document.getElementById("hud-food").textContent = `🍗 ${tel?.food ?? 20}/20`;

    const hotbar = document.getElementById("hud-hotbar");
    const fullInv = tel?.inventory?.length
      ? tel.inventory
      : subject.heldItem
        ? [{ item: subject.heldItem, count: 1 }]
        : [];
    const shownInv = fullInv.slice(0, 6);
    const extraCount = fullInv.length - shownInv.length;
    hotbar.innerHTML =
      shownInv.map((it) => `<span class="inv-pill">${escapeHtml(it.item)} ×${it.count}</span>`).join("") +
      (extraCount > 0
        ? `<button type="button" class="inv-pill inv-more-btn" data-open-inv="1">+${extraCount} more</button>`
        : "");
    const moreBtn = hotbar.querySelector("[data-open-inv]");
    if (moreBtn) moreBtn.addEventListener("click", () => openDockTab("inventory"));

    renderBrainDock(tel);
  }

  renderInventoryDock(cast, subject);

  // Managed Studio Processes List
  const mWrap = document.getElementById("managed-bots-list");
  if (!state.managedBots.length && !state.showcase) {
    mWrap.textContent = "None launched from studio.";
  } else {
    const rows = [];
    if (state.showcase) {
      rows.push(`<div class="managed-row"><span>🏛 Stage ${state.showcase.stage} Natural-World Showcase</span><span>RUNNING</span></div>`);
    }
    for (const b of state.managedBots) {
      rows.push(
        `<div class="managed-row"><span><strong>${escapeHtml(b.name)}</strong> · ${escapeHtml(b.track)} (${escapeHtml(b.engine)}/${escapeHtml(b.planner)})</span><span>PID ${b.pid}</span></div>`,
      );
    }
    mWrap.innerHTML = rows.join("");
  }
}

function formatItemName(name) {
  return String(name ?? "").replace(/_/g, " ");
}

function formatAgeShort(updatedAt) {
  if (!updatedAt) return "";
  const sec = Math.max(0, Math.round((Date.now() - updatedAt) / 1000));
  if (sec < 5) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.round(min / 60)}h ago`;
}

document.querySelectorAll("[data-inv-filter]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.invFilter = btn.dataset.invFilter || "all";
    document.querySelectorAll("[data-inv-filter]").forEach((b) => {
      b.classList.toggle("active", b.dataset.invFilter === state.invFilter);
    });
    updateHudAndPanels();
  });
});

function renderChestsSection(chests) {
  const wrap = document.getElementById("inventory-chests-list");
  const summaryEl = document.getElementById("inventory-chests-summary");
  const filterBtn = document.getElementById("inv-filter-chests-btn");
  if (!wrap) return;

  const list = Array.isArray(chests) ? chests : [];
  if (filterBtn) filterBtn.textContent = `📦 Chests (${list.length})`;

  const combinedTotals = new Map();
  let grandTotalItems = 0;
  let nonEmptyChestCount = 0;

  for (const ch of list) {
    const items = Array.isArray(ch.items) ? ch.items : [];
    if (items.length > 0) nonEmptyChestCount++;
    for (const it of items) {
      const qty = Number(it.count) || 0;
      if (qty > 0) {
        grandTotalItems += qty;
        combinedTotals.set(it.item, (combinedTotals.get(it.item) || 0) + qty);
      }
    }
  }

  if (summaryEl) {
    summaryEl.textContent = list.length
      ? `${list.length} chest${list.length === 1 ? "" : "s"} · ${grandTotalItems} item${grandTotalItems === 1 ? "" : "s"}`
      : "0 chests";
  }

  if (!list.length) {
    wrap.innerHTML = '<div class="inv-empty">No chests discovered or placed yet.</div>';
    return;
  }

  const cards = [];

  // When 2+ chests hold items, show a unified rollup card of total camp storage first
  if (nonEmptyChestCount >= 2 && combinedTotals.size > 0) {
    const mergedItems = [...combinedTotals.entries()]
      .map(([item, count]) => ({ item, count }))
      .sort((a, b) => b.count - a.count || a.item.localeCompare(b.item));
    cards.push(`<div class="panel-section inv-chest-card combined">
      <div class="inv-chest-head-static">
        <span class="inv-agent-title">
          <span class="inv-chest-icon">🏛</span>
          <strong>All Chests Combined</strong>
        </span>
        <span class="inv-agent-meta">${mergedItems.length} type${mergedItems.length === 1 ? "" : "s"} · ${grandTotalItems} total</span>
      </div>
      <div class="inv-grid">${mergedItems
        .map(
          (it) =>
            `<div class="inv-slot" title="${escapeHtml(it.item)} ×${it.count}"><span class="inv-slot-name">${escapeHtml(formatItemName(it.item))}</span><span class="inv-slot-count">×${it.count}</span></div>`,
        )
        .join("")}</div>
    </div>`);
  }

  for (const ch of list) {
    const items = Array.isArray(ch.items) ? ch.items : [];
    const totalQty = items.reduce((sum, it) => sum + (Number(it.count) || 0), 0);
    const icon = ch.kind === "barrel" ? "🛢" : ch.kind === "shulker_box" ? "🟪" : "📦";
    const baseBadge = ch.isBase ? '<span class="inv-base-badge">🏕 BASE</span>' : "";
    const sourceBadge =
      ch.source === "live"
        ? '<span class="inv-live-badge" title="Live server container contents">LIVE</span>'
        : `<span class="inv-mem-badge" title="Remembered by ${escapeHtml((ch.knownBy || []).join(", ") || "bot")}">${escapeHtml(formatAgeShort(ch.updatedAt) || "MEMORY")}</span>`;
    const knownHtml =
      ch.knownBy && ch.knownBy.length
        ? `<div class="inv-chest-sub">Pos (${ch.x}, ${ch.y}, ${ch.z}) · ${items.length} type${items.length === 1 ? "" : "s"} · ${totalQty} total · known by ${escapeHtml(ch.knownBy.join(", "))}</div>`
        : `<div class="inv-chest-sub">Pos (${ch.x}, ${ch.y}, ${ch.z}) · ${items.length} type${items.length === 1 ? "" : "s"} · ${totalQty} total</div>`;
    const itemsHtml = items.length
      ? `<div class="inv-grid">${items
          .map(
            (it) =>
              `<div class="inv-slot" title="${escapeHtml(it.item)} ×${it.count}"><span class="inv-slot-name">${escapeHtml(formatItemName(it.item))}</span><span class="inv-slot-count">×${it.count}</span></div>`,
          )
          .join("")}</div>`
      : '<div class="inv-empty">Empty chest</div>';
    const isSpotFocused =
      state.focusedSpot &&
      state.focusedSpot.x === ch.x &&
      state.focusedSpot.y === ch.y &&
      state.focusedSpot.z === ch.z;

    cards.push(`<div class="panel-section inv-chest-card ${ch.isBase ? "is-base" : ""} ${isSpotFocused ? "focused" : ""}">
      <button type="button" class="inv-agent-head" data-focus-chest="${ch.x},${ch.y},${ch.z}" title="Click to inspect chest location in 3D WebGL view">
        <span class="inv-agent-title">
          <span class="inv-chest-icon">${icon}</span>
          <strong>${escapeHtml(ch.label || "Chest")}</strong>
          ${baseBadge}
        </span>
        <span class="inv-chest-badges">${sourceBadge}</span>
      </button>
      ${knownHtml}
      ${itemsHtml}
    </div>`);
  }

  wrap.innerHTML = cards.join("");
  wrap.querySelectorAll("[data-focus-chest]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const parts = String(btn.dataset.focusChest || "").split(",").map(Number);
      if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
        state.focusedSpot = { x: parts[0], y: parts[1], z: parts[2] };
        if (state.viewSource === "webgl") {
          setCameraMode("orbit");
        }
        updateHudAndPanels();
      }
    });
  });
}

function renderInventoryDock(cast, subject) {
  const chestsSec = document.getElementById("inventory-chests-section");
  const agentsSec = document.getElementById("inventory-agents-section");
  if (chestsSec) chestsSec.classList.toggle("hidden", state.invFilter === "agents");
  if (agentsSec) agentsSec.classList.toggle("hidden", state.invFilter === "chests");

  renderChestsSection(state.chests);

  const wrap = document.getElementById("inventory-agents-list");
  const agentsSummary = document.getElementById("inventory-agents-summary");
  const agentsFilterBtn = document.getElementById("inv-filter-agents-btn");
  if (!wrap) return;
  const aiAgents = cast.filter((a) => a.category === "ai");
  const list = aiAgents.length ? aiAgents : cast;
  if (agentsFilterBtn) agentsFilterBtn.textContent = `🎒 Agents (${list.length})`;
  const totalAgentItems = list.reduce((acc, actor) => {
    const items = actor.telemetry?.inventory?.length
      ? actor.telemetry.inventory
      : actor.heldItem
        ? [{ item: actor.heldItem, count: 1 }]
        : [];
    return acc + items.reduce((s, it) => s + (Number(it.count) || 0), 0);
  }, 0);
  if (agentsSummary) {
    agentsSummary.textContent = list.length
      ? `${list.length} agent${list.length === 1 ? "" : "s"} · ${totalAgentItems} item${totalAgentItems === 1 ? "" : "s"}`
      : "0 agents";
  }

  if (!list.length) {
    wrap.innerHTML = '<div class="inv-empty">No AI agents online yet.</div>';
    return;
  }

  wrap.innerHTML = list
    .map((actor) => {
      const tel = actor.telemetry;
      const isFocused = subject && subject.name === actor.name;
      const col = colorForName(actor.name);
      const items = tel?.inventory?.length
        ? tel.inventory
        : actor.heldItem
          ? [{ item: actor.heldItem, count: 1 }]
          : [];
      const totalQty = items.reduce((sum, it) => sum + (Number(it.count) || 0), 0);
      const armor = Array.isArray(actor.armor) ? actor.armor.filter(Boolean) : [];
      const held = actor.heldItem ? `<span class="inv-held-chip" title="Held in main hand">✋ ${escapeHtml(formatItemName(actor.heldItem))}</span>` : "";
      const armorRow = armor.length
        ? `<div class="inv-armor-row"><span class="inv-sub-label">ARMOR</span>${armor.map((a) => `<span class="inv-armor-chip">🛡 ${escapeHtml(formatItemName(a))}</span>`).join("")}</div>`
        : "";
      const itemsHtml = items.length
        ? `<div class="inv-grid">${items
            .map(
              (it) =>
                `<div class="inv-slot" title="${escapeHtml(it.item)} ×${it.count}"><span class="inv-slot-name">${escapeHtml(formatItemName(it.item))}</span><span class="inv-slot-count">×${it.count}</span></div>`,
            )
            .join("")}</div>`
        : '<div class="inv-empty">Empty pockets</div>';
      const wantsHtml = tel?.wants?.length
        ? `<div class="inv-wants-row"><span class="inv-sub-label">WANTS</span>${tel.wants
            .map((w) => `<span class="inv-want-chip">${escapeHtml(formatItemName(w.item))} ×${w.count}</span>`)
            .join("")}</div>`
        : "";

      return `<div class="panel-section inv-agent-card ${isFocused ? "focused" : ""}">
        <button type="button" class="inv-agent-head" data-focus-actor="${escapeHtml(actor.name)}">
          <span class="inv-agent-title">
            <span class="actor-dot" style="background:${col}"></span>
            <strong>${escapeHtml(actor.name)}</strong>
            <span class="inv-agent-meta">${items.length} stack${items.length === 1 ? "" : "s"} · ${totalQty} total</span>
          </span>
          <span class="inv-agent-vitals">❤ ${tel?.health ?? 20} · 🍗 ${tel?.food ?? 20}</span>
        </button>
        ${held ? `<div class="inv-held-row">${held}</div>` : ""}
        ${armorRow}
        ${itemsHtml}
        ${wantsHtml}
      </div>`;
    })
    .join("");

  wrap.querySelectorAll("[data-focus-actor]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.focusedSpot = null;
      selectActorChannel(btn.dataset.focusActor);
    });
  });
}

function renderBrainDock(tel) {
  const sigWrap = document.getElementById("signal-bars");
  const s = tel?.signals || {
    dopamine: 0.5,
    patience: 0.5,
    alarm: 0,
    focus: 0.25,
    arousal: 0.5,
    trouble: 0,
    control: 0,
  };
  const bars = [
    ["Dopamine", s.dopamine, "#f59e0b"],
    ["Patience", s.patience, "#22c55e"],
    ["Focus", s.focus, "#38bdf8"],
    ["Arousal", s.arousal, "#a855f7"],
    ["Alarm", s.alarm, "#ef4444"],
    ["Control", s.control, "#ec4899"],
  ];
  sigWrap.innerHTML = bars
    .map(
      ([label, val, col]) =>
        `<div class="sig-row"><span>${label}</span><div class="sig-track"><div class="sig-fill" style="width:${Math.round(Math.min(1, Math.max(0, val)) * 100)}%;background:${col}"></div></div><span>${Number(val).toFixed(2)}</span></div>`,
    )
    .join("");

  document.getElementById("brain-goal-box").textContent = tel?.goal || "Autonomous exploration / scripted stage skill execution.";
  const stepsList = document.getElementById("brain-steps-list");
  stepsList.innerHTML = (tel?.steps || [])
    .map((st, idx) => {
      const cls = idx < (tel?.stepsDone || 0) ? "done" : idx === (tel?.stepsDone || 0) ? "current" : "";
      const mark = idx < (tel?.stepsDone || 0) ? "✓ " : idx === (tel?.stepsDone || 0) ? "▸ " : "· ";
      return `<li class="${cls}">${mark}${escapeHtml(st)}</li>`;
    })
    .join("");

  const notesWrap = document.getElementById("brain-notes-list");
  notesWrap.innerHTML = tel?.notes?.length
    ? tel.notes.map((n) => `<div><strong>${escapeHtml(n.key)}:</strong> ${escapeHtml(n.text)}</div>`).join("")
    : "None recorded yet.";

  // Society & Crafts Tab
  const bondsWrap = document.getElementById("bonds-list");
  const bondEntries = tel?.bonds ? Object.entries(tel.bonds) : [];
  bondsWrap.innerHTML = bondEntries.length
    ? bondEntries
        .map(
          ([peer, b]) =>
            `<div><strong>${escapeHtml(peer)}</strong> · trust <strong>${b.trust.toFixed(2)}</strong> · fam ${b.familiarity.toFixed(2)}${b.pendingRestitution ? ' · <span style="color:#f87171">⚠ owes restitution</span>' : ""}</div>`,
        )
        .join("")
    : "No peer bonds recorded yet.";

  const recWrap = document.getElementById("recipes-box");
  const craftItems = [
    ...(tel?.transforms || []).map((t) => `🔥 ${t.input}→${t.output}`),
    ...(tel?.recipes || []),
  ];
  recWrap.innerHTML = craftItems.length
    ? craftItems.map((c) => `<span class="craft-chip">${escapeHtml(c)}</span>`).join("")
    : "Blank zero-knowledge notebook.";

  const sitesWrap = document.getElementById("sites-list");
  sitesWrap.innerHTML = tel?.sites?.length
    ? tel.sites
        .map((st) => `<div>📍 <strong>${escapeHtml(st.kind)}</strong> at (${st.x}, ${st.y}, ${st.z}) · yield ${st.totalYield}</div>`)
        .join("")
    : "No snares, fields, or pastures registered yet.";
}

// Connect Server-Sent Events (`/api/stream`)
function connectStream() {
  const es = new EventSource("/api/stream");

  es.addEventListener("init", (e) => {
    const data = JSON.parse(e.data);
    state.env = data.env;
    state.chests = data.chests || [];
    state.managedBots = data.managedBots || [];
    state.showcase = data.showcase || null;
    if (data.scene) engine.setScene(data.scene);
    updateActorsFromFrame(data.actors || []);
    appendFeedEvents(data.feed || []);
    if (data.env?.cameraCenter) {
      const c = data.env.cameraCenter;
      state.camTargetSmooth = [c.x + 0.5, c.y + 1.2, c.z + 0.5];
      state.camEyeSmooth = [c.x + 12, c.y + 10, c.z + 12];
    }
    updateHudAndPanels();
  });

  es.addEventListener("scene", (e) => {
    engine.setScene(JSON.parse(e.data));
  });

  es.addEventListener("deltas", (e) => {
    const { deltas } = JSON.parse(e.data);
    if (deltas?.length) engine.applyDeltas(deltas);
  });

  es.addEventListener("frame", (e) => {
    const data = JSON.parse(e.data);
    state.env = data.env;
    if (Array.isArray(data.chests)) state.chests = data.chests;
    state.managedBots = data.managedBots || [];
    state.showcase = data.showcase || null;
    updateActorsFromFrame(data.actors || []);
    updateHudAndPanels();
  });

  es.addEventListener("feed", (e) => {
    const { events } = JSON.parse(e.data);
    if (events?.length) appendFeedEvents(events);
  });
}

connectStream();

// 60 FPS Render & Smooth Camera Interpolation Loop
let lastFrameMs = performance.now();
function animate(nowMs) {
  const dt = Math.min(0.1, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;

  const smooth = 1 - Math.exp(-10 * dt);
  for (const a of state.actorsById.values()) {
    a.renderX += (a.x - a.renderX) * smooth;
    a.renderY += (a.y - a.renderY) * smooth;
    a.renderZ += (a.z - a.renderZ) * smooth;
    a.renderYaw = lerpAngle(a.renderYaw, a.yaw, smooth);
    a.renderPitch += (a.pitch - a.renderPitch) * smooth;
  }

  const subject = getActiveSubject();
  const fallback = state.env?.cameraCenter || { x: 0, y: 68, z: 0 };
  const spot = state.camMode === "orbit" && state.focusedSpot ? state.focusedSpot : null;
  const fx = spot ? spot.x + 0.5 : subject ? subject.renderX : fallback.x + 0.5;
  const fy = spot ? spot.y : subject ? subject.renderY : fallback.y;
  const fz = spot ? spot.z + 0.5 : subject ? subject.renderZ : fallback.z + 0.5;

  let desiredEye;
  let desiredTarget;
  let hideActorId = null;

  if (state.camMode === "pov" && subject) {
    hideActorId = subject.id;
    const yaw = subject.renderYaw;
    const pitch = subject.renderPitch;
    const lookX = -Math.sin(yaw) * Math.cos(pitch);
    const lookY = Math.sin(pitch);
    const lookZ = -Math.cos(yaw) * Math.cos(pitch);
    desiredEye = [fx, fy + 1.62, fz];
    desiredTarget = [fx + lookX * 6, fy + 1.62 + lookY * 6, fz + lookZ * 6];
    state.camEyeSmooth = desiredEye;
    state.camTargetSmooth = desiredTarget;
  } else if (state.camMode === "chase" && subject) {
    const yaw = subject.renderYaw;
    desiredTarget = [fx, fy + 1.4, fz];
    desiredEye = [fx + Math.sin(yaw) * 6.5, fy + 3.6, fz + Math.cos(yaw) * 6.5];
    const camLerp = 1 - Math.exp(-6 * dt);
    for (let i = 0; i < 3; i++) {
      state.camEyeSmooth[i] += (desiredEye[i] - state.camEyeSmooth[i]) * camLerp;
      state.camTargetSmooth[i] += (desiredTarget[i] - state.camTargetSmooth[i]) * camLerp;
    }
  } else {
    // "director" (gentle cinematic slow orbit around featured actor) or manual "orbit"
    if (state.camMode === "director") {
      state.orbitYaw += dt * 0.14;
    }
    const rHoriz = Math.cos(state.orbitPitch) * state.orbitDist;
    const rVert = Math.sin(state.orbitPitch) * state.orbitDist;
    desiredTarget = [fx, fy + 1.3, fz];
    desiredEye = [
      fx + Math.sin(state.orbitYaw) * rHoriz,
      fy + 1.3 + rVert,
      fz + Math.cos(state.orbitYaw) * rHoriz,
    ];
    const camLerp = 1 - Math.exp(-5 * dt);
    for (let i = 0; i < 3; i++) {
      state.camEyeSmooth[i] += (desiredEye[i] - state.camEyeSmooth[i]) * camLerp;
      state.camTargetSmooth[i] += (desiredTarget[i] - state.camTargetSmooth[i]) * camLerp;
    }
  }

  const actorsList = [...state.actorsById.values()];
  const showingRealVideo = state.viewSource === "real" && state.realVideoReady;

  if (showingRealVideo) {
    // Show active speech toast over real Minecraft video when any character speaks
    const speaker = actorsList.find((a) => a.speech);
    if (speaker?.speech) {
      realSpeechToast.textContent = `💬 ${speaker.name}: "${speaker.speech.text}"`;
      realSpeechToast.classList.remove("hidden");
    } else {
      realSpeechToast.classList.add("hidden");
    }
    requestAnimationFrame(animate);
    return;
  }

  engine.render({
    camEye: state.camEyeSmooth,
    camTarget: state.camTargetSmooth,
    actors: actorsList,
    timeOfDay: state.env?.timeOfDay ?? 4000,
    biome: state.env?.biome ?? "overworld",
    isRaining: Boolean(state.env?.isRaining),
    hideActorId,
    povSubject: state.camMode === "pov" ? subject : null,
    nowMs,
  });

  // Project 2D Floating Nameplates, Speech Bubbles & Sign Exograms
  const labelsHtml = [];
  for (const a of actorsList) {
    if (hideActorId === a.id) continue;
    if (a.category !== "ai" && a.category !== "human") continue;
    const proj = engine.worldToScreen(a.renderX, a.renderY + 2.15, a.renderZ);
    if (!proj || proj.dist > 48) continue;
    const col = colorForName(a.name);
    const bubble = a.speech
      ? `<div class="speech-bubble-3d">💬 "${escapeHtml(a.speech.text)}"</div>`
      : "";
    labelsHtml.push(
      `<div class="nametag-3d" style="left:${proj.x.toFixed(1)}px;top:${proj.y.toFixed(1)}px">${bubble}<div class="nametag-pill" style="border-color:${col}">${escapeHtml(a.name)}${a.heldItem ? ` · ${escapeHtml(a.heldItem)}` : ""}</div></div>`,
    );
  }
  for (const sign of engine.getSignLabels()) {
    const proj = engine.worldToScreen(sign.x, sign.y, sign.z);
    if (!proj || proj.dist > 22) continue;
    labelsHtml.push(
      `<div class="sign-label-3d" style="left:${proj.x.toFixed(1)}px;top:${proj.y.toFixed(1)}px">📜 ${escapeHtml(sign.text)}</div>`,
    );
  }
  overlay3d.innerHTML = labelsHtml.join("");

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
