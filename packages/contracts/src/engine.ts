import type { Answer } from "./answer.js";
import type { Question } from "./question.js";
import type { State } from "./state.js";

/** Anything that turns a state and questions into answers. */
export interface DecisionEngine {
  name: string;
  /** Configured model identifier for run metadata. */
  readonly model?: string;
  /** Skip building a request while a remote provider is unavailable. */
  coolingDown?(): boolean;
  decide(state: State, questions: Question[], signal?: AbortSignal): Promise<Answer[]>;
  /** The engine's own timing of its most recent decide call, if it measures one. */
  lastTiming?(): {
    totalMs: number;
    usage?: { model: string; inputTokens: number | null; outputTokens: number | null };
  } | null;
}
