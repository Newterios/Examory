---
paths:
  - "analytics/**"
---

# Analytics

- Every route needs a signed token and the same access rules as the core: a student sees their own data, a teacher the assigned groups.
- Payload types follow `docs/03_architecture/schemas/`. Unknown versions are rejected and kept with topic, partition, offset and `event_id`.
- A new consumer group reads from the beginning. Projections can be rebuilt from events at any time.
- Times are dates, not strings. Missing data is shown as missing, never as zero or as a fixture value.
- Learning support labels and integrity signals never appear in one list or one colour.
- Tests run against the real store, not only against the in-memory one.
