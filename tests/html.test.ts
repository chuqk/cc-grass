import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { renderHtml } from "../src/html.js";

/** Runs the page's own color code on model names given newest first. */
function colorsOf(names: string[]): string[] {
  const html = renderHtml("<svg></svg>", { chartData: [{ date: "2026-12-22", models: { m: 1 } }] });
  const slice = (from: string, to: string) => {
    const start = html.indexOf(from);
    const end = html.indexOf(to, start);
    assert.ok(start >= 0 && end > start, `${from} not found in the page script`);
    return html.slice(start, end);
  };
  const context: Record<string, any> = { names };
  runInNewContext(
    slice("var RAMP={", "function norm(r){") + slice("function mfam(n)", "function mver(n)") +
      "assignColors(names);var out=names.map(gc).join();",
    context,
  );
  return context.out.split(",");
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
    ["GPT 6.3 astra", "GPT 6.2 astra", "GPT 6.2 sol", "GPT 6.1 sol", "GPT 6 astra", "GPT 5.6 sol", "GPT 5.5"],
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
