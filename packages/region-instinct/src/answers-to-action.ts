import type { Action, Answer } from "@familiar/contracts";
import { NO_TARGET, TARGET_QUESTION_ID } from "./questions/build-target-question.js";

/** False drops an irrelevant target. A rejected pair must never silently retarget. */
export type TargetCheck = (skill: string, target: string) => boolean | "reject";

export function actionFor(skill: string, answers: Answer[], acceptsTarget?: TargetCheck): Action | null {
  const target = answers.find((a) => a.kind === "choice" && a.id === TARGET_QUESTION_ID);
  if (target?.kind !== "choice" || target.choice === NO_TARGET) return { skill };
  const accepted = acceptsTarget?.(skill, target.choice);
  if (accepted === "reject") return null;
  return accepted ? { skill, target: target.choice } : { skill };
}
