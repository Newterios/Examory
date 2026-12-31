# T-050 A registrar builds a trimester calendar with weeks, holidays and moved days

Owner: Yerdaulet. Phase: 2. Depends on: T-033. Size: M. YouTrack: LMS-100.

## Goal

A registrar creates and approves one calendar per trimester, degree and year of study. Every date has a kind and a week number, and a planned moved day shows what it touches before it is saved.

## Read

- `documentation/product/academic-model.md`, sections "The objects" and "Tables and constraints"
- `documentation/architecture/decisions/ADR-010-academic-core.md`
- `documentation/architecture/decisions/ADR-002-modular-core.md`
- `documentation/engineering/testing.md`

## Do

1. Work in module `academics` of core: `services/core/internal/academics` with `domain`, `app` and `adapters`. Requirements: FR-68 to FR-70 in `documentation/product/requirements/academic.md`.
2. Add a migration in schema `academics`:
   - `term`: academic year, ordinal, kind `regular` or `summer`.
   - `holiday`: date, kind `public`, `transferred`, `religious` or `university`, `source_url NOT NULL`.
   - `calendar`: term, audience (degree and year of study), version, time zone, start, end, state `draft`, `approved` or `superseded`, number of the approving document.
   - `calendar_day`: calendar, date, kind `teaching`, `non_working`, `exam`, `fx_retake` or `break`, `week_no`, `follows_weekday`, holiday. Primary key (calendar, date). A CHECK refuses a teaching day with a holiday.
   - `bell_schedule` and `bell_slot`: shift, ordinal, local start, minutes.
3. Write the holiday list as a data file, `services/core/internal/academics/data/holidays.kz.csv`, one source link per row. It must hold:
   - the state days of the [holiday law](https://adilet.zan.kz/rus/docs/Z010000267_): 1 and 2 January, 8 March, 15 March (Constitution Day since 1 July 2026), 21 to 23 March, 1, 7 and 9 May, 6 July, 16 December;
   - 25 October, which is a national holiday;
   - 7 January and the first day of Kurban Ait, days off by article 84(5) of the [Labour Code](https://adilet.zan.kz/rus/docs/K1500000414). The date of Kurban Ait changes each year, so each year is its own row with its own source.
4. Apply the rule that a holiday on a weekend moves the day off to the next working day (article 5 of the holiday law). 21 March 2027 is a Sunday, so the test calendar needs the row for the moved day. Days that the state moves by decision are rows of kind `transferred`, never computed.
5. Write the generator as a pure function: start date, number of weeks and holidays in, day rows out. The number of weeks (10 today) and the lesson length (50 minutes) are data of the calendar. A second run gives the same rows.
6. Support `follows_weekday`: a Saturday with value 1 uses the timetable of Monday.
7. Guard the states with one Go function and one trigger that fires on INSERT and UPDATE. A direct INSERT of an approved calendar and an edit of an approved one are both refused. A change after approval creates the next version.
8. Add the endpoints under `/api/academics/v1`: create, read and approve a calendar; `POST /calendars/{id}/days/plan` returns the changed days, the touched objects and a hash; `POST /calendars/{id}/days/apply` takes this hash and refuses when the plan is old (409).
9. Define the port `DayImpact` for the plan. This task returns days and weeks. T-052 adds lessons, T-054 deadlines and T-060 defence sessions behind the same port.
10. At start check that `Asia/Almaty` is UTC+5 on 2 March 2024. With time zone data older than 2024a the service must stop with a clear message.
11. Publish `calendar.approved` on `lms.schedule` through the outbox. Follow `.agents/skills/change-contract/SKILL.md` for the schema. Only the registrar role may write, every signed-in user may read an approved calendar.

## Done when

- `POST /api/academics/v1/calendars` answers 201 for a registrar and 403 for a teacher. It fails today, because no calendar code exists.
- The test calendar of spring 2027 has no teaching on 8 March, 15 March, 21 to 23 March and the moved day after them.
- A test fails when a row of the holiday file has no source link.
- SQL tests refuse: a teaching day on a holiday, a second row for one date, an INSERT of an approved calendar, an edit of an approved one.
- `days/apply` with an old hash answers 409 and changes no row.
- The service exits with an error when it runs with time zone data that puts `Asia/Almaty` at UTC+6.
- `make check` and `make infra && make integration` pass.

## Do not

- No lessons, series or rooms: T-052. No screens: T-090.
- Do not copy dates from an unofficial site, and do not write the holiday dates into code.
- Do not use the change-set module, it arrives with T-055 and then takes over the plan and apply step.
