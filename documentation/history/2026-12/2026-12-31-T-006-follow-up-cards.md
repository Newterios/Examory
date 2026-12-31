# 2026-12-31 T-006 Follow-up cards

Branch: `T-006-security-cards`. Pull request: none yet. Author: Aitbek.

## Result

The follow-up work of T-006 is on the board. T-158 is new, and some cards have more exact checks. No service code changed.

## Changes

- `tasks/`: new card T-158 in phase 1 after T-008, T-037 depends on it, checks in existing cards made more exact

## Decisions

- One new card, because one session can do this work in `auth` and the shared token check. Several small cards would touch the same files.
- T-158 is in phase 1. No task of the M4 demo waits for it, and it can start as soon as T-008 is merged.
- T-037 depends on T-158, because it retires `auth`.

## Checks

| Command | Result |
|---|---|
| `node scripts/ai/check.mjs` | passed |

## Left open

- T-158 has no issue in YouTrack.
