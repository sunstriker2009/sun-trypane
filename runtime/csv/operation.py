import csv
from io import StringIO
from json import dumps


def parse_csv(text):
    try:
        return dumps([row for row in csv.reader(StringIO(text, newline=""), strict=True) if row])
    except csv.Error:
        return "null"


parse_csv
