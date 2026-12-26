import axe, { type Result } from "axe-core";
import { expect } from "vitest";

function formatViolations(violations: Result[]): string {
  return violations
    .map((v) => {
      const targets = v.nodes.map((n) => n.target.join(" ")).join(", ");
      return `[${v.impact ?? "unknown"}] ${v.id}: ${v.help} (${targets})`;
    })
    .join("\n");
}

export async function expectNoA11yViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      // Components render in isolation in unit tests without outer page landmarks.
      region: { enabled: false },
      // Avoid jsdom canvas/contrast false positives while checking all semantic rules.
      "color-contrast": { enabled: false },
    },
  });
  expect(results.violations, formatViolations(results.violations)).toEqual([]);
}
