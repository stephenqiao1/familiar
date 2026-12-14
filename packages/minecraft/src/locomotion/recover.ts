import type { Bot } from "mineflayer";
import { sleepFor } from "../abort.js";
import { stepOf } from "../facing.js";
import { holdKey, releaseKeys } from "../primitives/keys.js";
import { isSafeToStand } from "../safety.js";
import type { Direction } from "../target.js";
import type { Recovery } from "./feel.js";
import { afloat, inLiquid } from "./swim.js";
import { untetherBody } from "./vehicle.js";

const JUMP_MS = 350;
const STEP_MS = 400;
const SWIM_ESCAPE_MS = 320;
const liquidSideToggle = new WeakMap<object, boolean>();

/** Whether one step in a direction ends somewhere safe to stand (level, one up or one down). */
function safeStep(bot: Bot, dir: Direction): boolean {
  const to = bot.entity.position.floored().plus(stepOf(bot.entity.yaw, dir));
  return [0, -1, 1].some((dy) => isSafeToStand(bot, to.offset(0, dy, 0)));
}

/** Holds one key for a moment, then lets go. */
async function press(bot: Bot, key: "jump" | "back" | "left" | "right", ms: number, signal: AbortSignal): Promise<void> {
  holdKey(bot, key, true);
  try {
    await sleepFor(ms, signal);
  } finally {
    holdKey(bot, key, false);
  }
}

/**
 * One local correction for a stumble, tried before the layer above hears of it:
 *   jump: hop, in case a lip or a slab is in the way (the walking rhythm keeps pushing forward);
 *   sidestep: stop, step back and to one side, each only onto somewhere safe to stand;
 *   replan: releases any active/desynced vehicle tether, performs a physical upward+lateral
 *           escape surge when stuck in liquid (where no pathfinder route exists), and lets
 *           walking callers drop the route and plan again from here.
 */
export async function recover(kind: Recovery, bot: Bot, pause: () => void, signal: AbortSignal): Promise<void> {
  if (kind === "jump") return press(bot, "jump", JUMP_MS, signal);
  if (kind === "sidestep") {
    pause();
    releaseKeys(bot);
    if (safeStep(bot, "back")) await press(bot, "back", STEP_MS, signal);
    const side = (["left", "right"] as const).find((dir) => safeStep(bot, dir));
    if (side) await press(bot, side, STEP_MS, signal);
    return;
  }

  // `replan`: release any synced or desynced mount/seat tether, and if in liquid execute a real
  // physical lateral + jump surge so pathfinder-less swimming breaks free of riverbanks and lips.
  await untetherBody(bot, signal);
  if (inLiquid(bot) || afloat(bot)) {
    releaseKeys(bot);
    const preferRight = liquidSideToggle.get(bot) ?? false;
    liquidSideToggle.set(bot, !preferRight);
    const lateral: "left" | "right" = preferRight ? "right" : "left";
    holdKey(bot, "jump", true);
    holdKey(bot, lateral, true);
    try {
      await sleepFor(SWIM_ESCAPE_MS, signal);
    } finally {
      holdKey(bot, lateral, false);
      holdKey(bot, "jump", false);
    }
  }
}
