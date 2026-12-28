# Web design

Read this when you create or change a screen, a component, a text in the interface or the tokens.

The direction below is a proposal. The owner chooses between three directions built on real screens, and until then the client in pull requests #63 to #66 keeps its look. The approved prototypes on main (`docs/04_uml/prototypes/`) use Geist, navy `#1F3A5F` and white cards. They stay valid until that choice is recorded.

## Direction: the timetable is the interface

University life is time, room, group and place in a queue. One element carries the identity: a week ruler with real hours. It appears on the home page, the course page, the calendar and the queue. Everything around it is quiet.

A home page answers three questions in this order: what is next, what is due, what is late.

## Type

| Use | Typeface | Size and weight (proposed) |
|---|---|---|
| Interface | Golos Text | 15 px, 400; labels and table heads 600 |
| Small facts | Golos Text | 13 px, never smaller |
| Section and page title | Golos Text | 20 px and 28 px, 600 |
| Room code, time, queue number | Golos Text | 28 px or larger, 600, equal-width digits (`tabular-nums`, off by default in this typeface) |
| Long reading: task text, feedback, documentation | Literata | 17 px, 400, at most 70 characters in a line |
| Code | IBM Plex Mono | 14 px, code only |

- The font files must contain Ә Ғ Қ Ң Ө Ұ Ү Һ І in both cases. The three typefaces were checked on 28 December 2026 and pass. JetBrains Mono lacks 12 Kazakh letters, Manrope lacks several.
- Load the subsets `latin`, `cyrillic` and `cyrillic-ext`. The client in #63 loads only `latin`, so Russian and Kazakh names appear in another font.
- Check every new screen with this line: `Әлем, ғылым, қала, теңіз, өнер, ұшақ, үй, қаһарман, іс`.
- Fonts are our own WOFF2 files, with the licence text in the repository.
- Leave room for longer words. A label must survive a text 40 % longer than the English one (test value of the team).
- Sentence case everywhere. No capital micro-labels.

## Colour

| Token | Value | Use | Contrast |
|---|---|---|---|
| `ink` | `#1A1A1A` | text | 17.4:1 on white |
| `muted` | `#5A5F66` | secondary text | 6.4:1 on white, 5.6:1 on band |
| `action` | `#0B5C4A` | buttons, links, focus | 7.9:1 on white |
| `now` | `#FFD21F` | fill behind the present lesson or place | 12.0:1 with ink on it |
| `band` | `#EDF0F2` | table head, inactive area | background only |
| `line` | `#858A91` | borders of inputs and controls | 3.5:1 on white |
| `missed` | `#B42318` | failure, missed deadline | 6.6:1 on white |

The contrast values are calculated with the WCAG formula. The palette is a starting point for the direction and changes only in the token file.

- One colour has one meaning on all screens. `now` never decorates, and yellow is never a text colour.
- Red means that something failed or a deadline passed. A risk signal is never red, because it is a question for the teacher and proves nothing.
- Status is a word first and a colour second.
- Text needs 4.5:1, borders of controls 3:1. A unit test checks every pair in the token file.
- A dark theme comes only with its own tested pairs.

## Density and layout

- Lists and tables carry the content. A card is used only for an object that a person moves or opens as a whole.
- Two densities: comfortable for students (row 48 px), compact for gradebook, review and administration (row 32 px). Both values are proposed.
- Text is aligned left, numbers right with equal-width digits. Nothing is centred except an empty state.
- Lines and space separate groups. No shadows on resting content. Radius is 4 px or less.
- Touch targets are at least 44 by 44 px on a phone, as in the approved prototypes.
- At 360 px the next lesson, the next deadline and the queue ticket are visible without scrolling.

## Tables

1. First column: the name a person knows. It stays visible when the table scrolls.
2. Filters are visible, sit above the table and live in the URL.
3. A row has one main action. Other actions are in a menu.
4. A plain HTML table is the default. The virtual grid starts at about 200 rows (proposed limit).
5. On a phone a table becomes a list with the same order of facts. It never shrinks.
6. A gradebook cell works from the keyboard and accepts a column pasted from a spreadsheet, with a preview.

## States and motion

Every screen has these states, each with its own text: loading, empty, error, stale, offline, no access. An empty state says what will appear and who creates it. A stale state shows the time of the data.

An answer has three visible states: saved on this device, saved on the server, refused with a reason.

Motion shows a change of place, for example a row that moves up in the queue: up to 200 ms (proposed), and none when the system asks for reduced motion. Pages do not animate on arrival.

## Words

- Say the fact and the next step: "Defence Thursday 14:20, room C1.104. You are 4th."
- A changed time stands above the old time, and the old one is crossed out.
- Use the word the university uses: week, midterm, retake, group.
- A risk signal is described by what was measured, its limits and innocent explanations. The words cheat, guilty and fraud do not occur.
- An error names what happened, what is safe and what to do: "Question 7 is not saved. Your other answers are safe. Retry."
- People see names. Ids appear only in a panel called technical details. Requirement numbers and service names never appear.

## Marks of generic AI design

The list comes from the [frontend-design skill](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) and blog authors. It is an opinion of practitioners. No study stands behind it, and it is still useful as a check.

| Area | Do not ship |
|---|---|
| Colour | purple to indigo gradient; near-black with one acid accent; cream with a serif and terracotta |
| Layout | centred hero with a small pill above the title; three equal icon cards; everything in rounded cards with one shadow |
| Type | Inter or Geist by habit; one coloured word in a title; capital micro-labels; monospace for small data |
| Icons | an icon beside every label; sparkles for anything with AI |
| Motion | fade and slide on every section |
| Words | seamless, powerful, unlock; invented statistics and quotes |

Avoiding the list does not make a design. Start from real content and one real reference.

## What is wrong with the present screens

| Seen in #63 to #66 | Change |
|---|---|
| Student, quiz and course appear as raw UUIDs | names from the BFF, see [architecture.md](architecture.md) |
| Every block is a white rounded card in a stack | lists, tables and one clear first fact |
| Each page has its own copy of the header, no navigation | one shell with navigation by role |
| One browser title for all pages | a title for each route |
| Input borders have 1.25:1, small texts 3.1:1 and 4.1:1 | tokens above; contrast check switched on |
| Evidence of a new type can appear as `[object Object]` | one view per risk type and a neutral view for unknown types |
| English text inside components | message files in three languages |

## Process

1. Write the content of the screen as plain text with realistic invented data in Kazakh, Russian and English.
2. Pick one or two references for this task from [references.md](references.md). Write down what is taken: structure, density, motion or wording.
3. Change or use tokens. They live in `web/DESIGN.md` (planned) in the [DESIGN.md format](https://github.com/google-labs-code/design.md): values in the front matter, reasons in the text. A build step makes CSS variables from it. Raw colour values in components fail the lint.
4. Build the screen in code with all its states.
5. Look at it in a browser at 360 px and 1440 px, at 200 % zoom, with the keyboard only, in Kazakh.
6. Compare with the table of marks above. Put screenshots in the pull request.

```yaml
---
name: Examory
colors:
  ink: "#1A1A1A"
  action: "#0B5C4A"
  now: "#FFD21F"
typography:
  body:
    fontFamily: Golos Text
    fontSize: 15px
---
```

`npx @google/design.md lint web/DESIGN.md` checks references and contrast. Pin the version of the package in `package.json`.

For the choice of the direction: five screens (home, course week, quiz, risk review, queue on a phone), three directions, both widths, one page to compare them. The owner writes down the choice and the reason.
