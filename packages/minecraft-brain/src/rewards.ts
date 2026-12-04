import { createNoveltyRule, type NoveltyMemory, type Reward, type RewardMoment, type RewardRule } from "@familiar/neuromodulators";
import { newPlace, noticedIn } from "./cues.js";
import { bestCarriedToolTier, type MinecraftStateData, type ToolKind } from "@familiar/minecraft";
import { minecraftDataOf } from "./read-state.js";

// The things that happen to the player and count as a reward or a cost: dying, a failed skill, a
// night slept through. The needs (and the reward for a change in one) are in needs.ts: being
// hurt is the health need rising; losing food, torches or the last tool of a kind is that need
// rising. Every number here is a first guess to tune in play.

const DEATH_PENALTY = -1;
const FAILED_SKILL_PENALTY = -0.1;
/** Reasons a skill is reported failed without ever having started. */
export const NEVER_STARTED = new Set(["cannot run", "unknown skill"]);

/** A rule that only runs on Minecraft states. */
function rule(name: string, need: string, check: (a: MinecraftStateData, b: MinecraftStateData, m: RewardMoment) => Reward | Reward[] | null): RewardRule {
  return {
    name,
    need,
    check(moment) {
      const a = minecraftDataOf(moment.before);
      const b = minecraftDataOf(moment.after);
      return a && b ? check(a, b, moment) : null;
    },
  };
}

/**
 * The start of a new life: the bot died between these two states, or the first was its dead
 * body. A respawn refills health and food and moves the bot away from everything; none of that
 * is something it achieved, so no need is compared across it.
 */
export function newLife(moment: Pick<RewardMoment, "before" | "after">): boolean {
  const a = minecraftDataOf(moment.before);
  const b = minecraftDataOf(moment.after);
  return a !== null && b !== null && (b.self.deaths !== a.self.deaths || a.self.health <= 0);
}

// Rest

/**
 * The sleep skill finished on its own (the bot woke, it was not interrupted) and nothing hurt it:
 * slept through the night. The clock can still read night for a moment after waking, so the time
 * is not checked. (Not a need level: the time since the bot last slept restarts whenever it gets
 * out of a bed, so lying down for a moment would read as a full night's rest.)
 */
export const sleptThroughNight = rule("slept_through_night", "rest", (a, b, { events }) => {
  const slept = events.some((e) => e.skill === "sleep" && e.type === "done");
  return slept && b.self.health >= a.self.health ? { amount: 1, reason: "slept through the night", skill: "sleep" } : null;
});

// Curiosity

/** Boredom, relieved by meeting a kind of thing (mob, useful block, player, biome, item); a thing met often relieves little. */
export function curiosity(memory: NoveltyMemory, bonus?: number): RewardRule {
  return createNoveltyRule({ noticed: (state, ws) => [...noticedIn(state), ...newPlace(ws)], memory, fresh: newLife, ...(bonus === undefined ? {} : { bonus }) });
}

// Things that happen. (Being hurt is the health need rising; losing food, torches or the last tool of a kind is that need rising.)

export const died = rule("died", "safety", (a, b) => {
  const deaths = b.self.deaths - a.self.deaths;
  return deaths > 0 ? { amount: deaths * DEATH_PENALTY, reason: "died", fatal: true } : null;
});

/** A skill that ran and failed: charged to that skill. One that could not start ("cannot run") did not fail at anything. */
export const skillFailed = rule("skill_failed", "progress", (_a, _b, { events }) =>
  events.filter((e) => e.type === "failed" && !NEVER_STARTED.has(e.reason ?? "")).map((e) => ({ amount: FAILED_SKILL_PENALTY, reason: `${e.skill} failed`, skill: e.skill })),
);

const UPGRADE_KINDS: readonly ToolKind[] = ["pickaxe", "sword", "axe", "shovel"];
const TIER_NAMES = ["wooden", "stone", "iron", "diamond", "netherite"] as const;
const TIER_UPGRADE_REWARD = 0.25;

function inventoryItemsOf(d: MinecraftStateData): { name: string }[] {
  return Object.entries(d.self.inventory)
    .filter(([, count]) => count > 0)
    .map(([name]) => ({ name }));
}

/** Upgrading an existing carried tool kind to a strictly higher material tier (wood -> stone -> iron -> diamond -> netherite). */
export const toolTierUpgraded = rule("tool_tier_upgraded", "progress", (a, b, moment) => {
  if (newLife(moment)) return null;
  const [beforeItems, afterItems] = [inventoryItemsOf(a), inventoryItemsOf(b)];
  const craftedDone = moment.events.some((e) => e.skill === "craft_item" && e.type === "done");
  const rewards: Reward[] = [];
  for (const kind of UPGRADE_KINDS) {
    const [was, now] = [bestCarriedToolTier(beforeItems, kind), bestCarriedToolTier(afterItems, kind)];
    if (was >= 0 && now > was) {
      rewards.push({
        amount: (now - was) * TIER_UPGRADE_REWARD,
        reason: `upgraded ${kind} to ${TIER_NAMES[now] ?? "better"}`,
        ...(craftedDone ? { skill: "craft_item" } : {}),
      });
    }
  }
  return rewards.length ? rewards : null;
});

/** Every player reward rule without memory, checked every tick. Add `curiosity(memory)` too. The needs are paid for separately (needs.ts). */
export const playerRewards: RewardRule[] = [sleptThroughNight, died, skillFailed, toolTierUpgraded];
