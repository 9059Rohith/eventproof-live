import test from 'node:test';
import assert from 'node:assert/strict';
import { createCase } from '../server/workflow.js';
import { calendar } from '../server/calendar.js';
import {
  sessionOperation,
  publicSession,
  listPublishedSessions,
  sessionUID,
  parseSchedule,
  resolveSession,
  safeScheduleURL,
} from '../server/sessions.js';

const url = 'https://sessionize.com/api/v2/test1234/view/All';
const sample = {
  rooms: [
    { id: 11, name: 'Auditorium' },
    { id: 22, name: 'Workshop room' },
  ],
  sessions: [
    { id: '101', title: 'Opening', startsAt: '2026-12-12T10:00:00', roomId: 11 },
    { id: '102', title: 'Workshop', startsAt: '2026-12-12T11:00:00', roomId: 22 },
  ],
};
const initial = () => createCase().data;
const respond = () =>
  new Response(JSON.stringify(sample), { headers: { 'content-type': 'application/json' } });
const mutate = (data, op, input = {}, fetcher = respond) =>
  sessionOperation(data, op, { revision: data.revision, ...input }, { fetcher });
const imported = () => mutate(initial(), 'session-import', { url, confirmEvent: true });
async function publish(d, id, roomId) {
  const next = await mutate(d, 'session-propose', {
    sessionId: id,
    roomId,
    timezoneOffset: '+05:30',
    confirmEvent: true,
  });
  return mutate(next, 'session-approve', { sessionId: id, proposalId: next.sessionDraft.id });
}
test('04 session reader extracts stable IDs with source paths and excludes unrelated personal fields', async () => {
  const d = await imported();
  assert.equal(d.schedule.sessions.length, 2);
  assert.equal(d.schedule.sessions[0].id, 'test1234-101');
  assert.equal(d.schedule.rooms[0].id, '11');
  assert.equal(d.schedule.sessions[0].pointer, '/sessions/0');
  assert.ok(d.schedule.observationId);
  assert.equal(d.sessionRun.steps[0].role, 4);
  assert.throws(() => safeScheduleURL('https://example.org/api/v2/test1234/view/All'));
  assert.throws(() => safeScheduleURL(url + '?token=private'));
  assert.throws(() =>
    parseSchedule({ ...sample, sessions: [...sample.sessions, sample.sessions[0]] }, url),
  );
});
test('08 session resolver demands selection for duplicate talk titles', async () => {
  const schedule = parseSchedule(
    { ...sample, sessions: sample.sessions.map((row) => ({ ...row, title: 'Workshop' })) },
    url,
  );
  assert.throws(() => resolveSession(schedule, 'Workshop'), /More than one/);
  assert.equal(resolveSession(schedule, 'test1234-102').providerSessionId, '102');
});
test('session drafts require explicit event confirmation, existing room, full schedule and timezone', async () => {
  const d = await imported(),
    base = { sessionId: 'test1234-101', roomId: '11' };
  await assert.rejects(mutate(d, 'session-propose', base), { status: 422 });
  await assert.rejects(mutate(d, 'session-propose', { ...base, confirmEvent: true }), /offset/);
  await assert.rejects(
    mutate(d, 'session-propose', { ...base, roomId: '999', confirmEvent: true }),
    { status: 422 },
  );
  assert.equal(publicSession(d, 'test1234-101'), null);
});
test('session edition preserves other guide and calendar byte-for-byte, including on duplicate approval', async () => {
  let d = await imported();
  d = await publish(d, 'test1234-101', '11');
  d = await publish(d, 'test1234-102', '22');
  const original = structuredClone(d),
    before = publicSession(d, 'test1234-102'),
    uid = sessionUID(d.id, 'test1234-102');
  const prepared = await mutate(d, 'session-propose', {
    sessionId: 'test1234-101',
    roomId: '22',
    timezoneOffset: '+05:30',
    confirmEvent: true,
  });
  const proposalId = prepared.sessionDraft.id;
  assert.equal(prepared.sessionDraft.before.room, 'Auditorium');
  assert.equal(prepared.sessionDraft.facts.room, 'Workshop room');
  d = await mutate(prepared, 'session-approve', { sessionId: 'test1234-101', proposalId });
  const retried = await mutate(d, 'session-approve', {
    sessionId: 'test1234-101',
    proposalId,
    revision: prepared.revision,
  });
  assert.strictEqual(retried, d);
  assert.equal(publicSession(d, 'test1234-101').edition, 2);
  assert.deepEqual(publicSession(d, 'test1234-102'), before);
  assert.equal(calendar(uid, publicSession(d, 'test1234-102')), calendar(uid, before));
  assert.match(calendar(uid, before), /DTSTART:20261212T053000Z/);
  assert.equal(publicSession(original, 'test1234-101').facts.room, 'Auditorium');
  assert.equal(listPublishedSessions(d).length, 2);
  assert.equal(d.published, null);
});
test('refresh retains old observations on failure, marks stale drafts and reports room changes on success', async () => {
  let d = await imported();
  const obs = d.schedule.observationId;
  d = await mutate(d, 'session-propose', {
    sessionId: 'test1234-101',
    roomId: '11',
    timezoneOffset: 'Z',
    confirmEvent: true,
  });
  const proposalId = d.sessionDraft.id;
  d = await mutate(d, 'session-refresh', {}, () => new Response('', { status: 503 }));
  assert.equal(d.schedule.observationId, obs);
  assert.equal(d.schedule.sessions.length, 2);
  assert.ok(d.schedule.error);
  await assert.rejects(mutate(d, 'session-approve', { sessionId: 'test1234-101', proposalId }), {
    status: 409,
  });
  const changed = structuredClone(sample);
  changed.sessions[0].roomId = 22;
  d = await mutate(d, 'session-refresh', {}, () => new Response(JSON.stringify(changed)));
  assert.notEqual(d.schedule.observationId, obs);
  assert.equal(d.schedule.error, null);
  assert.equal(d.schedule.changes[0].id, 'test1234-101');
  assert.equal(d.schedule.changes[0].before.roomId, '11');
});
test('legacy workspaces expose an empty session list; missing and inherited keys are private', () => {
  const d = initial();
  assert.deepEqual(listPublishedSessions(d), []);
  assert.equal(publicSession(d, 'constructor'), null);
});

test('16 session correction drafter links both the captured values and organizer assertion', async () => {
  const original = await imported();
  const prepared = await mutate(original, 'session-propose', {
    sessionId: 'test1234-101',
    roomId: '22',
    timezoneOffset: '+05:30',
    confirmEvent: true,
  });
  const draft = prepared.sessionDraft;
  assert.deepEqual(draft.impact, ['room']);
  assert.equal(draft.source.observedRoomPointer, '/rooms/0');
  assert.equal(draft.source.roomPointer, '/rooms/1');
  assert.equal(draft.source.values.room, 'Auditorium');
  assert.equal(draft.assertion.referenceId, original.official.id);
  assert.deepEqual(
    prepared.sessionRun.steps.map((s) => s.role),
    [8, 16],
  );
});

test('optional announcement binds its exact wording to the scoped room; conflicting source claims stop drafting', async () => {
  const d = await imported();
  const base = { sessionId: 'test1234-101', roomId: '22', timezoneOffset: 'Z', confirmEvent: true };
  const text = '"Opening" moves to Workshop room.';
  const prepared = await mutate(d, 'session-propose', { ...base, announcement: text });
  assert.equal(prepared.sessionDraft.announcement.roomExcerpt, text);
  assert.deepEqual(
    prepared.sessionRun.steps.map((s) => s.role),
    [6, 8, 16],
  );
  await assert.rejects(
    mutate(d, 'session-propose', { ...base, announcement: 'Session ID: 102\nRoom: Workshop room' }),
    { status: 422 },
  );
  await assert.rejects(
    mutate(d, 'session-propose', { ...base, announcement: 'Session ID: 101\nRoom: Auditorium' }),
    { status: 422 },
  );
});

test('17 scoped approval rejects a proposal ID belonging to another session', async () => {
  let d = await imported();
  d = await mutate(d, 'session-propose', {
    sessionId: 'test1234-101',
    roomId: '11',
    timezoneOffset: 'Z',
    confirmEvent: true,
  });
  await assert.rejects(
    mutate(d, 'session-approve', { sessionId: 'test1234-102', proposalId: d.sessionDraft.id }),
    { status: 409 },
  );
  assert.deepEqual(listPublishedSessions(d), []);
});

test('18 scoped publication retains private audit evidence and no pilot claim by default', async () => {
  const d = await publish(await imported(), 'test1234-101', '11');
  const published = publicSession(d, 'test1234-101');
  assert.equal(published.purpose, 'practice');
  assert.deepEqual(published.impact, []);
  assert.equal(d.sessionApprovals[0].source.id, published.sourceObservationId);
  assert.deepEqual(
    d.sessionRun.steps.map((s) => s.role),
    [17, 18],
  );
  assert.equal(published.facts.parentEvent, 'Merry Shipmas');
});

test('21 refresh compares both title and time, including within the documented publisher cache window', async () => {
  let d = await publish(await imported(), 'test1234-101', '11');
  d = await mutate(d, 'session-refresh');
  assert.equal(d.schedule.publicationChecks['test1234-101'].status, 'Observed match');
  const changed = structuredClone(sample);
  changed.sessions[0].startsAt = '2026-12-12T13:00:00';
  d = await mutate(d, 'session-refresh', {}, () => new Response(JSON.stringify(changed)));
  const result = d.schedule.publicationChecks['test1234-101'];
  assert.equal(result.status, 'Differs within provider cache window');
  assert.equal(result.expected.start, '10:00 +05:30');
  assert.equal(result.observed.startsAt, changed.sessions[0].startsAt);
  assert.deepEqual(
    d.sessionRun.steps.map((s) => s.role),
    [4, 21],
  );
});
