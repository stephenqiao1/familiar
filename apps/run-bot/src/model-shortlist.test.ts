import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { prepareComparison, refresh, render, verify } from "../scripts/model-shortlist.ts";

const report = "Keep this\n<!-- shortlist:start -->\nold\n<!-- shortlist:end -->\nAnd this";
const base = "Qwen/Qwen3.5-9B";
const weights = "mlx-community/Qwen3.5-9B-MLX-4bit";
const sha = "b".repeat(40);
const service = {
  provider: "deepinfra", status: "live", supports_structured_output: true, supports_tools: true,
  supported_parameters: ["response_format", "structured_outputs", "tools"],
  quantization: "bf16", pricing: { input: 0.10, output: 0.15 },
};
function fixtures(provider: object = service, licence = "apache-2.0") {
  return vi.fn(async (url: string) => {
    if (url === "https://router.huggingface.co/v1/models") {
      return JSON.stringify({ data: [{ id: base, providers: [{ ...service, provider: "other" }, provider] }] });
    }
    if (url.endsWith("/api/models/" + base)) return JSON.stringify({
      id: base, sha, pipeline_tag: "image-text-to-text", cardData: { license: "apache-2.0" },
    });
    if (url.endsWith(weights + "?blobs=true")) return JSON.stringify({
      id: weights, sha, library_name: "mlx", cardData: { base_model: base, license: licence },
      siblings: [{ rfilename: "a.safetensors", size: 2 ** 31 }, { rfilename: "b.safetensors", size: 2 ** 30 },
        { rfilename: "tokens.json", size: 2 ** 30 }],
    });
    if (url.endsWith("/resolve/" + sha + "/config.json")) {
      return JSON.stringify({ quantization: { bits: 4, mode: "affine", group_size: 64 } });
    }
    throw Error("Unexpected URL " + url);
  });
}

describe("model comparison metadata", () => {
  it("pins a conversion, sums only weight shards and shares upstream reads within a run", async () => {
    const read = fixtures();
    const snapshot = await refresh(["q9", "deepinfra"], read);
    expect(read).toHaveBeenCalledTimes(4);
    expect(snapshot.models[0]).toMatchObject({ version: weights + "@" + sha, input: null, output: null });
    expect(snapshot.models[0]?.precision).toContain("3.00 GiB");
    expect(snapshot.models[1]).toMatchObject({ version: base + ":deepinfra", input: 0.1, output: 0.15 });
    await refresh(["q9", "deepinfra"], read);
    expect(read).toHaveBeenCalledTimes(8);
    const doc = render(report, snapshot);
    expect(doc).toMatch(/^Keep this[\s\S]*And this$/);
    expect(render(doc, snapshot)).toBe(doc);
    verify(doc, snapshot);
    expect(() => verify(doc.replace(snapshot.checkedUTC.slice(0,10), "2000-01-01"), snapshot, false)).toThrow(/today/);
  });

  it("records a licence disagreement but keeps it out of comparisons", async () => {
    const snapshot = await refresh(["q9"], fixtures(service, "other"));
    const doc = render(report, snapshot);
    verify(doc, snapshot, false);
    expect(() => verify(doc, snapshot)).toThrow(/hold/);
  });

  it("blocks missing routes, capabilities and prices even if another provider is available", async () => {
    for (const change of [{ provider: "other" }, { status: "down" }, { supports_structured_output: false },
      { supports_tools: false }, { supported_parameters: ["tools"] }, { quantization: null }, { pricing: { input: 0.1 } }]) {
      await expect(refresh(["deepinfra"], fixtures({ ...service, ...change }))).rejects.toThrow(/deepinfra/);
    }
  });

  it("requires a fresh review on drift and never writes a receipt after a failed lookup", async () => {
    const original = await refresh(["deepinfra"], fixtures());
    const changed = await refresh(["deepinfra"], fixtures({ ...service, pricing: { input: 5, output: 10 } }));
    expect(() => verify(render(report, original), changed)).toThrow(/changed/);
    const dir = mkdtempSync(join(tmpdir(), "shortlist-test-"));
    try {
      await expect(prepareComparison(["deepinfra"], dir, async () => { throw Error("offline"); })).rejects.toThrow(/deepinfra/);
      expect(readdirSync(dir)).toEqual([]);
    } finally { rmSync(dir, { recursive: true }); }
  });

  it("rejects typos and empty comparisons before accessing any source", async () => {
    const read = fixtures();
    for (const keys of [[], ["q9", "q9"], ["q9", "typo"], ["constructor"]]) {
      await expect(refresh(keys, read)).rejects.toThrow();
    }
    expect(read).not.toHaveBeenCalled();
  });

  it("reads the Jev alias column and ignores the promotional rate for a different version", async () => {
    const doc = [
      "| `jev-latest` | `jev-1.14.0` | stable |",
      "| Model ID | `jev-1.16.0` | `jev-1.14.0` |",
      "| Standard price (per Btok / per Mtok) | $21 / $0.021 | $42 / $0.042 |",
      "| Question types | Choice, Score, Noul | Choice, Score, Noul |",
      "Output tokens are free.",
    ].join("\n");
    const snapshot = await refresh(["jev"], async () => doc);
    expect(snapshot.models[0]).toMatchObject({ version: "jev-1.14.0", input: 0.042, output: 0 });
    const moved = await refresh(["jev"], async () => doc.replace("1.14.0", "1.16.0"));
    expect(() => verify(render(report, snapshot), moved)).toThrow(/changed/);
  });

  it("rejects a removed feature and a change in billing units on a planner card", async () => {
    const doc = [
      "Default snapshot: `gpt-6-luna`", "| Chat Completions | `v1/chat/completions` | Supported |",
      "- structured_outputs", "- function_calling",
      "Chat Completions supports function calling only with `reasoning_effort` set to `none`.",
      "| Input | $0.1 | 1M tokens |", "| Cached input | $0.01 | 1M tokens |", "| Output | $0.5 | 1M tokens |",
    ].join("\n");
    const snapshot = await refresh(["luna"], async () => doc);
    expect(snapshot.models[0]).toMatchObject({ input: 0.1, output: 0.5 });
    for (const bad of ["1M tokens", "structured_outputs", "function_calling"]) {
      await expect(refresh(["luna"], async () => doc.replace(bad, "other"))).rejects.toThrow(/luna/);
    }
  });
});
