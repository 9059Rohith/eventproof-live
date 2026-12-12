import { createHash, createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { readCase, saveCase } from './store.js';
import { fail } from './workflow.js';

function settings() {
  const env = process.env;
  return {
    workspace: env.EVENTPROOF_WA_WORKSPACE,
    origin: env.EVENTPROOF_PUBLIC_ORIGIN || 'https://eventproof-desk-9059.vercel.app',
    number: env.WHATSAPP_PHONE_NUMBER_ID,
    secret: env.WHATSAPP_APP_SECRET,
    verify: env.WHATSAPP_VERIFY_TOKEN,
    token: env.WHATSAPP_ACCESS_TOKEN,
    version: env.WHATSAPP_GRAPH_VERSION,
  };
}
function ready(c) {
  return Boolean(
    /^[a-f\d-]{36}$/i.test(c.workspace || '') &&
    /^\d+$/.test(c.number || '') &&
    c.secret &&
    c.verify &&
    c.token &&
    /^v\d+\.\d+$/.test(c.version || '') &&
    /^https:\/\/[a-z\d.-]+(:\d+)?$/i.test(c.origin),
  );
}
export function whatsappStatus(workspace, c = settings()) {
  return { configured: ready(c), bound: ready(c) && workspace === c.workspace };
}
function equal(a, b) {
  const x = Buffer.from(String(a || '')),
    y = Buffer.from(String(b || ''));
  return x.length === y.length && timingSafeEqual(x, y);
}
export function verifyWhatsAppSubscription(query, c = settings()) {
  if (!ready(c)) fail(503, 'WhatsApp Business credentials are not configured.');
  if (query.get('hub.mode') !== 'subscribe' || !equal(query.get('hub.verify_token'), c.verify))
    fail(403, 'Subscription verification failed.');
  const challenge = query.get('hub.challenge');
  if (!challenge || challenge.length > 256) fail(400, 'Missing challenge.');
  return challenge;
}
export function authenticWebhook(raw, signature, secret) {
  return Boolean(
    secret &&
    /^sha256=[a-f0-9]{64}$/.test(signature || '') &&
    equal(signature, 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex')),
  );
}
export function guestReply(publication, question, guideUrl) {
  if (!publication) return 'The organizer has not published an event guide yet.';
  const f = publication.facts || {},
    intro = f.event || 'Event guide',
    lower = question.toLowerCase();
  if (/\b(time|when|start|date|doors|breakfast)\b/.test(lower)) {
    const time = [
      ['Date', f.date],
      ['Doors', f.doors],
      ['Start', f.start],
      ['Breakfast', f.breakfast],
    ].filter(([, v]) => v);
    return [intro, ...time.map(([k, v]) => k + ': ' + v), guideUrl].join('\n');
  }
  if (/\b(where|venue|room|location|entrance|directions|guide|address|help)\b/.test(lower)) {
    return [
      intro,
      ...['venue', 'room', 'entrance', 'address'].map((k) => f[k]).filter(Boolean),
      guideUrl,
    ].join('\n');
  }
  return 'I can look up the approved venue or start time for ' + intro + '. ' + guideUrl;
}
export async function receiveWhatsApp(
  raw,
  signature,
  { config = settings(), read = readCase, write = saveCase, network = fetch } = {},
) {
  if (!ready(config)) fail(503, 'WhatsApp Business credentials are not configured.');
  if (!authenticWebhook(raw, signature, config.secret))
    fail(403, 'Webhook signature was not verified.');
  let payload;
  try {
    payload = JSON.parse(raw.toString('utf8'));
  } catch {
    fail(400, 'Invalid webhook JSON.');
  }
  if (payload.object !== 'whatsapp_business_account') return { accepted: 0 };
  const list = (payload.entry || []).flatMap((e) =>
    (e.changes || [])
      .filter((c) => c.field === 'messages' && c.value?.metadata?.phone_number_id === config.number)
      .flatMap((c) => c.value.messages || []),
  );
  const rec = await read(config.workspace);
  let accepted = 0;
  for (const msg of list) {
    if (msg.type !== 'text' || typeof msg.text?.body !== 'string' || typeof msg.id !== 'string')
      continue;
    const age = Date.now() / 1000 - Number(msg.timestamp);
    const to = msg.from || msg.from_user_id;
    if (
      !Number.isFinite(age) ||
      age < -300 ||
      age >= 24 * 3600 ||
      typeof to !== 'string' ||
      to.length > 120
    )
      continue;
    const key =
      'webhooks/' +
      createHash('sha256')
        .update(config.number + ' ' + msg.id)
        .digest('hex');
    const prior = await read(key);
    if (prior && prior.data.state !== 'retry') continue;
    const claim = {
      id: key,
      revision: (prior?.data.revision || 0) + 1,
      state: 'sending',
      attemptId: randomUUID(),
      at: new Date().toISOString(),
    };
    try {
      await write(claim, prior?.tag);
    } catch (e) {
      if (e.status === 409 || /unique|exists|precondition/i.test(e.message)) continue;
      throw e;
    }
    async function finish(state) {
      const current = await read(key);
      if (current?.data.attemptId === claim.attemptId)
        await write({ ...claim, state, revision: claim.revision + 1 }, current.tag);
    }
    let response;
    try {
      response = await network(
        'https://graph.facebook.com/' + config.version + '/' + config.number + '/messages',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + config.token, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(6000),
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to,
            type: 'text',
            text: {
              preview_url: false,
              body: guestReply(
                rec?.data?.published,
                msg.text.body.slice(0, 2200),
                config.origin + '/guide/' + config.workspace,
              ).slice(0, 3900),
            },
          }),
        },
      );
    } catch {
      await finish('delivery-unknown');
      fail(502, 'WhatsApp delivery was not confirmed.');
    }
    if (!response.ok) {
      await finish(
        response.status === 429
          ? 'retry'
          : response.status >= 500
            ? 'delivery-unknown'
            : 'rejected',
      );
      fail(502, 'WhatsApp declined or did not confirm the reply.');
    }
    await finish('sent');
    accepted++;
  }
  return { accepted };
}
export async function rawWebhook(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const b = Buffer.from(chunk);
    size += b.length;
    if (size > 131072) fail(413, 'Webhook body too large.');
    chunks.push(b);
  }
  const raw = Buffer.concat(chunks);
  if (raw.length) return raw;
  if (Buffer.isBuffer(req.body)) return check(req.body);
  if (typeof req.body === 'string') return check(Buffer.from(req.body));
  fail(400, 'The original webhook bytes are required.');
  function check(bytes) {
    if (bytes.length > 131072) fail(413, 'Webhook body too large.');
    return bytes;
  }
}
