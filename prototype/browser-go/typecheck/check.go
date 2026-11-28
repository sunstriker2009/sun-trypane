package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"go/ast"
	"go/importer"
	"go/parser"
	"go/scanner"
	"go/token"
	"go/types"
	"io"
	"strconv"
)

// Generated from the same SDK and js/wasm target as the checker.
//
//go:embed exports/*
var exports embed.FS

var supported = map[string]bool{"fmt": true, "strings": true, "math": true, "strconv": true}

type diagnostic struct {
	Line    int    `json:"line"`
	Column  int    `json:"column"`
	Message string `json:"message"`
}

type result struct {
	Diagnostics []diagnostic `json:"diagnostics"`
	Truncated   bool         `json:"truncated"`
	Failure     string       `json:"failure,omitempty"`
}

func check(source string) result {
	r := result{Diagnostics: []diagnostic{}}
	if len(source) > 8*1024 {
		r.Failure = "Use at most 8 KiB of Go source."
		return r
	}
	fset := token.NewFileSet()
	add := func(pos token.Pos, message string) {
		if len(r.Diagnostics) == 20 {
			r.Truncated = true
			return
		}
		if text := []rune(message); len(text) > 512 {
			message = string(text[:511]) + "…"
		}
		p := fset.PositionFor(pos, false)
		r.Diagnostics = append(r.Diagnostics, diagnostic{p.Line, p.Column, message})
	}
	start := token.Pos(fset.Base())
	file, err := parser.ParseFile(fset, "main.go", source, parser.SkipObjectResolution|parser.AllErrors)
	if err != nil {
		if issues, ok := err.(scanner.ErrorList); ok {
			for _, issue := range issues {
				f := fset.File(start)
				add(f.Pos(issue.Pos.Offset), issue.Msg)
			}
		} else {
			r.Failure = "Could not parse Go source."
		}
		return r
	}
	// Restrict user imports, while the importer can resolve embedded dependencies.
	for _, spec := range file.Imports {
		path, err := strconv.Unquote(spec.Path.Value)
		if err != nil || !supported[path] {
			add(spec.Path.Pos(), "Unsupported import: "+spec.Path.Value+". This spike supports fmt, strings, math, strconv.")
		}
	}
	if len(r.Diagnostics) != 0 {
		return r
	}
	var manifest map[string]string
	data, err := exports.ReadFile("exports/manifest.json")
	if err != nil || json.Unmarshal(data, &manifest) != nil {
		r.Failure = "Package metadata is unavailable."
		return r
	}
	lookup := func(path string) (io.ReadCloser, error) {
		name, ok := manifest[path]
		if !ok {
			return nil, fmt.Errorf("package metadata missing for %s", path)
		}
		data, err := exports.ReadFile("exports/" + name)
		return io.NopCloser(bytes.NewReader(data)), err
	}
	config := types.Config{
		Importer: importer.ForCompiler(fset, "gc", lookup),
		Sizes:    types.SizesFor("gc", "wasm"),
		Error: func(err error) {
			if e, ok := err.(types.Error); ok {
				add(e.Pos, e.Msg)
			}
		},
	}
	_, err = config.Check("snippet", fset, []*ast.File{file}, nil)
	if err != nil && len(r.Diagnostics) == 0 {
		r.Failure = "Type checking could not complete."
	}
	return r
}
