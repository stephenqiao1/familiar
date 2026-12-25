import { parentPort, workerData } from "node:worker_threads";
import { promisify } from "node:util";
import * as zlib from "node:zlib";
import type { Result } from "./shared-transport.js";

export type WorkerConfig = { url: string; key: string; deadline?: number };
export type Batch = { id: number; body: string }[];
export type Completion = { id: number; result?: Result };

const { url, key, deadline }: WorkerConfig = workerData;
// Preserve the SDK's compression threshold on the provider hop.
const compress = workerData.lane === "fast" && zlib.zstdCompress ? promisify(zlib.zstdCompress) : null;
const active = new Map<number, AbortController>();
const headers = { Authorization: "Bearer " + key, "Content-Type": "application/json", Accept: "application/json" };

// One worker message per batch. Each hosted call has an independent context,
// timeout and completion. A slow or failed sibling cannot hold up a reply.
parentPort!.on("message", (message: Batch | number) => {
  if (typeof message === "number") active.get(message)?.abort();
  else for (const job of message) void run(job);
});

async function run({ id, body }: Batch[number]) {
  const controller = new AbortController();
  active.set(id, controller);
  const completion: Completion = { id };
  try {
    const compressed = compress && Buffer.byteLength(body) >= 1024 ? await compress(body) : null;
    if (deadline !== undefined && Date.now() >= deadline) return;
    const res = await fetch(url, {
      method: "POST", body: compressed ?? body, signal: controller.signal, redirect: "error",
      headers: compressed ? { ...headers, "Content-Encoding": "zstd" } : headers,
    });
    const selected: Record<string, string> = {};
    for (const name of ["content-type", "retry-after", "retry-after-ms", "x-typesafe-request-id"]) {
      const value = res.headers.get(name);
      if (value !== null) selected[name] = value;
    }
    completion.result = { status: res.status, text: await res.text(), headers: selected };
  } catch {
    // Never forward transport exceptions, which may include private data.
  } finally {
    active.delete(id);
    parentPort!.postMessage(completion);
  }
}
