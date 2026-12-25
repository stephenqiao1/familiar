import type { Bot } from "mineflayer";
import { clearLine } from "./encode/bearing.js";
import { isTreeLog } from "./encode/scan-useful-blocks.js";
import { isDangerousBlock } from "./safety.js";
import { resourceName } from "./resources.js";

/** Relative yield and effort along the visible start of a possible walk. Unknown ground is neutral. */
export function surveyApproach(bot: Bot, to: { x: number; z: number }, kind?: string) {
  const from = bot.entity.position;
  const dx = to.x - from.x, dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  const wanted = kind && resourceName(kind);
  const timber = wanted && (wanted === "log" || isTreeLog(wanted));
  let cost = 1, yieldFactor = 1;
  for (const distance of [3, 4, 8, 12]) {
    if (distance > length) break;
    const column = from.offset(dx * distance / length, 0, dz * distance / length).floored();
    for (let y = 1; y >= -8; y--) {
      const pos = column.offset(0, y, 0);
      const block = bot.blockAt(pos, false);
      if (!block) break;
      const wet = block.name === "water";
      const harmful = isDangerousBlock(block.name, bot);
      if (!wet && !harmful && block.boundingBox !== "block") continue;
      if (!clearLine(bot, pos.offset(0.5, 0.5, 0.5))) break;
      if (harmful) cost += 5;
      else if (wet) {
        cost += 0.65;
        if (timber) yieldFactor *= 0.65;
      } else {
        cost += 0.2 * Math.abs(y + 1);
        if (timber && (isTreeLog(block.name) || block.name.endsWith("_leaves")) &&
            (wanted === "log" || block.name.replace(/_leaves$/, "_log") === wanted)) yieldFactor = Math.max(yieldFactor, 1.5);
      }
      break;
    }
  }
  return { cost, yieldFactor };
}
