# Fixed Encoding operations

The module worker handles URL component escaping, UTF-8 Base64 round trips,
and JSON string serialization for JavaScript, C#, Python, and Go. It accepts
operation IDs and text data, never source code. The npm package's
`createTextOperationRunner` manages the module worker, deadlines, and
cancellation. Keep the worker and its JavaScript/Python fixed operations
together, supply the verified Pyodide assets, stage the .NET runtime built from
`runtime/TryPane.Regex.csproj`, and build the Go module with
`bash runtime/encoding/go/build.sh <worker directory>/go`.

Input is normalized to UTF-8 while preserving the byte-order mark. The worker
accepts up to 10,000 UTF-16 units of input and 192 KiB of UTF-8 output. JSON
serialization uses each language's normal escaping behavior.
