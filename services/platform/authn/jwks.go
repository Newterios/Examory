package authn

import (
	"context"
	"crypto/ed25519"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"

	"github.com/Newterios/Examory/services/platform/clock"
)

// JWKSClient fetches and caches the issuer's JWKS.
//
//   - A known key is answered at once. When the set is older than TTL, a
//     refresh runs in the background; no request with a known key waits for it.
//   - Only a request with an unknown kid (or a set older than MaxStale) waits
//     for a refresh, together with all others and never longer than Timeout.
//   - A refresh because of a token starts at most once per MinRefreshInterval,
//     so forged kids cannot be used to hammer the issuer, and at most one
//     request to the issuer is open at any moment.
//   - While the issuer is down, the old set is served until MaxStale has
//     passed since the last successful fetch. After that every kid counts as
//     unknown and tokens are refused. The default of 1h is the longest token
//     lifetime a Verifier accepts: no token issued before that fetch is still
//     valid then, and a key that the issuer has withdrawn must end some time.
//   - Refreshes start only with a request. After a quiet time between TTL and
//     MaxStale the first requests are still answered from the old set.
//   - The response body is capped at 64 KiB and the request has a timeout.
type JWKSClient struct {
	url        string
	http       *http.Client
	ttl        time.Duration
	maxStale   time.Duration
	minRefresh time.Duration
	timeout    time.Duration
	clock      clock.Clock

	mu          sync.Mutex // never held during a request to the issuer
	keys        map[string]ed25519.PublicKey
	fetchedAt   time.Time
	lastAttempt time.Time
	refresh     *refresh // the running refresh, if any
}

// refresh is one request to the issuer. err may be read after done is closed.
type refresh struct {
	done chan struct{}
	err  error
}

// JWKSOptions configures a JWKSClient. Zero values use safe defaults.
type JWKSOptions struct {
	TTL                time.Duration // default 5m
	MaxStale           time.Duration // default 1h, at least TTL
	MinRefreshInterval time.Duration // default 30s
	Timeout            time.Duration // default 5s
	Clock              clock.Clock
	HTTPClient         *http.Client
}

// NewJWKSClient returns a client for the JWKS at url.
func NewJWKSClient(url string, o JWKSOptions) *JWKSClient {
	if o.TTL <= 0 {
		o.TTL = 5 * time.Minute
	}
	if o.MaxStale <= 0 {
		o.MaxStale = MaxTokenLifetime
	}
	o.MaxStale = max(o.MaxStale, o.TTL)
	if o.MinRefreshInterval <= 0 {
		o.MinRefreshInterval = 30 * time.Second
	}
	if o.Timeout <= 0 {
		o.Timeout = 5 * time.Second
	}
	if o.Clock == nil {
		o.Clock = clock.System{}
	}
	hc := o.HTTPClient
	if hc == nil {
		hc = &http.Client{Timeout: o.Timeout}
	}
	return &JWKSClient{url: url, http: hc, ttl: o.TTL, maxStale: o.MaxStale, minRefresh: o.MinRefreshInterval,
		timeout: o.Timeout, clock: o.Clock}
}

const maxJWKSBytes = 64 << 10

// Key implements KeySource.
func (c *JWKSClient) Key(ctx context.Context, kid string) (ed25519.PublicKey, error) {
	c.mu.Lock()
	now := c.clock.Now()
	k, known := c.lookup(kid, now)
	r := c.refresh
	if r == nil && (!known || now.Sub(c.fetchedAt) >= c.ttl) &&
		(c.lastAttempt.IsZero() || now.Sub(c.lastAttempt) >= c.minRefresh) {
		c.lastAttempt = now
		r = c.startRefresh(now)
	}
	c.mu.Unlock()
	if known {
		return k, nil
	}
	if r == nil || c.await(ctx, r) != nil {
		return nil, ErrUnknownKey
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if k, known = c.lookup(kid, c.clock.Now()); known {
		return k, nil
	}
	return nil, ErrUnknownKey
}

// lookup finds kid in a set that is not older than maxStale. c.mu is held.
func (c *JWKSClient) lookup(kid string, now time.Time) (ed25519.PublicKey, bool) {
	k, ok := c.keys[kid]
	return k, ok && now.Sub(c.fetchedAt) < c.maxStale
}

// Ready fetches the JWKS if it was never fetched (readiness probe).
func (c *JWKSClient) Ready(ctx context.Context) error {
	c.mu.Lock()
	if c.keys != nil {
		c.mu.Unlock()
		return nil
	}
	r := c.refresh
	if r == nil {
		r = c.startRefresh(c.clock.Now())
	}
	c.mu.Unlock()
	return c.await(ctx, r)
}

// startRefresh starts the only running refresh. c.mu is held. The refresh does
// not belong to one request, so the end of that request does not cancel it.
func (c *JWKSClient) startRefresh(now time.Time) *refresh {
	r := &refresh{done: make(chan struct{})}
	c.refresh = r
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), c.timeout)
		defer cancel()
		keys, err := c.fetch(ctx)
		c.mu.Lock()
		if err == nil {
			c.keys, c.fetchedAt, c.lastAttempt = keys, now, now
		}
		r.err, c.refresh = err, nil
		c.mu.Unlock()
		close(r.done)
	}()
	return r
}

// await waits for r, but not longer than the timeout and ctx allow.
func (c *JWKSClient) await(ctx context.Context, r *refresh) error {
	ctx, cancel := context.WithTimeout(ctx, c.timeout)
	defer cancel()
	select {
	case <-r.done:
		return r.err
	case <-ctx.Done():
		return fmt.Errorf("fetch jwks: %w", ctx.Err())
	}
}

func (c *JWKSClient) fetch(ctx context.Context) (map[string]ed25519.PublicKey, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("fetch jwks: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("fetch jwks: status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxJWKSBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read jwks: %w", err)
	}
	if len(body) > maxJWKSBytes {
		return nil, fmt.Errorf("jwks too large")
	}
	return ParseJWKSet(body)
}
