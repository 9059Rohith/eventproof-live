import { parseClock } from '../shared/clock.js';
import winkNLP from 'wink-nlp';
import english from 'wink-eng-lite-web-model';
import * as chrono from 'chrono-node';

const nlp = winkNLP(english);
export const fields = [
  'event',
  'venue',
  'campus',
  'building',
  'entrance',
  'room',
  'address',
  'pin',
  'date',
  'start',
  'doors',
  'breakfast',
];
export const normalize = (value) =>
  String(value ?? '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const eventKey = (value) => normalize(value.split(/[|·]/)[0]);
const labels = {
  event: 'event|title',
  venue: 'venue|location',
  room: 'room|hall',
  campus: 'campus',
  building: 'building',
  entrance: 'entrance|gate',
  address: 'address|full address',
  pin: 'map pin|coordinates|pin',
  date: 'date',
  start: 'start(?:s| time)?|kickoff',
  doors: 'doors(?: open)?',
  breakfast: 'breakfast',
};
const referenceDay = new Date('2026-01-01T12:00:00Z');

function dateKey(value) {
  const iso = value.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (iso) {
    if (new Set(iso).size !== 1) return '';
    const d = new Date(iso[0] + 'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().startsWith(iso[0]) ? iso[0] : '';
  }
  const c = chrono.parse(value, referenceDay)[0]?.start;
  if (!c || !c.isCertain('year') || !c.isCertain('month') || !c.isCertain('day')) return '';
  return [c.get('year'), c.get('month'), c.get('day')]
    .map((v, i) => (i ? String(v).padStart(2, '0') : v))
    .join('-');
}

function clockKey(value) {
  const approximate = /^(?:about|around|approximately|approx\.?)\s+/i;
  const clock = parseClock(value.trim().replace(approximate, ''));
  if (!clock) return '';
  const precision = approximate.test(value.trim()) ? 'approx-' : '';
  return precision + (clock.zoned ? 'utc:' : 'local:') + clock.minutes;
}

export function keyFor(field, value) {
  if (field === 'pin') {
    const m = value.trim().match(/^([-+]?\d{1,2}(?:\.\d+)?)\s*,\s*([-+]?\d{1,3}(?:\.\d+)?)$/);
    return m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180
      ? Number(m[1]) + ',' + Number(m[2])
      : '';
  }
  if (field === 'event') return eventKey(value);
  if (field === 'date') return dateKey(value);
  if (['start', 'doors', 'breakfast'].includes(field)) return clockKey(value);
  return normalize(value);
}

// Keep each extraction anchored in the exact line seen by the model.
export function extract(text) {
  const claims = {};
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const doc = nlp.readDoc(text);
  const entities = doc.entities().out(nlp.its.detail);
  for (const field of fields) {
    const label = new RegExp('^(?:' + labels[field] + ')\\s*(?::|=|\\s+at\\s+)\\s*(.+)$', 'i');
    const values = [];
    for (const line of lines) {
      const plain = line
        .replace(/^[^\p{L}\p{N}]+/u, '')
        .replace(/^([^:=]+?)[*_]+([:=])/, '$1$2')
        .replace(/^([^:=]+[:=])[*_]+/, '$1');
      let value = plain.match(label)?.[1]?.trim();
      if (!value && field === 'entrance')
        value = line.match(
          /\b(?:please\s+)?(?:use|enter (?:through|via))\s+(?:the\s+)?((?:north|south|east|west|main|side)\s+(?:entrance|gate)|gate\s+[a-z0-9-]{1,8})\b/i,
        )?.[1];
      if (['breakfast', 'doors', 'start'].includes(field) && (!value || !clockKey(value))) {
        // Anchor the time to its own activity when a sentence lists several activities.
        const clock =
          /(\d{1,2}(?::\d{2}\s*(?:am|pm)?|\s*(?:am|pm))(?:\s*(?:IST|UTC|GMT|[+-]\d\d:\d\d))?)/i;
        const roleClock = new RegExp(
          '\\b(?:' + labels[field] + ')\\b\\s*(?::|=|at|from|is)?\\s*' + clock.source,
          'i',
        );
        const candidate = line.match(roleClock)?.[1]?.trim();
        if (!value || /[,;]|\band\b/i.test(value)) value = candidate || value;
        if (!value && new RegExp('\\b(?:' + labels[field] + ')\\b', 'i').test(line)) {
          const times = line.match(new RegExp(clock.source, 'ig')) || [];
          if (times.length === 1) value = times[0].trim();
        }
      }
      if (value)
        values.push({
          value: value.slice(0, 240),
          excerpt: line.slice(0, 500),
          key: keyFor(field, value),
        });
    }
    if (!values.length && field === 'date') {
      const ent = entities.find((e) => e.type === 'DATE' && dateKey(e.value));
      const line = ent && lines.find((l) => l.includes(ent.value));
      if (line)
        values.push({ value: ent.value, excerpt: line.slice(0, 500), key: dateKey(ent.value) });
    }
    if (values.length)
      claims[field] = { ...values[0], ambiguous: new Set(values.map((v) => v.key)).size > 1 };
  }
  return { claims, entities: entities.slice(0, 30).map((e) => ({ value: e.value, type: e.type })) };
}

export const aliasScope = (ref) =>
  JSON.stringify([normalize(ref.claims.event?.value), ref.claims.date?.key || null]);

export function sameIdentity(ref, other) {
  const a = ref.claims.event,
    b = other.claims.event;
  if (!a?.key || !b?.key || a.ambiguous || b.ambiguous || a.key !== b.key) return false;
  const parts = (c) => c.value.split(/[|·]/).map(normalize).filter(Boolean);
  const left = parts(a),
    right = parts(b);
  // A series name alone cannot settle two distinct city or track suffixes.
  return (
    normalize(a.value) === normalize(b.value) ||
    (left.length > 1 &&
      right.length > 1 &&
      left.slice(1).some((s) => right.slice(1).includes(s)) &&
      ref.claims.date?.key &&
      ref.claims.date.key === other.claims.date?.key)
  );
}
export function compare(ref, other, aliases = [], confirmed = false) {
  const a = ref.claims,
    b = other.claims;
  const sameEvent = confirmed || sameIdentity(ref, other);
  return fields
    .filter((f) => a[f] || b[f])
    .map((field) => {
      const left = a[field],
        right = b[field];
      let status = 'uncertain',
        reason = 'Missing or ambiguous evidence';
      if (ref.error || other.error) {
        status = 'unavailable';
        reason = 'Unable to verify the most recent source read';
      } else if (!sameEvent) reason = 'Event identity needs confirmation';
      else if (field === 'event' && confirmed) {
        status = 'consistent';
        reason = 'Organizer confirmed these event identities';
      } else if (left?.key && right?.key && !left.ambiguous && !right.ambiguous) {
        const isAlias =
          field === 'venue' &&
          aliases.some(
            ([x, y, scope]) =>
              (!scope || scope === aliasScope(ref)) &&
              [normalize(x), normalize(y)].includes(left.key) &&
              [normalize(x), normalize(y)].includes(right.key),
          );
        const mixedZone =
          ['doors', 'breakfast', 'start'].includes(field) &&
          left.key.split(':')[0] !== right.key.split(':')[0];
        if (
          (left.key.startsWith('approx-') || right.key.startsWith('approx-')) &&
          ['doors', 'breakfast', 'start'].includes(field)
        ) {
          if (left.key === right.key) {
            status = 'consistent';
            reason = 'Both sources give the same approximate time';
          } else reason = 'An approximate time needs organizer confirmation';
        } else if (mixedZone) reason = 'Only one source identifies the time zone';
        else {
          status = left.key === right.key || isAlias ? 'consistent' : 'conflict';
          reason = isAlias
            ? 'Organizer-confirmed alias'
            : status === 'consistent'
              ? 'Equivalent claims'
              : 'Sources disagree';
        }
      }
      return { field, left: left ?? null, right: right ?? null, status, reason };
    });
}
