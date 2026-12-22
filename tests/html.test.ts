import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { renderHtml } from "../src/html.js";

/** Runs pieces of the page's own script, cut out by their first and next lines. */
function runPage(pieces: [from: string, to: string][], code: string, vars: Record<string, unknown>): any {
  const html = renderHtml("<svg></svg>", { chartData: [{ date: "2026-12-22", models: { m: 1 } }] });
  const script = pieces.map(([from, to]) => {
    const start = html.indexOf(from);
    const end = html.indexOf(to, start);
    assert.ok(start >= 0 && end > start, `${from} not found in the page script`);
    return html.slice(start, end);
  });
  const context: Record<string, unknown> = { ...vars };
  runInNewContext(`${script.join("")};var out=JSON.stringify(${code});`, context);
  return JSON.parse(context.out as string);
}

/** Colors for model names given in legend order. */
function colorsOf(names: string[]): string[] {
  return runPage(
    [["var RAMP={", "function norm(r){"], ["function mfam(n)", "function mver(n)"]],
    "(assignColors(names),names.map(gc))",
    { names },
  );
}

/** Legend rows for a model -> tokens map. */
function rowsOf(totals: Record<string, number>): { name: string; labels: string[]; folded: string[] }[] {
  return runPage(
    [["var ROWS=[", "var models=Object.keys(totals)"]],
    `legendRows(Object.keys(totals).sort(byRow),totals).map(function(r){
      return{name:r.name,labels:r.models.map(labelOf),folded:r.folded};})`,
    { totals },
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test("html colors: newer is darker in every family, and a new release keeps that order", () => {
  const opus = ["Opus 5.5", "Opus 5", "Opus 4.8", "Opus 4.7", "Opus 4.6", "Opus 4.5"];
  const lists = [
    opus,
    ["Opus 5.6", ...opus],
    ["Opus 6", "Opus 5.6", ...opus],
    ["Fable 5.2", "Fable 5.1", "Fable 5"],
    ["Sonnet 5.6", "Sonnet 5.5", "Sonnet 5", "Sonnet 4.6", "Sonnet 4.5"],
    ["Haiku 5.5", "Haiku 4.5"],
    ["GPT 6.3 astra", "GPT 6.2 astra", "GPT 6 astra", "GPT 6.2 sol", "GPT 6.1 sol", "GPT 5.6 sol", "GPT 5.5"],
  ];
  for (const names of lists) {
    const lum = colorsOf(names).map(luminance);
    for (let i = 1; i < lum.length; i++) {
      assert.ok(lum[i] > lum[i - 1], `${names[i]} must be lighter than ${names[i - 1]}`);
    }
  }
});

test("html colors: past the shade limit the oldest versions share the lightest shade", () => {
  const colors = colorsOf(Array.from({ length: 12 }, (_, i) => `GPT ${12 - i}`));
  assert.equal(new Set(colors).size, 8);
  assert.equal(new Set(colors.slice(7)).size, 1);
});

test("html colors: a single version gets the vivid middle, unknown families stay gray", () => {
  assert.deepEqual(colorsOf(["Opus 4.7", "codex-auto-review"]), ["#ed6814", "#6b7280"]);
});

test("html legend: GPT splits into Astra, Sol and the rest, and Codex's review model joins the rest", () => {
  const rows = rowsOf({
    "codex-auto-review": 630, "GPT 5.5": 440, "GPT 5.3 codex": 300, "GPT 6.1 sol": 3800, "GPT 6.2 sol": 470,
    "GPT 6 astra": 3200, "GPT 6.3 astra": 1500, "GPT 7 astra-pro": 100, "Fable 5": 25000, "Opus 5.6": 2000, "Mythos 1": 500,
  });
  assert.deepEqual(rows.map((r) => [r.name, ...r.labels]), [
    ["Fable", "5"],
    ["Opus", "5.6"],
    ["Astra", "7 pro", "6.3", "6"],
    ["Sol", "6.2", "6.1"],
    ["GPT", "5.5", "5.3 codex", "codex-auto-review"],
    ["Other", "Mythos 1"],
  ]);
  assert.ok(rows.every((r) => r.folded.length === 0));
});

test("html legend: folds models under 0.1%, keeps version order, never hides just one", () => {
  const rows = rowsOf({
    "Opus 5.5": 1_000_000, "Opus 4.5": 5, "Sonnet 5.6": 5, "Sonnet 5.5": 9000, "Sonnet 4.6": 5, "GPT 6.2 sol": 5, "GPT 6.1 sol": 9000,
  });
  assert.deepEqual(rows, [
    { name: "Opus", labels: ["5.5", "4.5"], folded: [] },
    { name: "Sonnet", labels: ["5.6", "5.5", "4.6"], folded: ["Sonnet 5.6", "Sonnet 4.6"] },
    { name: "Sol", labels: ["6.2", "6.1"], folded: [] },
  ]);
});
