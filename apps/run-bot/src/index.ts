import { pathToFileURL } from "node:url";
import { parseCommand, type BrainArgs, type Command, type EngineName, type PlannerName, type ServerArgs } from "./args.js";
import { listSkills } from "./list-skills.js";
import { runLoop, type LoopTrackEnv, type TrackLoopOverrides } from "./loop-mode.js";
import { runSkill, type SkillRun } from "./skill-mode.js";

export {
  listSkills,
  parseCommand,
  runLoop,
  runSkill,
  type BrainArgs,
  type Command,
  type EngineName,
  type LoopTrackEnv,
  type PlannerName,
  type ServerArgs,
  type SkillRun,
  type TrackLoopOverrides,
};

export async function main(argv: string[] = process.argv.slice(2)): Promise<void> {
  const command = parseCommand(argv);
  switch (command.kind) {
    case "loop":
      return runLoop(command.server, command.brain);
    case "skills":
      return listSkills();
    case "skill":
      return runSkill(command);
  }
}

const isDirectEntry =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
