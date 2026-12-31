package app

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/Newterios/Examory/services/auth/internal/domain"
	"github.com/Newterios/Examory/services/platform/clock"
	"github.com/Newterios/Examory/services/platform/events"
	"github.com/Newterios/Examory/services/platform/ids"
)

// Producer is the events.md producer name.
const Producer = "auth"

// Deps are the Service dependencies.
type Deps struct {
	Store    Store
	Sessions RefreshStore
	Lockout  Lockout
	Hasher   Hasher
	Tokens   TokenIssuer
	Clock    clock.Clock
	Logger   *slog.Logger
	Policy   domain.LockoutPolicy
}

// Service implements the auth use cases.
type Service struct {
	Deps
	dummyHash string
}

// New builds the service and pre-computes the dummy hash used to equalise
// timing for unknown accounts.
func New(ctx context.Context, d Deps) (*Service, error) {
	if d.Store == nil || d.Sessions == nil || d.Lockout == nil || d.Hasher == nil || d.Tokens == nil || d.Clock == nil || d.Logger == nil {
		return nil, errors.New("app: missing dependency")
	}
	if d.Policy.Threshold == 0 {
		d.Policy = domain.DefaultLockout
	}
	var seed [24]byte
	if _, err := rand.Read(seed[:]); err != nil {
		return nil, err
	}
	dummy, err := d.Hasher.Hash(ctx, base64.RawURLEncoding.EncodeToString(seed[:]))
	if err != nil {
		return nil, fmt.Errorf("app: dummy hash: %w", err)
	}
	return &Service{Deps: d, dummyHash: dummy}, nil
}

// Session is an authenticated session: an access token plus the opaque
// refresh token for the cookie.
type Session struct {
	AccessToken  string
	ExpiresAt    time.Time
	RefreshToken string
	User         domain.User
}

// RefreshTokenBytes is the entropy of refresh tokens (256 bit).
const RefreshTokenBytes = 32

// NewRefreshToken returns a random opaque token and its SHA-256 hex digest.
func NewRefreshToken() (token, digest string, err error) {
	var b [RefreshTokenBytes]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", "", err
	}
	token = base64.RawURLEncoding.EncodeToString(b[:])
	return token, DigestToken(token), nil
}

// DigestToken returns the SHA-256 hex digest stored instead of the token.
func DigestToken(token string) string {
	s := sha256.Sum256([]byte(token))
	return hex.EncodeToString(s[:])
}

// ValidRefreshTokenFormat reports whether s looks like a token we issued.
func ValidRefreshTokenFormat(s string) bool {
	if len(s) != 43 {
		return false
	}
	b, err := base64.RawURLEncoding.DecodeString(s)
	return err == nil && len(b) == RefreshTokenBytes
}

// accountKey identifies an account for lockout without storing the e-mail.
func accountKey(email string) string {
	s := sha256.Sum256([]byte("login:" + email))
	return hex.EncodeToString(s[:])
}

// Login authenticates by e-mail and password. Every credential failure
// returns domain.ErrInvalidCredentials; a locked account returns
// *domain.LockedError and a used-up limit *domain.RateLimitedError, both
// without verifying the password. A correct login never counts for the address.
//
// All limits are read twice: at once, so that a refused login costs no
// hash, and again when it is this login's turn to hash, because others may
// have failed while it waited. The result is counted before the next one gets
// its turn.
func (s *Service) Login(ctx context.Context, email, password, ip string, limit LoginLimit) (*Session, error) {
	email = domain.NormalizeEmail(email)
	key := accountKey(email)
	allowed := func() error {
		if err := limit.Check(ctx, key); err != nil {
			return err
		}
		until, err := s.Lockout.LockedUntil(ctx, key)
		if err != nil {
			return fmt.Errorf("lockout status: %w", err)
		}
		if until.After(s.Clock.Now()) {
			return &domain.LockedError{Until: until}
		}
		return nil
	}
	if err := allowed(); err != nil {
		return nil, err
	}

	var user *domain.User
	if len(email) <= domain.MaxEmailLen {
		var err error
		user, err = s.Store.UserByEmail(ctx, email)
		if err != nil && !errors.Is(err, domain.ErrNotFound) {
			return nil, err
		}
	}
	valid := user != nil && user.Active() && len(password) <= domain.MaxPasswordBytes
	hash := s.dummyHash
	if user != nil && user.Active() {
		hash = user.PasswordHash
	}
	pw := password
	if len(pw) > domain.MaxPasswordBytes {
		pw = pw[:domain.MaxPasswordBytes] // still spend the hash time; valid is false
	}
	var checked, ok bool
	var failure loginFailure
	_, rehash, err := s.Hasher.VerifyGuarded(ctx, pw, hash, allowed, func(match bool) {
		checked, ok = true, match && valid
		if ok {
			cctx, cancel := outliveRequest(ctx)
			defer cancel()
			limit.Succeeded(cctx, key)
		} else {
			failure = s.countFailure(ctx, key, limit)
		}
	})
	if err != nil && !checked {
		if ctx.Err() != nil {
			return nil, unavailable("wait for the password check", err)
		}
		return nil, err
	}
	if err != nil {
		s.Logger.ErrorContext(ctx, "password hash verification error", slog.String("error", err.Error()))
	}
	if !ok {
		return nil, s.loginFailed(ctx, key, user, ip, failure)
	}

	now := s.Clock.Now()
	if err := s.Lockout.Reset(ctx, key); err != nil {
		s.Logger.WarnContext(ctx, "lockout reset failed", slog.String("error", err.Error()))
	}
	if rehash {
		if nh, err := s.Hasher.Hash(ctx, password); err == nil {
			err = s.Store.InTx(ctx, func(tx Tx) error { return tx.UpdatePasswordHash(ctx, user.ID, nh, now) })
			if err != nil {
				s.Logger.WarnContext(ctx, "password rehash failed", slog.String("error", err.Error()))
			}
		}
	}
	sess, err := s.newSession(ctx, *user, now)
	if err != nil {
		return nil, err
	}
	err = s.Store.InTx(ctx, func(tx Tx) error {
		if err := tx.Audit(ctx, AuditEntry{At: now, ActorID: user.ID, Action: "auth.login", TargetType: "user", TargetID: user.ID, Outcome: OutcomeSuccess, IP: ip}); err != nil {
			return err
		}
		return s.publish(ctx, tx, events.TypeUserLoggedIn, events.Actor{UserID: user.ID, Role: string(user.Role)},
			userContext(*user), events.UserLoggedIn{UserID: user.ID, Method: "password"}, user.ID, now)
	})
	if err != nil {
		return nil, err
	}
	return sess, nil
}

// loginFailure is a counted failure of an account.
type loginFailure struct {
	count   int
	lockFor time.Duration
}

// countFailure counts a failed login for the account and the address and
// locks the account when it is time. It also counts when the client has hung up.
func (s *Service) countFailure(ctx context.Context, key string, limit LoginLimit) loginFailure {
	ctx, cancel := outliveRequest(ctx)
	defer cancel()
	limit.Failed(ctx)
	n, err := s.Lockout.Failure(ctx, key, s.Policy.Window)
	if err != nil {
		s.Logger.WarnContext(ctx, "lockout failure counter error", slog.String("error", err.Error()))
	}
	lockFor := s.Policy.LockDuration(n)
	if lockFor > 0 {
		if err := s.Lockout.Lock(ctx, key, lockFor); err != nil {
			s.Logger.WarnContext(ctx, "lockout lock error", slog.String("error", err.Error()))
		}
	}
	return loginFailure{count: n, lockFor: lockFor}
}

// loginFailed audits a counted failure and returns the answer for the client.
func (s *Service) loginFailed(ctx context.Context, key string, user *domain.User, ip string, f loginFailure) error {
	ctx, cancel := outliveRequest(ctx)
	defer cancel()
	now := s.Clock.Now()
	target := ""
	if user != nil {
		target = user.ID
	}
	detail := map[string]string{"account_key": key[:16], "failures": fmt.Sprint(f.count)}
	aerr := s.Store.InTx(ctx, func(tx Tx) error {
		if err := tx.Audit(ctx, AuditEntry{At: now, Action: "auth.login", TargetType: "user", TargetID: target, Outcome: OutcomeFailure, IP: ip, Detail: detail}); err != nil {
			return err
		}
		if f.lockFor > 0 {
			d := map[string]string{"account_key": key[:16], "lock_seconds": fmt.Sprint(int(f.lockFor.Seconds()))}
			return tx.Audit(ctx, AuditEntry{At: now, Action: "auth.lockout", TargetType: "user", TargetID: target, Outcome: OutcomeDenied, IP: ip, Detail: d})
		}
		return nil
	})
	if aerr != nil {
		s.Logger.ErrorContext(ctx, "audit write failed", slog.String("error", aerr.Error()))
	}
	return domain.ErrInvalidCredentials
}

func (s *Service) newSession(ctx context.Context, u domain.User, now time.Time) (*Session, error) {
	tok, exp, err := s.Tokens.Issue(u.ID, u.Role, u.GroupID)
	if err != nil {
		return nil, err
	}
	rt, digest, err := NewRefreshToken()
	if err != nil {
		return nil, err
	}
	if err := s.Sessions.Create(ctx, u.ID, ids.NewV7At(now), digest, now); err != nil {
		return nil, fmt.Errorf("create refresh family: %w", err)
	}
	return &Session{AccessToken: tok, ExpiresAt: exp, RefreshToken: rt, User: u}, nil
}

// Refresh rotates a refresh token. A replayed (already rotated) token
// revokes the whole family and is audited as token reuse.
//
// The database is read before the rotation, so while it is down
// domain.ErrUnavailable leaves the token and its family as they were and the
// client may send the same cookie again. Only an account that is gone or
// inactive ends the session. One case stays open: when Redis rotated the token
// and then stopped answering, the client does not get the new token, and
// sending the old one again counts as reuse.
func (s *Service) Refresh(ctx context.Context, token, ip string) (*Session, error) {
	if !ValidRefreshTokenFormat(token) {
		return nil, domain.ErrInvalidSession
	}
	digest := DigestToken(token)
	cur, err := s.Sessions.Lookup(ctx, digest)
	if err != nil {
		return nil, unavailable("look up refresh token", err)
	}
	var u *domain.User
	switch cur.Outcome {
	case RefreshOK:
		u, err = s.Store.UserByID(ctx, cur.UserID)
		if err != nil && !errors.Is(err, domain.ErrNotFound) {
			return nil, unavailable("read user", err)
		}
		if err != nil || !u.Active() {
			if err := s.Sessions.RevokeFamily(ctx, cur.FamilyID); err != nil {
				s.Logger.WarnContext(ctx, "revoking the session family of an inactive user failed",
					slog.String("family_id", cur.FamilyID), slog.String("error", err.Error()))
			}
			return nil, domain.ErrInvalidSession
		}
	case RefreshReused: // Rotate revokes the family, also while the database is down
	default:
		return nil, domain.ErrInvalidSession
	}

	now := s.Clock.Now()
	newTok, newDigest, err := NewRefreshToken()
	if err != nil {
		return nil, err
	}
	res, err := s.Sessions.Rotate(ctx, digest, newDigest, now)
	if err != nil {
		return nil, unavailable("rotate refresh token", err)
	}
	if res.Outcome == RefreshReused {
		s.tokenReused(ctx, res, ip, now)
	}
	if res.Outcome != RefreshOK || u == nil {
		return nil, domain.ErrInvalidSession
	}
	tok, exp, err := s.Tokens.Issue(u.ID, u.Role, u.GroupID)
	if err != nil {
		return nil, err
	}
	return &Session{AccessToken: tok, ExpiresAt: exp, RefreshToken: newTok, User: *u}, nil
}

// outliveRequest returns a context for a security record or a counter that must
// be written also when the client has hung up.
func outliveRequest(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
}

func unavailable(what string, err error) error {
	return fmt.Errorf("%s: %w: %w", what, domain.ErrUnavailable, err)
}

// tokenReused audits a detected reuse and announces the end of the session.
// The user is read before the transaction, because a use case never takes a
// second pool connection inside InTx. Without the user only the event is
// skipped; the audit record is written all the same.
func (s *Service) tokenReused(ctx context.Context, res RefreshResult, ip string, now time.Time) {
	s.Logger.WarnContext(ctx, "refresh token reuse detected; session family revoked",
		slog.String("user_id", res.UserID), slog.String("family_id", res.FamilyID))
	ctx, cancel := outliveRequest(ctx)
	defer cancel()
	u, err := s.Store.UserByID(ctx, res.UserID)
	if err != nil {
		s.Logger.WarnContext(ctx, "token reuse event skipped: user not read",
			slog.String("user_id", res.UserID), slog.String("error", err.Error()))
	}
	err = s.Store.InTx(ctx, func(tx Tx) error {
		if err := tx.Audit(ctx, AuditEntry{At: now, ActorID: res.UserID, Action: "auth.token_reuse", TargetType: "user", TargetID: res.UserID,
			Outcome: OutcomeDenied, IP: ip, Detail: map[string]string{"family_id": res.FamilyID}}); err != nil {
			return err
		}
		if u == nil {
			return nil
		}
		return s.publish(ctx, tx, events.TypeUserLoggedOut, events.Actor{UserID: u.ID, Role: string(u.Role)}, userContext(*u),
			events.UserLoggedOut{UserID: u.ID, Reason: events.LogoutTokenReuse}, u.ID, now)
	})
	if err != nil {
		s.Logger.ErrorContext(ctx, "token reuse audit failed", slog.String("error", err.Error()))
	}
}

// Logout revokes the family of the presented refresh token. It is
// idempotent: unknown tokens are ignored.
func (s *Service) Logout(ctx context.Context, token, ip string) error {
	if !ValidRefreshTokenFormat(token) {
		return nil
	}
	userID, famID, ok, err := s.Sessions.Revoke(ctx, DigestToken(token))
	if err != nil {
		return err
	}
	if !ok {
		return nil
	}
	now := s.Clock.Now()
	u, err := s.Store.UserByID(ctx, userID)
	if err != nil {
		return nil // account gone; nothing to announce
	}
	return s.Store.InTx(ctx, func(tx Tx) error {
		if err := tx.Audit(ctx, AuditEntry{At: now, ActorID: u.ID, Action: "auth.logout", TargetType: "user", TargetID: u.ID,
			Outcome: OutcomeSuccess, IP: ip, Detail: map[string]string{"family_id": famID}}); err != nil {
			return err
		}
		return s.publish(ctx, tx, events.TypeUserLoggedOut, events.Actor{UserID: u.ID, Role: string(u.Role)}, userContext(*u),
			events.UserLoggedOut{UserID: u.ID, Reason: events.LogoutUser}, u.ID, now)
	})
}

// Me returns the caller's account.
func (s *Service) Me(ctx context.Context, userID string) (*domain.User, error) {
	u, err := s.Store.UserByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if !u.Active() {
		return nil, domain.ErrNotFound
	}
	return u, nil
}

func userContext(u domain.User) events.Context {
	return events.Context{CourseID: events.Ptr(u.GroupCourseID), GroupID: events.Ptr(u.GroupID)}
}

func (s *Service) publish(ctx context.Context, tx Tx, typ string, actor events.Actor, ectx events.Context, payload any, key string, at time.Time) error {
	env, err := events.New(typ, 1, Producer, actor, ectx, payload, at)
	if err != nil {
		return err
	}
	return tx.Publish(ctx, events.TopicUsers, key, env)
}
