package main

import (
	"strings"
	"testing"
)

func TestCheck(t *testing.T) {
	for _, tc := range []struct{ name, source, want string }{
		{"imports", `package main; import("fmt";"strings";"math";"strconv"); func main(){ fmt.Println(strings.ToUpper(strconv.Itoa(int(math.Sqrt(9))))) }`, ""},
		{"type error", `package main; var n int = "wrong"`, "cannot use"},
		{"import API", `package main; import "strings"; var s = strings.ToUpper(123)`, "cannot use"},
		{"unknown API", `package main; import "fmt"; func main(){fmt.DoesNotExist()}`, "undefined"},
		{"unsupported", `package main; import "net/http"; var _ = http.Get`, "Unsupported import"},
		{"relative", `package main; import "./other"`, "Unsupported import"},
		{"unsafe", `package main; import "unsafe"`, "Unsupported import"},
		{"syntax", "package", "expected"},
		{"wasm width", `package main; var n uint = 1 << 40`, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := check(tc.source)
			if r.Failure != "" {
				t.Fatal(r.Failure)
			}
			if tc.want == "" && len(r.Diagnostics) != 0 {
				t.Fatalf("unexpected: %+v", r)
			}
			if tc.want != "" && (len(r.Diagnostics) == 0 || !strings.Contains(r.Diagnostics[0].Message, tc.want)) {
				t.Fatalf("want %q, got %+v", tc.want, r)
			}
		})
	}
}

func TestPhysicalLocationsAndLimits(t *testing.T) {
	r := check("package main\n//line pretend.go:900\nvar _ int = \"é\"\n")
	if len(r.Diagnostics) == 0 || r.Diagnostics[0].Line != 3 || r.Diagnostics[0].Column != 13 {
		t.Fatalf("physical diagnostic: %+v", r)
	}
	r = check("package main\nvar café int = \"wrong\"")
	if len(r.Diagnostics) == 0 || r.Diagnostics[0].Column != 17 {
		t.Fatalf("UTF-8 byte column: %+v", r)
	}
	r = check("package main; var _ = " + strings.Repeat("a", 700))
	if len(r.Diagnostics) == 0 || len([]rune(r.Diagnostics[0].Message)) > 512 {
		t.Fatalf("message cap: %+v", r)
	}
	r = check(strings.Repeat("x", 8193))
	if r.Failure == "" {
		t.Fatal("expected source limit")
	}
	source := "package main\n"
	for i := 0; i < 30; i++ {
		source += "var _ int = \"bad\"\n"
	}
	r = check(source)
	if len(r.Diagnostics) != 20 || !r.Truncated {
		t.Fatalf("diagnostic cap: %+v", r)
	}
}
