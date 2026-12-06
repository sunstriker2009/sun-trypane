//go:build js && wasm

package main

import "syscall/js"

func main() {
	run := js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) != 1 {
			return "null"
		}
		return parseCsv(args[0].String())
	})
	js.Global().Get("tryPaneGoCsvReady").Invoke(run)
	select {}
}
