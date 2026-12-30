# T-071 Three design directions on real screens, the owner picks one

Owner: Syrym. Phase: 3. Depends on: T-070. Size: M. YouTrack: LMS-121.

## Goal

The owner opens one page, compares three working directions on five screens and chooses one. The choice and its reasons are written in `documentation/web/design.md`, so T-072 can turn it into tokens and components.

## Read

- `documentation/web/design.md` (direction "the timetable is the interface", table of generic marks, process)
- `documentation/web/references.md`
- `documentation/product/defence-queue.md` and `documentation/product/exams.md` for the content of two of the screens
- `.agents/skills/design-web-screen/SKILL.md`
- `docs/04_uml/prototypes/README.md` (approved prototypes on main)

## Do

1. Write the content first, as one typed data file with invented people, courses, rooms and dates in Kazakh, Russian and English. Include long Kazakh names, a moved lesson, a missed deadline, an empty day and an unknown type of evidence. Every direction uses this same file.
2. Build five screens in code, for each direction:
   - student home: next lesson, what is due, what is late;
   - course week: week list with materials, assignment, quiz and room;
   - quiz: one question, time left, saved and unsaved answer;
   - risk review: student's work, evidence, expected range, limits, innocent explanations, decision with a reason;
   - defence queue on a phone: own number, people ahead, expected time as a range, room.
3. Make the directions differ in structure, density, type and one signature element. A change of colour alone is not a direction. One of them is "the timetable is the interface" with the week ruler and the proposed tokens of `design.md`.
4. For each direction write a short record: two or three references from `references.md`, what was taken (structure, density, motion or wording), typefaces with Kazakh coverage and licence, palette with calculated contrast, the signature element, and its weak point.
5. Put the directions under `web/apps/app/src/app/design/[direction]/[screen]`, available only when `DESIGN_PREVIEW=1`, and one index page with all screens side by side at 360 px and 1440 px.
6. Correct known errors of the proposal:
   - yellow `#FFD21F` on white has a contrast of 1.45:1. Draw the line for "now" in ink, use yellow only as a fill behind text, and add the word "now";
   - Golos Text and Literata have digits of different width. Set `font-variant-numeric: tabular-nums` for times, points and queue numbers.
7. Check each direction against the table "Marks of generic AI design", at 200 % zoom, with the keyboard and with Kazakh texts. Write what failed.
8. Show the page to the owner and ask for one choice. The decision belongs to the owner. An agent does not choose for them.
9. Record the result in `documentation/web/design.md`: chosen direction, date, reasons, what is taken from the other two, and which statements about the approved prototypes no longer hold. Remove the two rejected directions from the code and keep their screenshots in the pull request.

## Done when

- With `DESIGN_PREVIEW=1` the index shows 15 live screens, and each one opens alone at 360 px and at 1440 px. Today no such page exists.
- Without the variable `/design` answers 404. A test covers this.
- axe reports no violation on the 15 screens, contrast included.
- Each direction has its record with links and the words "taken from".
- No screen shows a UUID, a requirement number, a service name or a mark from the table.
- `documentation/web/design.md` names one direction as chosen, with the owner's reasons and the date. If the owner has not answered, the task stays open.

## Do not

- No shared component library and no Storybook: that is T-072.
- No real data, no real student or teacher names, no photograph of a person.
- Do not copy logos, icons, texts or code from a reference.
- Do not restyle the existing screens of #63 to #66.
- A risk signal is never red and never shown as a dial or a percentage of guilt.
