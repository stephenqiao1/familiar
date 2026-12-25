import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InferencePool } from "./inference-pool.js";
import { RequestPool } from "./request-budget.js";
import type { Batch } from "./inference-worker.js";

let worker: EventEmitter;
const sent: Batch[] = [];
vi.mock("node:worker_threads", () => ({
  Worker: class extends EventEmitter {
    constructor() { super(); worker = this; }
    postMessage(message: Batch) { sent.push(message); }
    terminate() {}
  },
}));

function setup(parallel = 8) {
  vi.useFakeTimers();
  const scheduler = new RequestPool("planner", { total: 10, perBot: 6, parallel });
  const register = vi.spyOn(scheduler, "register");
  const pool = new InferencePool(scheduler, { url: "https://unused.invalid", key: "unused" });
  function bot(name: string) {
    const send = vi.fn();
    const child = Object.assign(new EventEmitter(), { connected: true, send });
    pool.attach(child as unknown as ChildProcess, name);
    const receive = vi.spyOn(register.mock.results.at(-1)!.value, "receive");
    function ask(id: number, operation = "plan", model = "one") {
      const body = JSON.stringify({ model, response_format: { json_schema: { name: operation } }, messages: [name + "-private"] });
      child.emit("message", { inference: "planner", id, body });
    }
    return { send, ask, receive };
  }
  return { pool, a: bot("a"), b: bot("b") };
}

afterEach(() => {
  sent.length = 0;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("shared inference", () => {
  it("groups compatible work and routes reversed replies with identical local IDs", () => {
    const { pool, a, b } = setup();
    a.ask(1);
    b.ask(1);
    a.ask(2, "review");
    b.ask(2, "plan", "two");
    vi.advanceTimersByTime(12);
    expect(sent.map(batch => batch.length)).toEqual([2, 1, 1]);
    const [first, second] = sent[0]!;
    expect(first!.id).not.toBe(second!.id);
    expect(first!.body).not.toContain("b-private");
    expect(second!.body).not.toContain("a-private");
    worker.emit("message", { id: second!.id, result: { text: "for b" } });
    expect(a.send).not.toHaveBeenCalled();
    expect(b.send.mock.calls[0]![0]).toMatchObject({ id: 1, result: { text: "for b" } });
    worker.emit("message", { id: first!.id, result: { text: "for a" } });
    expect(a.send.mock.calls[0]![0]).toMatchObject({ id: 1, result: { text: "for a" } });
    pool.close();
    for (const client of [a, b]) for (const [msg] of client.receive.mock.calls)
      expect(msg).toEqual({ id: expect.any(Number), lane: "planner", op: expect.stringMatching(/^(ask|release)$/) });
    expect(JSON.stringify(pool.report())).not.toContain("private");
  });

  it("settles queued and dispatched jobs on worker loss and ignores stale replies", () => {
    const { pool, a, b } = setup(1);
    a.ask(1);
    b.ask(1);
    vi.advanceTimersByTime(12);
    worker.emit("error", Error("private worker failure"));
    worker.emit("message", { id: sent[0]![0]!.id, result: { text: "late" } });
    b.ask(2);
    expect(a.send).toHaveBeenCalledTimes(1);
    expect(b.send).toHaveBeenCalledTimes(2);
    for (const client of [a, b]) for (const [reply] of client.send.mock.calls)
      expect(reply).toEqual({ inference: "planner", id: expect.any(Number), result: undefined, exhausted: true });
    expect(pool.report()).toMatchObject({ granted: 1, active: 0, items: 1 });
  });
});
