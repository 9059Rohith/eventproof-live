import test from 'node:test';
import assert from 'node:assert/strict';
import { extract, compare, keyFor } from '../server/evidence.js';
import { fromHTML, observation, safeUrl, seedSources } from '../server/sources.js';
import { createCase, mutate, authorized, desk } from '../server/workflow.js';
import { calendar } from '../server/calendar.js';
import { calendarStart } from '../shared/clock.js';
const event = 'Event: Local Makers\n';
const review = (a, b, field) =>
  compare(observation(event + a), observation(event + b)).find((x) => x.field === field);
test('archive contains a venue conflict, quoted exactly', () => {
  const { official, listing } = seedSources();
  const venue = compare(official, listing).find((x) => x.field === 'venue');
  assert.equal(venue.status, 'conflict');
  assert.ok(official.text.includes(venue.left.excerpt));
});
test('distinguish breakfast, doors and kickoff roles', () => {
  const c = extract('Breakfast at 8 am IST\nDoors: 9 AM IST\nStart: 10:00 IST').claims;
  assert.notEqual(c.breakfast.key, c.doors.key);
  assert.notEqual(c.start.key, c.doors.key);
});
test('identity mismatch makes associated claims uncertain', () => {
  const [venue] = compare(
    observation(event + 'Venue: Bay'),
    observation('Event: Other\nVenue: Dock'),
  ).filter((x) => x.field === 'venue');
  assert.equal(venue.status, 'uncertain');
});
test('ambiguous, missing and zoneless claims retain uncertainty', () => {
  assert.equal(review('Venue: Bay\nVenue: Dock', 'Venue: Dock', 'venue').status, 'uncertain');
  assert.equal(review('Room: C', 'Venue: C', 'room').status, 'uncertain');
  assert.equal(review('Start: 9 am', 'Start: 9 am UTC', 'start').status, 'uncertain');
});
test('clocks support meridiem, explicit offsets and midnight crossings', () => {
  assert.equal(review('Start: 9 am IST', 'Start: 03:30 UTC', 'start').status, 'consistent');
  assert.equal(review('Start: 4 am IST', 'Start: 22:30 UTC', 'start').status, 'conflict');
  assert.equal(calendarStart('2026-12-12', '4 am IST'), 'DTSTART:20261211T223000Z');
  assert.equal(keyFor('start', '25:10 UTC'), '');
  assert.equal(keyFor('start', '10:00 Mars'), '');
});
test('incomplete and invalid dates are excluded', () => {
  assert.equal(keyFor('date', 'Dec 12'), '');
  assert.equal(keyFor('date', '2026-02-31'), '');
  assert.equal(keyFor('date', '12 December 2026'), '2026-12-12');
});
test('supported event URL input contract', () => {
  assert.equal(safeUrl('https://luma.com/example#event'), 'https://luma.com/example');
  for (const url of [
    'https://example.com/event',
    'http://luma.com/test',
    'https://luma.com/event?invite=sample',
  ])
    assert.throws(() => safeUrl(url));
});
test('reads JSON-LD graph, date and fractional second zone', () => {
  const obj = {
    '@graph': [
      {
        '@type': 'Event',
        name: 'Meet',
        location: { name: 'Hall' },
        startDate: '2026-12-12T10:00:00.000+05:30',
      },
    ],
  };
  const text = fromHTML('<script type="application/ld+json">' + JSON.stringify(obj) + '</script>');
  assert.match(text, /Start: 10:00 \+05:30/);
  assert.match(text, /Venue: Hall/);
  assert.throws(() => fromHTML('<p>Private page</p>'));
});
test('private credential omitted from desk and different workspaces isolated', () => {
  const a = createCase(),
    b = createCase();
  assert.ok(authorized(a.data, a.token));
  assert.ok(!authorized(a.data, b.token));
  assert.ok(!('owner' in desk(a.data)));
  assert.notEqual(a.data.id, b.data.id);
});
test('organizer alias reconciles venue comparison', async () => {
  const { data } = createCase();
  const d = await mutate(data, 'alias', { revision: 1 });
  assert.equal(
    desk(d).findings.find((x) => x.field === 'venue').reason,
    'Organizer-confirmed alias',
  );
});
test('stale drafts cannot publish; retry after success is idempotent', async () => {
  const { data } = createCase();
  let d = await mutate(data, 'propose', { revision: 1 });
  const stale = d.proposal.id;
  d = await mutate(d, 'source', {
    revision: d.revision,
    side: 'official',
    mode: 'paste',
    text: event + 'Venue: New\nDate: 2026-12-14',
  });
  await assert.rejects(mutate(d, 'approve', { revision: d.revision, proposalId: stale }), {
    status: 409,
  });
  d = await mutate(d, 'propose', { revision: d.revision });
  const input = { revision: d.revision, proposalId: d.proposal.id };
  d = await mutate(d, 'approve', input);
  assert.equal(d.published.facts.venue, 'New');
  assert.equal(await mutate(d, 'approve', input), d);
});
test('missing official date blocks publication', async () => {
  const { data } = createCase();
  const d = await mutate(data, 'source', {
    revision: 1,
    side: 'official',
    mode: 'paste',
    text: event + 'Venue: Dock',
  });
  await assert.rejects(mutate(d, 'propose', { revision: d.revision }), { status: 422 });
});
test('calendar lines are folded by byte, escaped, stable UID across editions', () => {
  const p = {
    edition: 1,
    date: '2026-12-14',
    publishedAt: '2026-12-12T00:00:00Z',
    facts: { event: 'Café'.repeat(45), venue: 'A, B; C' },
    correction: 'Line 1\nLine 2',
  };
  const file = calendar('demo', p);
  assert.ok(file.split('\r\n').every((x) => Buffer.byteLength(x) <= 75));
  assert.match(file, /LOCATION:A\\, B\\; C/);
  assert.match(file, /DTEND;VALUE=DATE:20261215/);
  assert.match(calendar('demo', { ...p, edition: 2 }), /UID:demo@eventproof\r\nSEQUENCE:2/);
});
test('failed provider refresh retains last observed claims', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  const { data } = createCase();
  const d = await mutate(data, 'refresh', { revision: 1 });
  assert.equal(d.official.text, data.official.text);
  assert.ok(d.official.error);
  assert.equal(desk(d).sourceFresh, false);
  await assert.rejects(mutate(d, 'propose', { revision: 2 }), { status: 422 });
});
