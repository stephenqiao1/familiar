// Run after pnpm build. Four separate bot processes, no credentials or hosted requests.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { budgetTransport, RequestPool } from "../dist/request-budget.js";

const names = ["A", "B", "C", "D"];
const totals = { fast: 24, planner: 12 };

async function worker(name, port) {
  const tasks = Object.entries(totals).map(async ([lane, total]) => {
    const client = budgetTransport(lane);
    const url = 'http://127.0.0.1:' + port + '/' + lane + '/' + name + '/';
    const controller = new AbortController();
    const requests = Array.from({ length: name === "A" ? 100 : 10 }, (_, i) =>
      client.fetch(url + i, { signal: i === 1 ? controller.signal : undefined }));
    controller.abort();
    const results = await Promise.allSettled(requests);
    assert.equal(results[1].reason.name, "AbortError");
    assert.equal(results.filter(r => r.status === "fulfilled").length, total / names.length);
    assert.ok(client.exhausted());
    await assert.rejects(client.fetch(url + "again"), /budget exhausted/);
  });
  process.channel.ref();
  process.send("queued");
  await Promise.all(tasks);
  process.disconnect();
}

async function run() {
  const pools = Object.entries(totals).map(([lane, total]) =>
    new RequestPool(lane, { total, perBot: total, parallel: 1 }));
  const traffic = { fast: [], planner: [] };
  const busy = new Set();
  const ready = Promise.withResolvers();
  let queued = 0;
  const server = createServer(async (req, res) => {
    const [, lane, name, id] = req.url.split("/");
    assert.ok(!busy.has(lane), "released before body finished");
    busy.add(lane);
    traffic[lane].push({ name, id: Number(id) });
    // Hold the first request until all four queues are full. Even a 503 spends a permit.
    await ready.promise;
    res.writeHead(traffic[lane].length === 1 ? 503 : 200);
    res.write("part");
    await delay(6);
    res.end("end");
    busy.delete(lane);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const children = [];
  const timeout = setTimeout(() => { throw Error("Burst stalled"); }, 15000);
  try {
    await Promise.all(names.map(async name => {
      const child = fork(import.meta.filename, [name, String(server.address().port)], {
        env: { FAMILIAR_BUDGET_LANES: "fast,planner" },
      });
      children.push(child);
      for (const pool of pools) pool.attach(child, name);
      child.on("message", msg => {
        if (msg === "queued") {
          if (++queued === names.length) ready.resolve();
        } else assert.deepEqual(Object.keys(msg).sort(), ["id", "lane", "op"]);
      });
      assert.equal((await once(child, "exit"))[0], 0);
    }));
    for (const pool of pools) {
      const report = pool.report();
      const calls = traffic[pool.lane];
      assert.equal(calls.length, report.total);
      assert.equal(report.granted, report.total);
      assert.equal(report.active, 0);
      assert.equal(report.peak, 1);
      for (const bot of report.bots) {
        assert.equal(bot.cancelled, 1);
        assert.equal(bot.queued, 0);
        assert.equal(bot.granted, report.total / names.length);
        assert.equal(bot.granted + bot.cancelled + bot.denied, bot.name === "A" ? 100 : 10);
        const ids = calls.filter(c => c.name === bot.name).map(c => c.id);
        assert.deepEqual(ids, Array.from({ length: bot.granted }, (_, i) => i ? i + 1 : 0));
      }
      for (let i = names.length; i <= calls.length; i++) {
        assert.deepEqual(calls.slice(i - names.length, i).map(c => c.name).sort(), names);
      }
      console.log(JSON.stringify(report));
    }
  } finally {
    clearTimeout(timeout);
    for (const child of children) if (child.exitCode === null) child.kill();
    server.close();
  }
}

if (process.argv[2]) await worker(process.argv[2], process.argv[3]);
else await run();
