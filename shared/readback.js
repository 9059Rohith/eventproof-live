import { calendarStart } from './clock.js';

function compared(field, expected, observed) {
  return {
    field,
    expected: expected ?? null,
    observed: observed ?? null,
    match: expected === observed,
  };
}

function result(fields) {
  return { status: fields.every((field) => field.match) ? 'Verified' : 'Mismatch', fields };
}

export function verifyGuide(id, published, actual, session = null) {
  const fields = [compared('edition', published.edition, actual?.edition)];
  if (actual?.id !== undefined) fields.push(compared('workspace', id, actual.id));
  if (session || actual?.sessionId) fields.push(compared('sessionId', session, actual?.sessionId));
  const observed = actual?.facts ?? {};
  for (const name of new Set([...Object.keys(published.facts), ...Object.keys(observed)])) {
    fields.push(compared(name, published.facts[name], observed[name]));
  }
  return result(fields);
}

function eventProperties(ics) {
  // Unfold RFC 5545 continuation lines before interpreting properties. Reject duplicates.
  const lines = String(ics)
    .replace(/\r?\n[ \t]/g, '')
    .trim()
    .split(/\r?\n/);
  const properties = new Map();
  let count = 0,
    inside = false;
  if (lines[0] !== 'BEGIN:VCALENDAR' || lines.at(-1) !== 'END:VCALENDAR') return null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      if (inside) return null;
      count++;
      inside = true;
      continue;
    }
    if (line === 'END:VEVENT') {
      if (!inside) return null;
      inside = false;
      continue;
    }
    if (!inside) continue;
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const declaration = line.slice(0, colon);
    const key = declaration.split(';')[0].toUpperCase();
    if (!['UID', 'SEQUENCE', 'DTSTART', 'SUMMARY', 'LOCATION'].includes(key)) continue;
    if (properties.has(key)) return null;
    let value = line.slice(colon + 1);
    if (key === 'DTSTART') value = declaration.toUpperCase() + ':' + value;
    if (key === 'SUMMARY' || key === 'LOCATION')
      value = value.replace(/\\([nN,;\\])/g, (_, char) =>
        char.toLowerCase() === 'n' ? '\n' : char,
      );
    properties.set(key, value);
  }
  return count === 1 && !inside ? properties : null;
}

export function verifyCalendar(id, published, ics, session = null) {
  const properties = eventProperties(ics);
  const values = {
    UID: id + (session ? '-' + session : '') + '@eventproof',
    SEQUENCE: String(published.edition),
    DTSTART: calendarStart(published.date, published.facts.start),
    SUMMARY: published.facts.event,
    LOCATION: [published.facts.venue, published.facts.room].filter(Boolean).join(' · '),
  };
  const fields = Object.entries(values).map(([field, value]) =>
    compared(field, value, properties?.get(field)),
  );
  return result(fields);
}
