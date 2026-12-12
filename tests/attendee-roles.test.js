import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyGuide, verifyCalendar } from '../shared/readback.js';
import {
  attendeeUrl,
  directionsQuery,
  editionChanges,
  interactionPayload,
  recoveryDecision,
} from '../src/attendee.js';
import { calendar } from '../server/calendar.js';

const id = 'bf88fcac-825b-4556-9a58-5636b45663f3';
const scope = 'session-10';
const pub = {
  edition: 2,
  publishedAt: '2026-12-12T06:00:00Z',
  date: '2026-12-12',
  facts: {
    event: 'Room Workshop',
    session: 'Room Workshop',
    venue: 'Building, A',
    room: 'Blue; Lab',
    date: '2026-12-12',
    start: '10:30 IST',
  },
  correction: 'Location confirmed',
};
test('19 guide verifier compares the fetched edition, scope and every published fact', () => {
  const clean = { id, sessionId: scope, ...pub };
  assert.equal(verifyGuide(id, pub, clean, scope).status, 'Verified');
  const mismatch = verifyGuide(
    id,
    pub,
    { ...clean, sessionId: 'other', facts: { ...pub.facts, room: 'Old' } },
    scope,
  );
  assert.equal(mismatch.status, 'Mismatch');
  assert.deepEqual(
    mismatch.fields.find((x) => x.field === 'room'),
    { field: 'room', expected: 'Blue; Lab', observed: 'Old', match: false },
  );
  assert.ok(mismatch.fields.some((x) => x.field === 'sessionId' && !x.match));
});
test('20 calendar verifier parses a single VEVENT and checks exact UID, sequence, start, title and location', () => {
  const file = calendar(id + '-' + scope, pub);
  assert.equal(verifyCalendar(id, pub, file, scope).status, 'Verified');
  assert.equal(
    verifyCalendar(id, pub, file.replace('SEQUENCE:2', 'SEQUENCE:2\r\nSEQUENCE:1'), scope).status,
    'Mismatch',
  );
  assert.equal(
    verifyCalendar(
      id,
      pub,
      file.replace('END:VEVENT', 'END:VEVENT\r\nBEGIN:VEVENT\r\nEND:VEVENT'),
      scope,
    ).status,
    'Mismatch',
  );
  const mismatch = verifyCalendar(
    id,
    pub,
    file.replace('20261212T050000Z', '20261212T053000Z'),
    scope,
  );
  assert.ok(mismatch.fields.some((x) => x.field === 'DTSTART' && !x.match));
});
test('23 recovery uses approved address and lists the changed instructions between editions', () => {
  const answer = recoveryDecision(id, null, {
    ...pub,
    publicSessions: [{ id: 's1', title: 'Workshop' }],
  });
  assert.equal(answer.role, 23);
  assert.equal(answer.needsSession, true);
  assert.equal(answer.destination, 'Building, A · Blue; Lab');
  assert.equal(answer.evidence, id + '/event/edition/2');
  assert.equal(directionsQuery({ venue: 'West', address: '10 Main Road' }), '10 Main Road');
  assert.equal(directionsQuery({ venue: 'West', pin: '12.1, 77.3' }), '12.1, 77.3');
  assert.equal(directionsQuery({ venue: 'West', pin: 'https://example.org' }), 'West');
  assert.deepEqual(
    editionChanges(
      { edition: 1, facts: { venue: 'West', room: 'A' } },
      { edition: 2, facts: { venue: 'West', room: 'B' } },
    ),
    [{ field: 'room', from: 'A', to: 'B' }],
  );
  assert.equal(
    attendeeUrl(id, scope, 'https://app.example/private?token=secret'),
    'https://app.example/guide/' + id + '?session=' + scope,
  );
});
test('24 intentional actions need attendee consent, exclude QA and organizer sessions, and never count refresh', () => {
  const context = {
    action: 'directions',
    consent: true,
    organizer: false,
    automated: false,
    trusted: true,
    edition: 2,
    session: scope,
    eventId: crypto.randomUUID(),
    visitorId: crypto.randomUUID(),
  };
  for (const value of [
    { action: 'refresh' },
    { consent: false },
    { organizer: true },
    { automated: true },
    { trusted: false },
  ])
    assert.equal(interactionPayload({ ...context, ...value }), null);
  const allowed = interactionPayload(context);
  assert.equal(allowed.action, 'directions');
  assert.equal(allowed.consent, true);
  assert.equal(allowed.session, scope);
  assert.equal('organizer' in allowed, false);
});
