package consumer

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/twmb/franz-go/pkg/kgo"

	"github.com/Newterios/Examory/services/platform/clock"
	"github.com/Newterios/Examory/services/platform/events"
	"github.com/Newterios/Examory/services/platform/logging"
)

var t0 = time.Date(2026, 11, 14, 9, 0, 0, 0, time.UTC)

func event(t *testing.T) []byte {
	t.Helper()
	env, err := events.New(events.TypeUserLoggedIn, 1, "auth", events.Actor{UserID: "u1", Role: "student"}, events.Context{},
		events.UserLoggedIn{UserID: "u1", Method: "password"}, t0)
	if err != nil {
		t.Fatal(err)
	}
	b, err := json.Marshal(env)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

// client delivers one batch and then stops the consumer.
type client struct {
	batch     []*kgo.Record
	stop      context.CancelFunc
	committed []int64
	onCommit  func()
}

func (c *client) PollFetches(context.Context) kgo.Fetches {
	if c.batch == nil {
		c.stop()
		return nil
	}
	rs := c.batch
	c.batch = nil
	return kgo.Fetches{{Topics: []kgo.FetchTopic{{Topic: "lms.users", Partitions: []kgo.FetchPartition{{Records: rs}}}}}}
}

func (c *client) CommitRecords(_ context.Context, rs ...*kgo.Record) error {
	for _, r := range rs {
		c.committed = append(c.committed, r.Offset)
	}
	if c.onCommit != nil {
		c.onCommit()
	}
	return nil
}
func (c *client) AllowRebalance()         {}
func (c *client) CloseAllowingRebalance() {}

type rig struct {
	*Consumer
	client *client
	clk    *clock.Fake
	ctx    context.Context
	waits  []time.Duration
}

// newRig runs a consumer over values on a test clock: waiting only advances it.
func newRig(t *testing.T, cfg Config, apply func(clk *clock.Fake) error, values ...[]byte) *rig {
	t.Helper()
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	r := &rig{clk: clock.NewFake(t0), ctx: ctx, client: &client{stop: cancel}}
	for i, v := range values {
		r.client.batch = append(r.client.batch, &kgo.Record{Topic: "lms.users", Offset: int64(i), Value: v})
	}
	if cfg.MaxAttempts == 0 {
		cfg.MaxAttempts = 10
	}
	r.Consumer = &Consumer{cfg: cfg, log: logging.Discard(), client: r.client,
		apply: func(context.Context, events.Envelope) (bool, error) { err := apply(r.clk); return err == nil, err },
		wait: func(ctx context.Context, d time.Duration) error {
			r.waits = append(r.waits, d)
			r.clk.Advance(d)
			if len(r.waits) > 1000 {
				t.Error("endless retry")
				cancel()
			}
			return ctx.Err()
		}}
	return r
}

func (r *rig) run(t *testing.T) {
	t.Helper()
	if err := r.Run(r.ctx); err != nil {
		t.Fatal(err)
	}
}

func TestOutageLongerThanAMinuteLosesNoEvent(t *testing.T) {
	applied, rejected := 0, 0
	back := t0.Add(10 * time.Minute)
	r := newRig(t, Config{Rejected: func(context.Context, RejectedRecord) error { rejected++; return nil }},
		func(clk *clock.Fake) error {
			if clk.Now().Before(back) {
				return fmt.Errorf("db: begin: %w", context.DeadlineExceeded)
			}
			applied++
			return nil
		}, event(t))
	r.client.onCommit = func() {
		if r.clk.Now().Before(back) {
			t.Error("the offset was committed while the database was down")
		}
	}
	r.run(t)
	if applied != 1 || rejected != 0 || !slices.Equal(r.client.committed, []int64{0}) {
		t.Fatalf("applied=%d rejected=%d committed=%v", applied, rejected, r.client.committed)
	}
	if m := slices.Max(r.waits); m != 30*time.Second {
		t.Fatalf("longest wait %v, want 30s", m)
	}
}

func TestOffsetWaitsUntilTheRejectedEventIsRecorded(t *testing.T) {
	for name, value := range map[string][]byte{"invalid envelope": []byte("{"), "permanent error": event(t)} {
		t.Run(name, func(t *testing.T) {
			calls := 0
			r := newRig(t, Config{Rejected: func(_ context.Context, rec RejectedRecord) error {
				if calls++; calls < 3 {
					return errors.New("dead-letter table not reachable")
				}
				return nil
			}}, func(*clock.Fake) error { return fmt.Errorf("bad payload: %w", ErrPermanent) }, value)
			r.client.onCommit = func() {
				if calls != 3 {
					t.Errorf("committed after %d calls of Rejected, want 3", calls)
				}
			}
			r.run(t)
			if calls != 3 || len(r.client.committed) != 1 {
				t.Fatalf("calls=%d committed=%v", calls, r.client.committed)
			}
		})
	}
}

func TestWhichErrorsRejectAnEvent(t *testing.T) {
	pg := func(code string) error { return fmt.Errorf("insert: %w", &pgconn.PgError{Code: code}) }
	for _, c := range []struct {
		name string
		err  error
		want int // attempts before the event is rejected; 0 = never
	}{
		{"permanent", ErrPermanent, 1},
		{"data exception", pg("22P05"), 10},
		{"constraint", pg("23514"), 10},
		{"trigger", pg("P0001"), 10},
		{"nested too deep", pg("54001"), 10},
		{"handler held the transaction too long", pg("25P03"), 10},
		{"serialization", pg("40001"), 0},
		{"too many connections", pg("53300"), 0},
		{"shutdown", pg("57P01"), 0},
		{"connection lost", errors.New("unexpected EOF"), 0},
	} {
		t.Run(c.name, func(t *testing.T) {
			attempts, rejectedAt := 0, 0
			r := newRig(t, Config{Rejected: func(context.Context, RejectedRecord) error { rejectedAt = attempts; return nil }},
				func(*clock.Fake) error {
					if attempts++; attempts > 50 {
						return nil
					}
					return c.err
				}, event(t))
			r.run(t)
			if rejectedAt != c.want {
				t.Fatalf("rejected after %d attempts, want %d", rejectedAt, c.want)
			}
		})
	}
}

func TestAPanickingHandlerRejectsTheEvent(t *testing.T) {
	calls, rejected := 0, 0
	r := newRig(t, Config{Rejected: func(context.Context, RejectedRecord) error { rejected++; return nil }},
		func(*clock.Fake) error {
			if calls++; calls == 1 {
				panic("nil pointer")
			}
			return nil
		}, event(t), event(t))
	r.run(t)
	if calls != 2 || rejected != 1 || !slices.Equal(r.client.committed, []int64{0, 1}) {
		t.Fatalf("calls=%d rejected=%d committed=%v", calls, rejected, r.client.committed)
	}
}

func TestAnOutageDoesNotCountAgainstTheEvent(t *testing.T) {
	attempts, rejected := 0, 0
	r := newRig(t, Config{Rejected: func(context.Context, RejectedRecord) error { rejected++; return nil }},
		func(*clock.Fake) error {
			switch attempts++; {
			case attempts <= 30:
				return errors.New("connection refused")
			case attempts <= 35: // a referenced row is still missing
				return &pgconn.PgError{Code: "23503"}
			}
			return nil
		}, event(t))
	r.run(t)
	if rejected != 0 || attempts != 36 {
		t.Fatalf("attempts=%d rejected=%d", attempts, rejected)
	}
}

func TestStoppingDuringAnOutageCommitsOnlyFinishedRecords(t *testing.T) {
	calls := 0
	r := newRig(t, Config{}, func(*clock.Fake) error {
		if calls++; calls == 1 {
			return nil
		}
		return errors.New("connection refused")
	}, event(t), event(t))
	r.wait = func(context.Context, time.Duration) error { return context.Canceled }
	r.run(t)
	if !slices.Equal(r.client.committed, []int64{0}) {
		t.Fatalf("committed %v, want only the applied record", r.client.committed)
	}
}
