"""Readiness rule for scoring a submitted attempt.

The frozen feature pipeline (ml/anomaly/features.py) compares an attempt with
peers of the same group, quiz and variant whose submissions lie within +-5 s
of event time.

Readiness is governed solely by processing time: an attempt becomes ready once
``received_at + 5 s + lateness`` has passed. Using a global event-time
watermark across all groups allowed an unrelated group's event (or a future
timestamp) to mark an attempt ready before its own peers arrived; that path
was removed in T-007. A timeout can arrive up to 7 s late (2 s grace + 5 s
sweeper interval), so ``lateness`` defaults to 8 s.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

PEER_WINDOW = timedelta(seconds=5)


@dataclass(frozen=True)
class Readiness:
    ready: bool
    reason: str  # "lateness" | "waiting"


def is_ready(submitted_at: datetime, watermark: datetime | None, received_at: datetime,
             now: datetime, lateness: timedelta) -> Readiness:
    """All datetimes must be timezone-aware UTC. ``watermark`` is ignored."""
    for value in (submitted_at, received_at, now) + ((watermark,) if watermark else ()):
        if value.tzinfo is None:
            raise ValueError("timezone-aware datetimes required")
    if now >= received_at + PEER_WINDOW + lateness:
        return Readiness(True, "lateness")
    return Readiness(False, "waiting")
