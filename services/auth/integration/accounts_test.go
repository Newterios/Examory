//go:build integration

package integration

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Newterios/Examory/services/auth/internal/adapters/postgres"
	"github.com/Newterios/Examory/services/auth/internal/app"
	"github.com/Newterios/Examory/services/auth/internal/app/apptest"
	"github.com/Newterios/Examory/services/auth/internal/domain"
	"github.com/Newterios/Examory/services/auth/internal/password"
	"github.com/Newterios/Examory/services/platform/clock"
	"github.com/Newterios/Examory/services/platform/db"
	"github.com/Newterios/Examory/services/platform/logging"
	"github.com/Newterios/Examory/services/platform/migrate"
	"github.com/Newterios/Examory/services/platform/outbox"
	"github.com/Newterios/Examory/services/platform/testpg"
)

const bootstrapEmail = "admin@examory.local"

// accounts runs the use cases on a real PostgreSQL with the pool size of
// production; sessions live in memory, so no Redis is needed.
type accounts struct {
	t    *testing.T
	ctx  context.Context
	pool *pgxpool.Pool
	svc  *app.Service
	root app.Actor
}

func newAccounts(t *testing.T) *accounts {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	t.Cleanup(cancel)
	pool, err := db.Open(ctx, db.Config{URL: testpg.New(t), ApplicationName: "auth-it"})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := migrate.Up(ctx, pool, logging.Discard(), postgres.Migrations(), outbox.Migrations()); err != nil {
		t.Fatal(err)
	}
	clk := clock.System{}
	svc, err := app.New(ctx, app.Deps{
		Store: postgres.New(pool), Sessions: apptest.NewSessions(), Lockout: apptest.NewLockout(clk),
		Hasher: password.New(password.Params{MemoryKiB: 64, Iterations: 1, Parallelism: 1, SaltLen: 16, KeyLen: 32}, 4),
		Tokens: apptest.Tokens{Clk: clk}, Clock: clk, Logger: logging.Discard(),
	})
	if err != nil {
		t.Fatal(err)
	}
	if created, err := svc.EnsureBootstrapAdmin(ctx, bootstrapEmail, pw); err != nil || !created {
		t.Fatalf("bootstrap: %v %v", created, err)
	}
	a := &accounts{t: t, ctx: ctx, pool: pool, svc: svc}
	a.root = app.Actor{UserID: a.text(`SELECT id::text FROM users WHERE email = $1`, bootstrapEmail), Role: domain.RoleAdmin}
	return a
}

func (a *accounts) text(sql string, args ...any) string {
	a.t.Helper()
	var s string
	if err := a.pool.QueryRow(a.ctx, sql, args...).Scan(&s); err != nil {
		a.t.Fatal(err)
	}
	return s
}

func (a *accounts) exec(sql string, args ...any) {
	a.t.Helper()
	if _, err := a.pool.Exec(a.ctx, sql, args...); err != nil {
		a.t.Fatal(err)
	}
}

func (a *accounts) user(email string, role domain.Role) app.Actor {
	a.t.Helper()
	u, err := a.svc.CreateUser(a.ctx, a.root, app.CreateUserInput{Email: email, DisplayName: "U", Role: role, Password: pw})
	if err != nil {
		a.t.Fatal(err)
	}
	return app.Actor{UserID: u.ID, Role: role}
}

// both runs f and g at the same moment.
func both(f, g func() error) (ef, eg error) {
	start := make(chan struct{})
	var wg sync.WaitGroup
	wg.Add(2)
	go func() { defer wg.Done(); <-start; ef = f() }()
	go func() { defer wg.Done(); <-start; eg = g() }()
	close(start)
	wg.Wait()
	return ef, eg
}

func TestSignInWorksWhileManyReusedTokensAreRefused(t *testing.T) {
	const n = 10 // the default pool size
	a := newAccounts(t)
	a.user("s@x.kz", domain.RoleStudent)
	old := make([]string, n)
	for i := range old {
		s, err := a.svc.Login(a.ctx, "s@x.kz", pw, "", apptest.NoAddressLimit{})
		if err != nil {
			t.Fatal(err)
		}
		old[i] = s.RefreshToken
		if _, err := a.svc.Refresh(a.ctx, s.RefreshToken, ""); err != nil {
			t.Fatal(err)
		}
	}
	start := make(chan struct{})
	errs := make([]error, n)
	var wg sync.WaitGroup
	for i := range old {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			_, errs[i] = a.svc.Refresh(a.ctx, old[i], "")
		}()
	}
	close(start)
	began := time.Now()
	if _, err := a.svc.Login(a.ctx, "s@x.kz", pw, "", apptest.NoAddressLimit{}); err != nil {
		t.Errorf("login: %v", err)
	}
	if d := time.Since(began); d > time.Second {
		t.Errorf("login took %v, want under 1s", d)
	}
	wg.Wait()
	for i, err := range errs {
		if !errors.Is(err, domain.ErrInvalidSession) {
			t.Errorf("reused token %d: %v", i, err)
		}
	}
	if got := a.text(`SELECT count(*)::text FROM audit_log WHERE action = 'auth.token_reuse'`); got != fmt.Sprint(n) {
		t.Errorf("auth.token_reuse audit rows: %s, want %d", got, n)
	}
}

func TestOneActiveAdminAlwaysRemains(t *testing.T) {
	a := newAccounts(t)
	b := a.user("b@x.kz", domain.RoleAdmin)
	teacher := domain.RoleTeacher
	for round := range 200 {
		e1, e2 := both(
			func() error {
				_, err := a.svc.UpdateUser(a.ctx, a.root, b.UserID, app.UpdateUserInput{Role: &teacher})
				return err
			},
			func() error {
				_, err := a.svc.UpdateUser(a.ctx, b, a.root.UserID, app.UpdateUserInput{Role: &teacher})
				return err
			},
		)
		if n := a.text(`SELECT count(*)::text FROM users WHERE role = 'admin' AND status = 'active'`); n != "1" {
			t.Fatalf("round %d: %s active admins, want 1 (%v, %v)", round, n, e1, e2)
		}
		if (e1 == nil) == (e2 == nil) {
			t.Fatalf("round %d: exactly one change must be refused: %v, %v", round, e1, e2)
		}
		a.exec(`UPDATE users SET role = 'admin'`)
	}
}

func TestMembershipAndRoleChangesDoNotDeadlock(t *testing.T) {
	a := newAccounts(t)
	b := a.user("b@x.kz", domain.RoleAdmin)
	g, err := a.svc.CreateGroup(a.ctx, a.root, app.CreateGroupInput{Name: "SE-2424"})
	if err != nil {
		t.Fatal(err)
	}
	teacher := domain.RoleTeacher
	expected := func(err error) bool {
		return err == nil || errors.Is(err, domain.ErrNotStudent) || errors.Is(err, domain.ErrForbidden) || errors.Is(err, domain.ErrNotMember)
	}
	for round := range 200 {
		x, y := a.root, b
		if round%2 == 1 {
			x, y = y, x
		}
		member := func() error { _, err := a.svc.AddMember(a.ctx, x, g.ID, y.UserID); return err }
		if round%4 >= 2 {
			member = func() error { return a.svc.RemoveMember(a.ctx, x, g.ID, y.UserID) }
		}
		e1, e2 := both(member, func() error {
			_, err := a.svc.UpdateUser(a.ctx, y, x.UserID, app.UpdateUserInput{Role: &teacher})
			return err
		})
		if !expected(e1) || !expected(e2) {
			t.Fatalf("round %d: %v / %v", round, e1, e2)
		}
		a.exec(`UPDATE users SET role = 'admin'`)
	}
}

func TestBootstrapRestoresARegisteredAccount(t *testing.T) {
	a := newAccounts(t)
	st := a.user("next@x.kz", domain.RoleStudent)
	g, err := a.svc.CreateGroup(a.ctx, a.root, app.CreateGroupInput{Name: "SE-2424"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := a.svc.AddMember(a.ctx, a.root, g.ID, st.UserID); err != nil {
		t.Fatal(err)
	}
	const state = `SELECT role || ' ' || status || ' ' || (SELECT count(*) FROM group_members) FROM users WHERE email = $1`
	for _, email := range []string{"next@x.kz", bootstrapEmail} {
		a.exec(`UPDATE users SET status = 'deactivated', deactivated_at = now() WHERE role = 'admin'`)
		if _, err := a.svc.EnsureBootstrapAdmin(a.ctx, email, pw); err != nil {
			t.Fatalf("%s: %v", email, err)
		}
		if got := a.text(state, email); got != "admin active 0" {
			t.Fatalf("%s: %q", email, got)
		}
	}
	if n := a.text(`SELECT count(*)::text FROM audit_log WHERE action = 'admin.bootstrap_restored'`); n != "2" {
		t.Fatalf("audit rows: %s", n)
	}
}
