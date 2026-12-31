"""Core of the anomaly scorer, independent of Kafka (tested with fakes)."""
from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Protocol

import psycopg

from .schema import EventValidator
from .scoring import Outcome, Scorer
from .store import OutboxRow, Pending, Store
from .watermark import is_ready

RISK_TOPIC = "ai.risk"
QUIZ_TYPES = {"quiz.started", "quiz.answered", "quiz.submitted"}
MAX_EVENT_BYTES = 64 * 1024
MAX_SYNCHRONOUS_WITH = 500
RETRY_BASE_SECONDS = 5
RETRY_MAX_SECONDS = 300

log = logging.getLogger("anomaly.processor")


class Publisher(Protocol):
    def publish(self, rows: list[OutboxRow]) -> list[str]:
        """Publish rows; return the risk_ids the broker acknowledged."""


@dataclass
class Stats:
    stored: int = 0
    duplicates: int = 0
    ignored: int = 0
    rejected: int = 0
    flagged: int = 0
    scored: int = 0
    not_scorable: int = 0


def parse_time(value: str) -> datetime:
    t = datetime.fromisoformat(value)
    if t.tzinfo is None:
        raise ValueError("occurred_at without timezone")
    return t


class Processor:
    def __init__(self, store: Store, scorer: Scorer, validator: EventValidator, lateness: timedelta) -> None:
        self.store, self.scorer, self.validator, self.lateness = store, scorer, validator, lateness
        self.stats = Stats()

    def handle(self, raw: bytes) -> str:
        """Ingest one Kafka record value. Never raises for bad input: invalid
        records are logged (dead-letter log) and acknowledged."""
        if len(raw) > MAX_EVENT_BYTES:
            return self._reject("record too large", None)
        try:
            env = json.loads(raw)
        except (ValueError, UnicodeDecodeError):
            return self._reject("not JSON", None)
        if not isinstance(env, dict):
            return self._reject("not a JSON object", None)
        if env.get("event_type") not in QUIZ_TYPES:
            self.stats.ignored += 1
            return "ignored"
        errors = self.validator.errors(env)
        if errors:
            return self._reject("schema: " + "; ".join(errors[:3]), env)
        if env["event_type"] == "quiz.submitted" and not env["context"].get("group_id"):
            return self._reject("missing context.group_id", env)
        try:
            occurred = parse_time(env["occurred_at"])
        except ValueError:
            return self._reject("bad occurred_at", env)
        try:
            inserted = self.store.add_event(env, occurred)
        except (psycopg.errors.DataError, psycopg.errors.IntegrityError) as exc:
            return self._reject(f"db {type(exc).__name__}", env)
        if inserted:
            self.stats.stored += 1
            return "stored"
        self.stats.duplicates += 1
        return "duplicate"

    def _reject(self, reason: str, env: dict[str, Any] | None) -> str:
        self.stats.rejected += 1
        log.warning("event rejected", extra={"reason": reason[:300],
                                             "event_id": (env or {}).get("event_id"),
                                             "event_type": (env or {}).get("event_type")})
        return "rejected"

    def score_ready(self, limit: int = 50) -> int:
        """Score every pending attempt whose processing-time readiness holds."""
        now = self.store.now()
        done = 0
        for p in self.store.pending(limit):
            readiness = is_ready(p.submitted_at, None, p.received_at, now, self.lateness)
            if not readiness.ready:
                continue
            try:
                cohort = self.store.cohort_events(p.group_id, p.quiz_id)
                outcome = self.scorer.score(p.attempt_id, cohort)
            except psycopg.OperationalError as exc:
                self._defer(p, now, exc)
                log.warning("temporary database error; attempt deferred",
                            extra={"attempt_id": p.attempt_id, "error_type": type(exc).__name__, "tries": p.tries + 1})
                continue
            except psycopg.Error:  # concerns every attempt: stop, the container starts again
                raise
            except (ValueError, TypeError, KeyError, LookupError, ArithmeticError) as exc:
                err_type = type(exc).__name__
                log.warning("scoring failed", extra={"attempt_id": p.attempt_id, "error_type": err_type})
                outcome = Outcome("not_scorable", reason=f"scoring error: {err_type}")
            except Exception as exc:  # a defect of our code: keep the attempt, go on with the others
                self._defer(p, now, exc)
                log.exception("unexpected scoring error; attempt deferred",
                              extra={"attempt_id": p.attempt_id, "error_type": type(exc).__name__, "tries": p.tries + 1})
                continue
            self._finish(p.attempt_id, outcome, readiness.reason)
            done += 1
        return done

    def _defer(self, p: Pending, now: datetime, exc: Exception) -> None:
        delay = timedelta(seconds=min(RETRY_MAX_SECONDS, RETRY_BASE_SECONDS * (2 ** min(p.tries, 6))))
        self.store.defer(p.attempt_id, now + delay, type(exc).__name__)

    def _finish(self, attempt_id: str, outcome: Outcome, why: str) -> None:
        outbox, event_id = None, None
        if outcome.event is not None:
            features = outcome.event.get("payload", {}).get("evidence", {}).get("features")
            if isinstance(features, dict) and isinstance(features.get("synchronous_with"), list):
                ordered = sorted(set(features["synchronous_with"]))
                features["synchronous_count"] = len(ordered)
                features["synchronous_with"] = ordered[:MAX_SYNCHRONOUS_WITH]
            errors = self.validator.errors(outcome.event)
            if errors:  # never publish an event that violates the contract
                outcome = Outcome("not_scorable", outcome.raw_score, outcome.level,
                                  reason="produced event invalid: " + "; ".join(errors[:3]))
            else:
                payload = outcome.event["payload"]
                event_id = outcome.event["event_id"]
                outbox = OutboxRow(payload["risk_id"], RISK_TOPIC, payload["target_id"],
                                   json.dumps(outcome.event, ensure_ascii=False, allow_nan=False, separators=(",", ":")))
        detail = outcome.reason or f"ready by {why}; cohort={outcome.cohort_attempts}; excluded={len(outcome.excluded)}"
        if self.store.finish(attempt_id, outcome.status, outcome.raw_score, outcome.level, detail, outbox, event_id):
            setattr(self.stats, outcome.status, getattr(self.stats, outcome.status) + 1)
            log.info("attempt assessed", extra={"attempt_id": attempt_id, "status": outcome.status,
                                                "level": outcome.level, "ready_by": why})

    def publish(self, publisher: Publisher, limit: int = 100) -> int:
        rows = self.store.unpublished(limit)
        if not rows:
            return 0
        acked = publisher.publish(rows)
        self.store.mark_published(acked)
        return len(acked)
