# Fixed CSV operation

The module worker accepts the `parse-csv` operation and CSV text data. It returns
the records as a JSON array and does not interpret cell contents as code. It
strips a leading byte-order mark and normalizes CRLF/CR to LF before invoking
the selected JavaScript, C#, Python, or Go parser. It accepts up to 10,000
UTF-16 units and bounds the JSON output. Each engine retains its existing CSV
dialect behavior, including how it reports malformed records.

Consumers can use the existing `createTextOperationRunner`. Keep the worker and
fixed operations together, supply the verified Pyodide assets, stage the
.NET package's framework, and build the Go runtime with
`bash runtime/csv/go/build.sh <worker directory>/go`.
