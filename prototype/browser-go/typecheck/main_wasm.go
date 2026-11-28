package main

import (
	"encoding/json"
	"syscall/js"
)

func main() {
	data, err := json.Marshal(check(js.Global().Get("trypaneInput").String()))
	if err != nil {
		panic(err)
	}
	js.Global().Set("trypaneResult", js.Global().Get("JSON").Call("parse", string(data)))
}
