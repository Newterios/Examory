package http_test

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Newterios/Examory/services/auth/internal/app"
	"github.com/Newterios/Examory/services/auth/internal/domain"
	"github.com/Newterios/Examory/services/auth/internal/password"
	"github.com/Newterios/Examory/services/platform/ids"
)

// Production settings of cmd/auth: password.OWASP and AUTH_HASH_CONCURRENCY=4.
const (
	hashSlots  = 4
	sameMoment = 200
)

// countingHasher counts the passwords that are really compared with a hash.
type countingHasher struct {
	*password.Hasher
	checks atomic.Int64
}

func newCountingHasher() *countingHasher {
	return &countingHasher{Hasher: password.New(password.OWASP, hashSlots)}
}

func (h *countingHasher) VerifyGuarded(ctx context.Context, pw, phc string, before func() error, after func(bool)) (bool, bool, error) {
	return h.Hasher.VerifyGuarded(ctx, pw, phc, before, func(ok bool) {
		h.checks.Add(1)
		after(ok)
	})
}

// loginAtOnce sends n logins at the same moment and counts the answers by status.
func (e *env) loginAtOnce(n int, request func(i int) (email, password, addr string)) map[int]int {
	codes := make([]int, n)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := range n {
		email, pass, addr := request(i)
		req := httptest.NewRequest(http.MethodPost, "/v1/auth/login",
			strings.NewReader(fmt.Sprintf(`{"email":%q,"password":%q}`, email, pass)))
		req.Header.Set("Content-Type", "application/json")
		req.RemoteAddr = addr + ":40000"
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			w := httptest.NewRecorder()
			e.h.ServeHTTP(w, req)
			codes[i] = w.Code
		}()
	}
	close(start)
	wg.Wait()
	byCode := map[int]int{}
	for _, c := range codes {
		byCode[c]++
	}
	return byCode
}

// addStudents stores s0@x.kz, s1@x.kz, ... with the password pw.
func (e *env) addStudents(t *testing.T, h app.Hasher, n int) {
	t.Helper()
	phc, err := h.Hash(context.Background(), pw)
	if err != nil {
		t.Fatal(err)
	}
	for i := range n {
		now := time.Now()
		if err := e.store.InsertUser(context.Background(), domain.User{ID: ids.NewV7(), Email: fmt.Sprintf("s%d@x.kz", i), DisplayName: "S",
			Role: domain.RoleStudent, Status: domain.StatusActive, PasswordHash: phc, CreatedAt: now, UpdatedAt: now}); err != nil {
			t.Fatal(err)
		}
	}
}

func TestAddressLimitHoldsForLoginsAtTheSameMoment(t *testing.T) {
	h := newCountingHasher()
	e := newEnvWith(t, h)
	h.checks.Store(0)
	codes := e.loginAtOnce(sameMoment, func(i int) (string, string, string) {
		return fmt.Sprintf("nobody%d@x.kz", i), "wrong-password-1", "192.0.2.1"
	})
	const limit = 10
	if n := h.checks.Load(); n < limit || n > limit+hashSlots-1 {
		t.Errorf("%d passwords were checked, want %d to %d", n, limit, limit+hashSlots-1)
	}
	if codes[401]+codes[429] != sameMoment || int64(codes[401]) != h.checks.Load() {
		t.Errorf("answers %v for %d checks", codes, h.checks.Load())
	}
}

func TestAccountLockoutHoldsForLoginsAtTheSameMoment(t *testing.T) {
	for _, email := range []string{"s@x.kz", "nobody@x.kz"} {
		t.Run(email, func(t *testing.T) {
			h := newCountingHasher()
			e := newEnvWith(t, h)
			e.createUser(t, "s@x.kz", "student")
			h.checks.Store(0)
			codes := e.loginAtOnce(sameMoment, func(i int) (string, string, string) {
				return email, "wrong-password-1", fmt.Sprintf("198.51.100.%d", i+1)
			})
			threshold := int64(domain.DefaultLockout.Threshold)
			if n := h.checks.Load(); n < threshold || n > threshold+hashSlots-1 {
				t.Errorf("%d passwords were checked, want %d to %d", n, threshold, threshold+hashSlots-1)
			}
			if codes[401]+codes[429] != sameMoment || int64(codes[401]) != h.checks.Load() {
				t.Errorf("answers %v for %d checks", codes, h.checks.Load())
			}
		})
	}
}

// A class starts an exam: everybody signs in at once from one address, and the
// failures that the address may have are still all there afterwards.
func TestClassSignsInAtTheSameMoment(t *testing.T) {
	h := newCountingHasher()
	e := newEnvWith(t, h)
	e.addStudents(t, h, sameMoment)
	codes := e.loginAtOnce(sameMoment, func(i int) (string, string, string) {
		return fmt.Sprintf("s%d@x.kz", i), pw, "192.0.2.1"
	})
	if codes[200] != sameMoment {
		t.Fatalf("answers %v, want %d times 200", codes, sameMoment)
	}
	if got := e.failLogins(t, 11); got != 1 {
		t.Fatalf("%d of 11 wrong logins refused afterwards, want 1: the budget of 10 must be unused", got)
	}
}

// Correct logins of one account are bounded too, each one creates a session.
// Other accounts at the same address do not notice it.
func TestOneAccountHasABoundOfCorrectLogins(t *testing.T) {
	const limit = 30
	h := newCountingHasher()
	e := newEnvWith(t, h)
	e.addStudents(t, h, 2)
	h.checks.Store(0)
	codes := e.loginAtOnce(sameMoment, func(int) (string, string, string) { return "s0@x.kz", pw, "192.0.2.1" })
	if n := h.checks.Load(); n < limit || n > limit+hashSlots-1 || int64(codes[200]) != n || codes[200]+codes[429] != sameMoment {
		t.Errorf("answers %v for %d checks, want %d to %d", codes, n, limit, limit+hashSlots-1)
	}
	e.login(t, "s1@x.kz")
	if got := e.failLogins(t, 11); got != 1 {
		t.Errorf("%d of 11 wrong logins refused, want 1: the budget of the address must be unused", got)
	}
}
