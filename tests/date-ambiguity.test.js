import test from 'node:test';
import assert from 'node:assert/strict';
import { createCase, mutate } from '../server/workflow.js';

test('conflicting official dates require a user decision before publication', async () => {
  const { data } = createCase();
  const changed = await mutate(data, 'source', {
    revision: data.revision,
    side: 'official',
    mode: 'paste',
    text: 'Event: Assembly\nVenue: Main Hall\nDate: 2026-12-14\nDate: 2026-12-15',
  });
  await assert.rejects(mutate(changed, 'propose', { revision: changed.revision }), { status: 422 });
});
