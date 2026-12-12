import test from 'node:test';
import assert from 'node:assert/strict';
import { publicationReceipt } from '../shared/receipt.js';
test('export selects the current event edition and excludes organizer-only evidence', () => {
  const read = {
    status: 'Verified',
    url: '/public',
    at: '2026-12-12',
    fields: [
      { field: 'venue', observed: 'OJone', expected: 'OJone', match: true, private: 'private' },
    ],
  };
  const d = {
    id: 'public-id',
    owner: 'private',
    published: { proposalId: 'current', edition: 2 },
    operations: { proofs: [{ proposalId: 'previous', edition: 1 }] },
  };
  assert.equal(publicationReceipt(d), null);
  d.operations.proofs.push({
    proposalId: 'current',
    edition: 2,
    at: 'today',
    guide: read,
    calendar: { ...read, status: 'Unavailable', fields: [] },
    private: 'private',
  });
  d.operations.proofs.push({ proposalId: 'current', edition: 2, session: 'one-room' });
  const r = publicationReceipt(d);
  assert.equal(r.guide.fields[0].observed, 'OJone');
  assert.equal(r.calendar.status, 'Unavailable');
  assert.ok(!JSON.stringify(r).includes('private'));
});
