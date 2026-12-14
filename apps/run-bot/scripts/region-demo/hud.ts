// First-person spectator POV lock (`/spectate <bot> <viewer>`) + live in-game Brain Telemetry HUD
// (top Bossbars for A/B Lesion Phase & Arbiter Winner + right-side Scoreboard Sidebar for 0..100 neural signals).
import { fitHudText, HUD_PX, send } from "../demo/stage.ts";
import { rcon } from "../primitive-check/world.ts";
import type { LiveTick } from "./runner.ts";

const PHASE_BAR = "familiar:phase";
const WIN_BAR = "familiar:winner";
const SIDEBAR_OBJ = "familiar_brain";

const SIDEBAR_SIGNALS: { key: string; token: string; label: string; color: string; fallback?: number }[] = [
  { key: "dopamine", token: "Dopamine", label: "Dopamine %", color: "aqua", fallback: 0.5 },
  { key: "patience", token: "Patience", label: "Patience %", color: "yellow", fallback: 0.5 },
  { key: "alarm", token: "Alarm", label: "Alarm %", color: "red", fallback: 0 },
  { key: "focus", token: "Focus", label: "Focus %", color: "green", fallback: 0.5 },
  { key: "oxytocin", token: "Oxytocin", label: "Oxytocin %", color: "light_purple", fallback: 0 },
  { key: "arousal", token: "Arousal", label: "Arousal %", color: "gold", fallback: 0.5 },
  { key: "hurt", token: "Hurt", label: "Hurt %", color: "dark_red", fallback: 0 },
  { key: "explore", token: "Explore", label: "Explore %", color: "dark_aqua", fallback: 0 },
  { key: "habit", token: "Habit", label: "Habit %", color: "blue", fallback: 0 },
];
const FOCAL_TOKEN = "Focal_Metric";

export interface NeuralHud {
  /** Locks the viewer's camera inside `botName`'s 1st-person eyes, re-locking periodically while active. */
  lockPov(botName: string): () => void;
  /** Releases spectator entity lock and places viewer at `fallbackCamera` between runs. */
  unlockPov(fallbackCamera: string): void;
  /** Updates the top phase bossbar (red for OFF lesion, green for ON intact). */
  setPhase(label: string, mode: "off" | "on" | "summary", progress01?: number): void;
  /** Updates the winner bossbar and right-side neural scoreboard from the latest `TickLog`. */
  updateTick(tick: LiveTick | null, focal?: { label: string; value01: number }): void;
  /** Removes bossbars and scoreboard objective cleanly at the end of the session. */
  cleanup(): void;
}

const pct = (v: number) => Math.max(0, Math.min(100, Math.round(v * 100)));

export function createNeuralHud(viewer: string, firstPerson = true): NeuralHud {
  if (viewer === "headless") {
    return {
      lockPov: () => () => {},
      unlockPov() {},
      setPhase() {},
      updateTick() {},
      cleanup() {},
    };
  }

  // Set up clean bossbars and sidebar objective
  rcon(`bossbar remove ${PHASE_BAR}`);
  rcon(`bossbar remove ${WIN_BAR}`);
  rcon(`bossbar add ${PHASE_BAR} ${JSON.stringify({ text: "Familiar Brain Lab", bold: true })}`);
  rcon(`bossbar set ${PHASE_BAR} max 100`);
  rcon(`bossbar set ${PHASE_BAR} players ${viewer}`);

  rcon(`bossbar add ${WIN_BAR} ${JSON.stringify({ text: "Arbiter: waiting...", color: "aqua" })}`);
  rcon(`bossbar set ${WIN_BAR} color blue`);
  rcon(`bossbar set ${WIN_BAR} max 100`);
  rcon(`bossbar set ${WIN_BAR} players ${viewer}`);

  rcon(`scoreboard objectives remove ${SIDEBAR_OBJ}`);
  rcon(`scoreboard objectives add ${SIDEBAR_OBJ} dummy ${JSON.stringify({ text: "BRAIN TELEMETRY", color: "gold", bold: true })}`);
  rcon(`scoreboard objectives setdisplay sidebar ${SIDEBAR_OBJ}`);
  for (const s of SIDEBAR_SIGNALS) {
    rcon(`scoreboard players set ${s.token} ${SIDEBAR_OBJ} ${pct(s.fallback ?? 0)}`);
    rcon(`scoreboard players display name ${s.token} ${SIDEBAR_OBJ} ${JSON.stringify({ text: s.label, color: s.color })}`);
  }

  let lastFocalLabel: string | null = null;

  return {
    lockPov(botName) {
      if (!firstPerson) return () => {};
      rcon(`gamemode spectator ${viewer}`);
      rcon(`spectate ${botName} ${viewer}`);
      const keep = setInterval(() => {
        send(`spectate ${botName} ${viewer}`);
      }, 1500);
      return () => clearInterval(keep);
    },

    unlockPov(fallbackCamera) {
      if (!firstPerson) return;
      rcon(`gamemode adventure ${viewer}`);
      rcon(`gamemode spectator ${viewer}`);
      rcon(`tp ${viewer} ${fallbackCamera}`);
    },

    setPhase(label, mode, progress01 = 1) {
      const color = mode === "off" ? "red" : mode === "on" ? "green" : "yellow";
      const textColor = mode === "off" ? "red" : mode === "on" ? "green" : "gold";
      send(`bossbar set ${PHASE_BAR} color ${color}`);
      send(`bossbar set ${PHASE_BAR} value ${pct(progress01)}`);
      send(`bossbar set ${PHASE_BAR} name ${JSON.stringify({ text: fitHudText(label, HUD_PX.bossbar, true), color: textColor, bold: true })}`);
    },

    updateTick(tick, focal) {
      if (!tick) return;
      const win = tick.winner;
      const winStr = win
        ? `Winner: ${win.action.skill ?? "act"}${win.action.target ? ` (${win.action.target})` : ""} ← ${win.region} [${win.urgency.toFixed(2)}]`
        : "Winner: idle";
      const goalStr = tick.goal ? ` · ${tick.goal.text}` : "";
      const urgPct = win ? pct(win.urgency) : 0;
      send(`bossbar set ${WIN_BAR} value ${urgPct}`);
      send(`bossbar set ${WIN_BAR} name ${JSON.stringify({ text: fitHudText(`${winStr}${goalStr}`, HUD_PX.bossbar, false), color: "aqua" })}`);

      for (const s of SIDEBAR_SIGNALS) {
        const val = tick.signals[s.key]?.value ?? s.fallback ?? 0;
        send(`scoreboard players set ${s.token} ${SIDEBAR_OBJ} ${pct(val)}`);
      }
      if (focal) {
        send(`scoreboard players set ${FOCAL_TOKEN} ${SIDEBAR_OBJ} ${pct(focal.value01)}`);
        if (lastFocalLabel !== focal.label) {
          lastFocalLabel = focal.label;
          send(`scoreboard players display name ${FOCAL_TOKEN} ${SIDEBAR_OBJ} ${JSON.stringify({ text: fitHudText(`» ${focal.label}`, HUD_PX.sidebar, true), color: "white", bold: true })}`);
        }
      } else if (lastFocalLabel !== null) {
        lastFocalLabel = null;
        send(`scoreboard players reset ${FOCAL_TOKEN} ${SIDEBAR_OBJ}`);
      }
    },

    cleanup() {
      rcon(`bossbar remove ${PHASE_BAR}`);
      rcon(`bossbar remove ${WIN_BAR}`);
      rcon(`scoreboard objectives remove ${SIDEBAR_OBJ}`);
    },
  };
}
