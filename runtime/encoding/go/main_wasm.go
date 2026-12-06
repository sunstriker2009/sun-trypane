//go:build js && wasm

package main

import "syscall/js"

func main() {
	run := js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) != 2 {
			return nil
		}
		output, ok := encodeText(args[0].String(), args[1].String())
		if !ok {
			return nil
		}
		return output
	})
	js.Global().Get("tryPaneGoEncodingReady").Invoke(run)
	select {}
}
