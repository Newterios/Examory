---
name: improve-performance
description: Measure and improve speed, memory or capacity of an Examory service, query, consumer, page or upload, or prepare for the exam-start peak. Use when something is slow, before a load test, or when a change touches a hot path.
---

# Improve performance

1. **Number first.** Take the budget from `documentation/engineering/performance.md`. Measure the present state with the same data volume and load you will use afterwards. Write down machine, data, load, p50, p95, p99. Without a before there is no improvement.
2. **Find the one limit.** Look at the whole path: client, edge, gateway, service, lock, query, network, disk. Tools: `EXPLAIN (ANALYZE, BUFFERS)` and `pg_stat_statements`, Go `pprof` and `-race`, traces, the browser performance panel, consumer lag.
3. **Change one thing.** In this order: do not do the work, do it once, do it later, do it in batches, make it cheaper, add capacity. A cache comes last and has an owner, a key, a lifetime and a way to go stale safely. Never cache another person's data or anything about a running exam.
4. **Measure again** under the same conditions, also the neighbours: a faster read that slows writes at the exam start is a loss.
5. **Keep it.** Add a benchmark, a query-count test or a budget in CI, and write numbers into the history entry. Take the change back when the gain is inside the noise.

Usual suspects here: a call to another service inside a transaction, one row per question in a loop, lists without a limit, a shared rate-limit zone, a consumer that handles one event at a time, waterfalls of requests in the client.

| Need | Open |
|---|---|
| PostgreSQL | `.agents/library/backend/postgres-best-practices/SKILL.md` |
| Go concurrency | `.agents/library/backend/golang-concurrency/SKILL.md` |
| load test | `.agents/library/testing/k6/SKILL.md` |
| page load | `.agents/library/performance/debug-optimize-lcp/SKILL.md`, `.agents/library/performance/chrome-devtools-cli/SKILL.md` |
| React and Next.js | `.agents/library/web/vercel-react-best-practices/SKILL.md` |
| performance regression with an unknown cause | `.agents/library/testing/diagnosing-bugs/SKILL.md` |
