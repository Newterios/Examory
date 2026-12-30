//go:build integration

package consumer_test

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Newterios/Examory/services/platform/consumer"
	"github.com/Newterios/Examory/services/platform/db"
	"github.com/Newterios/Examory/services/platform/events"
	"github.com/Newterios/Examory/services/platform/ids"
	"github.com/Newterios/Examory/services/platform/kafkax"
	"github.com/Newterios/Examory/services/platform/logging"
	"github.com/Newterios/Examory/services/platform/migrate"
	"github.com/Newterios/Examory/services/platform/testpg"
)

// TestEventIsAppliedOnceWhenAStuckMemberLosesItsPartition runs two members of
// one group. The first one cannot reach its database for longer than the
// rebalance timeout, so the group gives its partition to the second one.
func TestEventIsAppliedOnceWhenAStuckMemberLosesItsPartition(t *testing.T) {
	brokers := os.Getenv("IT_KAFKA_BROKERS")
	if brokers == "" {
		t.Skip("IT_KAFKA_BROKERS not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	pool, err := db.Open(ctx, db.Config{URL: testpg.New(t), ApplicationName: "consumer-it"})
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := migrate.Up(ctx, pool, logging.Discard(), consumer.Migrations()); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `CREATE TABLE effects (event_id uuid NOT NULL, member text NOT NULL)`); err != nil {
		t.Fatal(err)
	}

	run := strings.ReplaceAll(ids.NewV7(), "-", "")
	topic := "it.consumer." + run
	kcfg := kafkax.Config{Brokers: strings.Split(brokers, ","), ClientID: "consumer-it", AllowAutoTopicCreation: true, RebalanceTimeout: 3 * time.Second}
	producer, err := kafkax.NewProducer(kcfg)
	if err != nil {
		t.Fatal(err)
	}
	defer producer.Close()
	publish := func() string {
		t.Helper()
		env, err := events.New(events.TypeUserLoggedIn, 1, "auth", events.Actor{UserID: "u1", Role: "student"}, events.Context{},
			events.UserLoggedIn{UserID: "u1", Method: "password"}, time.Now())
		if err != nil {
			t.Fatal(err)
		}
		raw, err := json.Marshal(env)
		if err != nil {
			t.Fatal(err)
		}
		if err := producer.Publish(ctx, []kafkax.Message{{Topic: topic, Key: "u1", Value: raw}})[0]; err != nil {
			t.Fatal(err)
		}
		return env.EventID
	}
	waitFor := func(what string, cond func() bool) {
		t.Helper()
		for !cond() {
			select {
			case <-ctx.Done():
				t.Fatalf("timed out waiting for: %s", what)
			case <-time.After(50 * time.Millisecond):
			}
		}
	}
	// effects returns who applied the event, one entry per effect.
	effects := func(id string) string {
		var members string
		if err := pool.QueryRow(ctx, `SELECT coalesce(string_agg(member, ','), '') FROM effects WHERE event_id = $1`, id).Scan(&members); err != nil {
			t.Fatal(err)
		}
		return members
	}

	var down atomic.Bool // the database of the first member
	var tries atomic.Int32
	runCtx, stop := context.WithCancel(ctx)
	start := func(member string) <-chan struct{} {
		c, err := consumer.New(consumer.Config{Kafka: kcfg, Group: "it-" + run, Topics: []string{topic}}, pool,
			func(ctx context.Context, tx pgx.Tx, env events.Envelope) error {
				if member == "first" && down.Load() {
					tries.Add(1)
					return errors.New("connection lost")
				}
				_, err := tx.Exec(ctx, `INSERT INTO effects (event_id, member) VALUES ($1, $2)`, env.EventID, member)
				return err
			}, logging.Discard())
		if err != nil {
			t.Fatal(err)
		}
		done := make(chan struct{})
		go func() { defer close(done); _ = c.Run(runCtx) }()
		return done
	}

	down.Store(true)
	event := publish()
	first := start("first")
	stopped := func(done <-chan struct{}) {
		stop()
		select {
		case <-done:
		case <-time.After(15 * time.Second):
			t.Error("the consumer did not stop")
		}
	}
	defer stopped(first)
	waitFor("the first member to get the event", func() bool { return tries.Load() > 0 })
	second := start("second")
	defer stopped(second)
	waitFor("the second member to apply the event", func() bool { return effects(event) != "" })

	down.Store(false)
	next := publish()
	waitFor("the event after the outage", func() bool { return effects(next) != "" })
	// The first member comes back from its wait, meets the duplicate and its
	// late commit fails; give both members time to show a second effect.
	time.Sleep(7 * time.Second)
	if got := effects(event); got != "second" {
		t.Errorf("the event of the outage was applied by %q, want once by the second member", got)
	}
	if got := effects(next); strings.Contains(got, ",") {
		t.Errorf("the next event was applied by %q, want once", got)
	}
}
