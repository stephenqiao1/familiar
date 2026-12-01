import type { Bot } from "mineflayer";

/** Utters a short grounded message into the world chat channel (part of the body doorway). */
export function doSpeak(bot: Pick<Bot, "chat">, message: string): void {
  const trimmed = message.trim();
  if (trimmed.length > 0) bot.chat(trimmed);
}
