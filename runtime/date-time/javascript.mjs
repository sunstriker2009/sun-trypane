export function formatInZone(date, zone) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    timeZoneName: 'longOffset',
  });
  const { year, month, day, hour, minute, second, timeZoneName } =
    Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
  return [year.padStart(4, '0'), month, day].join('-') + 'T' + [hour, minute, second].join(':')
    + (timeZoneName === 'GMT' ? '+00:00' : timeZoneName.slice(3));
}

export function runDateJavaScript(operation, input, zone) {
  const [day, month, year] = operation === 'parse-date' ? input.split('/') : [];
  const utc = operation === 'parse-date' ? [year, month, day].join('-') + 'T00:00:00Z' : input;
  const date = new Date(utc);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== utc.slice(0, 19)) return null;
  if (operation === 'utc-to-zone') return formatInZone(date, zone);
  if (operation === 'parse-date' || operation === 'format-date') return date.toISOString().slice(0, 10);
  return null;
}
