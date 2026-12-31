package app_test

import (
	"context"
	"errors"
	"testing"
	"time"

	. "github.com/Newterios/Examory/services/auth/internal/app"
	"github.com/Newterios/Examory/services/auth/internal/app/apptest"
	"github.com/Newterios/Examory/services/auth/internal/domain"
	"github.com/Newterios/Examory/services/auth/internal/password"
)

// loginLimit refuses from check number refuseFrom on (0 = never).
type loginLimit struct {
	refuseFrom, checks, failed int
	onCheck                    func(n int)
	failedCtx                  error
	succeeded                  int
	succeededCtx               error
}

func (a *loginLimit) Check(context.Context, string) error {
	a.checks++
	if a.onCheck != nil {
		a.onCheck(a.checks)
	}
	if a.refuseFrom > 0 && a.checks >= a.refuseFrom {
		return &domain.RateLimitedError{RetryAfter: time.Minute}
	}
	return nil
}

func (a *loginLimit) Failed(ctx context.Context) {
	a.failed++
	a.failedCtx = ctx.Err()
}

func (a *loginLimit) Succeeded(ctx context.Context, _ string) {
	a.succeeded++
	a.succeededCtx = ctx.Err()
}

func TestBlockedAddressCostsNoHash(t *testing.T) {
	f := newFixture(t)
	addr := &loginLimit{refuseFrom: 1}
	before := f.hasher.Count()
	_, err := f.svc.Login(context.Background(), "s@x.kz", pw, "", addr)
	var re *domain.RateLimitedError
	if !errors.As(err, &re) || re.RetryAfter != time.Minute {
		t.Fatalf("got %v", err)
	}
	if f.hasher.Count() != before || addr.checks != 1 || addr.failed != 0 {
		t.Fatalf("hash calls %d, address %+v", f.hasher.Count()-before, addr)
	}
}

// The address or the account may be blocked while a login waits for its hash.
func TestLoginRefusedAtItsTurnIsNoFailure(t *testing.T) {
	const email = "s@x.kz"
	key := AccountKey(email)
	for name, c := range map[string]struct {
		addr func(f *fixture) *loginLimit
		is   func(err error) bool
	}{
		"address": {
			addr: func(*fixture) *loginLimit { return &loginLimit{refuseFrom: 2} },
			is:   func(err error) bool { var e *domain.RateLimitedError; return errors.As(err, &e) },
		},
		"account": {
			addr: func(f *fixture) *loginLimit {
				return &loginLimit{onCheck: func(n int) {
					if n == 2 {
						_ = f.lock.Lock(context.Background(), key, time.Minute)
					}
				}}
			},
			is: func(err error) bool { var e *domain.LockedError; return errors.As(err, &e) },
		},
	} {
		t.Run(name, func(t *testing.T) {
			f := newFixture(t)
			f.mkUser(t, email, domain.RoleStudent)
			addr := c.addr(f)
			s, err := f.svc.Login(context.Background(), email, pw, "", addr) // the right password
			if s != nil || !c.is(err) {
				t.Fatalf("session %v, error %v", s, err)
			}
			if addr.checks != 2 || addr.failed != 0 || f.lock.Fails[key] != 0 {
				t.Fatalf("address %+v, account failures %d", addr, f.lock.Fails[key])
			}
			if a := f.store.AuditActions(); a["auth.login:failure"] != 0 || a["auth.login:success"] != 0 {
				t.Fatalf("audit %v", a)
			}
		})
	}
}

func TestFailureCountsAlsoWhenTheClientHasHungUp(t *testing.T) {
	f := newFixture(t)
	ctx, hangUp := context.WithCancel(context.Background())
	addr := &loginLimit{onCheck: func(n int) {
		if n == 2 {
			hangUp()
		}
	}}
	_, err := f.svc.Login(ctx, "s@x.kz", "wrong-password-1", "", addr)
	if !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("got %v", err)
	}
	if addr.failed != 1 || addr.failedCtx != nil || f.lock.Fails[AccountKey("s@x.kz")] != 1 {
		t.Fatalf("address %+v, account failures %v", addr, f.lock.Fails)
	}
	if f.store.AuditActions()["auth.login:failure"] != 1 {
		t.Fatal("failure not audited")
	}
}

func TestCorrectLoginCountsAlsoWhenTheClientHasHungUp(t *testing.T) {
	f := newFixture(t)
	f.mkUser(t, "s@x.kz", domain.RoleStudent)
	ctx, hangUp := context.WithCancel(context.Background())
	limit := &loginLimit{onCheck: func(n int) {
		if n == 2 {
			hangUp()
		}
	}}
	_, _ = f.svc.Login(ctx, "s@x.kz", pw, "", limit)
	if limit.succeeded != 1 || limit.succeededCtx != nil || limit.failed != 0 {
		t.Fatalf("%+v", limit)
	}
}

func TestLoginLeavingTheQueueIsNoFailure(t *testing.T) {
	f := newFixture(t)
	ctx, hangUp := context.WithCancel(context.Background())
	// One hash slot, taken by another check until this login has gone.
	h := password.New(testParams, 1)
	phc, err := h.Hash(ctx, pw)
	if err != nil {
		t.Fatal(err)
	}
	f.svc.Hasher = h
	addr := &loginLimit{onCheck: func(int) { hangUp() }}
	_, _, err = h.VerifyGuarded(context.Background(), pw, phc, func() error {
		_, lerr := f.svc.Login(ctx, "s@x.kz", "wrong-password-1", "", addr)
		if !errors.Is(lerr, domain.ErrUnavailable) && !errors.Is(lerr, context.Canceled) {
			t.Errorf("got %v", lerr)
		}
		return nil
	}, func(bool) {})
	if err != nil {
		t.Fatal(err)
	}
	if addr.failed != 0 || len(f.lock.Fails) != 0 {
		t.Fatalf("address %+v, account failures %v", addr, f.lock.Fails)
	}
}

func TestDamagedHashIsAFailedLogin(t *testing.T) {
	f := newFixture(t)
	u := f.mkUserAs(t, "s@x.kz", domain.RoleStudent) // stored without a hash
	addr := &loginLimit{}
	if _, err := f.svc.Login(context.Background(), u.Email, pw, "", addr); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("got %v", err)
	}
	if addr.failed != 1 || f.lock.Fails[AccountKey(u.Email)] != 1 {
		t.Fatalf("address %+v, account failures %v", addr, f.lock.Fails)
	}
}

var _ LoginLimit = apptest.NoLoginLimit{}
