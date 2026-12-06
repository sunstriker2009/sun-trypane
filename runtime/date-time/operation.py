from base64 import b64decode
from datetime import datetime
from io import BytesIO
from zoneinfo import ZoneInfo


def run_date(operation, text, zone, zone_bytes):
    try:
        if operation == "parse-date":
            return datetime.strptime(text, "%d/%m/%Y").date().isoformat()
        instant = datetime.fromisoformat(text)
    except ValueError:
        return None
    if operation == "utc-to-zone":
        target = ZoneInfo.from_file(BytesIO(b64decode(zone_bytes)), key=zone)
        return instant.astimezone(target).isoformat()
    if operation == "format-date":
        return instant.date().isoformat()
    return None


run_date
