package main

import "time"

func runDate(operation, input, zone string, zoneBytes []byte) (string, error) {
	if operation == "parse-date" {
		date, err := time.Parse("02/01/2006", input)
		if err != nil {
			return "", nil
		}
		return date.Format(time.DateOnly), nil
	}

	instant, err := time.Parse("2006-01-02T15:04:05Z", input)
	if err != nil {
		return "", nil
	}
	switch operation {
	case "format-date":
		return instant.Format(time.DateOnly), nil
	case "utc-to-zone":
		target, err := time.LoadLocationFromTZData(zone, zoneBytes)
		if err != nil {
			return "", err
		}
		return instant.In(target).Format("2006-01-02T15:04:05-07:00"), nil
	}
	return "", nil
}
