import type { Bot } from "mineflayer";
import type { Vec3 } from "vec3";
import pathfinderPkg from "mineflayer-pathfinder";
import { isCampStructureBlock, isProtectedBlock } from "../protected.js";
import { postureCheck } from "../posture/check.js";
import { isDangerousBlock, touchesHurt } from "../safety.js";

const { Movements } = pathfinderPkg;
type Rules = InstanceType<typeof Movements>;

/** Stepping onto a spot being avoided costs this much (the pathfinder treats over 100 as impossible). */
const AVOID_COST = 60;
/** Stepping where the bot would stand on or in a block it knows hurts is not allowed; brushing past one costs this much. */
const HURT_COST = { in: 200, beside: 40 };
/** Disposable natural earth/stone blocks safe to pillar with when escaping a pit or ravine. */
const SCAFFOLD_NAMES = ["dirt", "coarse_dirt", "cobblestone", "cobbled_deepslate", "netherrack"];

/** What a step onto `pos` costs because of blocks the bot knows hurt (innate or learned; asked afresh each time). */
function hurtCost(bot: Bot, pos: Vec3): number {
  const hurts = (at: Vec3) => isDangerousBlock(bot.blockAt(at)?.name ?? "", bot);
  if (hurts(pos) || hurts(pos.offset(0, 1, 0)) || hurts(pos.offset(0, -1, 0))) return HURT_COST.in;
  return touchesHurt(bot, pos) ? HURT_COST.beside : 0;
}

/** The sets of pathing rules the walk pattern chooses between. */
export interface RuleSets {
  /** May dig its way through, never parkour, never breaks what safety.ts or protected.ts forbids. */
  normal: Rules;
  /** The same, but no digging and no placing: used near the base and when caution is high. */
  careful: Rules;
  /** Structure-safe escape fallback when `careful` reports `noPath`: pillars/staircases through natural terrain while protecting camp buildings. */
  escape?: Rules;
}

/**
 * Builds the rule sets. None ever dig a door (the controller opens those), a protected
 * block or anything the posture check refuses, step on or into a block the bot knows hurts, and all steer round spots `avoid` marks.
 * (The pathfinder by itself only keeps out of fire, lava and cobwebs.)
 */
export function createRules(bot: Bot, avoid: (pos: { x: number; y: number; z: number }) => boolean): RuleSets {
  const scaffoldIds = SCAFFOLD_NAMES.map((name) => bot.registry?.itemsByName?.[name]?.id).filter(
    (id): id is number => typeof id === "number",
  );
  const build = (mode: "normal" | "careful" | "escape"): Rules => {
    const rules = new Movements(bot);
    rules.allowParkour = false;
    rules.canDig = mode !== "careful";
    if (mode === "careful") {
      rules.allow1by1towers = false;
      rules.scafoldingBlocks = [];
    } else {
      rules.allow1by1towers = true;
      if (scaffoldIds.length > 0) {
        rules.scafoldingBlocks = [...new Set([...(rules.scafoldingBlocks ?? []), ...scaffoldIds])];
      }
    }
    // The same check the primitives ask before breaking or placing a block. Planning ahead, where
    // the body will stand is not known, so only what holds wherever it stands is asked.
    rules.exclusionAreasBreak = [(block) => (block.position && postureCheck(bot, "route", { kind: "break", at: block.position, planned: true }) ? Infinity : 0)];
    rules.exclusionAreasPlace = [(block) => (block.position && postureCheck(bot, "route", { kind: "place", at: block.position, item: null }) ? Infinity : 0)];
    // The pathfinder hands over a block with no position when it looks past the loaded world: nothing is known there.
    rules.exclusionAreasStep = [(block) => (block.position ? (avoid(block.position) ? AVOID_COST : 0) + hurtCost(bot, block.position) : 0)];
    for (const block of bot.registry.blocksArray) {
      if (isProtectedBlock(block.name) || block.name.endsWith("_door") || (mode === "escape" && isCampStructureBlock(block.name))) {
        rules.blocksCantBreak.add(block.id);
      }
    }
    return rules;
  };
  return { normal: build("normal"), careful: build("careful"), escape: build("escape") };
}
