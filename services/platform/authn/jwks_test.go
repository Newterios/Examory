package authn

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Newterios/Examory/services/platform/clock"
)

// issuer serves k1; hang makes it hold every request until the test ends.
type issuer struct {
	*httptest.Server
	hits       atomic.Int32
	hang, fail atomic.Bool
}

func newIssuer(t *testing.T) *issuer {
	pub, _ := newKey(t)
	body, err := json.Marshal(JWKSet{Keys: []JWK{PublicJWK("k1", pub)}})
	if err != nil {
		t.Fatal(err)
	}
	release := make(chan struct{})
	s := &issuer{}
	s.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.hits.Add(1)
		if s.hang.Load() {
			select {
			case <-release:
			case <-r.Context().Done():
			}
			return
		}
		if s.fail.Load() {
			http.Error(w, "down", http.StatusServiceUnavailable)
			return
		}
		_, _ = w.Write(body)
	}))
	t.Cleanup(func() { close(release); s.Close() })
	return s
}

func eventually(t *testing.T, what string, cond func() bool) {
	t.Helper()
	for end := time.Now().Add(5 * time.Second); !cond(); time.Sleep(time.Millisecond) {
		if time.Now().After(end) {
			t.Fatalf("timed out waiting for: %s", what)
		}
	}
}

func TestKnownKeyNeverWaitsForTheIssuer(t *testing.T) {
	s, clk := newIssuer(t), clock.NewFake(t0)
	c := NewJWKSClient(s.URL, JWKSOptions{Clock: clk, Timeout: 2 * time.Second})
	ctx := context.Background()
	if _, err := c.Key(ctx, "k1"); err != nil {
		t.Fatal(err)
	}
	clk.Advance(6 * time.Minute) // over the TTL
	s.hang.Store(true)
	var wg sync.WaitGroup
	began := time.Now()
	for range 200 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := c.Key(ctx, "k1"); err != nil {
				t.Error(err)
			}
		}()
	}
	wg.Wait()
	if d := time.Since(began); d > 100*time.Millisecond {
		t.Errorf("200 requests with a cached key took %v, want under 100ms", d)
	}
	eventually(t, "the background refresh", func() bool { return s.hits.Load() == 2 })
	// The hanging refresh blocks neither readiness nor a known key.
	if err := c.Ready(ctx); err != nil {
		t.Error(err)
	}
	if n := s.hits.Load(); n != 2 {
		t.Errorf("requests to the issuer: %d, want 2 (one flight)", n)
	}
}

func TestUnknownKeyWaitsNotLongerThanTheTimeout(t *testing.T) {
	s := newIssuer(t)
	s.hang.Store(true)
	c := NewJWKSClient(s.URL, JWKSOptions{Timeout: 100 * time.Millisecond})
	var wg sync.WaitGroup
	began := time.Now()
	for range 50 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := c.Key(context.Background(), "nope"); !errors.Is(err, ErrUnknownKey) {
				t.Errorf("got %v", err)
			}
		}()
	}
	wg.Wait()
	if d := time.Since(began); d > time.Second {
		t.Errorf("waited %v, want about 100ms", d)
	}
	if n := s.hits.Load(); n != 1 {
		t.Errorf("requests to the issuer: %d, want 1", n)
	}
}

func TestAnEndedRequestDoesNotCancelTheRefresh(t *testing.T) {
	s := newIssuer(t)
	c := NewJWKSClient(s.URL, JWKSOptions{})
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, _ = c.Key(ctx, "k1") // starts the refresh and leaves
	eventually(t, "the key set", func() bool { _, err := c.Key(context.Background(), "k1"); return err == nil })
	if n := s.hits.Load(); n != 1 {
		t.Errorf("requests to the issuer: %d, want 1", n)
	}
}

func TestOldKeySetIsServedForAnHourWhileTheIssuerIsDown(t *testing.T) {
	s, clk := newIssuer(t), clock.NewFake(t0)
	c := NewJWKSClient(s.URL, JWKSOptions{Clock: clk})
	ctx := context.Background()
	if _, err := c.Key(ctx, "k1"); err != nil {
		t.Fatal(err)
	}
	s.fail.Store(true)
	clk.Advance(59 * time.Minute)
	if _, err := c.Key(ctx, "k1"); err != nil {
		t.Fatalf("after 59m: %v", err)
	}
	eventually(t, "the failed refresh", func() bool { c.mu.Lock(); defer c.mu.Unlock(); return s.hits.Load() == 2 && c.refresh == nil })
	clk.Advance(2 * time.Minute)
	if _, err := c.Key(ctx, "k1"); !errors.Is(err, ErrUnknownKey) {
		t.Fatalf("after 61m without the issuer: %v, want ErrUnknownKey", err)
	}
	s.fail.Store(false)
	clk.Advance(time.Minute)
	if _, err := c.Key(ctx, "k1"); err != nil {
		t.Fatalf("the issuer is back: %v", err)
	}
}
