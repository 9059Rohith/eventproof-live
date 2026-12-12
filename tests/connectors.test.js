import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  seal,
  unseal,
  startGoogle,
  finishGoogle,
  gmailStatus,
  searchGoogle,
  disconnectGoogle,
} from '../server/gmail.js';
import {
  authenticWebhook,
  verifyWhatsAppSubscription,
  receiveWhatsApp,
  guestReply,
} from '../server/whatsapp.js';
import { composeAnswer } from '../server/assistant-model.js';
import { answerQuestion } from '../server/assistant.js';
import { createCase } from '../server/workflow.js';
const config = {
  workspace: '00000000-0000-4000-8000-000000000001',
  origin: 'https://event.example',
  number: '12345',
  secret: 'testing-only',
  verify: 'testing-verify',
  token: 'test-access',
  version: 'v24.0',
};

test('Gmail encrypts tokens with workspace-bound authenticated encryption', () => {
  const key = randomBytes(32).toString('hex'),
    c = seal('test-value', 'workspace-1', key);
  assert.equal(unseal(c, 'workspace-1', key), 'test-value');
  assert.ok(!c.includes('test-value'));
  assert.throws(() => unseal(c, 'workspace-2', key));
});
test('Gmail callback requires the initiating browser, consumes state, supports read-only search and revocation', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'eventproof-gmail-'));
  const vars = {
    EVENTPROOF_DATA: dir,
    BLOB_READ_WRITE_TOKEN: '',
    GMAIL_CLIENT_ID: 'test-client',
    GMAIL_CLIENT_SECRET: 'test-secret',
    GMAIL_REDIRECT_URI: 'https://event.example/api/integrations/gmail/callback',
    EVENTPROOF_TOKEN_KEY: randomBytes(32).toString('hex'),
  };
  const previous = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  t.after(() => {
    for (const [k, v] of Object.entries(previous))
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
  const id = randomUUID(),
    res = {
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      writeHead(code, headers) {
        this.status = code;
        Object.assign(this.headers, headers);
      },
      end() {},
    };
  const { url } = await startGoogle(id, res),
    start = new URL(url),
    cookie = res.headers['Set-Cookie'].split(';')[0];
  assert.equal(start.searchParams.get('code_challenge_method'), 'S256');
  assert.match(start.searchParams.get('scope'), /gmail\.readonly$/);
  const callback = new URL(vars.GMAIL_REDIRECT_URI);
  callback.searchParams.set('state', start.searchParams.get('state'));
  callback.searchParams.set('code', 'test-code');
  await assert.rejects(finishGoogle(callback, { headers: {} }, res), /original browser/);
  const fetches = [];
  t.mock.method(globalThis, 'fetch', async (url, opts = {}) => {
    fetches.push({ url: String(url), body: opts.body?.toString() });
    if (String(url).endsWith('/token'))
      return Response.json({
        scope: start.searchParams.get('scope'),
        refresh_token: 'test-refresh',
        access_token: 'test-transient',
      });
    if (String(url).includes('/revoke')) return new Response('');
    if (String(url).includes('q=')) return Response.json({ messages: [{ id: 'mail1' }] });
    return Response.json({
      id: 'mail1',
      snippet: 'Announced room',
      payload: { headers: [{ name: 'Subject', value: 'Test agenda' }] },
    });
  });
  await finishGoogle(callback, { headers: { cookie } }, res);
  assert.equal(res.status, 303);
  await assert.rejects(finishGoogle(callback, { headers: { cookie } }, res), /expired/);
  assert.equal((await gmailStatus(id)).connected, true);
  assert.equal((await gmailStatus(randomUUID())).connected, false);
  const results = await searchGoogle(id, 'subject:agenda');
  assert.equal(results[0].subject, 'Test agenda');
  assert.equal(results[0].snippet, 'Announced room');
  await disconnectGoogle(id);
  assert.equal((await gmailStatus(id)).connected, false);
  assert.ok(fetches.some((x) => x.url.endsWith('/revoke')));
  // SQLite's open handle lasts for the life of this isolated test process.
  await rm(dir, { recursive: true, force: true }).catch(() => {});
});
test('WhatsApp subscription and signature validation precede reads or sends', async () => {
  const query = new URLSearchParams({
    'hub.mode': 'subscribe',
    'hub.verify_token': config.verify,
    'hub.challenge': '101',
  });
  assert.equal(verifyWhatsAppSubscription(query, config), '101');
  query.set('hub.verify_token', 'wrong');
  assert.throws(() => verifyWhatsAppSubscription(query, config), /verification failed/);
  assert.equal(authenticWebhook(Buffer.from('{}'), 'sha256=short', config.secret), false);
  await assert.rejects(
    receiveWhatsApp(Buffer.from('{}'), '', {
      config,
      read: () => assert.fail('read before authenticity check'),
    }),
    /signature/,
  );
});
test('signed WhatsApp inbox replies only from approved public facts and deduplicates redelivery', async () => {
  const store = new Map([
    [
      config.workspace,
      {
        data: {
          owner: 'private-token',
          official: { text: 'private quote' },
          published: { facts: { event: 'Test event', venue: 'Test hall' } },
        },
      },
    ],
  ]);
  const read = async (id) => store.get(id) || null,
    write = async (d, tag) => {
      assert.equal(store.get(d.id)?.tag, tag);
      store.set(d.id, { data: d, tag: d.revision });
    };
  const calls = [];
  const network = async (url, opts) => {
    calls.push({ url, payload: JSON.parse(opts.body) });
    return Response.json({ messages: [{ id: 'simulated' }] });
  };
  const raw = Buffer.from(
    JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: config.number },
                messages: [
                  {
                    id: 'test-id',
                    from: '111111',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: 'Where is the venue?' },
                  },
                ],
              },
            },
          ],
        },
      ],
    }),
  );
  const signature = 'sha256=' + createHmac('sha256', config.secret).update(raw).digest('hex');
  const result = await receiveWhatsApp(raw, signature, { read, write, network, config });
  assert.equal(result.accepted, 1);
  assert.equal(
    (await receiveWhatsApp(raw, signature, { read, write, network, config })).accepted,
    0,
  );
  assert.equal(calls.length, 1);
  assert.match(calls[0].payload.text.body, /Test hall/);
  assert.doesNotMatch(calls[0].payload.text.body, /private/);
  assert.equal(calls[0].payload.to, '111111');
  assert.match(guestReply(null, 'where?', 'x'), /has not published/);
});
test('OpenAI stream parses split SSE records, emits real deltas and requires a completed response', async () => {
  const frames =
    'data: ' +
    JSON.stringify({ type: 'response.output_text.delta', delta: '{"passages":["p1"]}' }) +
    '\n\ndata: ' +
    JSON.stringify({ type: 'response.completed' }) +
    '\n\n';
  const output = [];
  const network = async () =>
    new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(Buffer.from(frames.slice(0, 17)));
          c.enqueue(Buffer.from(frames.slice(17)));
          c.close();
        },
      }),
    );
  assert.equal(
    await composeAnswer(
      'where',
      'Organizer A and listing B disagree.\n\nCheck the dates.',
      (e) => output.push(e),
      network,
    ),
    'Organizer A and listing B disagree.\n\nCheck the dates.',
  );
  assert.equal(output[0].text, 'Organizer A and listing B disagree.');
  await assert.rejects(
    composeAnswer(
      'where',
      'saved',
      () => {},
      async () => new Response(''),
    ),
    /Interrupted/,
  );
});
test('mailbox snippets stay out of the hosted model even when composition is selected', async () => {
  const result = await answerQuestion(
    createCase().data,
    { question: 'Gmail: agenda', hosted: true },
    () => {},
    {
      fetchMail: async () => [
        { subject: 'Agenda', snippet: 'Source snippet', from: 'Sender', date: 'Today' },
      ],
      fetch: () => assert.fail('mail reached model'),
    },
  );
  assert.equal(result.route, 'gmail');
  assert.match(result.answer, /Source snippet/);
  assert.equal(result.method, 'Local evidence tools');
});
