import type { Choice, Question } from "@familiar/contracts";

// Every question the player asks each tick, in order.
// next_action and target depend on the moment (runnable skills, visible targets), so they are
// built each tick by the caller and passed in; the rest are fixed.

/** Who the player is and what comes first; put before the next_action question. */
export const PLAYER_CONTEXT =
  "Choose a listed action. Stay alive first. Respond to nearby reachable threats, watch distant or unreachable ones. Continue useful work unless circumstances change.";

export const IN_DANGER: Question = {
  kind: "noul",
  id: "in_danger",
  statement: "The player is in immediate danger.",
};

export const RETURN_TO_BASE: Question = {
  kind: "noul",
  id: "return_to_base",
  statement: "The player should head back to base now.",
};

/** The player's full question set for one tick. */
export function playerQuestions(built: { nextAction: Choice; target: Choice }, canReturn = true): Question[] {
  return [built.nextAction, built.target, IN_DANGER, ...(canReturn ? [RETURN_TO_BASE] : [])];
}
