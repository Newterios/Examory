package postgres

import (
	"errors"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/Newterios/Examory/services/grading/internal/domain"
	"github.com/Newterios/Examory/services/platform/db"
)

func TestSafeText(t *testing.T) {
	for _, c := range []struct {
		in   string
		n    int
		want string
	}{
		{"plain", 10, "plain"},
		{"a\x00b", 10, "ab"},
		{"\x00", 10, ""},
		{"\xff\x00x", 10, "\uFFFDx"},
		{"қазақ", 3, "қаз"},
	} {
		if got := safeText(c.in, c.n); got != c.want {
			t.Errorf("safeText(%q, %d) = %q, want %q", c.in, c.n, got, c.want)
		}
	}
}

func TestTriggerErrorKeepsItsCode(t *testing.T) {
	err := mapErr(&pgconn.PgError{Code: db.CodeRaiseException})
	if code, _, ok := db.ErrorCode(err); !ok || code != db.CodeRaiseException || !errors.Is(err, domain.ErrAlreadyReviewed) {
		t.Fatalf("got %v", err)
	}
}
