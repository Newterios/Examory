import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function parseCssTokens(css: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const match of css.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens[match[1]!] = match[2]!.toLowerCase();
  }
  return tokens;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("globals.css WCAG 2.2 AA contrast ratios", () => {
  const cssPath = path.resolve(__dirname, "../app/globals.css");
  const css = readFileSync(cssPath, "utf8");
  const tokens = parseCssTokens(css);

  it.each([
    ["--text-primary", "--bg-surface"],
    ["--text-primary", "--bg-page"],
    ["--text-primary", "--selected"],
    ["--text-secondary", "--bg-surface"],
    ["--text-secondary", "--bg-page"],
    ["--text-secondary", "--selected"],
    ["--accent", "--bg-surface"],
    ["--accent", "--selected"],
    ["--warning", "--bg-surface"],
    ["--error-text", "--error-bg"],
    ["--error-text", "--bg-surface"],
  ])("text token %s on %s meets >= 4.5:1", (fg, bg) => {
    expect(tokens[fg]).toBeDefined();
    expect(tokens[bg]).toBeDefined();
    expect(contrastRatio(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it("white text on accent buttons and warning text on #fffbeb meet >= 4.5:1", () => {
    expect(contrastRatio("#ffffff", tokens["--accent"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#ffffff", tokens["--accent-hover"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(tokens["--warning"]!, "#fffbeb")).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["--border-control", "--bg-surface"],
    ["--border-control", "--bg-page"],
    ["--border-control", "--selected"],
    ["--warning", "--bg-surface"],
    ["--error-text", "--error-bg"],
  ])("control border token %s on %s meets >= 3.0:1", (border, bg) => {
    expect(tokens[border]).toBeDefined();
    expect(tokens[bg]).toBeDefined();
    expect(contrastRatio(tokens[border]!, tokens[bg]!)).toBeGreaterThanOrEqual(3.0);
  });
});
