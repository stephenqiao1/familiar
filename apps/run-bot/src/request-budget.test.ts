import { describe, expect, it } from "vitest";
import { RequestPool } from "./request-budget.js";

function burst(total: number, perBot: number, parallel = 1, names = ["A", "B", "C"]) {
  const pool = new RequestPool("fast", { total, perBot, parallel });
  const sent: string[] = [], denied: string[] = [];
  const clients = names.map(name => {
    const bot = pool.register(name, msg => (msg.granted ? sent : denied).push(name + msg.id));
    return {
      ask: (id: number) => bot.receive({ op: "ask", lane: "fast", id }),
      release: (id: number) => bot.receive({ op: "release", lane: "fast", id }),
      disconnect: bot.disconnect,
    };
  });
  return { pool, clients, sent, denied };
}

describe("shared request budgets", () => {
  it("gives a new arrival the next turn when a busy bot already holds the slot", () => {
    const pool = new RequestPool("fast", { total: 3, perBot: 3, parallel: 1 });
    const sent: string[] = [];
    const first = pool.register("first", () => sent.push("first"));
    first.receive({ op: "ask", lane: "fast", id: 1 });
    first.receive({ op: "ask", lane: "fast", id: 2 });
    const late = pool.register("late", () => sent.push("late"));
    late.receive({ op: "ask", lane: "fast", id: 1 });
    first.receive({ op: "release", lane: "fast", id: 1 });
    expect(sent).toEqual(["first", "late"]);
  });

  it("serves one turn per waiting bot regardless of queue depth, FIFO within each bot", () => {
    const { clients, pool, sent, denied } = burst(7, 7);
    const [a, b, c] = clients;
    for (let id = 1; id <= 100; id++) a!.ask(id);
    b!.ask(1);
    c!.ask(1);
    b!.ask(2);
    c!.ask(2);
    for (let i = 0; i < 7; i++) clients[i % 3]!.release(1 + Math.floor(i / 3));
    expect(sent).toEqual(["A1", "B1", "C1", "A2", "B2", "C2", "A3"]);
    expect(denied).toHaveLength(97);
    expect(pool.report()).toMatchObject({ granted: 7, peak: 1, active: 0 });
  });

  it("retains a bot's own cap while idle peers leave capacity available", () => {
    const { clients, pool, sent, denied } = burst(10, 2, 2);
    const [a, b] = clients;
    a!.ask(1); a!.ask(2); a!.ask(3);
    b!.ask(1); b!.ask(2);
    a!.release(1);
    a!.release(1); // duplicate completion cannot free someone else's slot
    expect(sent).toEqual(["A1", "A2", "B1"]);
    a!.release(2);
    expect(sent.at(-1)).toBe("B2");
    expect(denied).toEqual(["A3"]);
    expect(pool.report()).toMatchObject({ granted: 4, peak: 2, active: 2 });
  });

  it("cancels queued work and frees lost clients without refunding spent permits", () => {
    const { clients, pool, sent, denied } = burst(3, 3);
    const [a, b, c] = clients;
    a!.ask(1); a!.ask(2); b!.ask(1); b!.release(1); c!.ask(1);
    a!.disconnect();
    a!.disconnect();
    b!.ask(2); c!.release(1); c!.ask(2);
    expect(sent).toEqual(["A1", "C1", "B2"]);
    expect(denied).toEqual(["C2"]);
    expect(pool.report().bots.map(b => b.cancelled)).toEqual([1, 1, 0]);
  });

  it("stops admission on shutdown or a zero limit", () => {
    for (const limit of [0, 5]) {
      const { clients, pool, sent, denied } = burst(limit, limit);
      clients[0]!.ask(1); clients[1]!.ask(1);
      pool.close();
      clients[0]!.release(1); clients[2]!.ask(1);
      expect(sent.length).toBe(Math.min(1, limit));
      expect(denied).toContain("B1");
      expect(denied).toContain("C1");
      expect(pool.report().active).toBe(0);
    }
  });
});
