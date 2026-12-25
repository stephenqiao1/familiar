// Public metadata only. No environment files, inference requests or model downloads.
import assert from "node:assert/strict";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const hf = "https://huggingface.co";
const router = "https://router.huggingface.co/v1/models";
const openai = "https://developers.openai.com/api/docs";
const claude = "https://platform.claude.com/docs/en";
const report = new URL("../../../docs/model-shortlist.md", import.meta.url);
const managed = "Managed, chip undisclosed";
const api = { licence: "Proprietary API", hardware: managed, precision: "Undisclosed" };
const structured = "Text, JSON Schema, tools";
const million = "USD per million text tokens";
type Read = (url: string) => Promise<string>;
type Entry = {
  version: string; licence: string; precision: string; hardware: string; formats: string;
  sources: string[]; input: number | null; output: number | null; note: string; hold?: string;
};
type Source = (read: Read) => Promise<Entry>;

async function online(url: string) {
  const response = await fetch(url, {
    headers: { Accept: "text/markdown, application/json, text/html", "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(20000),
  });
  assert.ok(response.ok, url + " returned HTTP " + response.status);
  return response.text();
}

async function card(read: Read, id: string, sizes = false) {
  const data = JSON.parse(await read(hf + "/api/models/" + id + (sizes ? "?blobs=true" : "")));
  assert.equal(data.id, id);
  assert.ok(!data.disabled && !data.private && !data.gated, id + " access changed");
  assert.match(data.sha, /^[a-f0-9]{40}$/);
  assert.match(data.cardData.license, /^[a-z0-9.-]+$/);
  return { data, licence: String(data.cardData.license), link: hf + "/" + id + "/tree/" + data.sha };
}

function local(base: string, id: string, note: string): Source {
  return async read => {
    const [upstream, copy] = await Promise.all([card(read, base), card(read, id, true)]);
    assert.equal(copy.data.cardData.base_model, base);
    assert.ok(copy.data.library_name === "mlx" || copy.data.tags?.includes("mlx"));
    assert.match(upstream.data.pipeline_tag, /-to-text$|^any-to-any$/);
    const config = hf + "/" + id + "/resolve/" + copy.data.sha + "/config.json";
    const q = JSON.parse(await read(config)).quantization;
    assert.deepEqual([q.bits, q.group_size, q.mode], [4, 64, "affine"]);
    const overrides = Object.keys(q).filter(k => !["bits", "group_size", "mode"].includes(k));
    for (const key of overrides) assert.deepEqual(q[key], { bits: 8, group_size: 64 });
    const mixed = overrides.length ? " with " + overrides.length + " 8-bit overrides" : "";
    let bytes = 0;
    for (const f of copy.data.siblings) if (f.rfilename.endsWith(".safetensors")) {
      assert.ok(Number.isSafeInteger(f.size) && f.size > 0);
      bytes += f.size;
    }
    assert.ok(bytes > 0, id + " has no weight files");
    return {
      version: id + "@" + copy.data.sha, sources: [copy.link, upstream.link, config],
      licence: copy.licence + " (base " + upstream.licence + ")",
      ...(copy.licence !== "apache-2.0" || upstream.licence !== copy.licence ? { hold: "Review licence" } : {}),
      hardware: "M4 Pro, 24 GiB shared", precision: "MLX 4-bit affine" + mixed + ", group 64, " + (bytes / 2 ** 30).toFixed(2) + " GiB",
      formats: "Generated text", input: null, output: null, note,
    };
  };
}

function hosted(id: string, provider: string, note: string): Source {
  return async read => {
    const [base, menu] = await Promise.all([card(read, id), read(router)]);
    const model = JSON.parse(menu).data.find((m: { id: string }) => m.id === id);
    const p = model?.providers.find((p: { provider: string }) => p.provider === provider);
    assert.ok(p?.status === "live" && p.supports_structured_output === true && p.supports_tools === true,
      id + ":" + provider + " needs a live endpoint with tools and structured outputs");
    for (const field of ["tools", "structured_outputs", "response_format"]) assert.ok(p.supported_parameters.includes(field));
    assert.match(p.quantization, /^[a-z0-9_-]+$/i);
    return {
      version: id + ":" + provider, licence: base.licence + " weights + service terms",
      ...(base.licence !== "apache-2.0" ? { hold: "Review licence" } : {}),
      precision: p.quantization, hardware: managed, formats: "Text, structured JSON, tools",
      sources: [base.link, router], input: p.pricing.input, output: p.pricing.output, note,
    };
  };
}

function dollars(value: string) {
  assert.match(value, /^\$[0-9]+(?:\.[0-9]+)?$/);
  return Number(value.slice(1));
}

function gpt(id: string, note: string): Source {
  return async read => {
    const url = openai + "/models/" + id;
    const doc = await read(url + ".md");
    const version = doc.match(/Default snapshot: `([\w.-]+)`/)?.[1];
    assert.ok(version && (version === id || version.startsWith(id + "-")));
    assert.match(doc, /Chat Completions \| `v1\/chat\/completions` \| Supported/);
    assert.ok(doc.includes("- structured_outputs") && doc.includes("- function_calling"));
    const price = (kind: string) => {
      const row = doc.split("\n").find(l => l.startsWith("| " + kind + " |"));
      assert.ok(row && row.endsWith("| 1M tokens |"));
      return dollars(row.split(" | ")[1]!);
    };
    const sources = [url];
    if (id === "gpt-4.1-mini") {
      const schedule = openai + "/deprecations";
      sources.push(schedule);
      const row = (await read(schedule + ".md")).split("\n").find(l => l.includes("`" + version + "`"));
      assert.ok(row?.includes("Jan 14, 2027") && row.includes("`gpt-6-luna`"), "Review the planner retirement date");
      assert.ok(Date.now() < Date.UTC(2027, 0, 14), "The GPT-4.1 mini baseline has expired");
    } else {
      assert.ok(!doc.includes("Status: Deprecated"));
      assert.match(doc, /Chat Completions supports function calling only with `reasoning_effort` set to `none`/);
    }
    return { ...api, version, sources, note, formats: structured, input: price("Input"), output: price("Output") };
  };
}

function anthropic(model: string, note: string): Source {
  return async read => {
    const url = claude + "/models/" + model + "/overview";
    const schema = claude + "/build-with-claude/structured-outputs";
    const [doc, features] = await Promise.all([read(url + ".md"), read(schema + ".md")]);
    const version = "claude-" + model;
    assert.ok(doc.includes("Model ID: `" + version + "`") && features.split("\n").includes("    - " + version));
    assert.ok(features.includes("json_schema") && features.includes("strict tool use"));
    const prices = doc.match(/Input pricing: (?:From )?(\$[\d.]+) \/ MTok · Output pricing: (?:From )?(\$[\d.]+) \/ MTok/);
    assert.ok(prices);
    const sources = [url, schema];
    if (model === "haiku-5-5") {
      const rates = claude + "/about-claude/pricing";
      sources.push(rates);
      const tier = (await read(rates + ".md")).split("\n").find(l => l.startsWith("| Claude Haiku 5.5 (for prompts up to 100,000 tokens)"));
      assert.ok(tier?.split("|")[2]?.trim() === prices[1] + " / MTok" && tier.endsWith(prices[2] + " / MTok |"));
    }
    return { ...api, version, sources, note, formats: structured, input: dollars(prices[1]!), output: dollars(prices[2]!) };
  };
}

async function gemini(read: Read): Promise<Entry> {
  const version = "gemini-3.1-flash-lite";
  const url = "https://ai.google.dev/gemini-api/docs/models/" + version;
  const doc = await read(url);
  assert.ok(doc.includes("Stable: " + version));
  assert.match(doc, /Structured outputs\*\*\]\([^)]*\)\s+supported/);
  assert.match(doc, /Function calling\*\*\]\([^)]*\)\s+supported/);
  const standard = doc.split("## Pricing {#pricing}")[1]?.split("</table>")[0];
  assert.ok(standard && standard.includes("Standard") && standard.includes("Paid Tier, per 1M tokens in USD"));
  const row = (kind: string) => standard.split("<tr>").find(r => r.includes(kind))?.split("</tr>")[0];
  const input = row("Input price")?.match(/(\$[\d.]+) \(text/);
  const output = row("Output price")?.match(/\$[\d.]+/);
  assert.ok(input && output);
  return { ...api, version, sources: [url], formats: structured, input: dollars(input[1]!), output: dollars(output[0]),
    note: "Short decisions, standard paid tier" };
}

async function jev(read: Read): Promise<Entry> {
  const url = "https://docs.typesafe.ai/models";
  const doc = (await read(url + ".md")).replaceAll("\\$", "$");
  const version = doc.match(/\| `jev-latest` \| `(jev-[\d.]+)`/)?.[1];
  assert.ok(version && doc.includes("Output tokens are free"));
  const cells = (label: string) => doc.split("\n").find(l => l.startsWith("| " + label + " |"))?.split("|").map(c => c.trim()) ?? [];
  const column = cells("Model ID").indexOf("`" + version + "`");
  const rate = cells("Standard price (per Btok / per Mtok)")[column]?.split(" / ")[1];
  assert.ok(rate && cells("Question types")[column]?.startsWith("Choice, Score, Noul"));
  return { ...api, version, sources: [url], input: dollars(rate), output: 0,
    formats: "Typed choice probabilities, score, Noul", note: "Fast baseline, jev-latest, standard rate" };
}

const sources: Record<string, Source> = {
  q4: local("Qwen/Qwen3.5-4B", "mlx-community/Qwen3.5-4B-MLX-4bit", "First local ranker and short plans"),
  gemma: local("google/gemma-4-E4B-it", "lmstudio-community/gemma-4-E4B-it-MLX-4bit", "Independent small model"),
  q9: local("Qwen/Qwen3.5-9B", "mlx-community/Qwen3.5-9B-MLX-4bit", "Planning under memory pressure"),
  deepinfra: hosted("Qwen/Qwen3.5-9B", "deepinfra", "Same base as q9, different precision"),
  coreweave: hosted("openai/gpt-oss-20b", "coreweave", "Open reasoning model for recovery"),
  luna: gpt("gpt-6-luna", "Default OpenAI planner, short context"),
  haiku: anthropic("haiku-5-5", "Routing and planning up to 100k input"),
  gemini,
  sonnet: anthropic("sonnet-5-6", "Hard plans and social reasoning"),
  claude: anthropic("sonnet-5-5", "Existing Claude default, legacy"),
  gpt41: gpt("gpt-4.1-mini", "Pinned baseline until 2027-01-14"),
  jev,
};

// Share source reads only inside one comparison. Never reuse a previous run's prices.
export async function refresh(keys: string[], request: Read = online) {
  assert.ok(keys.length && new Set(keys).size === keys.length, "Expected distinct model keys");
  for (const key of keys) assert.ok(Object.hasOwn(sources, key), "Unknown model " + key);
  const pending = new Map<string, Promise<string>>();
  const read: Read = url => {
    if (!pending.has(url)) pending.set(url, request(url));
    return pending.get(url)!;
  };
  const models = await Promise.all(keys.map(async key => {
    try {
      const entry = await sources[key]!(read);
      if (entry.hardware === managed) {
        for (const n of [entry.input, entry.output]) assert.ok(typeof n === "number" && Number.isFinite(n) && n >= 0);
      }
      return { key, ...entry };
    } catch (cause) {
      throw new Error("Could not verify " + key + ". Review its published metadata.", { cause });
    }
  }));
  return { checkedUTC: new Date().toISOString(), units: million, models };
}

type Snapshot = Awaited<ReturnType<typeof refresh>>;
function line(m: Snapshot["models"][number]) {
  const refs = m.sources.map((url,i) => "[" + (i+1) + "](" + url + ")").join(" ");
  const price = m.input === null ? "Local" : "$" + m.input + " / $" + m.output;
  const version = m.version.replace(/@([a-f0-9]{12})[a-f0-9]{28}$/, "@$1");
  const cells = [m.key, "`" + version + "`", m.licence, m.precision, m.hardware, m.formats, price,
    (m.hold ? "**HOLD** " + m.hold + ". " : "") + m.note, refs];
  for (const cell of cells) assert.doesNotMatch(cell, /[|\r\n]/);
  return "| " + cells.join(" | ") + " |";
}
const start = "<!-- shortlist:start -->", end = "<!-- shortlist:end -->";
export function render(doc: string, snapshot: Snapshot) {
  const from = doc.indexOf(start), to = doc.indexOf(end);
  assert.ok(from >= 0 && to > from, "Missing model table markers");
  const table = [
    start, "", "Price and metadata date **" + snapshot.checkedUTC.slice(0,10) + " UTC**. " + million + ", standard input / output.", "",
    "| Key | Model version or pinned route | Licence | Quantization | Hardware | Supported output | USD / 1M | Use | Sources |",
    "|---|---|---|---|---|---|---|---|---|", ...snapshot.models.map(line), "",
  ];
  return doc.slice(0,from) + table.join("\n") + "\n" + doc.slice(to);
}

export function verify(doc: string, snapshot: Snapshot, comparison = true) {
  assert.ok(doc.includes(start) && doc.indexOf(end) > doc.indexOf(start), "Missing model table markers");
  const rows = doc.slice(doc.indexOf(start),doc.indexOf(end)).split("\n");
  if (!comparison) {
    assert.ok(doc.includes("Price and metadata date **" + snapshot.checkedUTC.slice(0,10) + " UTC**"), "Run pnpm models:refresh for today's prices");
    assert.equal(rows.filter(r => r.startsWith("| ")).length, snapshot.models.length + 1, "Unexpected model rows");
  }
  for (const m of snapshot.models) {
    const reviewed = rows.filter(row => row.startsWith("| " + m.key + " |"));
    assert.ok(reviewed.length === 1 && reviewed[0] === line(m), m.key + " changed. Run pnpm models:refresh and review the diff.");
    if (comparison && m.hold) throw Error(m.key + " is on hold. " + m.hold);
  }
}

// Run before opening a trial server or submitting the first inference request.
export async function prepareComparison(keys: string[], dir?: string, request: Read = online) {
  const snapshot = await refresh(keys, request);
  verify(readFileSync(report, "utf8"), snapshot);
  if (dir) writeFileSync(join(dir,"model-shortlist.json"), JSON.stringify(snapshot, null, 2) + "\n", { flag: "wx" });
  return snapshot;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [mode, ...keys] = process.argv.slice(2);
  if (mode === "preflight") {
    console.log(JSON.stringify(await prepareComparison(keys), null, 2));
  } else {
    assert.ok(!keys.length && (mode === "refresh" || mode === "check"));
    const doc = readFileSync(report, "utf8");
    const snapshot = await refresh(Object.keys(sources));
    if (mode === "refresh") {
      const next = render(doc, snapshot);
      verify(next, snapshot, false);
      if (doc !== next) {
        const temp = new URL(report.href + "." + process.pid);
        writeFileSync(temp, next, { flag: "wx" });
        renameSync(temp, report);
      }
    } else verify(doc, snapshot, false);
    const held = snapshot.models.filter(m => m.hold).map(m => m.key);
    console.log(snapshot.checkedUTC, snapshot.models.length, "rows checked. On hold:", held.join(", ") || "none");
  }
}
