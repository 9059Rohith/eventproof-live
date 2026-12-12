import test from 'node:test';
import assert from 'node:assert/strict';
import { createCase, desk, mutate } from '../server/workflow.js';
import { auditCase, obsId } from '../server/audits.js';
import { observation } from '../server/sources.js';

const announcement =
  'Event: Merry Shipmas\nVenue: OJone\nDate: 2026-12-12\nDoors: 10:00 IST\nSame building, different entrance.';
function auditWithText() {
  const { data } = createCase();
  data.listing = observation(announcement, 'paste');
  return { data, run: auditCase(data) };
}
for (const [role, title] of [
  [1, 'intake coordinator'],
  [2, 'official-source reader'],
  [3, 'independent-listing reader'],
  [6, 'announcement reader'],
  [7, 'identity resolver'],
  [9, 'venue resolver'],
  [10, 'time resolver'],
  [11, 'evidence reviewer'],
  [12, 'freshness reviewer'],
  [13, 'conflict analyst'],
  [14, 'impact analyst'],
  [15, 'audit planner'],
]) {
  test('role ' + role + ' ' + title + ' produces an actual evidence-linked decision', () => {
    const { data, run } = auditWithText();
    const step = run.trace.find((x) => x.role === role);
    assert.ok(step?.tool && step.startedAt && step.finishedAt);
    assert.ok(
      step.evidenceRefs.includes(obsId(data.listing)) ||
        step.evidenceRefs.includes(obsId(data.official)),
    );
    assert.ok(step.result);
    const checks = {
      1: () =>
        assert.deepEqual(
          step.result.map((s) => s.method),
          ['snapshot', 'paste'],
        ),
      2: () => assert.equal(step.result.url, data.official.url),
      3: () => assert.equal(step.result.source, 'listing'),
      6: () => assert.match(step.result.entranceUpdates[0], /different entrance/),
      7: () => assert.equal(step.result.matched, true),
      9: () =>
        assert.deepEqual(
          step.result.find((f) => f.field === 'venue'),
          { field: 'venue', status: 'consistent' },
        ),
      10: () => assert.equal(step.result.find((f) => f.field === 'doors').status, 'uncertain'),
      11: () => assert.deepEqual(step.result, []),
      12: () =>
        assert.deepEqual(
          step.result.map((s) => s.lastSuccess),
          [data.official.observed, data.listing.observed],
        ),
      13: () => assert.equal(step.result.find((f) => f.field === 'doors').observed, '10:00 IST'),
      14: () =>
        assert.ok(step.result.fields.includes('doors') && step.result.audienceSize === null),
      15: () => assert.ok(['start', 'doors'].includes(step.result.field)),
    };
    checks[role]();
  });
}
test('role 05 records reviewed poster evidence only when supplied', () => {
  const { data } = createCase();
  assert.ok(!auditCase(data).trace.some((x) => x.role === 5));
  data.listing = observation(announcement, 'ocr');
  data.listing.artifact = {
    name: 'poster.png',
    sha256: 'a'.repeat(64),
    method: 'Tesseract',
    originalText: announcement,
    lowConfidence: [],
  };
  assert.ok(auditCase(data).trace.some((x) => x.role === 5));
});
test('ambiguous event names are held for confirmation; incomplete entrance is never published', () => {
  const { data } = createCase();
  data.official = observation('Event: Makers | North\nVenue: Hall\nDate: 2026-12-12');
  data.listing = observation(
    'Event: Makers | South\nVenue: Hall\nSame building, different entrance.',
  );
  const run = auditCase(data);
  assert.ok(run.questions.length);
  assert.notEqual(run.status, 'consistent');
  assert.ok(!data.listing.claims.entrance?.key);
});
test('role 21 failed reread retains last successful observation; supplied messages have no network reread', async (t) => {
  const { data } = auditWithText();
  const before = obsId(data.official);
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  const d = await mutate(data, 'refresh', { revision: 1 });
  const a = d.audits.at(-1);
  assert.equal(obsId(d.official), before);
  assert.equal(a.status, 'unavailable');
  assert.equal(a.trace.filter((x) => x.role === 21).length, 1);
  assert.equal(a.trace.find((x) => x.role === 21).status, 'failed');
});
test('roles 16, 17 and 18 bind evidence and log an approved publication exactly once', async () => {
  const { data } = createCase();
  const d = await mutate(data, 'propose', { revision: 1 });
  assert.equal(d.proposal.observations.official, obsId(data.official));
  assert.ok(d.proposal.changes.length);
  const input = { revision: d.revision, proposalId: d.proposal.id };
  const pub = await mutate(d, 'approve', input);
  for (const role of [16, 17, 18]) assert.ok(pub.actionTrace.some((x) => x.role === role));
  assert.equal((await mutate(pub, 'approve', input)).actionTrace.length, pub.actionTrace.length);
});
test('an invalid paired intake preserves both prior observations and labels the failing input', async () => {
  const { data } = createCase();
  const snapshot = structuredClone(data);
  await assert.rejects(
    mutate(data, 'intake', {
      revision: 1,
      official: { mode: 'paste', text: announcement },
      listing: { mode: 'paste', text: '' },
    }),
    /Compared source/,
  );
  assert.deepEqual(data, snapshot);
});
test('a venue alias in an old workspace does not resolve another event automatically', async () => {
  let { data } = createCase();
  data.aliases = [[data.official.claims.venue.value, data.listing.claims.venue.value]];
  assert.equal(desk(data).findings.find((f) => f.field === 'venue').status, 'consistent');
  for (const side of ['official', 'listing']) {
    const text = data[side].text.replace('Event: Merry Shipmas', 'Event: New edition');
    data = await mutate(data, 'source', { revision: data.revision, side, mode: 'paste', text });
  }
  assert.equal(desk(data).findings.find((f) => f.field === 'venue').status, 'conflict');
});
test('a published edition read against an unrelated live event requests identity review', async () => {
  let { data } = createCase();
  data = await mutate(data, 'propose', { revision: data.revision });
  data = await mutate(data, 'approve', { revision: data.revision, proposalId: data.proposal.id });
  data.listing = observation(
    'Event: Another edition\nVenue: OJone\nDate: 2026-12-12',
    'live',
    'https://luma.com/different',
  );
  assert.equal(desk(data).externalCheck.status, 'Event identity needs review');
});
test('legacy observations have a stable identity across workspace reloads', () => {
  const { data } = createCase();
  delete data.official.id;
  assert.equal(obsId(data.official), obsId(JSON.parse(JSON.stringify(data.official))));
});
