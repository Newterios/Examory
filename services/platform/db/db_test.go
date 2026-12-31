package db

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
)

type fakeTx struct {
	pgx.Tx
	committed bool
}

func (t *fakeTx) Commit(ctx context.Context) error {
	t.committed = true
	return ctx.Err()
}
func (t *fakeTx) Rollback(context.Context) error { return nil }

// beginner records the context that BeginTx gets.
type beginner struct {
	tx  *fakeTx
	ctx context.Context
	err error
}

func (b *beginner) BeginTx(ctx context.Context, _ pgx.TxOptions) (pgx.Tx, error) {
	b.ctx = ctx
	if b.err != nil {
		return nil, b.err
	}
	return b.tx, nil
}

func TestInTxLimitsOnlyTheWaitForAConnection(t *testing.T) {
	b := &beginner{tx: &fakeTx{}}
	ctx := context.Background()
	err := InTx(ctx, b, func(pgx.Tx) error {
		if ctx.Err() != nil {
			t.Error("the work inside the transaction must keep the caller's context")
		}
		return nil
	})
	if err != nil || !b.tx.committed {
		t.Fatalf("err=%v committed=%v", err, b.tx.committed)
	}
	dl, ok := b.ctx.Deadline()
	if left := time.Until(dl); !ok || left > AcquireTimeout {
		t.Fatalf("BeginTx may wait without a limit: deadline=%v left=%v", ok, left)
	}
	if b.ctx.Err() == nil {
		t.Error("the timer of the wait must be released after BEGIN")
	}
}

func TestInTxReportsAnExhaustedPool(t *testing.T) {
	b := &beginner{err: context.DeadlineExceeded}
	err := InTx(context.Background(), b, func(pgx.Tx) error { t.Error("fn ran without a transaction"); return nil })
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("got %v", err)
	}
}
