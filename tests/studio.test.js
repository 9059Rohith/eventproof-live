import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import {
  makePlan,
  roleContracts,
  stageDefinitions,
  scenarios,
  runGraph,
} from '../shared/studioPlan.js';

test('practice plan covers all 24 original role contracts with named tools', () => {
  const plan = makePlan({ scenario: 'all' });
  assert.deepEqual(
    [...new Set(plan.flatMap((s) => s.roles))].sort((a, b) => a - b),
    roleContracts.map((r) => r.id),
  );
  assert.equal(roleContracts.length, 24);
  for (const role of roleContracts) assert.ok(role.input && role.output && role.tool);
});
test('publication adds draft and review prerequisites; custom prerequisites cannot create cycles', () => {
  const plan = makePlan({ roles: [18] });
  assert.deepEqual(
    plan.map((s) => s.id),
    ['audit', 'draft', 'publish'],
  );
  assert.throws(() => makePlan({ roles: [18], after: { audit: ['publish'] } }), /cycle/i);
  assert.throws(() => makePlan({ scenario: 'unknown' }), /scenario/i);
  assert.throws(() => makePlan({ roles: [25] }), /role/i);
  for (const s of Object.keys(scenarios)) assert.ok(makePlan({ scenario: s }).length);
  assert.ok(stageDefinitions.some((s) => s.roles.includes(23)));
});
test('executor starts independent branches, withholds failed descendants and retains successful independent results', async () => {
  const stages = [
    { id: 'a', deps: [] },
    { id: 'b', deps: [] },
    { id: 'c', deps: ['a'] },
    { id: 'd', deps: ['b'] },
  ];
  const log = [];
  let release;
  const wait = new Promise((r) => (release = r));
  await runGraph(
    stages,
    async (s) => {
      log.push(s.id);
      if (s.id === 'a') {
        await wait;
        throw Error('provider unavailable');
      }
      if (s.id === 'b') release();
      return { records: [], summary: s.id };
    },
    () => {},
  );
  assert.equal(stages[0].status, 'failed');
  assert.equal(stages[2].status, 'blocked');
  assert.equal(stages[3].status, 'complete');
  assert.deepEqual(log, ['a', 'b', 'd']);
});

test('pause takes effect between requests and resume releases the waiting dependency', async () => {
  const nodes = [
    { id: 'read', deps: [] },
    { id: 'compare', deps: ['read'] },
  ];
  const control = { paused: false };
  const seen = [];
  const job = runGraph(
    nodes,
    async (node) => {
      seen.push(node.id);
      if (node.id === 'read') control.paused = true;
      return { records: [], summary: node.id };
    },
    () => {},
    control,
  );
  await tick();
  assert.deepEqual(seen, ['read']);
  assert.equal(nodes[1].status, 'waiting');
  control.paused = false;
  control.wake();
  await job;
  assert.deepEqual(seen, ['read', 'compare']);
});
test('stopping queued stages retains a completed request and skips its pending mutation', async () => {
  const nodes = [
    { id: 'inspect', deps: [] },
    { id: 'mutate', deps: ['inspect'] },
  ];
  const control = { cancelled: false };
  await runGraph(
    nodes,
    async (node) => {
      assert.equal(node.id, 'inspect');
      control.cancelled = true;
      return { records: [], summary: 'Read completed' };
    },
    () => {},
    control,
  );
  assert.deepEqual(
    nodes.map((n) => n.status),
    ['complete', 'cancelled'],
  );
});
test('the editor and runner use the same ordered dependencies for writes to one practice case', () => {
  const graph = makePlan({ scenario: 'all' });
  assert.ok(graph.find((s) => s.id === 'handoff').deps.includes('verify'));
  assert.ok(graph.find((s) => s.id === 'report').deps.includes('handoff'));
  assert.throws(() => makePlan({ scenario: 'all', after: { verify: ['handoff'] } }), /cycle/i);
  assert.deepEqual(
    makePlan({ roles: [24] }).map((s) => s.id),
    ['report'],
  );
});
