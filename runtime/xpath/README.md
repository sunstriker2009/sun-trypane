# Fixed XPath operation

The consumer owns samples and formatting. The packaged XPath operation holds
the validation and evaluation logic. C# and Python run in a module worker
through `createTextOperationRunner`; send `xpath` with a JSON input object
containing `xml`, `query`, and a prefix-to-URI `namespaces` map. Supply the
verified Pyodide and lxml assets and the .NET framework directory. Browser
JavaScript uses the packaged `evaluateBrowserXPath` directly because its
native XPath DOM APIs are not available in Web Workers. It parses a detached
XML document and never inserts user content into the page.

DOCTYPE declarations are rejected before parsing. The C# parser additionally
prohibits DTDs and disables external resolution; Python's lxml parser disables
DTD loading, entity expansion, and network access. Results preserve native
node and scalar behavior with input, node-count, and result-size bounds.
