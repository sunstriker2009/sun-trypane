# Fixed Go Regex runtime

Run `bash runtime/go-regex/build.sh <directory>` with Go 1.26. The output has
the native Go regexp engine compiled to browser WebAssembly, its Go runtime
shim, and a module worker for TryPane's existing RegexAdapter. The worker only
handles pattern validation, first match, and all matches. It does not compile
or execute user-provided Go source. It reports browser UTF-16 offsets and caps
inputs, capture count, and output size. The client adapter owns cancellation
and the run deadline.
