import type { Bot } from "mineflayer";

interface VocalState {
  /** Vanilla-equivalent leaky bucket (+20 per packet, -1 per 50ms server tick; vanilla kicks > 200). */
  spamUnits: number;
  lastUpdatedAt: number;
  lastSpokeAt: number;
  lastMessage: string;
}

const MIN_VOCAL_GAP_MS = 1_250;
const SAME_MESSAGE_GAP_MS = 3_500;
const MAX_SAFE_SPAM_UNITS = 120;
const UNITS_PER_UTTERANCE = 20;
const SERVER_TICK_MS = 50;

const vocalStates = new WeakMap<object, VocalState>();

function syncedVocalState(bot: object, now: number): VocalState {
  let st = vocalStates.get(bot);
  if (!st) {
    st = { spamUnits: 0, lastUpdatedAt: now, lastSpokeAt: -Infinity, lastMessage: "" };
    vocalStates.set(bot, st);
    return st;
  }
  const decayed = Math.floor(Math.max(0, now - st.lastUpdatedAt) / SERVER_TICK_MS);
  if (decayed > 0) {
    st.spamUnits = Math.max(0, st.spamUnits - decayed);
    st.lastUpdatedAt = now;
  }
  return st;
}

/**
 * Checks whether the body's vocal apparatus can safely emit `message` right now without
 * exceeding its vocal refractory period or approaching the server's anti-spam threshold.
 */
export function canBotSpeak(bot: Pick<Bot, "chat">, message: string, now = Date.now()): boolean {
  const trimmed = message.trim();
  if (!trimmed) return false;
  const st = syncedVocalState(bot, now);
  if (now - st.lastSpokeAt < MIN_VOCAL_GAP_MS) return false;
  if (trimmed === st.lastMessage && now - st.lastSpokeAt < SAME_MESSAGE_GAP_MS) return false;
  return st.spamUnits + UNITS_PER_UTTERANCE <= MAX_SAFE_SPAM_UNITS;
}

/** Utters a short grounded message into the world chat channel (part of the body doorway). */
export function doSpeak(bot: Pick<Bot, "chat">, message: string, now = Date.now()): boolean {
  const trimmed = message.trim();
  if (!canBotSpeak(bot, trimmed, now)) return false;
  const st = syncedVocalState(bot, now);
  st.spamUnits += UNITS_PER_UTTERANCE;
  st.lastUpdatedAt = now;
  st.lastSpokeAt = now;
  st.lastMessage = trimmed;
  bot.chat(trimmed);
  return true;
}
