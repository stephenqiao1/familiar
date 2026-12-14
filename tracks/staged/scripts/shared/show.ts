// The live show for the Stage 1 natural-world run (`--demo`): puts the person watching behind a
// bot's eyes, names each act on their screen, shows each milestone as it passes, and can record
// the screen to an MP4 (`--record [file.mp4]`). Without `--demo` every call does nothing.
import { createStage, findViewer, fitHudText, HUD_PX, send } from "../../../../apps/run-bot/scripts/demo/stage.ts";
import { rcon, sleep } from "../../../../apps/run-bot/scripts/primitive-check/world.ts";
import { startRecording, type Recorder } from "../../../../apps/run-bot/scripts/region-demo/recorder.ts";

const BAR = "familiar:stage1";

export interface Show {
  /** Starts an act: a title card, a chat line, and the bar at the top. */
  act(number: number, total: number, title: string, under: string): void;
  /** Puts the viewer behind this bot's eyes, and keeps them there until another bot is followed. */
  follow(bot: string): void;
  /** Live actionbar caption above the viewer's hotbar. */
  note(line: string): void;
  /** Makes an entity or bot glow for easy visibility in natural terrain. */
  glow(who: string): void;
  /** Shows a milestone's result. */
  result(id: string, passed: boolean, detail: string): void;
  /** The closing card; then stops the recording and puts the viewer back as they were. */
  close(passed: number, total: number): Promise<void>;
}

export interface ShowOptions {
  barId?: string;
  label?: string;
}

const NO_SHOW: Show = { act() {}, follow() {}, note() {}, glow() {}, result() {}, async close() {} };

function valueAfter(args: string[], flag: string): string | undefined {
  const next = args[args.indexOf(flag) + 1];
  return args.includes(flag) && next && !next.startsWith("--") ? next : undefined;
}

/** Condenses verbose skill/locomotion log lines into crisp single-line actionbar captions before pixel-fitting. */
function compactActionNote(raw: string): string {
  let s = raw.replace(/\s+/g, " ").trim();
  const eureka = /^(.+?·\s*)?tinker:\s*EUREKA!\s*Discovered\s*(\dx\d)\s*recipe for\s*([a-z0-9_]+)\s*\(x(\d+)\)/i.exec(s);
  if (eureka) {
    return `${eureka[1] ?? ""}discovered ${eureka[3]} x${eureka[4]} (${eureka[2]})`;
  }
  const stored = /^(.+?·\s*)?deposit_items:\s*stored\s+(.+)$/i.exec(s);
  if (stored) {
    const parts = stored[2]!.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 2) {
      return `${stored[1] ?? ""}stored ${parts.slice(0, 2).join(", ")} +${parts.length - 2} more`;
    }
  }
  s = s.replace(/\bwith open trapdoor guide at \([^)]+\)/, "+ trapdoor");
  s = s.replace(/\s*\(explicit proposition\)/, "");
  return fitHudText(s, HUD_PX.actionbar, false);
}

export async function createShow(args: string[], options: ShowOptions = {}): Promise<Show> {
  if (!args.includes("--demo")) return NO_SHOW;

  const barId = options.barId ?? BAR;
  const label = options.label ?? "Stage 1 · Natural World";
  const viewer = await findViewer(valueAfter(args, "--viewer"));
  console.log(`Showing the run to "${viewer}".`);
  const stage = createStage(viewer);
  const text = (t: string, color = "white", bold = false) => JSON.stringify({ text: t, color, bold });

  rcon(`bossbar remove ${barId}`);
  rcon(`bossbar add ${barId} ${text(fitHudText(`Familiar · ${label}`, HUD_PX.bossbar, true), "gold", true)}`);
  rcon(`bossbar set ${barId} color yellow`);
  rcon(`bossbar set ${barId} players ${viewer}`);

  // A spectator inside a player's eyes is never shown that player's hands, and only the viewer's own
  // client can change the view, so the viewer is asked for third person before anything starts.
  stage.title("Press F5", "3rd-person view · starts in 8 s", "aqua");
  stage.say("Press F5 once for third person: the first-person view never shows the bot's hands.", "aqua");
  await sleep(8_000);

  let recorder: Recorder | null = null;
  if (args.includes("--record")) {
    recorder = startRecording(valueAfter(args, "--record") ?? `logs/natural-world-${Date.now()}.mp4`, valueAfter(args, "--screen"), true);
    await sleep(1500);
  }

  let followed: string | null = null;
  const lock = setInterval(() => {
    if (followed) send(`spectate ${followed} ${viewer}`);
  }, 1500);

  return {
    act(number, total, title, under) {
      console.log(`  [show] Act ${number}/${total}: ${title}`);
      send(`bossbar set ${barId} name ${text(fitHudText(`Act ${number}/${total} · ${title}`, HUD_PX.bossbar, true), "gold", true)}`);
      send(`bossbar set ${barId} max ${total}`);
      send(`bossbar set ${barId} value ${number}`);
      stage.title(`Act ${number}/${total}`, title);
      stage.say(`━━━ Act ${number}/${total}: ${title} ━━━`, "gold");
      stage.say(under, "white");
    },
    follow(bot) {
      followed = bot;
      send(`spectate ${bot} ${viewer}`);
    },
    note(line) {
      send(`title ${viewer} actionbar ${text(compactActionNote(line), "aqua")}`);
    },
    glow(who) {
      stage.glow(who);
    },
    result(id, passed, detail) {
      const shortBar = fitHudText(`${passed ? "✓" : "✗"} ${id}`, HUD_PX.actionbar, true);
      send(`title ${viewer} actionbar ${text(shortBar, passed ? "green" : "red", true)}`);
      stage.say(`${passed ? "✓ PASS" : "✗ FAIL"} ${id}`, passed ? "green" : "red");
      stage.say(detail.length > 240 ? `${detail.slice(0, 240)}…` : detail, "gray");
    },
    async close(passed, total) {
      clearInterval(lock);
      const all = passed === total;
      stage.title(`${passed}/${total} Passed`, label, all ? "green" : "red");
      stage.say(`━━━ ${passed}/${total} milestones passed ━━━`, all ? "green" : "red");
      await sleep(6000);
      if (recorder) await recorder.stop();
      rcon(`bossbar remove ${barId}`);
      stage.leave();
    },
  };
}
