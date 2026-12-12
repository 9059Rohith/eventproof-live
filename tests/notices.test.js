import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { channels, makeNotice, publishedNotices, sendNotice } from '../server/notices.js';
import { composeLink } from '../shared/noticeLinks.js';
import { roleNames } from '../shared/roles.js';
const data = {
  id: 'event',
  owner: 'private-unit-key',
  published: { edition: 1, facts: { venue: 'Test venue', event: 'Unit event' } },
};
const spec = {
  edition: 1,
  activity: 'Check-in',
  room: 'Hall A',
  message: 'Enter at the marked door.',
};
const env = {
  EVENTPROOF_ALERT_WORKSPACE: 'event',
  RESEND_API_KEY: 'test',
  EVENTPROOF_EMAIL_FROM: 'notice@example.org',
  TWILIO_ACCOUNT_SID: 'AC' + '0'.repeat(32),
  TWILIO_SMS_FROM: '+10000000000',
  TWILIO_WHATSAPP_FROM: '+10000000000',
  TWILIO_WHATSAPP_CONTENT_SID: 'HXtest',
  TWILIO_AUTH_TOKEN: 'test',
};
test('On-site updates replace one activity, retain other halls and cannot cross editions', () => {
  const first = { ...data, notices: makeNotice(data, spec) };
  const second = {
    ...data,
    notices: makeNotice(first, { ...spec, activity: 'Judging', room: 'Hall B' }),
  };
  const changed = makeNotice(second, { ...spec, room: '' });
  assert.deepEqual(
    changed.map((n) => n.room),
    ['', 'Hall B'],
  );
  assert.notEqual(changed[0].id, first.notices[0].id);
  assert.deepEqual(publishedNotices({ ...first, published: { edition: 2 } }), []);
  assert.throws(() => makeNotice(data, { ...spec, edition: 2 }), /current event guide/);
});
test('Approved outbound alerts bind credentials to the organizer and require current notice and channel consent', async () => {
  assert.deepEqual(channels('other', env), { email: false, sms: false, whatsapp: false });
  const record = { ...data, notices: makeNotice(data, spec) },
    input = {
      noticeId: record.notices[0].id,
      edition: 1,
      channel: 'email',
      to: ['test@example.org'],
      approved: true,
      consent: true,
    };
  for (const [over, message] of [
    [{ noticeId: 'old' }, /changed/],
    [{ consent: false }, /permission/],
    [{ to: ['bad'] }, /addresses/],
    [{ channel: 'unknown' }, /channel/],
  ])
    await assert.rejects(sendNotice(record, { ...input, ...over }, { env }), message);
});
test('Provider contract tests reserve each recipient once, retain ambiguous results and isolate channels', async () => {
  const rows = new Map(),
    calls = [];
  const read = async (k) => {
    const data = rows.get(k);
    return data && { data, tag: data.revision };
  };
  const write = async (row, tag) => {
    if (rows.has(row.id) && rows.get(row.id).revision !== tag) throw Error('race');
    rows.set(row.id, row);
  };
  const network = async (url, options) => {
    calls.push([url, options]);
    if (options.body instanceof URLSearchParams && options.body.has('ContentSid'))
      throw Error('timeout');
    return new Response(JSON.stringify({ id: 'email-receipt', sid: 'sms-receipt' }));
  };
  const record = { ...data, notices: makeNotice(data, spec) };
  const run = (channel, to) =>
    sendNotice(
      record,
      { channel, to, approved: true, consent: true, edition: 1, noticeId: record.notices[0].id },
      { env, read, write, network },
    );
  const email = await Promise.all([
    run('email', ['test@example.org', 'test@example.org']),
    run('email', ['test@example.org']),
  ]);
  assert.equal(email.flatMap((r) => r.results).filter((r) => !r.repeated).length, 1);
  assert.match(JSON.parse(calls[0][1].body).text, /Hall A/);
  assert.equal((await run('sms', ['+10000000001'])).results[0].status, 'accepted');
  assert.equal((await run('whatsapp', ['+10000000001'])).results[0].status, 'uncertain');
  assert.equal((await run('whatsapp', ['+10000000001'])).results[0].repeated, true);
  const scoped = {...env, TWILIO_AUTH_TOKEN:'', TWILIO_API_KEY_SID:'SK'+'1'.repeat(32), TWILIO_API_KEY_SECRET:'unit-secret',TWILIO_WHATSAPP_FROM:'+14155238886',TWILIO_WHATSAPP_SANDBOX:'true',TWILIO_WHATSAPP_CONTENT_SID:''};
  assert.ok(channels(data.id,scoped).whatsapp);
  const sandboxResult=await sendNotice(record,{channel:'whatsapp',to:['+10000000002'],approved:true,consent:true,edition:1,noticeId:record.notices[0].id},{env:scoped,read,write,network});
  assert.equal(sandboxResult.results[0].status,'accepted');
  assert.equal(calls[3][1].headers.Authorization,'Basic '+Buffer.from(scoped.TWILIO_API_KEY_SID+':unit-secret').toString('base64'));
  assert.match(calls[3][1].body.get('Body'),/Hall A/);
  assert.equal(calls[3][1].body.has('ContentSid'),false);
  assert.equal(calls.length, 4);
  assert.match(calls[2][1].body.get('To'), /^whatsapp:/);
  assert.equal(JSON.parse(calls[2][1].body.get('ContentVariables'))[4], 'Hall A');
  assert.doesNotMatch(JSON.stringify([...rows]), /test@example.org|10000000001/);
});
test('Hand-off links encode the selected content and architecture names every registered specialist', () => {
  const link = new URL(composeLink('email', 'test@example.org', 'Update', 'Hall B & check-in'));
  assert.equal(link.searchParams.get('body'), 'Hall B & check-in');
  assert.equal(
    new URL(composeLink('whatsapp', '+10000000001', 'Update', 'Go')).pathname,
    '/10000000001',
  );
  assert.match(composeLink('sms', '+10000000001', '', 'Go'), /^sms:/);
  const svg = readFileSync(new URL('../public/agent-architecture.svg', import.meta.url), 'utf8');
  for (const name of roleNames.slice(1)) assert.ok(svg.includes('>' + name + '<'), name);
});
