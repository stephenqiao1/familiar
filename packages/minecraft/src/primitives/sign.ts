import type { Bot } from "mineflayer";
import type { Block } from "../mc-types.js";
import { doLookAt } from "./look-at.js";

/**
 * Doorway primitive for writing external symbolic text onto a placed wooden sign (`*_sign` / `*_hanging_sign`).
 * Wraps up to 4 lines (`<= 15` chars per line) cleanly onto the sign's front face.
 */
export async function doWriteSign(bot: Bot, signBlock: Block, text: string): Promise<void> {
  await doLookAt(bot, signBlock.position.offset(0.5, 0.5, 0.5));
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const next = current ? `${current} ${w}` : w;
    if (next.length <= 15) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = w.slice(0, 15);
      if (lines.length >= 4) break;
    }
  }
  if (current && lines.length < 4) lines.push(current);
  while (lines.length < 4) lines.push("");
  bot.updateSign(signBlock, lines.slice(0, 4).join("\n"));
}
