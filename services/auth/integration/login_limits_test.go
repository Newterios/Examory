//go:build integration

package integration

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	goredis "github.com/redis/go-redis/v9"

	httpadapter "github.com/Newterios/Examory/services/auth/internal/adapters/http"
	"github.com/Newterios/Examory/services/auth/internal/adapters/postgres"
	redisadapter "github.com/Newterios/Examory/services/auth/internal/adapters/redis"
	"github.com/Newterios/Examory/services/auth/internal/app"
	"github.com/Newterios/Examory/services/auth/internal/domain"
	"github.com/Newterios/Examory/services/auth/internal/password"
	"github.com/Newterios/Examory/services/platform/authn"
	"github.com/Newterios/Examory/services/platform/clock"
	"github.com/Newterios/Examory/services/platform/httpx"
	"github.com/Newterios/Examory/services/platform/ids"
	"github.com/Newterios/Examory/services/platform/logging"
	"github.com/Newterios/Examory/services/platform/ratelimit"
)

type countingHasher struct {
	*password.Hasher
	checks atomic.Int64
}

func (h *countingHasher) VerifyGuarded(ctx context.Context, pw, phc string, before func() error, after func(bool)) (bool, bool, error) {
	return h.Hasher.VerifyGuarded(ctx, pw, phc, before, func(ok bool) {
		h.checks.Add(1)
		after(ok)
	})
}

// The limits hold with the counters in Redis, the accounts in PostgreSQL and
// the hash settings of production (4 slots), for 200 logins at one moment.
func TestLoginLimitsOnRealStores(t *testing.T) {
	const n, slots = 200, 4
	redisAddr := env(t, "IT_REDIS_ADDR")
	a := newAccounts(t)
	rdb := goredis.NewClient(&goredis.Options{Addr: redisAddr, Password: os.Getenv("IT_REDIS_PASSWORD")})
	defer rdb.Close()
	prefix := "auth_it_" + randHex(4) + ":"
	t.Cleanup(func() {
		c := goredis.NewClient(&goredis.Options{Addr: redisAddr, Password: os.Getenv("IT_REDIS_PASSWORD")})
		defer c.Close()
		if keys, _ := c.Keys(context.Background(), prefix+"*").Result(); len(keys) > 0 {
			c.Del(context.Background(), keys...)
		}
	})
	clk := clock.System{}
	h := &countingHasher{Hasher: password.New(password.OWASP, slots)}
	pub, priv, _ := ed25519.GenerateKey(rand.Reader)
	signer, _ := authn.NewSigner("k1", priv, "examory-auth", "examory", 10*time.Minute, clk)
	verifier, _ := authn.NewVerifier(authn.StaticKeys{"k1": pub}, authn.VerifierConfig{Issuer: "examory-auth", Audience: "examory"})
	svc, err := app.New(a.ctx, app.Deps{
		Store: postgres.New(a.pool), Sessions: redisadapter.NewRefreshStore(rdb, prefix, time.Hour, time.Hour),
		Lockout: redisadapter.NewLockout(rdb, prefix), Hasher: h, Tokens: tokenIssuer{signer}, Clock: clk, Logger: logging.Discard(),
	})
	if err != nil {
		t.Fatal(err)
	}
	router, err := httpadapter.NewRouter(svc, verifier, httpadapter.Config{
		Engine: httpx.EngineConfig{Logger: logging.Discard()}, Limiter: ratelimit.NewRedis(rdb, prefix+"rl:"),
	})
	if err != nil {
		t.Fatal(err)
	}
	phc, err := h.Hash(a.ctx, pw)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := a.pool.Exec(a.ctx, `INSERT INTO users (id, email, display_name, role, status, password_hash, created_at, updated_at)
		SELECT id, 's' || n || '@x.kz', 'S', 'student', 'active', $2, now(), now() FROM unnest($1::uuid[]) WITH ORDINALITY AS u (id, n)`,
		newIDs(n), phc); err != nil {
		t.Fatal(err)
	}
	// run sends n logins at once and returns the answers and the number of checked passwords.
	run := func(request func(i int) (email, password, addr string)) (map[int]int, int64) {
		h.checks.Store(0)
		var mu sync.Mutex
		codes := map[int]int{}
		start := make(chan struct{})
		var wg sync.WaitGroup
		for i := range n {
			email, pass, addr := request(i)
			req := httptest.NewRequest(http.MethodPost, "/v1/auth/login", strings.NewReader(fmt.Sprintf(`{"email":%q,"password":%q}`, email, pass)))
			req.Header.Set("Content-Type", "application/json")
			req.RemoteAddr = addr + ":40000"
			wg.Add(1)
			go func() {
				defer wg.Done()
				<-start
				w := httptest.NewRecorder()
				router.ServeHTTP(w, req)
				mu.Lock()
				codes[w.Code]++
				mu.Unlock()
			}()
		}
		close(start)
		wg.Wait()
		return codes, h.checks.Load()
	}

	codes, _ := run(func(i int) (string, string, string) { return fmt.Sprintf("s%d@x.kz", i+1), pw, "192.0.2.1" })
	if codes[200] != n {
		t.Fatalf("a class at one address: answers %v, want %d times 200", codes, n)
	}
	// The same address: the correct logins have used up nothing.
	codes, checks := run(func(i int) (string, string, string) {
		return fmt.Sprintf("nobody%d@x.kz", i), "wrong-password-1", "192.0.2.1"
	})
	if checks < 10 || checks > 10+slots-1 || codes[401]+codes[429] != n {
		t.Errorf("one address: %d passwords checked, answers %v", checks, codes)
	}
	threshold := int64(domain.DefaultLockout.Threshold)
	codes, checks = run(func(i int) (string, string, string) {
		return "s1@x.kz", "wrong-password-1", fmt.Sprintf("198.51.100.%d", i+1)
	})
	if checks < threshold || checks > threshold+slots-1 || codes[401]+codes[429] != n {
		t.Errorf("one account: %d passwords checked, answers %v", checks, codes)
	}
}

func newIDs(n int) []string {
	out := make([]string, n)
	for i := range out {
		out[i] = ids.NewV7()
	}
	return out
}
