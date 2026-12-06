package main

import (
	"archive/zip"
	"io"
	"path/filepath"
	"runtime"
	"testing"
)

func TestFixedDateOperation(t *testing.T) {
	for _, tc := range []struct{ operation, input, want string }{
		{"parse-date", "29/02/2024", "2024-02-29"},
		{"parse-date", "29/02/2025", ""},
		{"format-date", "2026-01-01T02:30:00Z", "2026-01-01"},
	} {
		got, err := runDate(tc.operation, tc.input, "", nil)
		if err != nil || got != tc.want {
			t.Fatalf("%s(%q) = %q, %v", tc.operation, tc.input, got, err)
		}
	}
	zones, err := zip.OpenReader(filepath.Join(runtime.GOROOT(), "lib", "time", "zoneinfo.zip"))
	if err != nil {
		t.Fatal(err)
	}
	defer zones.Close()
	f, err := zones.Open("Asia/Tokyo")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	data, err := io.ReadAll(f)
	if err != nil {
		t.Fatal(err)
	}
	got, err := runDate("utc-to-zone", "2026-01-01T02:30:00Z", "Asia/Tokyo", data)
	if err != nil || got != "2026-01-01T11:30:00+09:00" {
		t.Fatalf("conversion = %q, %v", got, err)
	}
}
