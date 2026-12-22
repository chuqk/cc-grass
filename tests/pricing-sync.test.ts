import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOfficialPrices, reconcilePrices, refreshPrices, SOURCES } from "../scripts/sync-pricing.mjs";
import { getPricing } from "../src/pricing.js";
import { renderHtml } from "../src/html.js";
import { runInNewContext } from "node:vm";

const tiers = "Short context input | Short context output | Short context cached input | Short context 30m write | Short context 12h write | Long context input";
const openai = `### Standard pricing data

| Model | ${tiers} |
| --- | --- | --- | --- | --- | --- | --- |
| gpt-future | $2.00 | $10.00 | $0.10 | $2.50 | $5.00 | $4.00 |
| gpt-5.5 (<272K context length) | $5.00 | $30.00 | $0.50 | - | - | $10.00 |
| gpt-5.5-pro (<272K context length) | $30.00 | $180.00 | - | - | - | $60.00 |

| Model | Input | Output | Cached input |
| --- | --- | --- | --- |
| gpt-future-mini | $0.75 | $4.50 | $0.075 |

### Fast pricing data

| Model | ${tiers} |
| --- | --- | --- | --- | --- | --- | --- |
| gpt-future | $4.00 | $20.00 | $0.20 | $5.00 | $10.00 | $8.00 |
| gpt-fast-only | $4.00 | $20.00 | $0.20 | $5.00 | $10.00 | $8.00 |
`;
const anthropic = `## Model pricing
| Model | Base input tokens | 5m cache writes | 1h cache writes | Cache hits and refreshes | Output tokens |
| --- | --- | --- | --- | --- | --- |
| Claude Opus 9.1 | $4 / MTok | $5 / MTok | $8 / MTok | $0.20 / MTok<sup>2</sup> | $20 / MTok |
| Claude Haiku 9.1 (for prompts up to 100,000 tokens) | $0.10 / MTok | $0.125 / MTok | $0.20 / MTok | $0.01 / MTok | $0.50 / MTok |
| Claude Haiku 9.1 (for prompts over 100,000 tokens) | $0.50 / MTok | $0.625 / MTok | $1 / MTok | $0.05 / MTok | $2.50 / MTok |
| Claude Haiku 3.5 ([retired](https://platform.claude.com/)) | $0.80 / MTok | $1 / MTok | $1.60 / MTok | $0.08 / MTok | $4 / MTok |
## Batch pricing
`;

test("official parsers select Standard/short-context prices and explicit cache rates", () => {
  const g = parseOfficialPrices("openai", openai);
  const { source, ...future } = g.get("gpt-future");
  assert.deepEqual(future, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5, cacheWrite1h: 2.5 });
  assert.equal(g.get("gpt-5.5").cacheWrite, 0);
  assert.equal(g.get("gpt-future-mini").output, 4.5); // table without context tiers
  assert.deepEqual([...g.keys()], ["gpt-future", "gpt-5.5", "gpt-future-mini"]); // no Fast, no unpriced cache
  const a = parseOfficialPrices("anthropic", anthropic);
  assert.equal(a.get("claude-opus-9-1").cacheWrite1h, 8);
  assert.equal(a.get("claude-opus-9-1").cacheRead, 0.2);
  assert.equal(a.get("claude-3-5-haiku").input, 0.8);
  assert.equal(a.get("claude-haiku-9-1").input, 0.1); // the short-prompt row, whatever the order
  assert.throws(() => parseOfficialPrices("openai", openai.replace("Short context input", "Long context input")), /columns changed/);
  assert.throws(() => parseOfficialPrices("anthropic", anthropic.replace("$4 / MTok", "€4 / MTok")), /Unrecognized USD/);
});

test("official parsers stop on columns or rows they don't understand instead of guessing", () => {
  const swapped = openai.replace(tiers, tiers.replace("input | Short context output", "output | Short context input"));
  assert.equal(parseOfficialPrices("openai", swapped).get("gpt-future").output, 2); // matched by name, not position
  assert.throws(() => parseOfficialPrices("openai", openai.replace("Short context 12h write", "Short context 7d write")), /columns changed: Short context 7d write/);
  assert.throws(() => parseOfficialPrices("openai", openai.replace("gpt-future-mini", "gpt-future")), /gpt-future is listed more than once/);
  assert.throws(() => parseOfficialPrices("anthropic", anthropic.replace("for prompts over", "for batches over")), /claude-haiku-9-1 is listed more than once/);
});

test("a pending price change keeps the day it was first seen", () => {
  const prices = parseOfficialPrices("openai", openai);
  const at = (input: number) => new Map([["gpt-5.6-sol", { ...prices.get("gpt-future"), input }]]);
  const first = reconcilePrices({ version: 1, models: {} }, at(1), ["gpt-5.6-sol"], "2026-10-02");
  const same = reconcilePrices(first.state, at(1), ["gpt-5.6-sol"], "2026-10-09");
  assert.equal(same.state.priceChanges[0].observedOn, "2026-10-02");
  const moved = reconcilePrices(same.state, at(3), ["gpt-5.6-sol"], "2026-10-16");
  assert.equal(moved.state.priceChanges[0].observedOn, "2026-10-16");
});

test("new models register automatically; changed existing prices never rewrite history", () => {
  const prices = parseOfficialPrices("openai", openai);
  prices.set("gpt-5.6-sol", { ...prices.get("gpt-future"), input: 1 });
  const previous = { version: 1, models: {} };
  const result = reconcilePrices(previous, prices, ["gpt-future-high", "gpt-5.6-sol", "codex-auto-review"], "2026-10-02");
  assert.deepEqual(result.added, ["gpt-future"]);
  assert.equal(getPricing("gpt-future-high", "2026-10-01", result.state.models)!.input, 2);
  assert.equal(getPricing("gpt-5.6-sol", "2026-08-20", result.state.models)!.input, 5);
  assert.equal(getPricing("gpt-5.6-sol", "2026-10-02", result.state.models)!.input, 4);
  assert.equal(result.state.priceChanges[0].model, "gpt-5.6-sol");
  assert.equal(result.state.unresolved[0].model, "codex-auto-review");
  assert.deepEqual(previous.models, {});
  const retired = reconcilePrices(previous, parseOfficialPrices("anthropic", anthropic), ["claude-3-5-haiku"], "2026-10-02");
  assert.deepEqual(retired.added, []);
  assert.equal(getPricing("claude-3-5-haiku", "2024-11-20", retired.state.models)!.input, 1);
  assert.equal(getPricing("claude-3-5-haiku", "2026-10-02", retired.state.models), null);
});

test("network failure preserves verified catalog and retries hourly; unseen models bypass daily TTL", async () => {
  let calls = 0;
  const fetchPage = async (url: string) => {
    calls++;
    return { ok: true, text: async () => url === SOURCES.openai ? openai : anthropic };
  };
  const now = new Date("2026-10-02T00:00:00Z");
  const first = await refreshPrices({ version: 1, models: {} }, ["gpt-future"], { now, fetchPage });
  assert.equal(calls, 2);
  const second = await refreshPrices(first.state, ["gpt-future"], { now: new Date(+now + 600_000), fetchPage });
  assert.ok(second.skipped);
  assert.equal(calls, 2);
  const third = await refreshPrices(first.state, ["gpt-future", "claude-opus-9-1"], { now: new Date(+now + 600_000), fetchPage });
  assert.equal(calls, 4);
  assert.ok(third.state.models["claude-opus-9-1"]);
  const failure = async () => { calls++; throw new Error("offline"); };
  const failed = await refreshPrices(third.state, ["gpt-future", "claude-opus-9-1"], { now: new Date(+now + 2 * 86_400_000), fetchPage: failure });
  assert.deepEqual(failed.state.models, third.state.models);
  assert.equal(failed.state.errors.length, 2);
  const skipped = await refreshPrices(failed.state, failed.state.observedModels, { now: new Date(+now + 2 * 86_400_000 + 600_000), fetchPage: failure });
  assert.ok(skipped.skipped);
  const recovered = await refreshPrices(failed.state, failed.state.observedModels, { now: new Date(+now + 2 * 86_400_000 + 3_600_000), fetchPage });
  assert.deepEqual(recovered.state.errors, []);
});

test("weekly tooltip preserves unknown prices in either order and across model snapshots", () => {
  for (const costs of [[null, 2], [2, null]]) {
    const html = renderHtml("<svg></svg>", { chartData: costs.map((cost, i) => ({ date: `2026-09-${27 + i}`,
      models: { [`claude-opus-5-5-2026092${i}`]: 100 }, costs: { [`claude-opus-5-5-2026092${i}`]: cost } })) });
    const start = html.indexOf("var wm={},wcm={};");
    const end = html.indexOf("var allWeekKeys=[];", start);
    const D = costs.map((cost, i) => ({ date: `2026-09-${27 + i}`, models: { [`model-${i}`]: 100 }, costs: { [`model-${i}`]: cost } }));
    const context = { D, norm: () => "same-model" };
    runInNewContext(html.slice(start, end), context);
    assert.equal((context as any).wcm["2026-09-27"]["same-model"], null);
  }
});
