package main

import (
	"strings"
	"testing"
)

func TestRegexOperation(t *testing.T) {
	r := regexOperation(`(?P<word>[a-z]+)([0-9]+)?`, "🙂 abc10 de", "all")
	if r.Status != "match" || len(r.Matches) != 2 || r.Matches[0].Index != 3 ||
		len(r.Matches[0].Named) != 1 || *r.Matches[0].Named[0].Value != "abc" ||
		*r.Matches[0].Groups[1] != "10" || r.Matches[1].Groups[1] != nil {
		t.Fatalf("unexpected Unicode capture result: %+v", r)
	}
	if got := regexOperation(`a*`, "bbb", "all"); got.Status != "match" ||
		len(got.Matches) != 4 || got.Matches[3].Text != "" || got.Matches[3].Index != 3 {
		t.Fatalf("unexpected empty matches: %+v", got)
	}
	for _, tc := range []struct{ pattern, text, mode, want string }{
		{"(", "", "validate", "invalid"},
		{"(?=a)", "", "validate", "invalid"},
		{"(a)", "", "validate", "valid"},
		{"a", "b", "first", "no-match"},
		{strings.Repeat("(a)", 128), "", "validate", "valid"},
		{strings.Repeat("(a)", 129), "", "validate", "invalid"},
		{strings.Repeat("(", 110) + ".+" + strings.Repeat(")", 110), strings.Repeat("a", 10000), "first", "limit"},
	} {
		if got := regexOperation(tc.pattern, tc.text, tc.mode); got.Status != tc.want {
			t.Errorf("mode %q: got %q, want %q", tc.mode, got.Status, tc.want)
		}
	}
	if got := regexOperation("a", strings.Repeat("a", 150), "all"); got.Status != "match" ||
		len(got.Matches) != 100 || !got.Truncated {
		t.Fatalf("expected 100 truncated matches: %+v", got)
	}
}
