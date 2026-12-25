// A single launcher owns all permits. The IPC channel identifies the bot.
// Only scheduling metadata enters RequestPool, including in shared mode.
import type { ChildProcess } from "node:child_process";

type Lane = "fast" | "planner";
type Limits = { total: number; perBot: number; parallel: number };
type BudgetRequest = { lane: Lane; id: number; op: "ask" | "release" };
type Reply = { lane: Lane; id: number; granted: boolean; exhausted: boolean };
type Bot = {
  name: string;
  reply(message: Reply): void;
  waiting: Set<number>;
  active: Set<number>;
  granted: number;
  denied: number;
  cancelled: number;
};

/** Round robin across bots with pending work. Within a bot, oldest first.
 * A permit is spent on grant, even on HTTP error, timeout or process loss.
 * Only unused queue entries can be cancelled without charge. */
export class RequestPool {
  private bots: Bot[] = [];
  private cursor = 0;
  private active = 0;
  private granted = 0;
  private peak = 0;
  private closed = false;

  constructor(readonly lane: Lane, private limits: Limits) {}

  register(name: string, reply: Bot["reply"]) {
    const bot: Bot = { name, reply, waiting: new Set(), active: new Set(), granted: 0, denied: 0, cancelled: 0 };
    this.bots.push(bot);
    return {
      receive: (message: BudgetRequest) => {
        if (message?.lane !== this.lane || !Number.isSafeInteger(message.id)) return;
        const { id, op } = message;
        if (op === "release") {
          if (bot.waiting.delete(id)) bot.cancelled++;
          if (bot.active.delete(id)) this.active--;
        } else if (op === "ask" && !bot.active.has(id)) {
          bot.waiting.add(id);
        }
        this.drain();
      },
      disconnect: () => {
        bot.cancelled += bot.waiting.size;
        bot.waiting.clear();
        this.active -= bot.active.size;
        bot.active.clear();
        this.drain();
      },
    };
  }

  attach(child: ChildProcess, name: string) {
    const bot = this.register(name, message => {
      if (child.connected) child.send(message, error => {
        if (error && child.connected) child.disconnect();
      });
    });
    const receive = (message: BudgetRequest) => {
      if (message?.lane === this.lane) bot.receive(message);
    };
    const detach = () => {
      child.off("message", receive);
      bot.disconnect();
    };
    child.on("message", receive);
    child.once("disconnect", detach);
  }

  private exhausted(bot: Bot) {
    return this.closed || this.granted >= this.limits.total || bot.granted >= this.limits.perBot;
  }

  private drain() {
    while (!this.closed && this.active < this.limits.parallel && this.granted < this.limits.total) {
      let next: Bot | undefined;
      for (let i = 0; i < this.bots.length; i++) {
        const index = (this.cursor + i) % this.bots.length;
        const bot = this.bots[index]!;
        if (!bot.waiting.size || this.exhausted(bot)) continue;
        next = bot;
        // Defer wrapping until the next grant. More bots can join mid-turn.
        this.cursor = index + 1;
        break;
      }
      if (!next) break;
      const id = next.waiting.values().next().value!;
      next.waiting.delete(id);
      next.active.add(id);
      next.granted++;
      this.granted++;
      this.peak = Math.max(this.peak, ++this.active);
      next.reply({ lane: this.lane, id, granted: true, exhausted: this.exhausted(next) });
    }
    // Do not leave requests waiting for a slot that can never be used.
    for (const bot of this.bots) {
      if (!bot.waiting.size || !this.exhausted(bot)) continue;
      for (const id of bot.waiting) {
        bot.denied++;
        bot.reply({ lane: this.lane, id, granted: false, exhausted: true });
      }
      bot.waiting.clear();
    }
  }

  close() {
    this.closed = true;
    this.drain();
  }

  report() {
    return { lane: this.lane, ...this.limits, granted: this.granted, peak: this.peak, active: this.active,
      bots: this.bots.map(b => ({ name: b.name, granted: b.granted, denied: b.denied, cancelled: b.cancelled, queued: b.waiting.size })) };
  }
}

/** One transport per hosted client. Keep the provider's deadline running in
 * the queue, and hold the slot until the non-streaming JSON body arrives. */
export function budgetTransport(lane: Lane) {
  if (!process.env.FAMILIAR_BUDGET_LANES?.split(",").includes(lane)) return {};
  if (!process.send || !process.connected) throw Error("Shared request budget requires a live launcher");
  let serial = 0;
  let exhausted = false;
  const waiting = new Map<number, (reply?: Reply) => void>();
  const disconnect = () => {
    exhausted = true;
    for (const finish of waiting.values()) finish();
  };
  process.once("disconnect", disconnect);
  process.on("message", (message: Reply) => {
    if (message?.lane === lane) waiting.get(message.id)?.(message);
  });
  process.channel?.unref();

  function send(op: BudgetRequest["op"], id: number) {
    if (!process.connected) return disconnect();
    process.send!({ lane, op, id }, error => { if (error) disconnect(); });
  }

  const fetch: typeof globalThis.fetch = async (input, init) => {
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    signal?.throwIfAborted();
    if (exhausted) throw Error(lane + " request budget exhausted");
    const id = ++serial;
    try {
      await new Promise<void>((resolve, reject) => {
        const abort = () => {
          waiting.delete(id);
          reject(signal?.reason);
        };
        waiting.set(id, reply => {
          waiting.delete(id);
          signal?.removeEventListener("abort", abort);
          if (reply?.exhausted) exhausted = true;
          if (reply?.granted) resolve();
          else reject(Error(lane + (reply ? " request budget exhausted" : " budget channel closed")));
        });
        signal?.addEventListener("abort", abort, { once: true });
        send("ask", id);
      });
      signal?.throwIfAborted();
      if (!process.connected) throw Error("Budget channel closed");
      const res = await globalThis.fetch(input, { ...init, redirect: "error" });
      return res.body ? new Response(await res.arrayBuffer(), res) : res;
    } finally {
      send("release", id);
    }
  };
  return { fetch, exhausted: () => exhausted };
}
