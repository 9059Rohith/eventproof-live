import test from 'node:test';
import assert from 'node:assert/strict';
import { createCase } from '../server/workflow.js';
import { answerQuestion, routeQuestion, claimModelBudget } from '../server/assistant.js';

test('a venue question runs real comparison tools and returns the conflicting saved values', async () => {
  const { data } = createCase(),
    events = [];
  const x = await answerQuestion(data, { question: 'Which venue do the two listings name?' }, (e) =>
    events.push(e),
  );
  assert.equal(x.route, 'venue');
  assert.match(x.answer, /OJone/);
  assert.match(x.answer, /Zo House/);
  assert.ok(x.trace.some((s) => s.role === 9));
  assert.ok(x.trace.every((s) => s.startedAt && s.finishedAt));
  assert.ok(events.some((e) => e.type === 'stage'));
  assert.equal(data.published, null);
});
test('follow-up retains topic and unrelated requests ask for clarification', () => {
  assert.equal(routeQuestion('Explain that again', 'venue'), 'venue');
  assert.equal(routeQuestion('compose a pancake recipe'), 'help');
});
test('publishing in chat needs a separate organizer action', async () => {
  const { data } = createCase();
  const r = await answerQuestion(data, { question: 'Approve and publish it' });
  assert.equal(r.route, 'publication');
  assert.equal(data.published, null);
});
test('global model quota survives new workspaces and concurrent requests', async () => {
  let record = null;
  const read = async () => (record ? structuredClone(record) : null);
  const write = async (data, tag) => {
    if (tag !== record?.tag) {
      const e = new Error('conflict');
      e.status = 409;
      throw e;
    }
    record = { data, tag: data.revision };
  };
  const result = await Promise.all(
    [1, 2, 3].map(() => claimModelBudget({ read, write, limit: 2 })),
  );
  assert.equal(result.filter(Boolean).length, 2);
});
