import { parse } from 'parse5';
import { randomUUID, createHash } from 'node:crypto';
import { extract } from './evidence.js';

export const urls = {
  official: 'https://luma.com/t1bhjc0d',
  listing: 'https://palaner.com/events/luma-a41a412588',
};
const hosts = new Set(['luma.com', 'www.luma.com', 'lu.ma', 'palaner.com', 'www.palaner.com']);
export function safeUrl(input) {
  let u;
  try {
    u = new URL(input);
  } catch {
    throw new Error('Enter a valid HTTPS event URL.');
  }
  if (
    u.protocol !== 'https:' ||
    u.port ||
    u.username ||
    u.password ||
    u.search ||
    !hosts.has(u.hostname)
  )
    throw new Error(
      'Use a public Luma or Palaner event URL without query parameters, or paste the announcement.',
    );
  u.hash = '';
  return u.href;
}
export function observation(text, kind = 'paste', url = null, stamp = new Date().toISOString()) {
  if (typeof text !== 'string' || !text.trim() || text.length > 12000)
    throw new Error('Evidence must contain 1–12,000 characters.');
  return { id: randomUUID(), text, kind, url, observed: stamp, ...extract(text), error: null };
}
export function obsId(source) {
  return (
    source.id ||
    'legacy-' +
      createHash('sha256')
        .update(JSON.stringify([source.kind, source.url, source.observed, source.text]))
        .digest('hex')
        .slice(0, 32)
  );
}
export function identityConfirmed(data) {
  return (
    data.identity?.official === obsId(data.official) &&
    data.identity?.listing === obsId(data.listing)
  );
}
export function seedSources() {
  return {
    official: observation(
      'Event: Merry Shipmas\nVenue: OJone\nDate: 2026-12-12\nStart: 10:00 IST',
      'snapshot',
      urls.official,
      '2026-12-12',
    ),
    listing: observation(
      'Event: Merry Shipmas\nVenue: Zo House Bangalore (Koramangala)\nDate: 2026-12-12\nStart: 10:00 IST',
      'snapshot',
      urls.listing,
      '2026-12-12',
    ),
  };
}
function flatten(x) {
  if (!x || typeof x !== 'object') return [];
  return Array.isArray(x) ? x.flatMap(flatten) : [x, ...flatten(x['@graph'])];
}
function eventRecord(html) {
  const pending = [parse(html)];
  let event;
  while (pending.length) {
    const el = pending.pop();
    if (
      el.tagName !== 'script' ||
      !el.attrs.some((a) => a.name === 'type' && a.value === 'application/ld+json')
    ) {
      pending.push(...(el.childNodes || []));
      continue;
    }
    try {
      event = flatten(JSON.parse(el.childNodes.map((n) => n.value || '').join(''))).find((e) =>
        [e['@type']].flat().includes('Event'),
      );
    } catch {}
    if (event) break;
  }
  if (!event?.name)
    throw new Error('This page has no supported event record. Paste the visible event details.');
  const dt = String(event.startDate || '');
  const start = dt.match(/T(\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?/);
  const location = Array.isArray(event.location) ? event.location[0] : event.location;
  const entries = {
    Event: event.name,
    Venue: typeof location === 'string' ? location : location?.name,
    Date: dt.slice(0, 10),
    Start: start ? start[1] + ' ' + (start[2] || '') : null,
  };
  const text = Object.entries(entries)
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        k +
        ': ' +
        String(v)
          .replace(/[\r\n]+/g, ' ')
          .slice(0, 240),
    )
    .join('\n');
  return {
    text,
    fields: {
      event: { path: 'Event.name', value: String(event.name) },
      venue: {
        path: typeof location === 'string' ? 'Event.location' : 'Event.location.name',
        value: String(entries.Venue || ''),
      },
      date: { path: 'Event.startDate', value: dt },
      start: { path: 'Event.startDate', value: dt },
    },
  };
}
export function fromHTML(html) {
  return eventRecord(html).text;
}
export async function importUrl(input) {
  const requestedUrl = safeUrl(input);
  let url = requestedUrl;
  const timeout = AbortSignal.timeout(7000);
  for (let hops = 0; hops < 5; hops++) {
    const res = await fetch(url, {
      signal: timeout,
      redirect: 'manual',
      headers: { 'User-Agent': 'EventProof/1.0 public event metadata reader', Accept: 'text/html' },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.has('location')) {
      await res.body?.cancel();
      url = safeUrl(new URL(res.headers.get('location'), url).href);
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error('Publisher returned HTTP ' + res.status + '.');
    }
    const reader = res.body.getReader(),
      chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2500000) {
        await reader.cancel();
        throw new Error('Source exceeded the size limit.');
      }
      chunks.push(value);
    }
    const record = eventRecord(Buffer.concat(chunks).toString('utf8'));
    const source = observation(record.text, 'live', url);
    source.requestedUrl = requestedUrl;
    for (const [field, claim] of Object.entries(source.claims)) {
      if (record.fields[field])
        claim.document = {
          path: record.fields[field].path,
          value: record.fields[field].value.slice(0, 500),
        };
    }
    return source;
  }
  throw new Error('Publisher redirected too many times.');
}
