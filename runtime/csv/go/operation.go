package main

import (
	"encoding/csv"
	"encoding/json"
	"strings"
)

func parseCsv(text string) string {
	reader := csv.NewReader(strings.NewReader(text))
	reader.FieldsPerRecord = -1
	rows, err := reader.ReadAll()
	if err != nil {
		return "null"
	}
	if rows == nil {
		return "[]"
	}
	output, _ := json.Marshal(rows)
	return string(output)
}
