// Offline M4 candidates. Keep the scorer's identifiers and metadata outside this boundary.
import assert from "node:assert/strict";
import type { inputOf } from "./decision-set.ts";

export type Observation = Omit<ReturnType<typeof inputOf>, "id">;
type Action = { skill: string; target: string | null };
export const candidates = ["rules", "q4", "q9", "jev", "luna", "haiku", "hybrid"] as const;
export const loads = [1, 3, 10];
export const caps = { jev: 1000, luna: 1800, haiku: 1000 };
export const role = "Choose exactly one immediate step with its listed target. Use idle with no target to wait. " +
  "Flee nearby reachable hostiles first. If crafting would breach a reserve, acquire the missing ingredient. " +
  "Deliver with share_food, meet with go_to. Keep text brief and optional lists empty.";

// Rotate simultaneous requests, never duplicate an observation within a round.
export function schedule<T>(cases: T[], width: number) {
  assert.ok(loads.includes(width) && cases.length >= width && cases.length % 5 !== 0);
  return cases.map((_, i) => Array.from({ length: width }, (_, lane) => cases[(i + lane * 5) % cases.length]!));
}

export function reflex({ state }: Observation): Action | undefined {
  const { nearby, current } = state.data as {
    nearby: { mobs: { id: string; hostile: boolean; reachable: boolean; dist: number }[]; blocks: { id: string }[] };
    current: (Action & { progressing: boolean }) | null;
  };
  const threat = nearby.mobs.filter(m => m.hostile && m.reachable && m.dist <= 4).sort((a, b) => a.dist - b.dist)[0];
  if (threat) return { skill: "flee", target: threat.id };
  if (current?.progressing && current.skill === "harvest" && nearby.blocks.some(b => b.id === current.target))
    return { skill: current.skill, target: current.target };
}

// Score one token per compatible skill/target pair. No filtering by task, teacher,
// species, inventory, threat status or the answers. The letter maps back to the exact ID.
export function menu({ state, questions }: Observation) {
  const { self, nearby, current } = state.data as {
    self: Record<string, unknown>;
    nearby: { mobs: { id: string; type: string }[]; blocks: { id: string; type: string; dist: number }[];
      players: { id: string; name: string }[] };
    current: Action | null;
  };
  const [skills, targets] = questions;
  const actions: Action[] = [];
  const lines: string[] = [];
  function add(skill: string, target: string | null, hint = "") {
    assert.ok(skills!.options.includes(skill) && targets!.options.includes(target ?? "none"));
    lines.push(String.fromCharCode(65 + actions.length) + ") " + [skill, hint || target].filter(Boolean).join(" "));
    actions.push({ skill, target });
  }
  add("idle", null);
  for (const b of nearby.blocks) add("harvest", b.id, b.type + " distance " + b.dist);
  for (const m of nearby.mobs) add("flee", m.id, m.type);
  for (const p of nearby.players) {
    add("go_to", p.id, p.name);
    add("share_food", p.id, p.name);
  }
  for (const t of targets!.options) {
    if (t.startsWith("item:")) add("craft_item", t);
    if (t.startsWith("nearest:")) add("look_for", t);
  }
  assert.ok(actions.length <= 26);
  const prompt = [
    "Choose one Minecraft action to achieve the objective. " +
    "Flee only a reachable hostile. Harvest the requested species if visible, otherwise look_for it. " +
    "If a recipe would spend reserves, harvest its ingredient first. " +
    "Use share_food to deliver food and go_to to meet. Use craft_item to reproduce a recipe.",
    "Objective: " + skills!.prompt.split("\n")[0],
    "Observed: " + JSON.stringify({ self, current, nearby }),
    "Which next action is best?",
    ...lines, "Answer only with the letter.",
  ].join("\n");
  return { prompt, actions };
}

// Keep the skill/target contract separate from correctness: a real block can still
// be the wrong species, and a valid delivery can still pick the wrong recipient.
export function compatible(input: Observation, action: Action) {
  const { skill, target } = action;
  const { nearby } = input.state.data as {
    nearby: { players: { name: string }[]; blocks: { type: string }[] };
  };
  if (skill === "idle") return target === null || target === "none";
  if (skill === "go_to" || skill === "share_food") {
    if (nearby.players.some(p => target === "player:" + p.name)) return true;
  }
  if (skill === "harvest" && nearby.blocks.some(b => target === "nearest:" + b.type)) return true;
  return menu(input).actions.some(a => a.skill === skill && a.target === target);
}
