//go:build integration

package integration

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/twmb/franz-go/pkg/kgo"

	"github.com/Newterios/Examory/services/courses/internal/adapters/postgres"
	"github.com/Newterios/Examory/services/courses/internal/domain"
	"github.com/Newterios/Examory/services/platform/authn"
	"github.com/Newterios/Examory/services/platform/db"
	"github.com/Newterios/Examory/services/platform/events"
	"github.com/Newterios/Examory/services/platform/eventschema"
	"github.com/Newterios/Examory/services/platform/ids"
	"github.com/Newterios/Examory/services/platform/kafkax"
	"github.com/Newterios/Examory/services/platform/logging"
	"github.com/Newterios/Examory/services/platform/migrate"
	"github.com/Newterios/Examory/services/platform/outbox"
	"github.com/Newterios/Examory/services/platform/testpg"
)

func TestCourseLifecycleAndKafka(t *testing.T) {
	brokers := os.Getenv("IT_KAFKA_BROKERS")
	if brokers == "" {
		t.Skip("IT_KAFKA_BROKERS required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 40*time.Second)
	defer cancel()
	dsn := testpg.New(t)
	pool, err := db.Open(ctx, db.Config{URL: dsn, MaxConns: 8})
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	internalPool, err := db.Open(ctx, db.Config{URL: dsn, MaxConns: 4})
	if err != nil {
		t.Fatal(err)
	}
	defer internalPool.Close()
	if err = migrate.Up(ctx, pool, logging.Discard(), postgres.Migrations()...); err != nil {
		t.Fatal(err)
	}
	s := postgres.NewWithInternal(pool, internalPool)
	teacher := authn.Principal{UserID: ids.NewV7(), Role: authn.RoleTeacher}
	admin := authn.Principal{UserID: ids.NewV7(), Role: authn.RoleAdmin}
	student := authn.Principal{UserID: ids.NewV7(), Role: authn.RoleStudent, GroupID: ids.NewV7()}
	if _, err = s.Create(ctx, student, "Forbidden"); !errors.Is(err, domain.ErrForbidden) {
		t.Fatal(err)
	}
	if _, err = s.Create(ctx, teacher, "Bad\x00Title"); !errors.Is(err, domain.ErrInvalid) {
		t.Fatalf("NUL title err = %v", err)
	}
	c, err := s.Create(ctx, teacher, "Engineering")
	if err != nil {
		t.Fatal(err)
	}
	other := teacher
	other.UserID = ids.NewV7()
	if _, err = s.Update(ctx, other, c.ID, c); !errors.Is(err, domain.ErrNotFound) {
		t.Fatal(err)
	}
	if err = s.Assign(ctx, admin, c.ID, "group", student.GroupID, true); err != nil {
		t.Fatal(err)
	}
	if err = s.Assign(ctx, admin, c.ID, "group", student.GroupID, true); err != nil {
		t.Fatal(err)
	}
	// Draft course access: group allowed=false (member=true), teacher allowed=true (member=true), unknown course empty status.
	dec, err := s.Access(ctx, c.ID, "group", student.GroupID)
	if err != nil || dec.Allowed || !dec.Member || dec.CourseStatus != "draft" {
		t.Fatalf("draft group access = %+v, err=%v", dec, err)
	}
	dec, err = s.Access(ctx, c.ID, "teacher", teacher.UserID)
	if err != nil || !dec.Allowed || !dec.Member || dec.CourseStatus != "draft" {
		t.Fatalf("draft teacher access = %+v, err=%v", dec, err)
	}
	dec, err = s.Access(ctx, ids.NewV7(), "group", student.GroupID)
	if err != nil || dec.Allowed || dec.Member || dec.CourseStatus != "" {
		t.Fatalf("unknown course access = %+v, err=%v", dec, err)
	}

	if _, err = s.Get(ctx, student, c.ID); !errors.Is(err, domain.ErrNotFound) {
		t.Fatal("draft visible", err)
	}
	if _, err = s.Update(ctx, teacher, c.ID, c); !errors.Is(err, domain.ErrConflict) {
		t.Fatal(err)
	}
	c, err = s.Get(ctx, teacher, c.ID)
	if err != nil {
		t.Fatal(err)
	}
	// Missing modules must fail with ErrInvalid and keep revision intact.
	noMods := domain.Course{Revision: c.Revision, Title: c.Title, Status: "published", Modules: nil}
	if _, err = s.Update(ctx, teacher, c.ID, noMods); !errors.Is(err, domain.ErrInvalid) {
		t.Fatalf("missing modules err = %v", err)
	}
	c.Status = "published"
	c.Modules = []domain.Module{
		{
			Title:  "Week one",
			Status: "published",
			Materials: []domain.Material{
				{Title: "Notes", Status: "published", Kind: "text", Content: "Read this"},
				{Title: "Draft", Status: "draft", Kind: "text", Content: "Secret"},
			},
		},
	}
	c, err = s.Update(ctx, teacher, c.ID, c)
	if err != nil {
		t.Fatal(err)
	}
	// Published course access: both enrolled group and assigned teacher allowed=true.
	dec, err = s.Access(ctx, c.ID, "group", student.GroupID)
	if err != nil || !dec.Allowed || !dec.Member || dec.CourseStatus != "published" {
		t.Fatalf("published group access = %+v, err=%v", dec, err)
	}
	dec, err = s.Access(ctx, c.ID, "teacher", teacher.UserID)
	if err != nil || !dec.Allowed || !dec.Member || dec.CourseStatus != "published" {
		t.Fatalf("published teacher access = %+v, err=%v", dec, err)
	}

	items, err := s.List(ctx, student, "", 10)
	if err != nil || len(items) != 1 || items[0].ID != c.ID || items[0].Status != "published" {
		t.Fatal(items, err)
	}
	if _, err = s.View(ctx, student, c.ID, c.Modules[0].Materials[1].ID, 1, true); !errors.Is(err, domain.ErrNotFound) {
		t.Fatal(err)
	}
	if _, err = s.View(ctx, student, c.ID, c.Modules[0].Materials[0].ID, domain.MaxViewDurationMs+1, true); !errors.Is(err, domain.ErrInvalid) {
		t.Fatalf("duration > 24h err = %v", err)
	}
	// Two parallel completions of the same material succeed and produce one completion row.
	var wg sync.WaitGroup
	viewErrs := make([]error, 2)
	for i := range 2 {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			done, e := s.View(ctx, student, c.ID, c.Modules[0].Materials[0].ID, 5, true)
			if e != nil {
				viewErrs[idx] = e
			} else if !done {
				viewErrs[idx] = errors.New("expected completed=true")
			}
		}(i)
	}
	wg.Wait()
	for _, e := range viewErrs {
		if e != nil {
			t.Fatal(e)
		}
	}
	if done, e := s.View(ctx, student, c.ID, c.Modules[0].Materials[0].ID, 5, false); e != nil || !done {
		t.Fatal(done, e)
	}

	// Archived course access: group allowed=false (member=true), teacher allowed=true (member=true).
	c.Status = "archived"
	c, err = s.Update(ctx, teacher, c.ID, c)
	if err != nil {
		t.Fatal(err)
	}
	dec, err = s.Access(ctx, c.ID, "group", student.GroupID)
	if err != nil || dec.Allowed || !dec.Member || dec.CourseStatus != "archived" {
		t.Fatalf("archived group access = %+v, err=%v", dec, err)
	}
	dec, err = s.Access(ctx, c.ID, "teacher", teacher.UserID)
	if err != nil || !dec.Allowed || !dec.Member || dec.CourseStatus != "archived" {
		t.Fatalf("archived teacher access = %+v, err=%v", dec, err)
	}

	if err = s.Assign(ctx, admin, c.ID, "group", student.GroupID, false); err != nil {
		t.Fatal(err)
	}
	if _, err = s.Get(ctx, student, c.ID); !errors.Is(err, domain.ErrNotFound) {
		t.Fatal(err)
	}
	var n int
	if err = pool.QueryRow(ctx, "SELECT count(*) FROM material_completions").Scan(&n); err != nil || n != 1 {
		t.Fatal(n, err)
	}
	pub, err := kafkax.NewProducer(kafkax.Config{Brokers: strings.Split(brokers, ",")})
	if err != nil {
		t.Fatal(err)
	}
	defer pub.Close()
	consumer, err := kgo.NewClient(kgo.SeedBrokers(strings.Split(brokers, ",")...), kgo.ConsumeTopics(events.TopicCourses), kgo.ConsumeResetOffset(kgo.NewOffset().AtStart()))
	if err != nil {
		t.Fatal(err)
	}
	defer consumer.Close()
	rctx, stop := context.WithCancel(ctx)
	done := make(chan struct{})
	go func() {
		defer close(done)
		_ = outbox.NewRelay(pool, pub, logging.Discard(), outbox.RelayConfig{}).Run(rctx)
	}()
	defer func() { stop(); <-done }()
	validator, err := eventschema.Load("../../../docs/03_architecture/schemas")
	if err != nil {
		t.Fatal(err)
	}
	counts := map[string]int{}
	seen := map[string]bool{}
	for len(seen) < 8 {
		batch := consumer.PollFetches(ctx)
		if errs := batch.Errors(); len(errs) > 0 {
			t.Fatal(errs)
		}
		for it := batch.RecordIter(); !it.Done(); {
			rec := it.Next()
			key := string(rec.Key)
			if key != c.ID && key != student.UserID {
				continue
			}
			if err = validator.Validate(rec.Value); err != nil {
				t.Fatal(err)
			}
			env, e := events.Parse(rec.Value)
			if e != nil {
				t.Fatal(e)
			}
			if seen[env.EventID] {
				continue
			}
			if env.EventType == "material.viewed" {
				if key != student.UserID {
					t.Fatalf("material.viewed key = %q, want student %q", key, student.UserID)
				}
				var p struct{ Completed bool }
				if json.Unmarshal(env.Payload, &p) != nil || !p.Completed {
					t.Fatal("completion lost")
				}
			} else if key != c.ID {
				t.Fatalf("%s key = %q, want course %q", env.EventType, key, c.ID)
			}
			seen[env.EventID] = true
			counts[env.EventType]++
		}
	}
	if counts["course.created"] != 1 || counts["course.updated"] != 4 || counts["material.viewed"] != 3 {
		t.Fatal(counts)
	}
}
