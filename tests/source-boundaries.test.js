import test from 'node:test';
import assert from 'node:assert/strict';
import { extract, keyFor } from '../server/evidence.js';
import { createCase, mutate } from '../server/workflow.js';

test('multiple activities on one announcement line keep their own clock', () => {
  const line = 'Breakfast at 9 am IST, doors open at 10 am IST and kickoff at 11 am IST.';
  const { claims } = extract(line);
  for (const [field, time] of [
    ['breakfast', '9 am IST'],
    ['doors', '10 am IST'],
    ['start', '11 am IST'],
  ]) {
    assert.equal(claims[field].key, keyFor(field, time));
    assert.equal(claims[field].excerpt, line);
  }
});
test('two distinct ISO dates on one line require clarification', () => {
  assert.equal(keyFor('date', '2026-12-12 or 2026-12-13'), '');
});
test('aliases require a comparable event identity and an unresolved venue conflict', async () => {
  let { data } = createCase();
  data = await mutate(data, 'alias', { revision: data.revision });
  await assert.rejects(mutate(data, 'alias', { revision: data.revision }), { status: 422 });
  for (const side of ['official', 'listing'])
    data = await mutate(data, 'source', {
      revision: data.revision,
      side,
      mode: 'paste',
      text: 'Venue: ' + side,
    });
  await assert.rejects(mutate(data, 'alias', { revision: data.revision }), { status: 422 });
});
