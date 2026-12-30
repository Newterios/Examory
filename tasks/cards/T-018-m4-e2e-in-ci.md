# T-018 The M4 scenario and its refusals run in CI in a real browser

Owner: Aitbek. Phase: 0. Depends on: T-014, T-015, T-016. Size: L. YouTrack: LMS-67 (related: LMS-43, LMS-44).

## Goal

CI starts all containers of the M4 path. Playwright signs in as student and teacher and walks from the course to the decision. Refusal tests cover foreign courses, foreign attempts, a deactivated user and an admin who opens evidence. A ZAP baseline scan looks at the same stack.

## Read

- `services/grading/integration/m4_e2e_test.go` (the scenario on API level, with the simulation clock)
- `.github/workflows/ci.yml`, `Makefile` (targets `m4` and `e2e`)
- `documentation/engineering/testing.md`
- `documentation/security/access.md`
- `documentation/security/private/T-018.md` (local file, ask Aitbek when it is missing)

## Do

1. Add `web/playwright.config.ts` and `web/e2e/`. Add Playwright as a dev dependency of `web/` with a pinned version. One browser (Chromium), trace and screenshot only on failure, no automatic repeat of a failed test.
2. Target `make e2e-web`: secrets, model, then `auth courses quizzes grading anomaly-scorer gateway web` without `docker-compose.research.yml`, then `scripts/seed-demo.mjs --new-quiz` of T-016, then Playwright. If `web/Dockerfile` of T-017 is not in main yet, start the client with `npm run build && npm start` and `EXAMORY_GATEWAY_URL=http://localhost:8000`.
3. Open `http://localhost`, never `http://127.0.0.1`. The refresh cookie is `Secure`, and the browser accepts it over HTTP only for `localhost`.
4. `m4.spec.ts`, real clock:
   - two students sign in in separate contexts, open `/courses`, the course and the quiz;
   - both answer all 20 questions with about 0.7 to 0.9 s per question, choose the same options and submit within 5 s of each other;
   - the result page appears and a reload shows the same result;
   - the teacher opens `/risks`, sees a signal for each of the two attempts within 60 s, opens one, sees the table of answer times and the note that signals are not calibrated;
   - the teacher confirms one with a reason and dismisses the other. A second decision is refused;
   - the score of both students before and after the review is equal.
5. If the demo model does not flag these attempts, change the scripted behaviour or report the finding. Never lower a threshold for the test.
6. `refusals.spec.ts` uses the request API with real tokens. One table with role, call and expected answer:
   - no token: 401 on each of the four services;
   - student of the second group: course, quiz and start of an attempt give 404;
   - student B on the attempt of student A (read, answer, submit): 404;
   - student on `GET /api/grading/v1/risks` and `/risks/{id}`: 403;
   - second teacher: signal, its review and the quiz of the first teacher give 404, the list is empty;
   - admin on `GET /api/grading/v1/risks/{id}`: 403 or 404 and no evidence in the body, and a review is refused;
   - deactivated student (`PATCH /api/auth/v1/users/{id}`): login and refresh are refused. Add the check described in the private note.
7. Service `anomaly-scorer` stopped: the quiz can be submitted, the score is shown, and the signal appears after the scorer starts again. This proves NFR-12 for the browser path.
8. CI job `m4-browser`: needs the Go and web jobs, caches the image layers and browser, uploads the trace on failure, prints the logs of all services on failure. Keep the job `make m4 && make e2e`, it checks redelivery and event schemas.
9. ZAP baseline (passive) against the web address and the API address of the same stack, image pinned by digest. File `.zap/rules.tsv` lists each accepted alert with a reason. A new alert of level medium or higher fails the job.
10. Write the run into the acceptance table of `documentation/engineering/testing.md`: AC-1, AC-3, AC-8, NFR-5, NFR-12 with the parts that are covered and the parts that are not.

## Done when

- `make e2e-web` passes on a clean clone. Today there is no Playwright test in the repository.
- Ten runs in a row in CI pass without a retry.
- A deliberate break is caught: remove the course check in `services/grading/internal/app/scope.go` locally and `refusals.spec.ts` fails.
- The job is a required check of `main`.
- The ZAP report is stored as an artifact, and no alert of level medium or higher is open without a written reason.

## Do not

- Do not use the simulation clock or direct service ports in the browser tests.
- No load test here (T-026) and no active attack scan (T-139, T-140).
- Do not add fixed sleeps. Wait for a visible state.
- Do not print tokens or passwords in logs and traces.
