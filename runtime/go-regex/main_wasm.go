//go:build js && wasm

package main

import (
	"encoding/json"
	"syscall/js"
)

func main() {
	run := js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) != 3 {
			return `{"status":"error"}`
		}
		encoded, err := json.Marshal(regexOperation(args[0].String(), args[1].String(), args[2].String()))
		if err != nil {
			return `{"status":"error"}`
		}
		return string(encoded)
	})
	js.Global().Get("tryPaneGoRegexReady").Invoke(run)
	select {}
}
