import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, extract } from '../server/evidence.js';
import { calendarStart } from '../shared/clock.js';

const check = (a, b) =>
  compare(...[a, b].map((time) => extract('Event: Assembly\nStart: ' + time))).find(
    (row) => row.field === 'start',
  );
test('source precision survives clock comparison and calendar export', () => {
  assert.equal(check('around 3:30 p.m.', 'approx. 15:30').status, 'consistent');
  assert.equal(check('around 3:30 p.m.', '3:30 PM').status, 'uncertain');
  assert.equal(check('around 3:30 p.m.', 'around 4 PM').status, 'uncertain');
  assert.equal(check('12 a.m.', '00:00').status, 'consistent');
  assert.equal(check('12 p.m. UTC', '13:00 UTC').status, 'conflict');
  assert.equal(calendarStart('2026-12-12', 'around 3 p.m. UTC'), 'DTSTART;VALUE=DATE:20261212');
});
