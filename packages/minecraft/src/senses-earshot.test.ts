import { EventEmitter } from "node:events";
import type { Bot } from "mineflayer";
import { describe, expect, it } from "vitest";
import { Vec3 } from "vec3";
import { trackSenses } from "./senses.js";

function chatWorld() {
  const events = new EventEmitter();
  const client = new EventEmitter();
  const entities: Record<number, { id: number; type: string; username?: string; position: Vec3 }> = {};
  const me = { id: 1, type: "player", username: "Bot", position: new Vec3(0, 64, 0) };
  const bot = {
    username: "Bot",
    entity: me,
    entities,
    on: (name: string, fn: (...args: unknown[]) => void) => events.on(name, fn),
    _client: client,
  } as unknown as Bot;
  const senses = trackSenses(bot);
  return {
    entities,
    senses,
    say: (username: string, message: string) => events.emit("chat", username, message),
  };
}

describe("earshot chat boundary", () => {
  it("ignores chat from unloaded speakers and speakers beyond 24 blocks, while hearing speakers within 24 blocks", () => {
    const { entities, senses, say } = chatWorld();

    // Unloaded speaker (absent from bot.entities) is not heard telepathically.
    say("Ghost", "hello from unloaded chunk");
    expect(senses.spoken!(Date.now())).toEqual([]);

    // Loaded speaker > 24 blocks away is out of earshot.
    entities[2] = { id: 2, type: "player", username: "FarPeer", position: new Vec3(24.5, 64, 0) };
    say("FarPeer", "too far away");
    expect(senses.spoken!(Date.now())).toEqual([]);

    // Loaded speaker <= 24 blocks away is heard; own speech is ignored.
    entities[3] = { id: 3, type: "player", username: "NearPeer", position: new Vec3(24, 64, 0) };
    say("NearPeer", "come fire");
    say("Bot", "own echo");

    expect(senses.spoken!(Date.now())).toMatchObject([{ speaker: "NearPeer", text: "come fire" }]);
  });
});
