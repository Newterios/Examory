package app_test

import (
	"context"
	"errors"
	"testing"

	"github.com/Newterios/Examory/services/platform/courseaccess"
	"github.com/Newterios/Examory/services/platform/logging"
	"github.com/Newterios/Examory/services/quizzes/internal/app"
	"github.com/Newterios/Examory/services/quizzes/internal/domain"
)

// An open attempt must survive an outage of courses and a lost enrollment;
// only starting an attempt depends on the membership check.
func TestOpenAttemptDoesNotDependOnCourses(t *testing.T) {
	f := newFixture(t)
	q := f.publishedQuiz()
	a := f.actor(f.studentA)
	at, err := f.svc.StartAttempt(f.ctx, a, q.ID)
	must(t, err)
	question := at.Questions[0]

	calls := 0
	var verdict error
	f.svc = app.New(f.store, f.clk, logging.Discard(), app.Config{Access: courseaccess.CheckFunc(
		func(context.Context, string, string, string) (bool, error) { calls++; return false, verdict })})

	for _, verdict = range []error{courseaccess.ErrUnavailable, nil} { // outage, then unenrolled
		_, err = f.svc.GetAttempt(f.ctx, a, at.ID)
		must(t, err)
		_, err = f.svc.MarkShown(f.ctx, a, at.ID, question.ID)
		must(t, err)
		ack, err := f.svc.SaveAnswer(f.ctx, a, at.ID, question.ID, []string{question.Options[0].ID})
		must(t, err)
		if !ack.Saved {
			t.Fatalf("answer not saved: %+v", ack)
		}
	}

	// Ownership and group still come from the token.
	moved := a
	moved.GroupID = f.group2
	for name, other := range map[string]app.Actor{"moved to another group": moved, "another student": f.actor(f.studentB)} {
		if _, err := f.svc.GetAttempt(f.ctx, other, at.ID); !errors.Is(err, domain.ErrNotFound) {
			t.Errorf("%s: read got %v", name, err)
		}
		if _, err := f.svc.SaveAnswer(f.ctx, other, at.ID, question.ID, []string{question.Options[0].ID}); !errors.Is(err, domain.ErrNotFound) {
			t.Errorf("%s: save got %v", name, err)
		}
		if _, err := f.svc.Submit(f.ctx, other, at.ID, "submit-foreign-01"); !errors.Is(err, domain.ErrNotFound) {
			t.Errorf("%s: submit got %v", name, err)
		}
	}

	_, err = f.svc.Submit(f.ctx, a, at.ID, "submit-scoped-001")
	must(t, err)
	_, err = f.svc.Submit(f.ctx, a, at.ID, "submit-scoped-001") // replay
	must(t, err)
	if calls != 0 {
		t.Fatalf("an open attempt asked courses %d times", calls)
	}
}

func TestStartAttemptRequiresCurrentEnrollment(t *testing.T) {
	f := newFixture(t)
	q := f.publishedQuiz()
	a := f.actor(f.studentA)
	var allowed bool
	var verdict error
	f.svc = app.New(f.store, f.clk, logging.Discard(), app.Config{Access: courseaccess.CheckFunc(
		func(_ context.Context, course, teacher, group string) (bool, error) {
			return allowed && course == q.CourseID && teacher == "" && group == f.group1, verdict
		})})

	_, err := f.svc.StartAttempt(f.ctx, a, q.ID)
	wantErr(t, err, domain.ErrNotFound)
	verdict = courseaccess.ErrUnavailable
	_, err = f.svc.StartAttempt(f.ctx, a, q.ID)
	wantErr(t, err, courseaccess.ErrUnavailable)
	allowed, verdict = true, nil
	_, err = f.svc.StartAttempt(f.ctx, a, q.ID)
	must(t, err)
}
