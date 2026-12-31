// Package consumer runs Kafka consumer groups with idempotent processing
// by event_id (NFR-12).
//
// For every record the handler runs inside a database transaction that first
// inserts (consumer, event_id) into processed_events. A duplicate delivery
// hits the primary key, the handler is skipped and the offset is committed.
// Offsets are committed only after the transaction committed, so a crash
// re-delivers (at-least-once) and the dedup row makes the effect exactly-once.
//
// An event is skipped only when the event itself is the reason: an invalid
// envelope, ErrPermanent, a panic of the handler, or data that PostgreSQL refuses again and again.
// Every other failure (lost connection, timeout, full pool) is retried until
// it passes or the consumer stops, and the offset stays uncommitted.
package consumer

import (
	"context"
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"runtime/debug"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/twmb/franz-go/pkg/kgo"

	"github.com/Newterios/Examory/services/platform/db"
	"github.com/Newterios/Examory/services/platform/events"
	"github.com/Newterios/Examory/services/platform/kafkax"
	"github.com/Newterios/Examory/services/platform/migrate"
)

//go:embed migrations/*.sql
var migrations embed.FS

// Migrations returns the migration set creating processed_events.
func Migrations() migrate.Set {
	sub, err := fs.Sub(migrations, "migrations")
	if err != nil {
		panic(err)
	}
	return migrate.Set{Name: "platform_consumer", FS: sub}
}

// Handler applies one event within tx. Returning an error rolls back the
// transaction (including the dedup row) and the event is retried.
type Handler func(ctx context.Context, tx pgx.Tx, env events.Envelope) error

// ErrPermanent marks an error that retrying cannot fix; the event is rejected
// instead of blocking the partition. A handler must return it for everything
// that only the event causes and PostgreSQL does not see, for example a value
// out of range: any other error is retried without a limit.
var ErrPermanent = errors.New("permanent processing error")

type topicKey struct{}

// TopicFromContext returns the Kafka topic of the record being handled ("" outside a handler).
func TopicFromContext(ctx context.Context) string {
	t, _ := ctx.Value(topicKey{}).(string)
	return t
}

// HandleOnce runs h for env unless consumer already processed env.EventID.
// It reports whether h ran.
func HandleOnce(ctx context.Context, pool *pgxpool.Pool, consumerName string, env events.Envelope, h Handler) (bool, error) {
	ran := false
	err := db.InTx(ctx, pool, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx,
			`INSERT INTO processed_events (consumer, event_id, event_type) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
			consumerName, env.EventID, env.EventType)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return nil // duplicate
		}
		ran = true
		return h(ctx, tx, env)
	})
	if err != nil {
		ran = false
	}
	return ran, err
}

// Config configures a Consumer.
type Config struct {
	Kafka  kafkax.Config
	Group  string   // consumer group id, also the dedup namespace
	Topics []string // topics to consume
	// MaxAttempts is how often PostgreSQL may refuse the data of one event
	// (SQLSTATE class 22, 23 or 54, P0001 from a trigger, or 25P03) before the event is
	// rejected (default 10). Other errors do not count and have no limit.
	MaxAttempts int
	// Rejected, if set, is called for records that are skipped: envelopes that
	// fail validation and events whose handler failed permanently. Use it to
	// dead-letter-log them (it must not block for long). When it returns an
	// error it is called again with the same backoff, and the offset is not
	// committed before it succeeds; so it must accept any record. Reason never
	// contains secrets but may contain parts of the record.
	Rejected func(ctx context.Context, r RejectedRecord) error
}

// Backoff between attempts: doubled from minBackoff up to maxBackoff.
const (
	minBackoff = 100 * time.Millisecond
	maxBackoff = 30 * time.Second
)

// RejectedRecord describes a skipped Kafka record.
type RejectedRecord struct {
	Topic     string
	Partition int32
	Offset    int64
	Value     []byte
	EventID   string // "" when the envelope could not be parsed
	EventType string
	Reason    string
}

// groupClient is the part of *kgo.Client that Consumer uses.
type groupClient interface {
	PollFetches(ctx context.Context) kgo.Fetches
	CommitRecords(ctx context.Context, rs ...*kgo.Record) error
	AllowRebalance()
	CloseAllowingRebalance()
}

// Consumer consumes topics and calls Handler once per event_id.
type Consumer struct {
	cfg    Config
	log    *slog.Logger
	client groupClient
	// apply runs the handler once for an event; wait pauses between attempts
	// and returns an error when ctx ends. Tests replace both.
	apply func(ctx context.Context, env events.Envelope) (ran bool, err error)
	wait  func(ctx context.Context, d time.Duration) error
}

// New creates a consumer.
func New(cfg Config, pool *pgxpool.Pool, h Handler, logger *slog.Logger) (*Consumer, error) {
	if cfg.MaxAttempts <= 0 {
		cfg.MaxAttempts = 10
	}
	cl, err := kafkax.NewGroupClient(cfg.Kafka, cfg.Group, cfg.Topics...)
	if err != nil {
		return nil, err
	}
	return &Consumer{cfg: cfg, log: logger, client: cl, wait: sleep,
		apply: func(ctx context.Context, env events.Envelope) (bool, error) {
			return HandleOnce(ctx, pool, cfg.Group, env, h)
		}}, nil
}

func sleep(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

// Run polls until ctx is cancelled, then closes the client (leaving the group).
func (c *Consumer) Run(ctx context.Context) error {
	// Close alone waits for ever: the last poll still blocks the rebalance.
	defer c.client.CloseAllowingRebalance()
	for {
		fetches := c.client.PollFetches(ctx)
		if ctx.Err() != nil {
			return nil
		}
		fetches.EachError(func(t string, p int32, err error) {
			c.log.Warn("kafka fetch error", slog.String("topic", t), slog.Int("partition", int(p)), slog.String("error", err.Error()))
		})
		var done []*kgo.Record
		stop := false
		fetches.EachPartition(func(ftp kgo.FetchTopicPartition) {
			for _, rec := range ftp.Records {
				if stop {
					return
				}
				if err := c.process(ctx, rec); err != nil {
					stop = true // shutting down; uncommitted records are redelivered
					return
				}
				done = append(done, rec)
			}
		})
		if len(done) > 0 {
			cctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
			if err := c.client.CommitRecords(cctx, done...); err != nil {
				c.log.Warn("kafka commit failed; records will be redelivered and deduplicated", slog.String("error", err.Error()))
			}
			cancel()
		}
		c.client.AllowRebalance()
		if stop {
			return nil
		}
	}
}

// causedByEvent reports whether the event itself made PostgreSQL refuse it:
// data exception (class 22), integrity constraint violation (class 23), a limit
// that the data exceeds, such as nesting depth (class 54), an exception raised
// by a trigger, or a transaction that ended because the handler was busy for
// too long (25P03). Repeating may still help, for example when a referenced row
// arrives with another event.
func causedByEvent(err error) bool {
	code, _, ok := db.ErrorCode(err)
	if !ok {
		return false
	}
	switch code[:min(2, len(code))] {
	case "22", "23", "54":
		return true
	}
	return code == db.CodeRaiseException || code == codeIdleInTransaction
}

const codeIdleInTransaction = "25P03"

// applySafely turns a panic of the handler into ErrPermanent. The transaction
// is rolled back by then. Without this one record would stop the process again
// after every restart.
func (c *Consumer) applySafely(ctx context.Context, env events.Envelope) (ran bool, err error) {
	defer func() {
		if p := recover(); p != nil {
			c.log.Error("event handler panicked", slog.String("event_id", env.EventID), slog.Any("panic", p), slog.String("stack", string(debug.Stack())))
			ran, err = false, fmt.Errorf("handler panicked: %v: %w", p, ErrPermanent)
		}
	}()
	return c.apply(ctx, env)
}

// process handles one record until it is applied or recorded as rejected. It
// returns an error only when ctx is cancelled; the record must not be
// committed then.
func (c *Consumer) process(ctx context.Context, rec *kgo.Record) error {
	ctx = context.WithValue(ctx, topicKey{}, rec.Topic)
	env, err := events.Parse(rec.Value)
	if err != nil {
		c.log.Error("rejecting invalid event", slog.String("topic", rec.Topic), slog.Int64("offset", rec.Offset), slog.String("error", err.Error()))
		return c.reject(ctx, rec, env, err)
	}
	refused := 0
	var fatal error
	err = c.retry(ctx, "event processing failed; retrying", env.EventID, func() error {
		ran, err := c.applySafely(ctx, env)
		if causedByEvent(err) {
			refused++
		}
		if errors.Is(err, ErrPermanent) || refused >= c.cfg.MaxAttempts {
			fatal = err
			return nil
		}
		if err == nil && !ran {
			c.log.Debug("duplicate event skipped", slog.String("event_id", env.EventID))
		}
		return err
	})
	if err != nil || fatal == nil {
		return err
	}
	c.log.Error("event processing failed permanently; rejecting",
		slog.String("event_id", env.EventID), slog.String("event_type", env.EventType), slog.String("error", fatal.Error()))
	return c.reject(ctx, rec, env, fatal)
}

// reject hands a skipped record to cfg.Rejected and repeats that until it
// succeeds, so no skipped record disappears without a trace.
func (c *Consumer) reject(ctx context.Context, rec *kgo.Record, env events.Envelope, reason error) error {
	if c.cfg.Rejected == nil {
		return nil
	}
	r := RejectedRecord{Topic: rec.Topic, Partition: rec.Partition, Offset: rec.Offset,
		Value: rec.Value, EventID: env.EventID, EventType: env.EventType, Reason: reason.Error()}
	return c.retry(ctx, "recording a rejected event failed; retrying", env.EventID, func() error { return c.cfg.Rejected(ctx, r) })
}

// retry calls f until it succeeds, waiting longer after each failure. It
// returns an error only when ctx ends.
func (c *Consumer) retry(ctx context.Context, msg, eventID string, f func() error) error {
	backoff := minBackoff
	for attempt := 1; ; attempt++ {
		err := f()
		if err == nil {
			return nil
		}
		c.log.Warn(msg, slog.String("event_id", eventID), slog.Int("attempt", attempt),
			slog.Duration("wait", backoff), slog.String("error", err.Error()))
		if err := c.wait(ctx, backoff); err != nil {
			return fmt.Errorf("consumer stopping: %w", err)
		}
		backoff = min(backoff*2, maxBackoff)
	}
}
