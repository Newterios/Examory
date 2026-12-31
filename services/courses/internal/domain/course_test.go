package domain

import "testing"

func TestOrderedMaterialVisibilityAndIDs(t *testing.T) {
	c := Course{
		Title:  "Introduction",
		Status: "published",
		Modules: []Module{
			{
				Title:  "First",
				Status: "published",
				Materials: []Material{
					{Title: "Public", Status: "published", Kind: "link", Content: "https://example.org/"},
					{Title: "Draft", Status: "draft", Kind: "text", Content: "Review"},
				},
			},
			{Title: "Hidden", Status: "archived"},
		},
	}
	if err := c.Prepare(Course{}); err != nil {
		t.Fatal(err)
	}
	vis := c.Published()
	if len(vis.Modules) != 1 || len(vis.Modules[0].Materials) != 1 {
		t.Fatal(vis)
	}
	if _, ok := c.FindPublished(c.Modules[0].Materials[1].ID); ok {
		t.Fatal("draft visible")
	}
	c.Modules[0].Materials[0].Content = "file:///tmp/file"
	if c.Prepare(c) == nil {
		t.Fatal("unsafe link accepted")
	}
}

func TestRejectForeignAndDuplicateIDs(t *testing.T) {
	m := Module{ID: "foreign", Title: "Imported", Status: "published"}
	c := Course{Title: "Course", Status: "published", Modules: []Module{m}}
	if c.Prepare(Course{}) == nil {
		t.Fatal("foreign id accepted")
	}
	c.Modules = append(c.Modules, m)
	if c.Prepare(c) == nil {
		t.Fatal("duplicate")
	}
}

func TestMissingModulesRejectedAndExplicitEmptyAllowed(t *testing.T) {
	missing := Course{Title: "Course", Status: "published", Modules: nil}
	if err := missing.Prepare(Course{}); err != ErrInvalid {
		t.Fatalf("missing modules err = %v, want ErrInvalid", err)
	}
	empty := Course{Title: "Course", Status: "published", Modules: []Module{}}
	if err := empty.Prepare(Course{}); err != nil {
		t.Fatalf("explicit empty modules err = %v, want nil", err)
	}
}

func TestNullByteRejected(t *testing.T) {
	if Title("Bad\x00Title") {
		t.Fatal("title with NUL accepted")
	}
	c := Course{
		Title:  "Course",
		Status: "published",
		Modules: []Module{
			{
				Title:  "Mod\x00One",
				Status: "published",
			},
		},
	}
	if err := c.Prepare(Course{}); err != ErrInvalid {
		t.Fatalf("module title NUL err = %v, want ErrInvalid", err)
	}
	c.Modules[0].Title = "Mod One"
	c.Modules[0].Materials = []Material{
		{Title: "Mat", Status: "published", Kind: "text", Content: "hello\x00world"},
	}
	if err := c.Prepare(Course{}); err != ErrInvalid {
		t.Fatalf("material content NUL err = %v, want ErrInvalid", err)
	}
}
