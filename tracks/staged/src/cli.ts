// Hard-Determined Staging CLI (`pnpm staged [--stage 1|2|3|4|5] [skills | skill <name> | ...]`)
import { pathToFileURL } from "node:url";
import { listSkills, parseCommand, runLoop, runSkill } from "@familiar/run-bot";
import {
  createStagedLoopOverrides,
  getStageDefinition,
  skillsForStage,
  STAGES,
} from "./stages/stage-registry.js";
import type { StageNumber } from "./stages/types.js";

export function stripStageFlag(argv: string[]): { stage: StageNumber; rest: string[]; listStages: boolean } {
  const rest: string[] = [];
  let stage: StageNumber = 2;
  let listStages = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "stages" || arg === "--stages") {
      listStages = true;
      continue;
    }
    if (arg === "--stage") {
      const next = Number(argv[++i]);
      if (next !== 1 && next !== 2 && next !== 3 && next !== 4 && next !== 5) {
        throw new Error(`Invalid --stage "${argv[i] ?? ""}". Use: 1 | 2 | 3 | 4 | 5`);
      }
      stage = next;
      continue;
    }
    if (arg.startsWith("--stage=")) {
      const val = Number(arg.slice("--stage=".length));
      if (val !== 1 && val !== 2 && val !== 3 && val !== 4 && val !== 5) {
        throw new Error(`Invalid ${arg}. Use: --stage=1 | --stage=2 | --stage=3 | --stage=4 | --stage=5`);
      }
      stage = val;
      continue;
    }
    rest.push(arg);
  }
  return { stage, rest, listStages };
}

export async function runStagedCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const { stage, rest, listStages } = stripStageFlag(argv);
  if (listStages) {
    for (const s of STAGES) {
      console.log(`[Stage ${s.stage}] (${s.status}) ${s.era}\n  ${s.summary}\n`);
    }
    return;
  }

  const def = getStageDefinition(stage);
  const skills = skillsForStage(stage);
  const command = parseCommand(rest);

  switch (command.kind) {
    case "skills":
      console.log(`=== ${def.era} (${skills.length} total skills/primitives) ===\n`);
      return listSkills(skills);
    case "skill":
      return runSkill({ ...command, skills });
    case "loop": {
      console.log(`Launching Hard-Determined Staging Track -> ${def.era}`);
      return runLoop(command.server, command.brain, createStagedLoopOverrides(stage));
    }
  }
}

const isDirectEntry =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  runStagedCli().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
