package main

import (
	"encoding/json"
	"testing"
)

func TestEncoding(t *testing.T) {
	for _, tc := range []struct{ operation, input, want string }{
		{"url-component", "München / 東京 +?", "M%C3%BCnchen%20%2F%20%E6%9D%B1%E4%BA%AC%20%2B%3F"},
		{"base64-utf8", "\uFEFFhello", "Base64: 77u/aGVsbG8=\nDecoded: \uFEFFhello"},
		{"base64-utf8", "", "Base64: \nDecoded: "},
	} {
		if got, ok := encodeText(tc.operation, tc.input); !ok || got != tc.want {
			t.Errorf("%s(%q) returned %q", tc.operation, tc.input, got)
		}
	}
	input := "x\n\"y\"\\\t🙂"
	got, ok := encodeText("json-string", input)
	var decoded string
	if !ok || json.Unmarshal([]byte(got), &decoded) != nil || decoded != input {
		t.Errorf("JSON did not round-trip: %q", got)
	}
	if _, ok := encodeText("unsupported", ""); ok {
		t.Fatal("unknown operation accepted")
	}
}
