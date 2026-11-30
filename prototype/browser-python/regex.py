# Fixed operation only: request strings are arguments, never Python source.
import json
import re
from itertools import islice


def trypane_regex(pattern, text, mode):
    try:
        regex = re.compile(pattern)
    except (re.error, OverflowError, RecursionError) as error:
        return json.dumps({"status": "invalid", "message": str(error)[:500]})
    if regex.groups > 128:
        return json.dumps({"status": "invalid", "message": "Use at most 128 capture groups."})
    if mode == "validate":
        return '{"status":"valid"}'
    matches = []
    index = previous = result_bytes = 0
    for match in islice(regex.finditer(text), 101 if mode == "all" else 1):
        start = match.start()
        index += len(text[previous:start].encode("utf-16-le", "surrogatepass")) // 2
        previous = start
        item = {
            "text": match.group(), "index": index, "groups": match.groups(),
            "named": [{"name": name, "value": value} for name, value in match.groupdict().items()],
        }
        result_bytes += len(json.dumps(item).encode("utf-8"))
        if result_bytes > 900000:
            return json.dumps({"status": "invalid", "message": "The result exceeds its size limit; narrow the pattern or input."})
        matches.append(item)
    if not matches:
        return '{"status":"no-match"}'
    return json.dumps({"status": "match", "matches": matches[:100],
                       "groupNumbers": list(range(1, regex.groups + 1)),
                       "truncated": len(matches) > 100})


trypane_regex
