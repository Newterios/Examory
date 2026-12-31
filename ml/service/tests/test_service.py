"""Unit tests for the anomaly scoring service (fakes; no Kafka, no Postgres).

Run from the repository root:  python -m unittest discover -s ml/service/tests -v
"""
from __future__ import annotations

import csv
import hashlib
import json
import os
import pickle
import secrets
import subprocess
import sys
import tempfile
import unittest
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import psycopg

from ml.anomaly.features import write_json
from ml.anomaly.split import create_manifest
from ml.anomaly.train import train
from ml.service.artifact import ArtifactError, load_verified, sha256_of
from ml.service.processor import Processor
from ml.service.schema import EventValidator, find_dir
from ml.service.scoring import Scorer, check_attempt, deterministic_risk_id, level_for
from ml.service.store import OutboxRow, Pending
from ml.service.watermark import is_ready

T0 = datetime(2026, 11, 20, 9, 0, tzinfo=UTC)


class FakeStore:
    """In-memory Store with the same idempotency rules as PostgresStore."""

    def __init__(self) -> None:
        self.events: dict[str, dict[str, Any]] = {}
        self.attempts: dict[str, dict[str, Any]] = {}
        self.outbox: dict[str, dict[str, Any]] = {}
        self.clock = T0

    def add_event(self, envelope: dict[str, Any], occurred_at: datetime) -> bool:
        if envelope["event_id"] in self.events:
            return False
        self.events[envelope["event_id"]] = {"env": envelope, "at": occurred_at}
        if envelope["event_type"] == "quiz.submitted":
            p = envelope["payload"]
            self.attempts.setdefault(p["attempt_id"], {
                "group_id": envelope["context"]["group_id"], "quiz_id": p["quiz_id"], "submitted_at": occurred_at,
                "received_at": self.clock, "status": "pending", "level": None, "raw": None, "detail": "",
                "tries": 0, "retry_at": None, "last_error": None})
        return True

    def watermark(self) -> datetime | None:
        return max((e["at"] for e in self.events.values()), default=None)

    def now(self) -> datetime:
        return self.clock

    def pending(self, limit: int) -> list[Pending]:
        rows = [Pending(a, v["group_id"], v["quiz_id"], v["submitted_at"], v["received_at"], v["tries"])
                for a, v in self.attempts.items()
                if v["status"] == "pending" and (v["retry_at"] is None or v["retry_at"] <= self.clock)]
        return sorted(rows, key=lambda p: p.submitted_at)[:limit]

    def defer(self, attempt_id: str, retry_at: datetime, last_error: str) -> None:
        a = self.attempts[attempt_id]
        if a["status"] == "pending":
            a["tries"] += 1
            a["retry_at"] = retry_at
            a["last_error"] = last_error[:500]

    def cohort_events(self, group_id: str, quiz_id: str) -> dict[str, list[dict[str, Any]]]:
        members = {a for a, v in self.attempts.items() if v["group_id"] == group_id and v["quiz_id"] == quiz_id}
        out: dict[str, list[dict[str, Any]]] = {}
        for e in sorted(self.events.values(), key=lambda e: (e["at"], e["env"]["event_id"])):
            if e["env"]["payload"]["attempt_id"] in members:
                out.setdefault(e["env"]["payload"]["attempt_id"], []).append(e["env"])
        return out

    def finish(self, attempt_id: str, status: str, raw: float | None, level: str | None, detail: str,
               outbox: OutboxRow | None, event_id: str | None) -> bool:
        a = self.attempts[attempt_id]
        if a["status"] != "pending":
            return False
        a.update(status=status, raw=raw, level=level, detail=detail)
        if outbox is not None and outbox.risk_id not in self.outbox:
            self.outbox[outbox.risk_id] = {"row": outbox, "event_id": event_id, "published": False}
        return True

    def unpublished(self, limit: int) -> list[OutboxRow]:
        return [v["row"] for v in self.outbox.values() if not v["published"]][:limit]

    def mark_published(self, acknowledgements: dict[str, datetime]) -> list[float]:
        delays = []
        for risk_id, at in acknowledgements.items():
            item = self.outbox[risk_id]
            if not item["published"]:
                submitted_at = self.attempts[item["row"].key]["submitted_at"]
                delays.append(max(0., (at - submitted_at).total_seconds()))
                item["published"] = True
        return delays

    def ping(self) -> None:
        return None


class FakePublisher:
    def __init__(self, fail: set[str] | None = None) -> None:
        self.fail, self.sent = fail or set(), []

    def publish(self, rows: list[OutboxRow]) -> dict[str, datetime]:
        self.sent.extend(rows)
        return {r.risk_id: T0 for r in rows if r.risk_id not in self.fail}


def uuid7(at: datetime) -> str:
    ms = int(at.timestamp() * 1000)
    bits = (ms << 80) | (7 << 76) | (secrets.randbits(12) << 64) | (2 << 62) | secrets.randbits(62)
    return str(uuid.UUID(int=bits))


def ts(at: datetime) -> str:
    return at.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def live_attempt(student: str, group: str, quiz: str, variant: str, start: datetime, first_ms: list[int],
                 options: list[str], gap_ms: int = 300, reason: str = "submitted",
                 deadline_at: datetime | None = None) -> list[dict[str, Any]]:
    """Platform-shaped events (UUIDs, additive `reason` and optional `deadline_at`)
    of one fully answered attempt with 1 point per question, as quizzes emits them."""
    attempt = str(uuid.uuid4())
    actor = {"user_id": student, "role": "student"}
    context = {"course_id": "c_live", "group_id": group, "session_id": None}
    events, elapsed = [], 0
    for i, (ms, opt) in enumerate(zip(first_ms, options, strict=True)):
        elapsed += gap_ms + ms
        at = start + timedelta(milliseconds=elapsed)
        events.append({"event_id": uuid7(at), "event_type": "quiz.answered", "version": 1, "occurred_at": ts(at),
                       "producer": "quizzes", "actor": actor, "context": context,
                       "payload": {"attempt_id": attempt, "question_id": f"{quiz}-q{i}", "question_index": i,
                                   "answer_hash": hashlib.sha256(opt.encode()).hexdigest(), "is_change": False,
                                   "time_since_shown_ms": ms, "time_since_attempt_start_ms": elapsed}})
    duration = elapsed + 1000
    at = start + timedelta(milliseconds=duration)
    sub_payload: dict[str, Any] = {
        "attempt_id": attempt, "quiz_id": quiz, "variant_id": variant, "score": len(first_ms) // 2,
        "max_score": len(first_ms), "duration_ms": duration, "answers_changed": 0, "reason": reason,
    }
    if deadline_at is not None:
        sub_payload["deadline_at"] = ts(deadline_at)
    events.append({"event_id": uuid7(at), "event_type": "quiz.submitted", "version": 1, "occurred_at": ts(at),
                   "producer": "quizzes", "actor": actor, "context": context, "payload": sub_payload})
    return events


def csv_envelopes(path: Path) -> list[dict[str, Any]]:
    out = []
    with path.open(newline="", encoding="utf-8") as stream:
        for row in csv.DictReader(stream):
            env = {k: row[k] for k in ("event_id", "event_type", "occurred_at", "producer")}
            env["version"] = int(row["version"])
            for k in ("actor", "context", "payload"):
                env[k] = json.loads(row[k])
            out.append(env)
    return out


class ServiceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp = tempfile.TemporaryDirectory(prefix="anomaly-svc-")
        root = Path(cls.tmp.name)
        cls.csv = root / "quiz.csv"
        subprocess.run([sys.executable, "ml/datasets/generate_quiz_behavior.py", "--students", "120", "--seed", "42",
                        "--output", str(cls.csv)], check=True, capture_output=True)
        write_json(root / "split.json", create_manifest(cls.csv, 42))
        train(cls.csv, root / "split.json", root / "model")
        cls.model_path = root / "model" / "model.pkl"
        os.chmod(cls.model_path, 0o600)
        cls.artifact = load_verified(cls.model_path)
        cls.validator = EventValidator(find_dir())
        cls.envelopes = csv_envelopes(cls.csv)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.tmp.cleanup()

    def processor(self, lateness: timedelta = timedelta(seconds=8)) -> tuple[Processor, FakeStore]:
        store = FakeStore()
        return Processor(store, Scorer(self.artifact), self.validator, lateness), store

    # --- readiness (processing time only, T-007) -------------------------
    def test_watermark(self) -> None:
        sub, recv = T0, T0
        far_future = datetime(2099, 1, 1, tzinfo=UTC)
        cases = [
            (T0 + timedelta(seconds=60), recv, T0 + timedelta(seconds=12.999), False, "waiting"),
            (far_future, recv, T0 + timedelta(seconds=12.999), False, "waiting"),
            (None, recv, T0 + timedelta(seconds=13), True, "lateness"),
            (far_future, recv, T0 + timedelta(seconds=13), True, "lateness"),
        ]
        for watermark, received, now, ready, reason in cases:
            r = is_ready(sub, watermark, received, now, timedelta(seconds=8))
            self.assertEqual((r.ready, r.reason), (ready, reason), (watermark, received, now))
        with self.assertRaises(ValueError):
            is_ready(datetime(2026, 1, 1), None, T0, T0, timedelta(0))

    def test_other_group_event_before_peer_arrives(self) -> None:
        """An event from another group (even dated 2099) must not make an attempt
        ready early; both synchronous peers must name each other."""
        proc, store = self.processor(lateness=timedelta(seconds=8))
        store.clock = T0
        a_events = live_attempt("fast1", "g1", "quiz-w", "v1", T0, [700] * 20, ["x"] * 20)
        for e in a_events:
            proc.handle(json.dumps(e).encode())
        # Another group submits far in the future (2099) 1 s later
        store.clock = T0 + timedelta(seconds=1)
        future_events = live_attempt("other", "g2", "quiz-other", "v1", datetime(2099, 1, 1, tzinfo=UTC),
                                     [20000] * 20, ["a"] * 20)
        for e in future_events:
            proc.handle(json.dumps(e).encode())
        self.assertEqual(proc.score_ready(), 0, "2099 event of another group must not release g1 early")
        # Synchronous peer arrives 4 s after fast1
        store.clock = T0 + timedelta(seconds=4)
        b_events = live_attempt("fast2", "g1", "quiz-w", "v1", T0, [700] * 20, ["x"] * 20)
        for e in b_events:
            proc.handle(json.dumps(e).encode())
        self.assertEqual(proc.score_ready(), 0)
        # Advance past received_at + 5 s + 8 s for both
        store.clock = T0 + timedelta(seconds=20)
        while proc.score_ready():
            pass
        a_id = a_events[-1]["payload"]["attempt_id"]
        b_id = b_events[-1]["payload"]["attempt_id"]
        by_target = {json.loads(o["row"].envelope)["payload"]["target_id"]: json.loads(o["row"].envelope)["payload"]
                     for o in store.outbox.values()}
        self.assertIn(a_id, by_target)
        self.assertIn(b_id, by_target)
        self.assertEqual(by_target[a_id]["evidence"]["features"]["synchronous_with"], [b_id])
        self.assertEqual(by_target[b_id]["evidence"]["features"]["synchronous_with"], [a_id])

    def test_timeout_sent_7s_late(self) -> None:
        """With 8 s lateness, an event arriving 7 s late (grace 2 s + sweep 5 s)
        is stored before the first attempt becomes ready."""
        proc, store = self.processor(lateness=timedelta(seconds=8))
        store.clock = T0
        first = live_attempt("fast1", "g-late", "quiz-late", "v1", T0, [700] * 20, ["x"] * 20)
        for e in first:
            proc.handle(json.dumps(e).encode())
        store.clock = T0 + timedelta(seconds=7)
        self.assertEqual(proc.score_ready(), 0, "must still wait at 7 s for late timeouts")
        late_peer = live_attempt("fast2", "g-late", "quiz-late", "v1", T0, [700] * 20, ["x"] * 20)
        for e in late_peer:
            proc.handle(json.dumps(e).encode())
        # Separate timestamp (+30 s): a timed_out attempt arriving 7 s late must skip peer comparison
        timed = live_attempt("to1", "g-late", "quiz-late", "v1", T0 + timedelta(seconds=30),
                             [700] * 20, ["x"] * 20, reason="timed_out")
        for e in timed:
            proc.handle(json.dumps(e).encode())
        store.clock = T0 + timedelta(seconds=25)
        while proc.score_ready():
            pass
        f1 = first[-1]["payload"]["attempt_id"]
        f2 = late_peer[-1]["payload"]["attempt_id"]
        t1 = timed[-1]["payload"]["attempt_id"]
        by_target = {json.loads(o["row"].envelope)["payload"]["target_id"]: json.loads(o["row"].envelope)["payload"]
                     for o in store.outbox.values()}
        # Both submitted peers see each other (7 s late peer was included)
        self.assertEqual(by_target[f1]["evidence"]["features"]["synchronous_with"], [f2])
        self.assertEqual(by_target[f2]["evidence"]["features"]["synchronous_with"], [f1])
        # Timed-out attempt skipped peer comparison and records why if flagged
        if t1 in by_target:
            feats = by_target[t1]["evidence"]["features"]
            self.assertEqual(feats["synchronous_with"], [])
            self.assertEqual(feats["peer_comparison"], "skipped_timed_out")

    def test_bounded_synchronous_with_500_501_502_up_to_outbox(self) -> None:
        """More than 500 peer ids in synchronous_with must be truncated deterministically
        to 500 while recording full count in features.synchronous_count."""
        from ml.anomaly.to_risk_event import envelope as make_risk_env
        from ml.service.scoring import Outcome

        class ManyPeersScorer:
            def __init__(self, peer_counts: dict[str, int]) -> None:
                self.peer_counts = peer_counts

            def score(self, target_attempt_id: str, _events_by_attempt: dict[str, list[dict[str, Any]]]) -> Outcome:
                n = self.peer_counts[target_attempt_id]
                peers = [f"peer_{i:04d}" for i in reversed(range(n))]
                payload = {
                    "risk_id": deterministic_risk_id("0.1.0", target_attempt_id),
                    "target_type": "attempt",
                    "target_id": target_attempt_id,
                    "score": 0.99,
                    "level": "high",
                    "model": {"name": "isolation-forest-v1", "version": "0.1.0"},
                    "explanation": "Synthetic test with many synchronous peers.",
                    "evidence": {"features": {
                        "mean_answer_time_ms": 1000.0,
                        "z_score": None,
                        "synchronous_with": peers,
                    }},
                }
                env = make_risk_env("risk.behavior_anomaly", payload,
                                    {"course_id": "c_1", "group_id": "g_1", "session_id": None}, T0)
                return Outcome("flagged", 0.99, "high", env, cohort_attempts=n + 1)

        store = FakeStore()
        counts: dict[str, int] = {}
        for idx, count in enumerate((500, 501, 502)):
            evs = live_attempt(f"s{idx}", "g_1", "q_many", "v1", T0, [5000] * 5, ["a"] * 5)
            aid = evs[-1]["payload"]["attempt_id"]
            counts[aid] = count
            for e in evs:
                store.add_event(e, datetime.fromisoformat(e["occurred_at"]))
        proc = Processor(store, ManyPeersScorer(counts), self.validator, timedelta(seconds=8))  # type: ignore[arg-type]
        store.clock = T0 + timedelta(seconds=30)
        self.assertEqual(proc.score_ready(), 3)
        self.assertEqual(len(store.outbox), 3)
        by_target = {json.loads(o["row"].envelope)["payload"]["target_id"]: json.loads(o["row"].envelope)
                     for o in store.outbox.values()}
        for aid, count in counts.items():
            self.assertEqual(store.attempts[aid]["status"], "flagged")
            env = by_target[aid]
            self.assertEqual(self.validator.errors(env), [])
            feats = env["payload"]["evidence"]["features"]
            self.assertEqual(feats["synchronous_count"], count)
            self.assertEqual(len(feats["synchronous_with"]), min(count, 500))
            self.assertEqual(feats["synchronous_with"], [f"peer_{i:04d}" for i in range(min(count, 500))])

    def test_missing_group_id_and_db_errors_rejected(self) -> None:
        proc, store = self.processor()
        evs = live_attempt("s-nogrp", "g1", "q1", "v1", T0, [5000] * 5, ["a"] * 5)
        sub = dict(evs[-1], context={"course_id": "c_live", "group_id": None, "session_id": None})
        self.assertEqual(proc.handle(json.dumps(sub).encode()), "rejected")
        self.assertEqual(store.attempts, {})

        # psycopg DataError / IntegrityError from store.add_event must also be rejected, not raised
        for err_cls in (psycopg.errors.DataError, psycopg.errors.IntegrityError):
            def boom(_env: dict[str, Any], _occ: datetime, _cls: type[Exception] = err_cls) -> bool:
                raise _cls("constraint violation")
            store.add_event = boom  # type: ignore[method-assign]
            good = live_attempt("s-db", "g1", "q1", "v1", T0, [5000] * 5, ["a"] * 5)[-1]
            self.assertEqual(proc.handle(json.dumps(good).encode()), "rejected")

    def test_temporary_db_error_defers_then_succeeds(self) -> None:
        """A temporary OperationalError on cohort_events keeps the attempt pending
        with retry_at in the future, then succeeds on retry."""
        proc, store = self.processor()
        evs = live_attempt("s-retry", "g-r", "q-r", "v1", T0, [18000] * 20, ["a"] * 20)
        for e in evs:
            proc.handle(json.dumps(e).encode())
        aid = evs[-1]["payload"]["attempt_id"]
        real_cohort = store.cohort_events
        calls = {"n": 0}

        def flaky_cohort(group_id: str, quiz_id: str) -> dict[str, list[dict[str, Any]]]:
            calls["n"] += 1
            if calls["n"] == 1:
                raise psycopg.errors.QueryCanceled("canceling statement due to statement timeout")
            return real_cohort(group_id, quiz_id)

        store.cohort_events = flaky_cohort  # type: ignore[method-assign]
        store.clock = T0 + timedelta(seconds=20)
        self.assertEqual(proc.score_ready(), 0)
        self.assertEqual(store.attempts[aid]["status"], "pending")
        self.assertEqual(store.attempts[aid]["tries"], 1)
        self.assertEqual(store.attempts[aid]["last_error"], "QueryCanceled")
        self.assertGreater(store.attempts[aid]["retry_at"], store.clock)
        # While retry_at is in the future, pending() skips the deferred row
        self.assertEqual(store.pending(50), [])
        # After backoff expires, scoring succeeds
        store.clock = store.attempts[aid]["retry_at"]
        self.assertEqual(proc.score_ready(), 1)
        self.assertIn(store.attempts[aid]["status"], ("scored", "flagged"))

    def test_unexpected_error_defers_one_attempt_and_scores_the_others(self) -> None:
        """An error of our own code on one attempt must not stop the service:
        the attempt stays pending for a later try, the next ones are scored."""
        proc, store = self.processor()
        ids = []
        for i, student in enumerate(("s-bug", "s-next")):
            evs = live_attempt(student, f"g-{student}", "q-bug", "v1", T0 + timedelta(seconds=i), [18000] * 20, ["a"] * 20)
            ids.append(evs[-1]["payload"]["attempt_id"])
            for e in evs:
                proc.handle(json.dumps(e).encode())
        real_score, broken = proc.scorer.score, {ids[0]}

        def buggy_score(attempt_id: str, cohort: dict[str, list[dict[str, Any]]]) -> Any:
            if attempt_id in broken:
                raise AssertionError("severity mapping diverged from the frozen pipeline")
            return real_score(attempt_id, cohort)

        proc.scorer.score = buggy_score  # type: ignore[method-assign]
        store.clock = T0 + timedelta(seconds=60)
        with self.assertLogs("anomaly.processor", level="ERROR") as logs:
            self.assertEqual(proc.score_ready(), 1)
        self.assertEqual(logs.records[0].error_type, "AssertionError")  # type: ignore[attr-defined]
        first = store.attempts[ids[0]]
        self.assertEqual((first["status"], first["tries"], first["last_error"]), ("pending", 1, "AssertionError"))
        self.assertEqual(store.attempts[ids[1]]["status"], "scored")
        # After the code is repaired the same attempt is scored on a later try.
        broken.clear()
        store.clock = first["retry_at"]
        self.assertEqual(proc.score_ready(), 1)
        self.assertEqual(first["status"], "scored")

    def test_other_database_errors_stop_the_service(self) -> None:
        """A missing table or a broken connection concerns every attempt, so the
        process stops and the container restart policy starts it again."""
        proc, store = self.processor()
        for e in live_attempt("s-ddl", "g-ddl", "q-ddl", "v1", T0, [18000] * 20, ["a"] * 20):
            proc.handle(json.dumps(e).encode())

        def missing_table(_group_id: str, _quiz_id: str) -> dict[str, list[dict[str, Any]]]:
            raise psycopg.errors.UndefinedTable("relation does not exist")

        store.cohort_events = missing_table  # type: ignore[method-assign]
        store.clock = T0 + timedelta(seconds=60)
        with self.assertRaises(psycopg.errors.UndefinedTable):
            proc.score_ready()
        self.assertEqual([a["status"] for a in store.attempts.values()], ["pending"])

    def test_near_deadline_and_crowd_skip_peers(self) -> None:
        scorer = Scorer(self.artifact)
        # 1. Near deadline: fast pair submitting 60 s before deadline_at skips peers & records peer_comparison
        end_approx = T0 + timedelta(milliseconds=20 * 1000 + 1000)
        deadline = end_approx + timedelta(seconds=60)
        a1 = live_attempt("f1", "g-dl", "q-dl", "v1", T0, [700] * 20, ["x"] * 20, deadline_at=deadline)
        a2 = live_attempt("f2", "g-dl", "q-dl", "v1", T0, [700] * 20, ["x"] * 20, deadline_at=deadline)
        # Validate new deadline_at field against quiz.submitted JSON Schema
        self.assertEqual(self.validator.errors(a1[-1]), [])
        evmap = {a1[-1]["payload"]["attempt_id"]: a1, a2[-1]["payload"]["attempt_id"]: a2}
        out = scorer.score(a1[-1]["payload"]["attempt_id"], evmap)
        self.assertEqual(out.peer_comparison, "skipped_near_deadline")
        if out.event is not None:
            self.assertEqual(self.validator.errors(out.event), [])
            self.assertEqual(out.event["payload"]["evidence"]["features"]["synchronous_with"], [])
            self.assertEqual(out.event["payload"]["evidence"]["features"]["peer_comparison"], "skipped_near_deadline")

        # 2. Crowd without deadline_at: 3 honest students ending at once -> skipped_crowd
        crowd_map = {}
        for i in range(3):
            evs = live_attempt(f"c{i}", "g-cr", "q-cr", "v1", T0, [18000] * 20, ["a"] * 20)
            crowd_map[evs[-1]["payload"]["attempt_id"]] = evs
        first_id = next(iter(crowd_map))
        crowd_out = scorer.score(first_id, crowd_map)
        self.assertEqual(crowd_out.peer_comparison, "skipped_crowd")
        self.assertEqual(crowd_out.status, "scored")

    # --- ingestion -------------------------------------------------------
    def test_idempotent_ingest_and_rejections(self) -> None:
        proc, store = self.processor()
        sample = self.envelopes[:200]
        results = [proc.handle(json.dumps(e).encode()) for e in sample + sample]
        self.assertEqual(results.count("stored"), 200)
        self.assertEqual(results.count("duplicate"), 200)
        bad = dict(sample[0], payload=dict(sample[0]["payload"], time_since_shown_ms=-5))
        bad["event_id"] = uuid7(T0)
        for raw in (b"\xff\xfe", b"[1,2]", b"{}", json.dumps(bad).encode(), b"x" * 70000):
            self.assertIn(proc.handle(raw), ("rejected", "ignored"))
        self.assertEqual(proc.handle(json.dumps({"event_type": "user.created"}).encode()), "ignored")
        self.assertEqual(len(store.events), 200)

    # --- scoring, events, determinism -------------------------------------
    def test_scores_generator_cohorts_and_events_match_schema(self) -> None:
        proc, store = self.processor()
        for e in self.envelopes:
            proc.handle(json.dumps(e).encode())
        store.clock = T0 + timedelta(days=400)
        while proc.score_ready(limit=500):
            pass
        statuses = {v["status"] for v in store.attempts.values()}
        self.assertNotIn("pending", statuses)
        self.assertNotIn("not_scorable", statuses, {a: v["detail"] for a, v in store.attempts.items() if v["status"] == "not_scorable"})
        self.assertGreater(len(store.outbox), 0, "the generator injects anomalies; some must be flagged")
        model = self.artifact["models"]["iforest"]
        for risk_id, item in store.outbox.items():
            event = json.loads(item["row"].envelope)
            self.assertEqual(self.validator.errors(event), [], event["payload"]["risk_id"])
            payload = event["payload"]
            self.assertEqual(risk_id, deterministic_risk_id(self.artifact["version"], payload["target_id"]))
            self.assertEqual(item["event_id"], event["event_id"])
            attempt = store.attempts[payload["target_id"]]
            self.assertEqual(attempt["status"], "flagged")
            self.assertIn(payload["level"], ("medium", "high"))
            self.assertEqual(payload["level"], level_for(attempt["raw"], model))
            self.assertIn("not a probability or proof of misconduct", payload["explanation"])
        for v in store.attempts.values():
            if v["status"] == "scored":
                self.assertEqual(v["level"], "low")
                self.assertLess(v["raw"], model["medium_threshold"])
        # Re-processing (e.g. after losing scoring state) never creates a second signal.
        before = dict(store.outbox)
        for v in store.attempts.values():
            v["status"] = "pending"
        while proc.score_ready(limit=500):
            pass
        self.assertEqual(set(store.outbox), set(before))
        # Publishing marks only acknowledged rows; a failed one stays pending.
        ids = list(store.outbox)
        pub = FakePublisher(fail={ids[0]})
        self.assertEqual(proc.publish(pub), len(ids) - 1)
        self.assertEqual([r.risk_id for r in store.unpublished(10)], [ids[0]])
        self.assertEqual(proc.publish(FakePublisher()), 1)

    def test_live_platform_events_are_scorable(self) -> None:
        proc, store = self.processor()
        start = T0
        for i in range(8):  # normal pace, staggered submissions
            for e in live_attempt(f"n{i}", "g-live", "quiz-live", "v1", start + timedelta(minutes=i),
                                  [18000 + 900 * i] * 20, [f"o{j % 4}" for j in range(20)]):
                proc.handle(json.dumps(e).encode())
        for name in ("fast1", "fast2"):  # every answer < 1 s, identical answers, synchronous submit
            for e in live_attempt(name, "g-live", "quiz-live", "v1", start + timedelta(minutes=20), [700] * 20, ["x"] * 20):
                proc.handle(json.dumps(e).encode())
        store.clock = T0 + timedelta(hours=1)
        while proc.score_ready():
            pass
        detail = {a: (v["status"], v["level"], round(v["raw"] or 0, 4)) for a, v in store.attempts.items()}
        self.assertTrue(all(v["status"] != "not_scorable" for v in store.attempts.values()), detail)
        flagged = [json.loads(o["row"].envelope)["payload"] for o in store.outbox.values()]
        fast_attempts = {a for a, v in store.attempts.items() if v["raw"] is not None and
                         any(ev["actor"]["user_id"].startswith("fast")
                             for ev in store.cohort_events("g-live", "quiz-live")[a])}
        self.assertEqual(len(fast_attempts), 2)
        self.assertTrue(fast_attempts <= {p["target_id"] for p in flagged},
                        f"demo model did not flag the crafted attempts: {detail}")
        for p in flagged:
            if p["target_id"] in fast_attempts:
                self.assertEqual(len(p["evidence"]["features"]["synchronous_with"]), 1)

    def test_not_scorable_inputs(self) -> None:
        events = live_attempt("s", "g", "q", "v", T0, [5000] * 5, ["a"] * 5)
        self.assertIsNone(check_attempt(events))
        missing = [e for e in events if e["payload"].get("question_index") != 2]  # one unanswered question
        self.assertIn("not scorable", check_attempt(missing))
        points = [dict(e, payload=dict(e["payload"], max_score=10)) if e["event_type"] == "quiz.submitted" else e
                  for e in events]  # 2 points per question
        self.assertIn("not scorable", check_attempt(points))
        proc, store = self.processor()
        for e in missing:
            proc.handle(json.dumps(e).encode())
        store.clock = T0 + timedelta(hours=1)
        proc.score_ready()
        (only,) = store.attempts.values()
        self.assertEqual(only["status"], "not_scorable")
        self.assertEqual(store.outbox, {})

    def test_deterministic_risk_id(self) -> None:
        a = deterministic_risk_id("0.1.0", "att-1")
        self.assertEqual(a, deterministic_risk_id("0.1.0", "att-1"))
        self.assertNotEqual(a, deterministic_risk_id("0.1.0", "att-2"))
        self.assertNotEqual(a, deterministic_risk_id("0.2.0", "att-1"))
        uuid.UUID(a)

    def test_level_mapping(self) -> None:
        model = {"medium_threshold": 0.5, "high_threshold": 0.6}
        for raw, want in ((0.49, "low"), (0.5, "medium"), (0.59, "medium"), (0.6, "high"), (9, "high")):
            self.assertEqual(level_for(raw, model), want)
        equal = {"medium_threshold": 0.5, "high_threshold": 0.5}  # README: equal cutoffs -> no medium cases
        self.assertEqual(level_for(0.5, equal), "high")

    # --- artifact verification -------------------------------------------
    def test_artifact_verification(self) -> None:
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            with self.assertRaises(ArtifactError):
                load_verified(root / "missing.pkl")
            good = root / "model.pkl"
            good.write_bytes(self.model_path.read_bytes())
            os.chmod(good, 0o600)
            load_verified(good, sha256_of(good))
            with self.assertRaises(ArtifactError):
                load_verified(good, "0" * 64)  # pin mismatch is checked before unpickling
            os.chmod(good, 0o666)
            with self.assertRaises(ArtifactError):
                load_verified(good)
            for mutate in (lambda a: a.update(schema_version=2),
                           lambda a: a["environment"]["libraries"].update({"scikit-learn": "0.0.1"}),
                           lambda a: a["models"].pop("iforest")):
                artifact = pickle.loads(self.model_path.read_bytes())
                mutate(artifact)
                bad = root / "bad.pkl"
                bad.write_bytes(pickle.dumps(artifact))
                os.chmod(bad, 0o600)
                with self.assertRaises(ArtifactError):
                    load_verified(bad)


if __name__ == "__main__":
    unittest.main()
