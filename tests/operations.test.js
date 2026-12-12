import test from 'node:test';
import assert from 'node:assert/strict';
import { createCase } from '../server/workflow.js';
import { observation, seedSources } from '../server/sources.js';
import {
  compileReport,
  operationsMutation,
  publicAuditSummary,
  recordInteraction,
  auditPurpose,
  pilotScope,
} from '../server/operations.js';

const editor = () => createCase().data;
const op = (data, name, input = {}, deps = {}) =>
  operationsMutation(data, 'op-' + name, { revision: data.revision, ...input }, deps);
async function enrolledWorkspace() {
  const data = editor();
  data.official = observation('Event: Merry Shipmas\nVenue: OJone\nDate: 2026-12-12');
  return op(data, 'enroll', { enable: true, attested: true });
}
const fakePublication = (data) => {
  data.published = {
    edition: 1,
    proposalId: 'approved-1',
    purpose: auditPurpose(data),
    pilotScope: pilotScope(data),
    impact: ['venue'],
    publishedAt: new Date(Date.now() + 100).toISOString(),
    date: '2026-12-12',
    facts: { event: 'Merry Shipmas', venue: 'OJone', date: '2026-12-12', start: '10:00 IST' },
  };
  return data;
};
test('role 24: practice and legacy runs stay outside real pilot measures', async () => {
  const data = editor();
  data.audits = [
    { id: 'p', at: '2026-12-11', purpose: 'practice' },
    { id: '0', at: '2026-12-11' },
  ];
  assert.equal(auditPurpose(data), 'practice');
  assert.equal(compileReport(data).counts.realAudits, 0);
  await assert.rejects(op(data, 'enroll', { enable: true, attested: true }), { status: 422 });
  data.official = observation('Event: Shift\nVenue: North\nDate: 2026-12-12');
  const enrolled = await op(data, 'enroll', { enable: true, attested: true });
  assert.equal(auditPurpose(enrolled), 'pilot');
  enrolled.audits.push(
    ...['2026-12-11T18:00:00Z', '2026-12-11T19:00:00Z', '2026-12-12T18:00:00Z'].map((at, i) => ({
      id: 'run' + i,
      at,
      purpose: 'pilot',
      pilotScope: pilotScope(enrolled),
      elapsedMs: i + 1,
      issues: [],
    })),
  );
  const r = compileReport(enrolled);
  assert.equal(r.counts.realAudits, 3);
  assert.equal(r.counts.returnDays, 1);
  assert.equal(r.counts.attendeeBrowsers, 0);
  assert.equal(r.pilotStatus, 'Awaiting independent organizer pilot');
});
test('opt-in share freezes a whitelisted public summary and can be revoked', async () => {
  const data = editor();
  data.audits = [
    {
      id: 'run1',
      at: '2026-12-12T10:00:00Z',
      revision: 2,
      issues: [{ field: 'venue', status: 'conflict', excerpt: 'PRIVATE TEXT' }],
      elapsedMs: 24,
      privateValue: 'PRIVATE TEXT',
      purpose: 'practice',
    },
  ];
  assert.throws(() => publicAuditSummary(data), { status: 404 });
  const enabled = await op(data, 'share', { auditId: 'run1', enable: true });
  assert.ok(!JSON.stringify(publicAuditSummary(enabled)).includes('PRIVATE TEXT'));
  assert.equal(publicAuditSummary(enabled).auditId, 'run1');
  enabled.audits.push({ id: 'run2' });
  assert.equal(publicAuditSummary(enabled).auditId, 'run1');
  assert.throws(() => publicAuditSummary(data), { status: 404 });
  const disabled = await op(enabled, 'share', { enable: false });
  assert.throws(() => publicAuditSummary(disabled), { status: 404 });
});
test('role 22: publisher contact and verified resolution require separate evidence', async () => {
  const data = fakePublication(editor());
  const drafted = await op(data, 'handoff', {});
  assert.equal(drafted.operations.handoff.state, 'Draft');
  const contacted = await op(drafted, 'contact', { attested: true });
  assert.equal(contacted.operations.handoff.state, 'Contact reported by organizer');
  const read = async () => ({
    ...seedSources().official,
    kind: 'live',
    url: data.listing.url,
    observed: new Date().toISOString(),
  });
  const resolved = await op(contacted, 'recheck', {}, { readSource: read });
  assert.equal(resolved.operations.handoff.state, 'Resolution observed');
  assert.ok(resolved.operations.handoff.check.observedAt);
  const failed = await op(
    contacted,
    'recheck',
    {},
    {
      readSource: async () => {
        throw Error('Publisher unavailable');
      },
    },
  );
  assert.equal(failed.operations.handoff.state, 'Contact reported by organizer');
  assert.equal(failed.operations.handoff.check.result, 'Unable to verify');
});
test('an external redirect to the official reference cannot attest independent resolution', async () => {
  const data = fakePublication(editor());
  const d = await op(data, 'handoff');
  const rechecked = await op(
    d,
    'recheck',
    {},
    {
      readSource: async () => ({
        ...seedSources().official,
        kind: 'live',
        observed: new Date().toISOString(),
      }),
    },
  );
  assert.equal(rechecked.operations.handoff.check.result, 'Reference redirect');
  assert.notEqual(rechecked.operations.handoff.state, 'Resolution observed');
});
test('recorded output verification tolerates one public endpoint failing and deduplicates editions', async () => {
  let d = fakePublication(await enrolledWorkspace());
  const fetchPublic = async (url) =>
    url.includes('/guide')
      ? Response.json({ id: d.id, edition: 1, facts: d.published.facts })
      : new Response('', { status: 503 });
  d = await op(d, 'verify', {}, { fetchPublic });
  const proof = d.operations.proofs.at(-1);
  assert.equal(proof.guide.status, 'Verified');
  assert.equal(proof.calendar.status, 'Unavailable');
  assert.equal(compileReport(d).counts.verifiedCorrections, 1);
  d = await op(d, 'verify', {}, { fetchPublic });
  assert.equal(compileReport(d).counts.verifiedCorrections, 1);
});
test('only intentional, consented attendee actions enter a private separate ledger', async () => {
  const d = fakePublication(await enrolledWorkspace());
  let ledger;
  const deps = {
    readLedger: async () => ledger && { data: ledger, tag: ledger.revision },
    saveLedger: async (v) => {
      ledger = v;
    },
  };
  const input = {
    eventId: crypto.randomUUID(),
    visitorId: crypto.randomUUID(),
    consent: true,
    action: 'directions',
    edition: 1,
  };
  assert.equal((await recordInteraction(d, { ...input, consent: false }, deps)).recorded, false);
  assert.equal((await recordInteraction(d, input, { ...deps, organizer: true })).recorded, false);
  assert.equal((await recordInteraction(d, { ...input, action: 'refresh' }, deps)).recorded, false);
  assert.equal((await recordInteraction(d, input, deps)).recorded, true);
  assert.equal((await recordInteraction(d, input, deps)).recorded, false);
  await recordInteraction(d, { ...input, eventId: crypto.randomUUID(), action: 'calendar' }, deps);
  assert.equal(ledger.events.length, 2);
  assert.ok(!JSON.stringify(ledger).includes(input.visitorId));
  const report = compileReport(d, ledger.events);
  assert.equal(report.counts.attendeeBrowsers, 1);
  assert.equal(report.counts.directions, 1);
  assert.equal(report.counts.calendars, 1);
  assert.equal(d.revision, 2);
});
test('feedback evidence distinguishes reported requests and independently checked release links', async () => {
  const d = await enrolledWorkspace();
  const input = {
    kind: 'feedback-release',
    note: 'Organizer asked for door visibility',
    reference: 'Permissioned pilot conversation on December 12',
    commit: 'a'.repeat(40),
    attested: true,
  };
  await assert.rejects(
    op(d, 'feedback', input, { fetchPublic: async () => new Response('', { status: 404 }) }),
    { status: 422 },
  );
  const saved = await op(d, 'feedback', input, {
    fetchPublic: async () => Response.json({ sha: input.commit }),
  });
  assert.equal(compileReport(saved).counts.feedbackReleases, 1);
  assert.equal(compileReport(saved).counts.paidPilots, 0);
});
test('role 19 guide verifier records exact expected and observed values for a mismatch', async () => {
  const data = fakePublication(editor());
  const observed = {
    id: data.id,
    edition: 1,
    facts: { ...data.published.facts, venue: 'Different hall' },
  };
  const fetchPublic = async (url) =>
    url.includes('/guide') ? Response.json(observed) : new Response('', { status: 503 });
  const updated = await op(data, 'verify', {}, { fetchPublic });
  const proof = updated.operations.proofs.at(-1);
  assert.equal(proof.guide.status, 'Mismatch');
  assert.deepEqual(
    proof.guide.fields.find((f) => f.field === 'venue'),
    { field: 'venue', expected: 'OJone', observed: 'Different hall', match: false },
  );
  assert.equal(proof.calendar.status, 'Unavailable');
  assert.equal(updated.operations.lastRun.steps[0].role, 19);
});
test('role 20 calendar verifier checks stable UID, edition, location and UTC start against the fetched bytes', async () => {
  const { calendar } = await import('../server/calendar.js');
  const data = fakePublication(editor());
  const fetchPublic = async (url) =>
    url.includes('calendar.ics')
      ? new Response(calendar(data.id, data.published))
      : new Response('', { status: 404 });
  const updated = await op(data, 'verify', {}, { fetchPublic });
  const proof = updated.operations.proofs.at(-1);
  assert.equal(proof.calendar.status, 'Verified');
  assert.equal(
    proof.calendar.fields.find((f) => f.field === 'UID').observed,
    data.id + '@eventproof',
  );
  assert.equal(
    proof.calendar.fields.find((f) => f.field === 'DTSTART').observed,
    'DTSTART:20261212T043000Z',
  );
  assert.equal(proof.guide.status, 'Unavailable');
  assert.equal(updated.operations.lastRun.steps[1].role, 20);
});
test('role 21 external verifier distinguishes changed supplied evidence from an independent publisher read', async () => {
  const data = fakePublication(editor());
  data.listing = observation('Event: Merry Shipmas\nVenue: Old hall\nDate: 2026-12-12');
  const draft = await op(data, 'handoff');
  const waiting = await op(draft, 'recheck');
  assert.equal(waiting.operations.handoff.check.result, 'New supplied observation required');
  waiting.listing = observation('Event: Merry Shipmas\nVenue: OJone\nDate: 2026-12-12');
  const supplied = await op(waiting, 'recheck');
  assert.equal(supplied.operations.handoff.check.result, 'New supplied evidence matches');
  assert.equal(supplied.operations.handoff.state, 'Draft');
});
test('duplicate interactions racing for the same new ledger keep one stored action', async () => {
  const data = fakePublication(await enrolledWorkspace());
  const input = {
    consent: true,
    action: 'calendar',
    visitorId: crypto.randomUUID(),
    eventId: crypto.randomUUID(),
    edition: 1,
  };
  let ledger;
  const deps = {
    readLedger: async () => ledger && { data: ledger, tag: ledger.revision },
    saveLedger: async (v, tag) => {
      if (ledger && ledger.revision !== tag) {
        const error = Error('revision conflict');
        error.status = 409;
        throw error;
      }
      ledger = v;
    },
  };
  const outcomes = await Promise.all([
    recordInteraction(data, input, deps),
    recordInteraction(data, input, deps),
  ]);
  assert.equal(outcomes.filter((r) => r.recorded).length, 1);
  assert.equal(ledger.events.length, 1);
});
test('role 24 ties enrollment, releases, interactions and proof to the observed event and keeps practice excluded after re-enrollment', async () => {
  const a = fakePublication(await enrolledWorkspace());
  const scope = pilotScope(a);
  const at = new Date().toISOString();
  a.audits = [
    { id: 'a', at, issues: [], purpose: 'pilot', pilotScope: scope },
    { id: 'practice', at, issues: [], purpose: 'practice', pilotScope: scope },
  ];
  const feedback = {
    note: 'Documented follow-up request',
    reference: 'Private organizer note',
    kind: 'repeat-request',
    attested: true,
  };
  const saved = await op(a, 'feedback', feedback);
  const receipt = {
    purpose: 'pilot',
    pilotScope: scope,
    proposalId: 'a',
    correction: true,
    guide: { status: 'Verified' },
    calendar: { status: 'Verified' },
  };
  saved.operations.proofs = [receipt, { ...receipt, purpose: 'practice', proposalId: 'practice' }];
  const actions = [
    { id: '1', purpose: 'pilot', pilotScope: scope, action: 'calendar', visitorKey: 'v' },
  ];
  const previous = compileReport(saved, actions).counts;
  assert.deepEqual(
    [
      previous.realAudits,
      previous.repeatRequests,
      previous.verifiedCorrections,
      previous.calendars,
    ],
    [1, 1, 1, 1],
  );
  const b = {
    ...saved,
    official: observation('Event: Merry Shipmas | Delhi\nVenue: OJone\nDate: 2026-12-12'),
  };
  assert.equal(auditPurpose(b), 'practice');
  const b2 = await op(b, 'enroll', { enable: true, attested: true });
  assert.notEqual(pilotScope(b2), scope);
  const current = compileReport(b2, actions).counts;
  assert.deepEqual(
    [current.realAudits, current.repeatRequests, current.verifiedCorrections, current.calendars],
    [0, 0, 0, 0],
  );
  await assert.rejects(op(b2, 'feedback', { ...feedback, kind: 'completed-pilot', auditId: 'a' }), {
    status: 422,
  });
  assert.equal(
    (
      await recordInteraction(b2, {
        action: 'calendar',
        consent: true,
        edition: 1,
        eventId: crypto.randomUUID(),
        visitorId: crypto.randomUUID(),
      })
    ).recorded,
    false,
  );
  const again = { ...b2, official: saved.official };
  assert.equal(auditPurpose(again), 'practice');
  assert.equal(compileReport(again, actions).counts.realAudits, 1);
});
test('a consistent public audit remains consistent with zero unresolved findings', async () => {
  const data = editor();
  data.audits = [
    {
      id: 'clean',
      at: new Date().toISOString(),
      revision: 1,
      status: 'consistent',
      issues: [],
      purpose: 'practice',
    },
  ];
  const result = publicAuditSummary(await op(data, 'share', { auditId: 'clean', enable: true }));
  assert.equal(result.status, 'consistent');
  assert.deepEqual(result.counts, { conflict: 0, uncertain: 0, unavailable: 0 });
});
test('role 21 withholds external resolution for another edition, another city, or a different publisher page', async () => {
  const d = fakePublication(editor());
  const named = (city, date, url, venue) =>
    observation(
      ['Event: Merry Shipmas | ' + city, 'Venue: ' + venue, 'Date: ' + date].join('\n'),
      'live',
      url,
    );
  const officialUrl = d.official.url,
    listingUrl = d.listing.url;
  d.official = named('Bengaluru', '2026-12-12', officialUrl, 'OJone');
  d.listing = named('Bengaluru', '2026-12-12', listingUrl, 'Old hall');
  const draft = await op(d, 'handoff');
  for (const [city, date, url] of [
    ['Delhi', '2026-12-12', listingUrl],
    ['Bengaluru', '2026-12-13', listingUrl],
    ['Bengaluru', '2026-12-12', listingUrl + '-other'],
  ]) {
    const result = await op(
      draft,
      'recheck',
      {},
      { readSource: async () => named(city, date, url, 'OJone') },
    );
    assert.equal(result.operations.handoff.state, 'Draft');
  }
});
