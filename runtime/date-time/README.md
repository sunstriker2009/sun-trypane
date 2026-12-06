# Fixed Date & Time operations

The module worker supports `parse-date` (DD/MM/YYYY to ISO date),
`format-date` (an ISO UTC timestamp to its UTC calendar date), and
`utc-to-zone` (an ISO UTC timestamp to a local timestamp with numeric
offset). Input is data only. Use `createTextOperationRunner` to run it.

Configure the worker URL with `platform` (C#, JavaScript, Python or Go key)
and, for conversion, the `zone` IANA identifier. JavaScript and C# use the
runtime's timezone data. Python and Go also need the matching `zoneData`
URL, pointing to a trusted same-origin TZif asset served with the consumer.
The host owns the chosen zone and sample data. Historical zone support and
data versions can differ among platforms. The worker only loads the TZif
asset on conversion and does not infer a URL from the timezone name.
