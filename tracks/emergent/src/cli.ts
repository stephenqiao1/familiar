// Open-Ended Emergent CLI (`pnpm emergent [skills | skill <name> | ...]`)
import { pathToFileURL } from "node:url";
import { listSkills, parseCommand, runLoop, runSkill } from "@familiar/run-bot";
import {
  createEmergentLoopOverrides,
  emergentBrainArgs,
  emergentDecisionMenu,
  emergentSkills,
} from "./substrate-profile.js";

export async function runEmergentCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const skills = emergentSkills();
  const command = parseCommand(argv);

  switch (command.kind) {
    case "skills": {
      const menu = emergentDecisionMenu();
      console.log(`=== Emergent Frozen-Hardware Repertoire (${menu.length} decision-menu primitives/acts + ${skills.length - menu.length} reflexes) ===\n`);
      return listSkills(skills);
    }
    case "skill":
      return runSkill({ ...command, skills, emergent: true });
    case "loop": {
      console.log("Launching Open-Ended Emergent Track (primitives=true, zero authored cultural skills, zero hardcoded conventions)...");
      return runLoop(command.server, emergentBrainArgs(command.brain), createEmergentLoopOverrides());
    }
  }
}

const isDirectEntry =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  runEmergentCli().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
