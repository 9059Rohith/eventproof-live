import test from 'node:test';
import assert from 'node:assert/strict';
import { readOutputs } from '../src/client.js';
import { calendar } from '../server/calendar.js';

const id = '7db74cdd-29ab-4741-a360-9807a1aa283c';
const published = {
  edition: 2,
  date: '2026-12-14',
  publishedAt: '2026-12-12T00:00:00Z',
  facts: { event: 'Assembly', venue: 'Hall', date: '2026-12-14', start: '10:00 IST' },
  correction: 'Venue: Hall',
};
test('independent readback catches an outdated guide and incorrect calendar start', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.endsWith('guide')
      ? Response.json({ ...published, edition: 1 })
      : new Response(
          calendar(id, published).replace('DTSTART:20261214T043000Z', 'DTSTART:20261214T040000Z'),
        ),
  );
  const result = await readOutputs(id, published);
  assert.equal(result.guide, 'Mismatch');
  assert.equal(result.calendar, 'Mismatch');
});

test('one unavailable output does not hide the other verification', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.endsWith('guide') ? Response.json(published) : new Response('', { status: 503 }),
  );
  const result = await readOutputs(id, published);
  assert.equal(result.guide, 'Verified');
  assert.equal(result.calendar, 'Unavailable');
});
