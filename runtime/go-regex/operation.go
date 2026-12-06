package main

import (
	"encoding/json"
	"regexp"
	"unicode/utf16"
)

const (
	maxFieldBytes = 32768
	maxGroups     = 128
	maxMatches    = 100
	maxMatchBytes = 900000
)

type namedCapture struct {
	Name  string  `json:"name"`
	Value *string `json:"value"`
}

type regexMatch struct {
	Text   string         `json:"text"`
	Index  int            `json:"index"`
	Groups []*string      `json:"groups"`
	Named  []namedCapture `json:"named"`
}

type result struct {
	Status       string       `json:"status"`
	Message      string       `json:"message,omitempty"`
	Matches      []regexMatch `json:"matches,omitempty"`
	GroupNumbers []int        `json:"groupNumbers"`
	Truncated    bool         `json:"truncated,omitempty"`
}

func regexOperation(pattern, text, mode string) result {
	if mode != "first" && mode != "all" && mode != "validate" {
		return result{Status: "error"}
	}
	if len(pattern) > maxFieldBytes || len(text) > maxFieldBytes {
		return result{Status: "invalid", Message: "Use at most 32 KiB UTF-8 per field."}
	}

	expression, err := regexp.Compile(pattern)
	if err != nil {
		return result{Status: "invalid", Message: err.Error()}
	}
	if expression.NumSubexp() > maxGroups {
		return result{Status: "invalid", Message: "Use at most 128 capture groups."}
	}
	if mode == "validate" {
		return result{Status: "valid"}
	}
	limit := 1
	if mode == "all" {
		limit = maxMatches + 1
	}
	offsets := expression.FindAllStringSubmatchIndex(text, limit)
	if len(offsets) == 0 {
		return result{Status: "no-match"}
	}

	// Go uses byte offsets; browser text selection uses UTF-16 code units.
	utf16Offsets := make([]int, len(text)+1)
	index := 0
	for byteIndex, r := range text {
		utf16Offsets[byteIndex] = index
		index += utf16.RuneLen(r)
	}
	utf16Offsets[len(text)] = index

	names := expression.SubexpNames()
	groupNumbers := make([]int, expression.NumSubexp())
	for i := range groupNumbers {
		groupNumbers[i] = i + 1
	}
	output := result{Status: "match", GroupNumbers: groupNumbers}
	bytes := 0
	for _, offsets := range offsets {
		if len(output.Matches) == maxMatches {
			output.Truncated = true
			break
		}
		match := regexMatch{
			Text: text[offsets[0]:offsets[1]], Index: utf16Offsets[offsets[0]],
			Groups: make([]*string, len(groupNumbers)), Named: make([]namedCapture, 0),
		}
		for group, name := range names[1:] {
			left, right := offsets[2*group+2], offsets[2*group+3]
			if left >= 0 {
				value := text[left:right]
				match.Groups[group] = &value
			}
			if name != "" {
				match.Named = append(match.Named, namedCapture{Name: name, Value: match.Groups[group]})
			}
		}
		// Bound repeated and overlapping capture data before marshaling it.
		rawBytes := len(match.Text)
		for _, value := range match.Groups {
			if value != nil {
				rawBytes += len(*value)
			}
		}
		for _, capture := range match.Named {
			rawBytes += len(capture.Name)
			if capture.Value != nil {
				rawBytes += len(*capture.Value)
			}
		}
		size := rawBytes
		if size <= maxMatchBytes-bytes {
			encoded, err := json.Marshal(match)
			if err != nil {
				return result{Status: "error"}
			}
			size = len(encoded)
		}
		if size > maxMatchBytes-bytes {
			if len(output.Matches) == 0 {
				return result{Status: "limit"}
			}
			output.Truncated = true
			break
		}
		bytes += size
		output.Matches = append(output.Matches, match)
	}
	return output
}
