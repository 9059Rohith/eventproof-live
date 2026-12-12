import { calendarStart } from '../shared/clock.js';
const escape = (s) =>
  String(s ?? '')
    .replaceAll('\\', '\\\\')
    .replace(/[\r\n]+/g, '\\n')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,');
const stamp = (date) =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z/, 'Z');
function fold(line) {
  let out = '',
    width = 0;
  for (const c of line) {
    const n = Buffer.byteLength(c);
    if (width + n > 74) {
      out += '\r\n ';
      width = 1;
    }
    out += c;
    width += n;
  }
  return out;
}
export function calendar(id, pub) {
  const date = pub.date.replaceAll('-', '');
  const dt = new Date(pub.date + 'T00:00:00Z');
  dt.setUTCDate(dt.getUTCDate() + 1);
  const start = calendarStart(pub.date, pub.facts.start);
  const time = [start];
  if (start.includes('VALUE=DATE'))
    time.push('DTEND;VALUE=DATE:' + dt.toISOString().slice(0, 10).replaceAll('-', ''));
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//EventProof//Arrival//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:' + id + '@eventproof',
      'SEQUENCE:' + pub.edition,
      'DTSTAMP:' + stamp(new Date(pub.publishedAt)),
      ...time,
      'SUMMARY:' + escape(pub.facts.event),
      'LOCATION:' + escape([pub.facts.venue, pub.facts.room].filter(Boolean).join(' · ')),
      'DESCRIPTION:' + escape(pub.correction),
      'END:VEVENT',
      'END:VCALENDAR',
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}
