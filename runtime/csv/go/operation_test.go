package main

import "testing"

func TestParseCsv(t *testing.T) {
	for _, tc := range []struct{ text, want string }{
		{"", "[]"},
		{"a,b\nx,\"Toronto, Canada\"\n", `[["a","b"],["x","Toronto, Canada"]]`},
		{"id,note\n1,\"Line one\n\nLine two\"\n2", `[["id","note"],["1","Line one\n\nLine two"],["2"]]`},
		{"id,note\n1,\"missing quote", "null"},
	} {
		if got := parseCsv(tc.text); got != tc.want {
			t.Errorf("parseCsv(%q) = %q; want %q", tc.text, got, tc.want)
		}
	}
}
