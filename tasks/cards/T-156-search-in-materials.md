# T-156 A student finds a word inside the released files of a course

Owner: Yerdaulet. Phase: 3. Depends on: T-067, T-069, T-075. Size: M. YouTrack: LMS-146.

## Goal

A student types a word and gets the course file and the page where it stands. A file that is not released, or belongs to a foreign course, is never found. Requirements: FR-242.

## Read

- `documentation/architecture/files.md` (section "Derivatives")
- `documentation/product/exams.md` (section "Content lock")
- `documentation/security/access.md`
- `documentation/engineering/performance.md`
- `tasks/cards/T-069-search.md` (steps 2 to 9)

## Do

1. Add the kind `material_page` to the search of T-069: file, page, language, text, run, `visible_from`, hash of the source. Extend the CHECK on `kind` and the list of allowed sources in its test.
2. Take the text from the derivatives `text` and `ocr_text` of T-067 through an internal route that gives out files with purpose `material` only. A submission, a certificate or a comment has no way into the index.
3. Index in a River job when a material is published or its file becomes ready. A new version, a withdrawal, a deletion and a changed release time update or remove the rows in the same job run.
4. Rights are those of T-069: run membership and `visible_from` in the query, then OpenFGA for the returned ids. No total count.
5. During an open attempt or a supervised exam the text of this course is closed. Use the check of T-096 if it is on main. Otherwise add this route to its list in the card T-096.
6. An answer has course, title, page number and a short excerpt with the word marked. Text that a machine read from a scan says so. A click opens the viewer at this page.
7. Web: a search field on the course page of T-075 and a group "In files" in the search of the page header (T-073).
8. Add 10 queries for each language to the test set of T-069, with inflected Kazakh and Russian words and one word that stands only in a scan.
9. Measure with synthetic data of 400 runs with 30 files of 40 pages each (design values). Write p95 and the share of found queries into the performance page. If a trigger in `documentation/architecture/overview.md` is true, write a decision record and stop; do not add another engine here.

## Done when

- A word inside a PDF gives the file and the right page. It fails today, because no text of a file is indexed.
- One second before the release time the word gives nothing, and one second after it the page. The file of a foreign run gives nothing.
- After the withdrawal of a material the next query finds nothing of it.
- A marker word in a submission, a comment and a certificate is found by nobody.
- With an open attempt in this course the student gets no page of it, and pages of other courses are still found.
- The numbers for p95 (target 300 ms) and for the queries of each language are recorded with hardware and commit.

## Do not

- No answers written by a language model; that is the tutor in T-152.
- No copies of material on storage abroad; that is a part of T-151.
- Do not index submissions, also not for teachers.
- Do not store the search text of a person.
