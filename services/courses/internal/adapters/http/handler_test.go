package httpadapter

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/Newterios/Examory/services/courses/internal/domain"
	"github.com/Newterios/Examory/services/platform/authn"
	"github.com/Newterios/Examory/services/platform/ids"
	"github.com/Newterios/Examory/services/platform/logging"
	"github.com/Newterios/Examory/services/platform/ratelimit"
)

type fakeStore struct {
	summaries []domain.CourseSummary
	access    domain.AccessDecision
	updated   int
	viewed    int
}

func (f *fakeStore) Create(context.Context, authn.Principal, string) (domain.Course, error) {
	return domain.Course{}, nil
}

func (f *fakeStore) List(context.Context, authn.Principal, string, int) ([]domain.CourseSummary, error) {
	return f.summaries, nil
}

func (f *fakeStore) Get(context.Context, authn.Principal, string) (domain.Course, error) {
	return domain.Course{}, nil
}

func (f *fakeStore) Update(_ context.Context, _ authn.Principal, _ string, in domain.Course) (domain.Course, error) {
	if err := in.Prepare(domain.Course{}); err != nil {
		return in, err
	}
	f.updated++
	return in, nil
}

func (f *fakeStore) Assign(context.Context, authn.Principal, string, string, string, bool) error {
	return nil
}

func (f *fakeStore) Access(context.Context, string, string, string) (domain.AccessDecision, error) {
	return f.access, nil
}

func (f *fakeStore) TeacherCourses(context.Context, string) ([]string, error) {
	return nil, nil
}

func (f *fakeStore) View(context.Context, authn.Principal, string, string, int64, bool) (bool, error) {
	f.viewed++
	return true, nil
}

func TestMembershipCredentialsAndRoles(t *testing.T) {
	g := gin.New()
	Handler{Logger: logging.Discard()}.Register(g, func(c *gin.Context) {
		c.Request = c.Request.WithContext(authn.WithPrincipal(c.Request.Context(), authn.Principal{UserID: "student", Role: "student"}))
		c.Next()
	}, "internal-secret")
	for _, tc := range []struct {
		method, path, token string
		want                int
	}{
		{"GET", "/internal/v1/access", "", 401},
		{"GET", "/internal/v1/teacher-courses", "Bearer wrong", 401},
		{"GET", "/internal/v1/access", "Bearer internal-secret", 400},
		{"POST", "/v1/courses", "", 403},
	} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest(tc.method, tc.path, nil)
		r.Header.Set("Authorization", tc.token)
		g.ServeHTTP(w, r)
		if w.Code != tc.want {
			t.Fatal(w.Code, tc.path, w.Body.String())
		}
	}
}

func TestListOmitsModulesAndPutMissingModulesGives400(t *testing.T) {
	cid := ids.NewV7()
	st := &fakeStore{
		summaries: []domain.CourseSummary{{ID: cid, Revision: 1, Title: "Algorithms", Status: "published"}},
		access:    domain.AccessDecision{Allowed: false, Member: true, CourseStatus: "draft"},
	}
	g := gin.New()
	Handler{Store: st, Logger: logging.Discard(), Limiter: ratelimit.NewMemory(nil)}.Register(g, func(c *gin.Context) {
		c.Request = c.Request.WithContext(authn.WithPrincipal(c.Request.Context(), authn.Principal{UserID: ids.NewV7(), Role: authn.RoleTeacher}))
		c.Next()
	}, "internal-secret")

	// List must not contain a "modules" key.
	w := httptest.NewRecorder()
	g.ServeHTTP(w, httptest.NewRequest("GET", "/v1/courses", nil))
	if w.Code != 200 || strings.Contains(w.Body.String(), `"modules"`) {
		t.Fatalf("list code=%d body=%s", w.Code, w.Body.String())
	}

	// PUT without modules must return 400 and not mutate.
	w = httptest.NewRecorder()
	req := httptest.NewRequest("PUT", "/v1/courses/"+cid, strings.NewReader(`{"revision":1,"title":"Algorithms","status":"published"}`))
	req.Header.Set("Content-Type", "application/json")
	g.ServeHTTP(w, req)
	if w.Code != 400 || st.updated != 0 {
		t.Fatalf("put missing modules code=%d updated=%d body=%s", w.Code, st.updated, w.Body.String())
	}

	// Internal access returns allowed, member and course_status.
	w = httptest.NewRecorder()
	req = httptest.NewRequest("GET", "/internal/v1/access?course_id="+cid+"&group_id="+ids.NewV7(), nil)
	req.Header.Set("Authorization", "Bearer internal-secret")
	g.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("access code=%d body=%s", w.Code, w.Body.String())
	}
	var got map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got["allowed"] != false || got["member"] != true || got["course_status"] != "draft" {
		t.Fatalf("access payload = %v", got)
	}
}

func TestViewDurationUpperBoundAndUnknownAccess(t *testing.T) {
	cid, mid := ids.NewV7(), ids.NewV7()
	st := &fakeStore{access: domain.AccessDecision{}}
	g := gin.New()
	Handler{Store: st, Logger: logging.Discard(), Limiter: ratelimit.NewMemory(nil)}.Register(g, func(c *gin.Context) {
		c.Request = c.Request.WithContext(authn.WithPrincipal(c.Request.Context(), authn.Principal{UserID: ids.NewV7(), Role: authn.RoleStudent, GroupID: ids.NewV7()}))
		c.Next()
	}, "internal-secret")

	// View duration above 24 hours (86,400,000 ms) must be rejected with 400.
	w := httptest.NewRecorder()
	req := httptest.NewRequest("POST", "/v1/courses/"+cid+"/materials/"+mid+"/views", strings.NewReader(`{"view_duration_ms":86400001,"completed":true}`))
	req.Header.Set("Content-Type", "application/json")
	g.ServeHTTP(w, req)
	if w.Code != 400 || st.viewed != 0 {
		t.Fatalf("view over 24h code=%d viewed=%d body=%s", w.Code, st.viewed, w.Body.String())
	}

	// Unknown course returns allowed=false, member=false, no course_status.
	w = httptest.NewRecorder()
	req = httptest.NewRequest("GET", "/internal/v1/access?course_id="+cid+"&group_id="+ids.NewV7(), nil)
	req.Header.Set("Authorization", "Bearer internal-secret")
	g.ServeHTTP(w, req)
	if w.Code != 200 || strings.Contains(w.Body.String(), "course_status") {
		t.Fatalf("unknown course access code=%d body=%s", w.Code, w.Body.String())
	}
}
