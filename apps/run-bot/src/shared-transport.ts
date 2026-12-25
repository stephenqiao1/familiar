import type { RequestPool } from "./request-budget.js";

export type Lane = RequestPool["lane"];
export type Submission = { inference: Lane; id: number; body?: string }; // absent body cancels
export type Result = { status: number; text: string; headers: Record<string, string> };
type Reply = { inference: Lane; id: number; exhausted: boolean; result?: Result };

const serial = { fast: 0, planner: 0 };

// Send only the JSON payload. The worker owns the destination and credentials.
// The model clients still build and validate each bot's own prompts and answers.
export function sharedTransport(lane: Lane) {
  if (!process.send || !process.connected) throw Error("Shared inference requires a live launcher");
  let exhausted = false;
  const pending = new Map<number, (message?: Reply) => void>();
  function disconnect() {
    exhausted = true;
    for (const finish of pending.values()) finish();
  }
  process.once("disconnect", disconnect);
  process.on("message", (message: Reply) => {
    if (message?.inference === lane) pending.get(message.id)?.(message);
  });
  process.channel?.unref();

  function send(message: Submission) {
    if (!process.connected) return disconnect();
    process.send!(message, error => { if (error) disconnect(); });
  }
  const fetch: typeof globalThis.fetch = async (_, init) => {
    const signal = init?.signal;
    signal?.throwIfAborted();
    if (exhausted) throw Error(lane + " request budget exhausted");
    const body = init?.body;
    if (init?.method !== "POST" || typeof body !== "string") throw Error("Expected JSON inference request");
    const id = ++serial[lane];
    const reply = await new Promise<Reply>((resolve, reject) => {
      const abort = () => {
        pending.delete(id);
        send({ inference: lane, id });
        reject(signal?.reason);
      };
      pending.set(id, message => {
        pending.delete(id);
        signal?.removeEventListener("abort", abort);
        if (message?.exhausted) exhausted = true;
        if (message) resolve(message);
        else reject(Error("Inference channel closed"));
      });
      signal?.addEventListener("abort", abort, { once: true });
      send({ inference: lane, id, body });
    });
    if (!reply.result) throw Error(lane + (reply.exhausted ? " request budget exhausted" : " inference failed"));
    const { text, status, headers } = reply.result;
    return new Response(text || null, { status, headers });
  };
  return { fetch, exhausted: () => exhausted };
}
