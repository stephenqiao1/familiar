import { MAX_CHOICE_OPTIONS, type Goal, type Skill, type SkillCheck, type Workspace } from "@familiar/contracts";
import { activePlan, remainingWork } from "./work.js";
import { minecraftDataOf } from "./read-state.js";
import { routineProblem } from "./conditions.js";

function inUse(ws: Workspace, goal: Goal | null) {
  return new Set([
    ws.current?.skill,
    ...(goal?.specs?.slice(goal.stepsDone).map((s) => s.skill) ?? []),
    ...(goal?.ifThen?.map((rule) => rule.skill) ?? []),
  ]);
}

/** A widened action question must still fit the provider's choice limit. */
export function actionMenu<Ctx>(ready: Skill<Ctx>[], ws: Workspace, goal: Goal | null, wide: boolean) {
  goal = activePlan(goal);
  const step = goal?.specs[goal.stepsDone];
  const eligible = ready.filter(s => {
    if (!s.routine) return true;
    if (step?.skill === s.name && routineProblem(s.routine, step.doneWhen, minecraftDataOf(ws.state)?.self.inventory)) return false;
    return remainingWork(s, undefined, ws, goal) !== 0;
  });
  const selected = selectRoutines(eligible, ws, goal, wide);
  if (selected.length <= MAX_CHOICE_OPTIONS) return selected;
  const protectedNames = inUse(ws, goal);
  const priority = (s: Skill<Ctx>) => s.name === ws.current?.skill ? 3 : protectedNames.has(s.name) ? 2 : s.routine ? 0 : 1;
  return [...selected].sort((a, b) => priority(b) - priority(a)).slice(0, MAX_CHOICE_OPTIONS);
}

/** Only interchangeable learned chains compete. Keep the original menu order after ranking. */
export function selectRoutines<Ctx>(
  menu: Skill<Ctx>[], ws: Workspace, goal: Goal | null = ws.goal, wide = false, check?: SkillCheck<Ctx>,
): Skill<Ctx>[] {
  if (!menu.some((s) => s.routine)) return menu;
  if (wide || ws.trouble?.verdict === "try harder" || ws.trouble?.events.some((e) => e.kinds.includes("stuck step")) ||
      ws.recentEvents.some((e) => e.type === "failed" && ws.state.timestamp - e.timestamp <= 5000)) return menu;

  const protectedNames = inUse(ws, goal);
  const groups = new Map<string, Skill<Ctx>[]>();
  for (const skill of menu) {
    const outcome = skill.routine?.outcome?.trim().replace(/\s+/g, " ");
    if (!outcome || protectedNames.has(skill.name)) continue;
    const group = groups.get(outcome) ?? [];
    group.push(skill);
    groups.set(outcome, group);
  }
  const hidden = new Set<Skill<Ctx>>();
  for (const group of groups.values()) {
    if (group.length <= 2) continue;
    // Instinct already filtered for availability. A planner may also need later steps.
    const ranked = group.map((skill) => {
      let ready = true;
      try { if (check) ready = check(skill); } catch { ready = false; }
      return { skill, ready };
    });
    ranked.sort((a, b) => Number(b.ready) - Number(a.ready) || a.skill.routine!.length - b.skill.routine!.length);
    for (const { skill } of ranked.slice(2)) hidden.add(skill);
  }
  return menu.filter((s) => !hidden.has(s));
}
