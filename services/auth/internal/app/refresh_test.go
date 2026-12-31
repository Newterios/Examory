package app_test

import (
	"context"
	"errors"
	"testing"
	"time"

	. "github.com/Newterios/Examory/services/auth/internal/app"
	"github.com/Newterios/Examory/services/auth/internal/app/apptest"
	"github.com/Newterios/Examory/services/auth/internal/domain"
	"github.com/Newterios/Examory/services/platform/events"
)

func TestRefreshKeepsTheSessionWhenTheDatabaseFails(t *testing.T) {
	f := newFixture(t)
	f.mkUser(t, "s@x.kz", domain.RoleStudent)
	ctx := context.Background()
	s, err := f.svc.Login(ctx, "s@x.kz", pw, "", apptest.NoAddressLimit{})
	if err != nil {
		t.Fatal(err)
	}
	f.store.FailUserByID(1)
	if _, err := f.svc.Refresh(ctx, s.RefreshToken, ""); !errors.Is(err, domain.ErrUnavailable) {
		t.Fatalf("database failure: got %v, want ErrUnavailable", err)
	}
	if _, err := f.svc.Refresh(ctx, s.RefreshToken, ""); err != nil {
		t.Fatalf("the same token must work once the database is back: %v", err)
	}
}

func TestRefreshReuseIsAuditedWithoutTheUserRow(t *testing.T) {
	f := newFixture(t)
	f.mkUser(t, "s@x.kz", domain.RoleStudent)
	ctx := context.Background()
	s1, _ := f.svc.Login(ctx, "s@x.kz", pw, "", apptest.NoAddressLimit{})
	s2, err := f.svc.Refresh(ctx, s1.RefreshToken, "")
	if err != nil {
		t.Fatal(err)
	}
	f.store.FailUserByID(1)
	if _, err := f.svc.Refresh(ctx, s1.RefreshToken, ""); !errors.Is(err, domain.ErrInvalidSession) {
		t.Fatalf("reused token: %v", err)
	}
	if n := f.store.AuditActions()["auth.token_reuse:denied"]; n != 1 {
		t.Fatalf("token reuse audit rows: %d, want 1", n)
	}
	if n := len(f.store.EventsOfType(events.TypeUserLoggedOut)); n != 0 {
		t.Fatalf("events without a known user: %d", n)
	}
	if _, err := f.svc.Refresh(ctx, s2.RefreshToken, ""); !errors.Is(err, domain.ErrInvalidSession) {
		t.Fatalf("the family must be revoked: %v", err)
	}
}

func TestRefreshOfInactiveUserRevokesTheFamily(t *testing.T) {
	f := newFixture(t)
	u := f.mkUser(t, "s@x.kz", domain.RoleStudent)
	ctx := context.Background()
	s, _ := f.svc.Login(ctx, "s@x.kz", pw, "", apptest.NoAddressLimit{})
	if err := f.store.InTx(ctx, func(tx Tx) error {
		return tx.UpdateUser(ctx, u.ID, u.Role, domain.StatusDeactivated, f.clk.Now())
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.Refresh(ctx, s.RefreshToken, ""); !errors.Is(err, domain.ErrInvalidSession) {
		t.Fatalf("inactive user: %v", err)
	}
	r, err := f.sess.Lookup(ctx, DigestToken(s.RefreshToken))
	if err != nil || r.Outcome != RefreshRevoked {
		t.Fatalf("family of an inactive user: %+v %v", r, err)
	}
}

// hangUp ends the request as soon as Rotate has answered.
type hangUp struct {
	RefreshStore
	cancel context.CancelFunc
}

func (h hangUp) Rotate(ctx context.Context, old, next string, now time.Time) (RefreshResult, error) {
	defer h.cancel()
	return h.RefreshStore.Rotate(ctx, old, next, now)
}

func TestSecurityAuditSurvivesTheEndOfTheRequest(t *testing.T) {
	f := newFixture(t)
	f.mkUser(t, "s@x.kz", domain.RoleStudent)
	s, _ := f.svc.Login(context.Background(), "s@x.kz", pw, "", apptest.NoAddressLimit{})
	if _, err := f.svc.Refresh(context.Background(), s.RefreshToken, ""); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	f.svc.Sessions = hangUp{f.sess, cancel}
	_, _ = f.svc.Refresh(ctx, s.RefreshToken, "")
	if n := f.store.AuditActions()["auth.token_reuse:denied"]; n != 1 {
		t.Errorf("token reuse audit rows: %d, want 1", n)
	}
	if n := len(f.store.EventsOfType(events.TypeUserLoggedOut)); n != 1 {
		t.Errorf("logged_out events: %d, want 1", n)
	}
}
