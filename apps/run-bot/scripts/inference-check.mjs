// Run after pnpm build. Three independent processes and two real worker
// threads. All HTTP stays on loopback, even if the shell has API keys.
import * as zlib from "node:zlib";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { EventEmitter, once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { InferencePool } from "../dist/inference-pool.js";
import { RequestPool } from "../dist/request-budget.js";
import { sharedTransport } from "../dist/shared-transport.js";

const names = ["A", "B", "C"];
const lanes = ["fast", "planner"];
const marker = name => "PRIVATE_" + name + "_ONLY";
function payload(name, lane, seq) {
  const memory = marker(name);
  const model = seq === 2 ? "second" : "first";
  return JSON.stringify(lane === "fast" ? { model, seq, state: { memory, context: "x".repeat(1200) }, questions: {} }
    : { model, seq, messages: [{ role: "user", content: memory }],
      response_format: { json_schema: { name: seq === 3 ? "review" : "plan" } } });
}

async function bot(name) {
  const clients = lanes.map(sharedTransport);
  process.channel.ref();
  process.send("ready");
  await once(process, "message");
  await Promise.all(clients.map(async (client, i) => {
    const lane = lanes[i];
    // Same local IDs in every process and both lanes. A rejected HTTP
    // response must be private too. The server returns bodies out of order.
    const calls = [1, 2, 3, 4, 5].map(async seq => {
      const res = await client.fetch("https://unused.invalid", {
        method: "POST", headers: { Authorization: "never-forward" }, body: payload(name, lane, seq),
      });
      assert.equal(res.status, seq === 4 && name === "B" ? 503 : 200);
      assert.equal(await res.text(), marker(name) + lane + seq);
      assert.equal(res.headers.get("set-cookie"), null);
    });
    await assert.rejects(client.fetch("unused", { method: "POST", body: payload(name, lane, 6) }), /budget exhausted/);
    await Promise.all(calls);
    assert.ok(client.exhausted());
  }));
  process.disconnect();
}

async function exercise(url) {
  const pools = lanes.map(lane => new InferencePool(new RequestPool(lane,
    { total: 15, perBot: 5, parallel: 15 }), { url: url + lane, key: lane }, 100));
  const children = names.map(name => fork(import.meta.filename, [name], { env: {} }));
  try {
    const exits = children.map(c => once(c, "exit"));
    await Promise.all(children.map(async (child, i) => {
      for (const pool of pools) pool.attach(child, names[i]);
      child.on("message", message => {
        if (message !== "ready") {
          assert.deepEqual(Object.keys(message).sort(), ["body", "id", "inference"]);
          assert.equal(message.body, payload(names[i], message.inference, message.id));
        }
      });
      assert.equal((await once(child, "message"))[0], "ready");
    }));
    for (const child of children) child.send("go");
    for (const [code] of await Promise.all(exits)) assert.equal(code, 0);
    for (const pool of pools) {
      const r = pool.report();
      assert.equal(r.active, 0);
      assert.equal(r.items, 15);
      assert.deepEqual(r.bots.map(b => b.denied), [1, 1, 1]);
      assert.doesNotMatch(JSON.stringify(r), /PRIVATE/);
      // fast = 12+3 split at eight, planner = 9+3+3 split at eight.
      assert.equal(r.batches, r.lane === "fast" ? 3 : 4);
      assert.equal(r.largest, 8);
      assert.ok(r.multiBotItems >= 11);
      console.log(r.lane, r.batches, "batches,", r.multiBotItems, "items in mixed batches");
    }
  } finally {
    for (const child of children) child.kill();
    for (const pool of pools) pool.close();
  }
}

async function lifecycle(url) {
  const client = () => Object.assign(new EventEmitter(), { connected: true, replies: [],
    send(message) { this.replies.push(message); } });
  const pool = new InferencePool(new RequestPool("fast", { total: 8, perBot: 8, parallel: 1 }),
    { url: url + "slow", key: "slow" });
  const a = client(), b = client();
  const ask = (c, id, body = payload("A", "fast", id)) => c.emit("message", { inference: "fast", id, body });
  try {
    pool.attach(a, "a");
    pool.attach(b, "b");
    ask(a, 0, "bad");
    assert.equal(a.replies.length, 1);
    ask(a, 1);
    ask(a, 1);
    ask(a, 2);
    ask(a, 3);
    a.emit("disconnect");
    assert.equal(pool.report().granted, 1);
    assert.equal(pool.report().bots[0].cancelled, 2);
    ask(b, 1);
    await slow.promise;
    b.emit("message", { inference: "fast", id: 1 });
    ask(b, 2);
    for (let i = 0; i < 100 && !b.replies.length; i++) await delay(10);
    assert.deepEqual(b.replies.map(r => r.id), [2]);
    assert.equal(b.replies[0].result.text, "ok");
    assert.equal(pool.report().active, 0);
    ask(b, 3);
    ask(b, 4);
    pool.close();
    ask(b, 5);
    assert.deepEqual(b.replies.slice(1).map(r => r.exhausted), [true, true, true]);
    assert.equal(pool.report().active, 0);
  } finally { pool.close(); }
}

const slow = Promise.withResolvers();
if (process.argv[2]) await bot(process.argv[2]);
else {
  let received = 0;
  const server = createServer(async (req, res) => {
    const lane = req.url.slice(1);
    assert.equal(req.headers.authorization, "Bearer " + lane);
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    const body = (req.headers["content-encoding"] === "zstd" ? zlib.zstdDecompressSync(raw) : raw).toString();
    const { seq } = JSON.parse(body);
    if (lane === "slow") {
      if (seq === 1) { slow.resolve(); return; }
      res.end("ok");
      return;
    }
    const name = names.find(n => body.includes(marker(n)));
    assert.ok(name);
    assert.equal(body, payload(name, lane, seq));
    received++;
    await delay(name === "A" ? 80 : 5);
    res.writeHead(seq === 4 && name === "B" ? 503 : 200, { "set-cookie": marker(name) });
    res.end(marker(name) + lane + seq);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const timer = setTimeout(() => { throw Error("Worker check stalled"); }, 15000);
  try {
    await exercise(url);
    assert.equal(received, 30);
    await lifecycle(url);
    console.log("30 isolated replies, cancellation, disconnect and shutdown passed");
  } finally {
    clearTimeout(timer);
    server.closeAllConnections();
    server.close();
  }
}
