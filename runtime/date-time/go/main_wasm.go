//go:build js && wasm

package main

import "syscall/js"

func main() {
	run := js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) != 4 {
			return nil
		}
		var zoneBytes []byte
		if args[3].Type() == js.TypeObject {
			zoneBytes = make([]byte, args[3].Get("byteLength").Int())
			js.CopyBytesToGo(zoneBytes, args[3])
		}
		output, err := runDate(args[0].String(), args[1].String(), args[2].String(), zoneBytes)
		if err != nil {
			return map[string]any{"error": true}
		}
		if output == "" {
			return nil
		}
		return output
	})
	js.Global().Get("tryPaneGoDateReady").Invoke(run)
	select {}
}
