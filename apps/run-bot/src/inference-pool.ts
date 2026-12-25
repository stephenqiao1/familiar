import type { ChildProcess } from "node:child_process";
import { Worker } from "node:worker_threads";
import { RequestPool } from "./request-budget.js";
import type { Batch, Completion, WorkerConfig } from "./inference-worker.js";
import type { Lane, Result, Submission } from "./shared-transport.js";

type Job = {
  client: ChildProcess;
  key: string;
  body: string;
  exhausted: boolean;
  sent: boolean;
  cancelled: boolean;
  finish(result?: Result, denied?: boolean): void;
};

function compatibility(lane: Lane, body: string) {
  const request = JSON.parse(body);
  const operation = lane === "fast" ? "systemone" : request.response_format?.json_schema?.name;
  if (typeof request.model !== "string" || typeof operation !== "string" || request.stream)
    throw Error("Invalid inference request");
  return JSON.stringify([request.model, operation]);
}

// The launcher owns one worker per provider. Only the launcher sees the
// mapping between a child's local ID and the worker's unique job number.
export class InferencePool {
  private worker: Worker;
  private serial = 0;
  private closed = false;
  private jobs = new Map<number, Job>();
  private batches = new Map<string, Set<number>>();
  private timer?: NodeJS.Timeout;
  private stats = { batches: 0, items: 0, multiBotBatches: 0, multiBotItems: 0, largest: 0 };

  constructor(private pool: RequestPool, config: WorkerConfig, private windowMs = 12) {
    if (!config.key) throw Error("Missing API key for " + pool.lane);
    this.worker = new Worker(new URL("./inference-worker.js", import.meta.url), {
      workerData: { ...config, lane: pool.lane }, env: {}, execArgv: [],
    });
    this.worker.on("message", ({ id, result }: Completion) => this.jobs.get(id)?.finish(result));
    this.worker.once("error", () => this.close());
    this.worker.once("exit", () => this.close());
  }

  private enqueue(number: number, job: Job) {
    let batch = this.batches.get(job.key);
    if (!batch) this.batches.set(job.key, batch = new Set());
    batch.add(number);
    if (batch.size >= 8) this.flush(job.key, batch);
    if (!this.timer) this.timer = setTimeout(() => {
      this.timer = undefined;
      for (const [key, ids] of this.batches) this.flush(key, ids);
    }, this.windowMs);
  }

  private flush(key: string, ids: Set<number>) {
    this.batches.delete(key);
    if (!ids.size) return;
    const batch: Batch = [];
    const owners = new Set<ChildProcess>();
    for (const id of ids) {
      const job = this.jobs.get(id)!;
      owners.add(job.client);
      batch.push({ id, body: job.body });
      job.body = "";
      job.sent = true;
    }
    this.stats.batches++;
    this.stats.items += ids.size;
    this.stats.largest = Math.max(this.stats.largest, ids.size);
    if (owners.size > 1) {
      this.stats.multiBotBatches++;
      this.stats.multiBotItems += ids.size;
    }
    this.worker.postMessage(batch);
  }

  attach(client: ChildProcess, name: string) {
    const lane = this.pool.lane;
    const local = new Map<number, number>();
    const bot = this.pool.register(name, reply => {
      const job = this.jobs.get(reply.id)!;
      job.exhausted = reply.exhausted;
      if (reply.granted) this.enqueue(reply.id, job);
      else job.finish(undefined, true);
    });
    const respond = (id: number, exhausted: boolean, result?: Result) => {
      if (client.connected) client.send({ inference: lane, id, exhausted, result }, error => {
        if (error && client.connected) client.disconnect();
      });
    };
    const cancel = (id: number) => {
      const number = local.get(id);
      if (number === undefined) return;
      const job = this.jobs.get(number)!;
      job.cancelled = true;
      // Hold an in-flight permit until the worker acknowledges cancellation.
      if (job.sent) this.worker.postMessage(number);
      else job.finish();
    };
    const receive = (message: Submission) => {
      if (message?.inference !== lane || !Number.isSafeInteger(message.id)) return;
      const { id, body } = message;
      if (body === undefined) return cancel(id);
      if (local.has(id)) return;
      if (this.closed) return respond(id, true);
      let key: string;
      try {
        key = compatibility(lane, body);
      } catch {
        return respond(id, false);
      }
      const number = ++this.serial;
      local.set(id, number);
      const job: Job = {
        client, key, body, exhausted: false, sent: false, cancelled: false,
        finish: (result, denied) => {
          this.jobs.delete(number);
          local.delete(id);
          this.batches.get(key)?.delete(number);
          if (!job.cancelled) respond(id, job.exhausted || this.closed, result);
          if (!denied) bot.receive({ op: "release", lane, id: number });
        },
      };
      this.jobs.set(number, job);
      bot.receive({ op: "ask", lane, id: number });
    };
    client.on("message", receive);
    client.once("disconnect", () => {
      client.off("message", receive);
      // Remove queued work before releasing any granted slots.
      for (const id of [...local.keys()].reverse()) cancel(id);
    });
  }

  report() {
    return { ...this.pool.report(), ...this.stats };
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    this.pool.close();
    for (const job of this.jobs.values()) job.finish();
    void this.worker.terminate();
  }
}
