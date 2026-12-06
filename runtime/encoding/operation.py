from base64 import b64decode, b64encode
from json import dumps
from urllib.parse import quote


def encode_text(operation, text):
    if operation == "url-component":
        return quote(text, safe="")
    if operation == "base64-utf8":
        encoded = b64encode(text.encode("utf-8")).decode("ascii")
        decoded = b64decode(encoded, validate=True).decode("utf-8")
        return "Base64: " + encoded + "\nDecoded: " + decoded
    if operation == "json-string":
        return dumps(text)
    return None


encode_text
