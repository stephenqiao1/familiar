// Unscripted Multi-Agent Open-World Emergence Sandbox (`pnpm emergent:sandbox`)
//
// Zero scripted acts, zero `skill.run(...)` calls, zero authored stage skills:
// spawns N unmodified `@familiar/track-emergent` bots (`primitives=true`, `stagedLunarFusion=false`)
// in a natural Minecraft world and lets their 26-region brains interact freely, reporting any
// emergent motor chunks (`learned-skills.json`), grounded vocabulary (`lexicon.json`), and bonds (`bonds.json`).
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const args = process.argv.slice(2);
const valueAfter = (flag: string, fallback: string) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1]! : fallback;
};

const botNames = valueAfter("--bots", "Origin,Kin")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const minutes = Math.max(1, Number(valueAfter("--minutes", "10")));
const engine = valueAfter("--engine", "jev");
const planner = valueAfter("--planner", "claude");

console.log(`=== Familiar Emergent Open-World Sandbox ===`);
console.log(`Bots: ${botNames.join(", ")} | Duration: ${minutes} min | Engine: ${engine} | Planner: ${planner}`);
console.log(`Invariants: primitives=true, authored stage macro-skills=NONE, hardcoded conventions=NONE\n`);

const children = botNames.map((name) =>
  spawn(
    process.execPath,
    [
      "--env-file-if-exists=.env",
      "tracks/emergent/dist/cli.js",
      "--name",
      name,
      "--engine",
      engine,
      "--planner",
      planner,
    ],
    { stdio: "inherit" },
  ),
);

const stopAll = () => {
  for (const child of children) {
    try {
      child.kill("SIGINT");
    } catch {}
  }
};

process.once("SIGINT", stopAll);
setTimeout(() => {
  console.log(`\nReached ${minutes}m sandbox window — stopping bots and summarizing emergent artifacts...`);
  stopAll();
}, minutes * 60_000);

await Promise.all(
  children.map(
    (c) =>
      new Promise<void>((resolve) => {
        c.once("exit", () => resolve());
      }),
  ),
);

console.log(`\n=== Emergent Artifacts Summary ===`);
for (const name of botNames) {
  const skillsPath = `data/.emergent/${name}/learned-skills.json`;
  const lexPath = `data/.emergent/${name}/lexicon.json`;
  const bondsPath = `data/.emergent/${name}/bonds.json`;
  const chunks = existsSync(skillsPath) ? JSON.parse(readFileSync(skillsPath, "utf8")) : [];
  const lex = existsSync(lexPath) ? Object.keys(JSON.parse(readFileSync(lexPath, "utf8"))) : [];
  const bonds = existsSync(bondsPath) ? Object.keys(JSON.parse(readFileSync(bondsPath, "utf8"))) : [];
  console.log(`  ${name}: ${chunks.length} emergent skill chunks, ${lex.length} grounded words, ${bonds.length} social bonds`);
}
