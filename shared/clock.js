// A missing offset means local wall time. Preserve the signed day displacement.
export function parseClock(value) {
  const match = String(value)
    .trim()
    .replace(/\b([ap])\.m\.(?=\s|$)/i, '$1m')
    .match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(IST|UTC|GMT|Z|[+-]\d{2}:\d{2})?$/i);
  if (!match || (!match[2] && !match[3])) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  if (minute > 59 || (match[3] ? hour < 1 || hour > 12 : hour > 23)) return null;
  if (match[3]) hour = (hour % 12) + (match[3].toLowerCase() === 'pm' ? 12 : 0);
  const zone = match[4]?.toUpperCase();
  let offset = zone === 'IST' ? 330 : 0;
  if (zone && /^[+-]/.test(zone)) {
    const hh = Number(zone.slice(1, 3)),
      mm = Number(zone.slice(4));
    if (hh > 14 || mm > 59 || (hh === 14 && mm !== 0)) return null;
    offset = (hh * 60 + mm) * (zone.startsWith('-') ? -1 : 1);
  }
  return { minutes: hour * 60 + minute - offset, zoned: Boolean(zone) };
}
export function calendarStart(date, start) {
  const parsed = parseClock(start);
  if (!parsed?.zoned) return 'DTSTART;VALUE=DATE:' + date.replaceAll('-', '');
  const midnight = Date.parse(date + 'T00:00:00Z');
  return (
    'DTSTART:' +
    new Date(midnight + parsed.minutes * 60000)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace('.000Z', 'Z')
  );
}
