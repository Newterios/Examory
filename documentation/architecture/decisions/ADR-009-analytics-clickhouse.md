# ADR-009: ClickHouse for analytics

Read this when you work on dashboards, metrics, the analytics consumer or its storage.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. Open pull request #67 stores projections in MongoDB; #68 adds the metric engine and prototype dashboards.

## Context

The approved decision D3 gives MongoDB to analytics and notifications. In the open pull requests only analytics uses it: notifications (#54) went to PostgreSQL. The questions of a teacher are scans and aggregates over many events: a group, a week, an item, a variant. Research estimates about 18 million quiz events a year, and client telemetry adds more.

## Decision

- ClickHouse replaces MongoDB as the analytics store.
- It is filled from Kafka by the ClickHouse Kafka Connect sink, with `event_id` as a second guard against duplicates.
- Teachers and students reach it only through `analytics-api`. Each query is limited to the courses and groups of the caller.
- ClickHouse is a copy. It can be deleted and rebuilt from Kafka and snapshots. It is never the source for a grade, an attendance record or admission.
- The formulas and tests of #68 are kept and moved to the new store. This record does not change the language of `analytics-api`; decision D3a (Node.js) still stands.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| MongoDB, as in #67 | Aggregation over raw events is not its strength, and it would be one more database for one consumer |
| PostgreSQL only | An honest option for the first year at the estimated volume. Client telemetry and item statistics decide against it |
| Dashboards that read the service databases | Breaks the ownership of data and loads the exam database |
| Hosted analytics | Personal data would leave Kazakhstan |

## Consequences

- One new product to operate, back up and upgrade, and one removed.
- Syrym rewrites the storage layer of #67. Other fixes for that pull request are listed in [pull-requests.md](../../state/pull-requests.md).
- Merge engines in ClickHouse remove duplicates late. Queries have to be correct before that happens.
- Deleting one person's data is a slow operation there. Tables hold ids without names, and retention works by partitions.
- The exactly-once mode of the sink has not been tested with a lost node. That test comes before use.

## When to revisit

If the first real course shows that PostgreSQL answers every dashboard within its budget (1 second at p95, target) and no telemetry is collected, drop ClickHouse.

Related: [analytics.md](../../product/analytics.md), [data.md](../data.md).
