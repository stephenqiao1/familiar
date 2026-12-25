import { MAX_CHOICE_OPTIONS, type Question } from "@familiar/contracts";
import { JevError } from "./jev-error.js";

export class JevValidationError extends JevError {}

export { MAX_CHOICE_OPTIONS };

/** Throws a JevError for questions Jev can't answer, before anything is sent. */
export function validateQuestions(questions: Question[]): void {
  if (questions.length === 0) throw new JevValidationError("No questions to ask");
  const seen = new Set<string>();
  for (const q of questions) {
    if (seen.has(q.id)) throw new JevValidationError(`Duplicate question id "${q.id}"`);
    seen.add(q.id);
    if (q.kind === "choice" && (q.options.length === 0 || q.options.length > MAX_CHOICE_OPTIONS)) {
      throw new JevValidationError(`Choice "${q.id}" has ${q.options.length} options; Jev needs 1 to ${MAX_CHOICE_OPTIONS}`);
    }
    if (q.kind === "choice" && new Set(q.options).size !== q.options.length) {
      throw new JevValidationError(`Choice "${q.id}" has duplicate options`);
    }
    if (q.kind === "score" && !(q.max > q.min)) {
      throw new JevValidationError(`Score "${q.id}" needs max > min (got ${q.min}..${q.max})`);
    }
  }
}
