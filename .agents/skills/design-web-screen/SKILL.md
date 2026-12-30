---
name: design-web-screen
description: Design, build, redesign or review a screen of the Examory web client or public site so that it fits the product and does not look like a generic AI template. Covers direction, references, components, accessibility, three languages and the check in a real browser.
---

# Design a web screen

1. **Direction.** Read `documentation/web/design.md`. Existing tokens and components win over any new idea.
2. **Who and what.** Write down in three lines who uses the screen, in which situation (a student in an exam hall, a teacher with 90 submissions), and the one question it answers. Use real field names and realistic invented data with long Kazakh and Russian names. Do not use lorem ipsum.
3. **Reference first.** Pick two or three products for this kind of screen from `documentation/web/references.md` and open them. Take structure, order and density. Do not copy pictures, icons, texts or code.
4. **Two directions.** For a new kind of screen sketch two different structures before building and say which one answers the question faster. For a change to an existing screen skip this.
5. **Build** by `.claude/rules/web.md`. States first: loading, empty, error, stale, no access, too much data.
6. **Look.** Open the page at 360, 768 and 1440 px, with the keyboard, at 200 % zoom, with the longest texts in each language. Take a screenshot and compare it with the reference. Repeat until nothing on the marks-of-generic-design list applies.

## Expert skills for a part of the work

| Need | Open |
|---|---|
| visual direction for a new page | `.agents/library/web/frontend-design/SKILL.md` |
| review against interface rules | `.agents/library/web/web-design-guidelines/SKILL.md` |
| React and Next.js performance rules | `.agents/library/web/vercel-react-best-practices/SKILL.md` |
| accessibility | `.agents/library/web/accessibility-engineering/SKILL.md` |
| break the layout on purpose | `.agents/library/web/break-ui/SKILL.md` |
| motion, only where it explains something | `.agents/library/web/emil-design-eng/SKILL.md` |
| drive a browser, write Playwright tests | `.agents/library/testing/playwright-cli/SKILL.md` |
