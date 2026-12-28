# Design references

Read this when you start a screen and need a real product to learn from.

A reference teaches structure: what comes first, how dense it is, which words it uses, what a click does. Never copy logos, pictures, icons, fonts under a paid licence, texts or code. Some of the products below are open source under licences that do not fit an MIT project.

How to use the page: choose the row for your screen, open one or two links, look at them at phone and desktop width, and write in the pull request what you took and from where.

On 28 December 2026 every link answered, except Siteinspire, which limited automated requests. "Account" means that the useful part is behind a sign-in. What the table says about those parts comes from public pages and general product knowledge, so look again before you rely on it.

## Product parts

| Part | Site | What to learn | Account |
|---|---|---|---|
| Landing | [Recurse Center](https://www.recurse.com) | one plain sentence says what it is, then photographs of the real place | no |
| Landing | [Ableton Learning Music](https://learningmusic.ableton.com) | the first screen is the working thing. Ours can show one sample risk signal with its evidence and limits | no |
| Landing | [GOV.UK](https://www.gov.uk) | search and task words before branding | no |
| Home | [Things](https://culturedcode.com/things/) | a day as a short list with calm type | no |
| Home | [NUSMods](https://nusmods.com) | a separate Today view, the academic week in the header | no |
| Dashboard | [Plausible live demo](https://plausible.io/plausible.io) | one main chart, lists with bars behind the text, no decorative cards | no |
| Dashboard | [Our World in Data](https://ourworldindata.org) | a chart title that states the finding | no |
| Course page | [CS 61A](https://cs61a.org) | week table with typed items, the due date inside the item, "Jump to today" | no |
| Course page | [CS231n schedule](https://cs231n.stanford.edu/schedule.html) | one table: date, topic, materials, deadlines | no |
| Course page | [Missing Semester](https://missing.csail.mit.edu) | text first, almost no frame around it | no |
| Timetable | [NUSMods timetable](https://nusmods.com/timetable/sem-2) | days as rows, hours as columns, a line for now, a vertical mode for phones | no |
| Calendar | [Notion Calendar](https://www.notion.com/product/calendar) | dense week view where colour names the calendar | yes |
| Booking | [Cal.com](https://cal.com) | choose a day, then a free time; the time zone is always visible | for own events |
| Assignment | [Exercism task](https://exercism.org/tracks/go/exercises/two-fer) | task text left, one clear start action right | to submit |
| Assignment | [GOV.UK task list](https://design-system.service.gov.uk/patterns/complete-multiple-tasks/) | steps with a status each: submit, defend, get the grade | no |
| Rubric, grading | [Gradescope](https://www.gradescope.com) | number keys choose rubric items; a changed point value updates every work with that item. We add a preview and a record in the ledger | yes |
| Quiz | [Bluebook](https://bluebook.collegeboard.org) | device check and practice before the day | yes |
| Quiz | [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/) and [check answers](https://design-system.service.gov.uk/patterns/check-answers/) | one question per page, then a list of all answers with a change link | no |
| Quiz | [Monkeytype](https://monkeytype.com) | everything except the task disappears while you work | no |
| Code task | [Compiler Explorer](https://godbolt.org) | panes the user arranges; a privacy notice that begins with a short version | no |
| Code task | [Go Playground](https://go.dev/play/) | very few buttons and a visible hint that Esc leaves the editor | no |
| Code task | [Svelte tutorial](https://svelte.dev/tutorial/svelte/welcome-to-svelte) | readable text beside files, editor and result | no |
| Code task | [Stepik](https://stepik.org) | types of automatically checked tasks, step by step, in Russian | for most courses |
| Risk review | [Dolos](https://dolos.ugent.be) | similarity as pairs, matched code side by side | no |
| Risk review | [Stripe Radar reviews](https://docs.stripe.com/radar/transaction-reviews) | a person judges what automation found; list and detail are separate | docs open, product yes |
| Risk review | [Sentry issue details](https://docs.sentry.io/product/issues/issue-details/) | trend on top, evidence in the middle, activity at the side | docs open, product yes |
| Review list | [Go pull requests on GitHub](https://github.com/golang/go/pulls) | one line per item, quiet status marks, filters | no |
| Gradebook | [Datasette](https://latest.datasette.io/fixtures/facetable) | every filter is in the URL, export is always present | no |
| Gradebook | [AG Grid demo](https://www.ag-grid.com/example/) | pinned columns, keyboard use, smooth scroll over many rows | no |
| Gradebook | [Grist templates](https://www.getgrist.com/templates/) | choosing a row changes the detail beside it | to edit |
| Defence queue | [Oslo airport departures](https://www.avinor.no/en/airport/oslo/flight-times/) | time, item and status in one table; the new time above the crossed-out one; time of the last update | no |
| Defence queue | [Queue@Illinois](https://queue.illinois.edu) | a queue made for course staff and students | yes |
| Defence queue | [Flighty](https://flighty.com) | a delay is told early and in plain words | yes |
| Rebooking | [Calendly](https://calendly.com) | choose, confirm and move without writing a message | for own events |
| Campus map | [NavigaTUM](https://nav.tum.de/en) and its [room page](https://nav.tum.de/en/room/5602.EG.001) | search first; a room page with code, floor, address and "suggest a change" | no |
| Campus map | [indoor=](https://indoorequal.org) | a floor switch over open map data | no |
| Campus map | [MIT campus map](https://whereis.mit.edu) | building numbers printed on the buildings | no |
| Administration | [Oxide console preview](https://console-preview.oxide.computer) | short tables, status as a word plus colour, a public demo with invented data | no |
| Administration | [Grafana Play](https://play.grafana.org) | folders and rights at a larger scale | no |
| Documentation | [Diataxis](https://diataxis.fr) | tutorial, how-to, reference and explanation are separate | no |
| Documentation | [Stripe docs](https://docs.stripe.com) | links by task, page available as Markdown | no |
| Documentation | [uv](https://docs.astral.sh/uv/) | the first screen shows a command and its result | no |
| Phone | [Transit](https://transitapp.com) | large numbers; the next departure is the interface | no |
| Phone | [NHS App](https://www.nhs.uk/nhs-app/) | large text and plain words for every age | for the app |
| Telegram Mini App | [Mini Apps documentation](https://core.telegram.org/bots/webapps) | theme values, safe areas, back button | no |

## Poor models for us

| Pattern | Reason |
|---|---|
| Course cards with stock pictures | hide dates and tasks |
| Red alarm dashboards and percentage dials for risk | read as a verdict, which the product forbids |
| A card per student in a gradebook | makes comparison impossible |
| A coloured rubric matrix wider than the screen | unreadable on a phone |
| Tiles with icons as an administration home | one extra click before every task |
| A dark copy of a desktop IDE for beginners | hides the task text and the test result |
| A desktop sidebar squeezed behind a menu button | the next lesson is two taps away |
| Default theme of a documentation or component kit | looks like every other site |

## Galleries and pattern libraries

Search by task: reschedule, empty state, bulk edit, conflict. Searching by style brings decoration.

| Need | Source | Account |
|---|---|---|
| Behaviour of a component | [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/patterns/), [Component Gallery](https://component.gallery), [Inclusive Components](https://inclusive-components.design) | no |
| Forms, long tasks, plain words | [GOV.UK Design System](https://design-system.service.gov.uk), [NHS design system](https://service-manual.nhs.uk/design-system) | no |
| Complete flows of real products | [Mobbin](https://mobbin.com), [Page Flows](https://pageflows.com), [Refero](https://refero.design) | yes, check free limits and price before use |
| Whole sites | [Siteinspire](https://www.siteinspire.com), [Minimal Gallery](https://minimal.gallery), [Dead Simple Sites](https://deadsimplesites.com) | no |
| Typefaces in use | [Fonts In Use](https://fontsinuse.com), [Typewolf](https://www.typewolf.com) | no |

Concept shots that never became a product are not references: nobody has used them with real data.

Checked and left out on 28 December 2026, because the site refused our automated check: SBB, TfL status, Realtime Trains, Schiphol, 2GIS, Lichess training, Land-book. They may be good. Open them by hand before you use them.

## Record in the pull request

| Field | Example |
|---|---|
| Screen | course week |
| Reference | CS 61A |
| Taken | typed items inside a week row, "Jump to today" |
| Changed | group differences and defence slots added, own type and colours |
