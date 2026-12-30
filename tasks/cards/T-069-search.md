# T-069 Search finds courses, people and rooms in three languages

Owner: Aitbek. Phase: 2. Depends on: T-040, T-052. Size: M. YouTrack: LMS-119.

## Goal

One search answers in Kazakh, Russian and English and returns only what the viewer may open. Its quality and speed are measured with a fixed set of queries.

## Read

- `documentation/architecture/decisions/ADR-002-modular-core.md`
- `documentation/architecture/decisions/ADR-007-authorization.md`
- `documentation/security/access.md`
- `documentation/architecture/data.md`
- `documentation/engineering/performance.md`

## Do

1. Create `services/core/internal/search` with a port `Search(ctx, viewer, query, kinds, cursor)` and one PostgreSQL implementation, own schema and role. Other code sees only the port, so another engine can replace it.
2. Table `search_document`: kind `course`, `person`, `room` or `material`, object id, language, title, short text, scope (public, run, group), `visible_from`, source revision, `tsvector` and normalised text for trigrams. One row per object and language.
3. Fill it from module interfaces and their changes in the same process, never by reading tables of another schema. A rebuild command creates all rows again, and a nightly job compares counts and revisions with the owners. A row with an older revision never replaces a newer one.
4. Text processing: `pg_trgm` for typing errors and parts of words; the configurations `russian` and `english` for full text; `simple` for Kazakh, because PostgreSQL has no Kazakh stemmer in its list. Normalise case, spaces and Unicode form. Keep Kazakh letters and add a second form in which each is folded to its Russian neighbour, so that a query typed on a Russian keyboard finds the word.
5. Course codes, group codes and room numbers match exactly or by prefix and come first. Then full text, then trigrams above a threshold that the test set decides.
6. Rights: filter in the query by the scopes of the viewer, then check the returned ids with OpenFGA. Paging must not reveal hidden results: no total count, and the cursor is bound to viewer and query. If OpenFGA does not answer, return 503.
7. People: a student finds teachers of own courses and members of own groups, a teacher finds students of own groups, a registrar everybody in own scope. Return name and role, never e-mail, student number or phone. The rule table is a test fixture that the owner reviews in the pull request.
8. A material is found only after `visible_from` and only by members of the run. A draft course is found by its staff only. When a person loses a membership, the next query no longer finds the content.
9. Never index: grades, points, signals, evidence, attendance, excuse requests, orders, certificates, questions, submissions, comments. The table has a CHECK on `kind`, and a test over the code of the indexer lists the allowed sources.
10. Endpoint `GET /api/search/v1?q=&kind=&limit=&cursor=`. Query length 2 to 100 characters, a limit per user, a statement timeout. Log length and kind of a query, never its text.
11. Write the test set `services/core/internal/search/testdata/queries.yaml`: at least 30 queries for each language with invented names, courses and rooms, typing errors, mixed languages and wrong keyboard layouts, each with the expected first results. Report the share of queries with the expected result among the first five for each language.
12. Measure the response time with synthetic data: 20,000 people, 400 runs, 60,000 lessons and their rooms. Check the plans with `EXPLAIN (ANALYZE, BUFFERS)`.
13. Write the triggers for another engine into the performance page: p95 above 300 ms, or the Kazakh queries fail. T-156 measures again when the text of files is indexed. State which of them are true after the measurement.

## Done when

- The query set runs in CI and prints one relevance number per language. It fails today, because no search exists.
- p95 with the synthetic data is recorded in `documentation/engineering/performance.md` with machine, data size and date. Target: under 300 ms.
- A student cannot find a draft course, a material of a foreign run, an unreleased material or a person outside the rule table; each case is a test with two students.
- The test of allowed sources fails when somebody adds a grade, signal or certificate to the indexer.
- After a removal from a group the next query of this student finds nothing of the run.
- The rebuild gives the same rows as the running index.
- The same query for two viewers with different rights gives no hint that hidden results exist.

## Do not

- No OpenSearch, Meilisearch or other new store. No semantic search and no language model.
- No text of uploaded files: T-156. No search field in the page header: T-073.
- Do not store search queries of a person.
