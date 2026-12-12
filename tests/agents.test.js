import test from 'node:test';
import assert from 'node:assert/strict';
import { runReview } from '../server/agents.js';
import { createCase, mutate } from '../server/workflow.js';

test('review reads the archived observations without mutating the workspace', () => {
  const { data } = createCase(),
    before = structuredClone(data);
  const report = runReview(data);
  assert.deepEqual(data, before);
  assert.equal(report.revision, data.revision);
  assert.deepEqual(
    report.sources.map((s) => s.usableClaims),
    [4, 4],
  );
  assert.equal(report.findings.find((f) => f.field === 'venue').status, 'conflict');
  assert.equal(report.decision.action, 'prepare');
  assert.match(report.decision.reason, /venue/);
  assert.ok(!('owner' in report));
});
test('scout retains the provenance and reports a failed publisher read', () => {
  const { data } = createCase();
  data.listing.error = { message: 'Read failed' };
  assert.equal(runReview(data).sources[1].status, 'Read failed');
  data.official.error = { message: 'Read failed' };
  assert.equal(runReview(data).decision.action, 'sources');
});
test('coordinator and publisher both require complete official evidence', async () => {
  let { data } = createCase();
  data = await mutate(data, 'source', {
    revision: 1,
    mode: 'paste',
    side: 'official',
    text: 'Event: Community Day\nVenue: Hall',
  });
  assert.match(runReview(data).decision.reason, /date/);
  await assert.rejects(mutate(data, 'propose', { revision: data.revision }), { status: 422 });
});
test('the coordinator distinguishes a current draft, stale draft and published edition', async () => {
  let { data } = createCase();
  data = await mutate(data, 'propose', { revision: data.revision });
  assert.equal(runReview(data).decision.action, 'inspect');
  data = await mutate(data, 'alias', { revision: data.revision });
  assert.equal(runReview(data).decision.action, 'prepare');
  assert.match(runReview(data).decision.reason, /changed/);
  data = await mutate(data, 'propose', { revision: data.revision });
  data = await mutate(data, 'approve', { revision: data.revision, proposalId: data.proposal.id });
  assert.equal(runReview(data).decision.action, 'verify');
  data = await mutate(data, 'source', {
    revision: data.revision,
    mode: 'paste',
    side: 'official',
    text: 'Event: Merry Shipmas\nVenue: New Hall\nDate: 2026-12-12',
  });
  assert.equal(runReview(data).decision.action, 'prepare');
});
