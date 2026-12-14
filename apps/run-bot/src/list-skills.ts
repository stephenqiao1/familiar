import type { Skill } from "@familiar/contracts";
import { minecraftSkills, type MinecraftCtx } from "@familiar/minecraft";

/** Prints every skill name with its description. */
export function listSkills(skills: readonly Skill<MinecraftCtx>[] = minecraftSkills): void {
  if (skills.length === 0) return;
  const width = Math.max(...skills.map((s) => s.name.length));
  for (const skill of skills) console.log(`${skill.name.padEnd(width)}  ${skill.description}`);
}
