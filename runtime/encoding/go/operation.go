package main

import (
	"encoding/base64"
	"encoding/json"
	"net/url"
	"strings"
)

func encodeText(operation, text string) (string, bool) {
	switch operation {
	case "url-component":
		return strings.ReplaceAll(url.QueryEscape(text), "+", "%20"), true
	case "base64-utf8":
		encoded := base64.StdEncoding.EncodeToString([]byte(text))
		decoded, err := base64.StdEncoding.DecodeString(encoded)
		if err != nil {
			return "", false
		}
		return "Base64: " + encoded + "\nDecoded: " + string(decoded), true
	case "json-string":
		encoded, err := json.Marshal(text)
		return string(encoded), err == nil
	}
	return "", false
}
