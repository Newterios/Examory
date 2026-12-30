# T-119 Similar code is shown with aligned lines and few false pairs per task

Owner: Yerdaulet. Phase: 5. Depends on: T-091, T-114, T-116. Size: L. YouTrack: LMS-168.

## Goal

After the deadline of a code task a teacher gets a short list of pairs whose own code is alike, with the lines side by side. Starter code and common solutions raise no signal, and a file that cannot be read has a visible state. Requirements: FR-365.

## Read

- `ml/integrity/code/algorithm.py` and `ml/integrity/code/results.md` (arrive with #38)
- `ml/integrity/code/to_risk_event.py` (arrives with #38)
- `documentation/ml/plan.md`, line L4
- `documentation/product/live-coding.md`
- `docs/03_architecture/events.md`, section `risk.plagiarism`

## Do

1. Benchmark in `ml/experiments/code_similarity/`: JPlag (GPL-3.0, run as a separate program), Dolos (`@dodona/dolos-lib`, MIT), own winnowing on tree-sitter tokens, the present Java lexer, and code embeddings as a second signal. Every threshold comes from validation.
2. Data: ConPlag (CC BY 4.0) and IR-Plag (Apache 2.0). Honest solutions of one problem from Project CodeNet only after its data licence is confirmed in the catalogue. Do not use BigCloneBench as proof of semantic similarity: a review found most of its weak pairs mislabelled ([arXiv 2505.04311](https://arxiv.org/abs/2505.04311)).
3. Choose by false pairs, because a class of 100 students has 4,950 pairs. The cutoff of #38 has a false-positive rate of 6.25 %, about 309 false pairs per assignment. Target: at most 5. Report by program length, language and degree of change. Keep embeddings only if they add recall at that limit.
4. Build the worker as a second detector of `integrity-scorer`. When `code.judged` or the end of the submission window arrives, wait until the personal deadlines of the task have passed, then compare once. A late submission is compared with the stored index.
5. Take sources from `coderun` by submission through an internal read route with an own service identity. The worker gets no route to `gradebook` and no hidden tests.
6. Always pass starter code and the reference solution as ignored fragments. Ignore a fragment found in more than a set share of the submissions. Take these files from the immutable task version.
7. Set a minimum evidence length in tokens. Today two one-line getters give a medium signal from one shared 5-token fingerprint. Give no signal for short tasks and for SQL.
8. Recover from broken code. Tree-sitter continues after an error. When too little of the file is parsed, send `ai.assessment_state` abstained with the reason.
9. Publish `risk.plagiarism` with target type `submission`: matched regions as code-point spans, matched token count, model name and version, evidence policy version. If `similarity` changes its meaning, follow the version rule of the contract; use version 2 if T-118 has already added it.
10. Compare submissions of parallel groups with the same task version. Compare the newest version of each student only, and never two versions of one author.
11. Give the aligned regions to the review screen through `integrity-review`, so T-121 can show matched lines with starter code in grey.
12. Store the policy (minimum length, share limit, threshold) per language with the measured false pairs beside it.

Edge cases: renamed variables, reordered functions, a file with only comments, two languages in one task, mixed line ends, a file that is 90 % starter code, generated code inside the submission.

## Done when

- [ ] Two submissions that share only the starter code give no signal (fails today).
- [ ] The two getters from step 7 give no signal, as a regression test.
- [ ] A file with an unterminated comment gets the state abstained and the teacher can see it.
- [ ] The report lists precision and recall on held-out data per language and false pairs per 100 students, with intervals, and names the chosen method with one reason.
- [ ] The measured number of false pairs is compared with the target of 5. Above it, the detector stays in shadow.
- [ ] Every span opens the right lines in both files, tested with tabs, CRLF and Cyrillic comments.
- [ ] Running the worker twice for one task creates no second signal.
- [ ] A test proves that the worker identity cannot read hidden tests or write a grade.

## Do not

- Do not compare during the open window, and do not show a student that a comparison runs.
- Do not send real student code to Modal. Names and numbers stand in comments.
- Do not build a detector for code written by AI.
- Do not link JPlag into our code. Its licence is GPL-3.0.
