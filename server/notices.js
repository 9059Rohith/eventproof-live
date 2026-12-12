import { createHmac, randomUUID } from 'node:crypto';
import { noticeBody } from '../shared/noticeLinks.js';
import { fail } from './workflow.js';
import { readCase, saveCase } from './store.js';

export function publishedNotices(data) {
  return (data.notices || []).filter((n) => n.edition === data.published?.edition);
}
export function makeNotice(data, input) {
  if (!data.published || input.edition !== data.published.edition)
    fail(409, 'Publish the current event guide before adding an announcement.');
  const clean = (v, max) => {
    if (typeof v !== 'string' || v.trim().length > max) fail(422, 'Check the announcement fields.');
    return v.trim().replace(/\s+/g, ' ');
  };
  const activity = clean(input.activity, 80),
    room = clean(input.room, 80),
    message = clean(input.message, 480);
  if (!activity || !message) fail(422, 'Enter an activity and attendee instructions.');
  const current = publishedNotices(data).filter(
    (n) => n.activity.toLowerCase() !== activity.toLowerCase(),
  );
  if (current.length >= 40) fail(422, 'Edit an existing activity to update this board.');
  return [
    {
      id: randomUUID(),
      edition: input.edition,
      activity,
      room,
      message,
      at: new Date().toISOString(),
    },
    ...current,
  ];
}
function hasMessagingKey(env) {
  return /^SK[a-fA-F0-9]{32}$/.test(env.TWILIO_API_KEY_SID || '') && Boolean(env.TWILIO_API_KEY_SECRET);
}
function sandbox(env) {
  return env.TWILIO_WHATSAPP_SANDBOX === 'true' && env.TWILIO_WHATSAPP_FROM === '+14155238886';
}
export function channels(id, env = process.env) {
  const allowed = Boolean(id && env.EVENTPROOF_ALERT_WORKSPACE === id);
  const twilio =
    allowed &&
    Boolean(/^AC[a-fA-F0-9]{32}$/.test(env.TWILIO_ACCOUNT_SID || '') && (hasMessagingKey(env) || env.TWILIO_AUTH_TOKEN));
  return {
    email: allowed && Boolean((env.RESEND_API_KEY && env.EVENTPROOF_EMAIL_FROM) || (env.GMAIL_SMTP_USER && env.GMAIL_SMTP_APP_PASSWORD)),
    sms: twilio && Boolean(env.TWILIO_SMS_FROM),
    whatsapp: twilio && Boolean(env.TWILIO_WHATSAPP_FROM && (sandbox(env) || env.TWILIO_WHATSAPP_CONTENT_SID)),
  };
}
export function publicText(data, n, origin) {
  return noticeBody(data.published.facts, n, origin + '/guide/' + data.id);
}
async function deliver(channel, to, data, notice, env, network, key) {
  const origin = (
    env.EVENTPROOF_PUBLIC_ORIGIN || 'https://eventproof-desk-9059.vercel.app'
  ).replace(/\/$/, '');
  const message = publicText(data, notice, origin);
  let url, options;
  if (channel === 'email') {
    if (!(env.RESEND_API_KEY && env.EVENTPROOF_EMAIL_FROM)) {
      const { createTransport } = await import('nodemailer');
      const smtp = createTransport({
        host: 'smtp.gmail.com', port: 465, secure: true,
        connectionTimeout: 6500, greetingTimeout: 6500, socketTimeout: 8000,
        auth: { user: env.GMAIL_SMTP_USER, pass: env.GMAIL_SMTP_APP_PASSWORD.replace(/\s/g, '') },
      });
      const result = await smtp.sendMail({
        from: { name: 'EventProof', address: env.GMAIL_SMTP_USER },
        to: { name: '', address: to }, subject: 'Event update · ' + notice.activity, text: message,
        disableFileAccess: true, disableUrlAccess: true,
      });
      return result.accepted.length ? 'accepted' : 'rejected';
    }
    url = 'https://api.resend.com/emails';
    options = {
      headers: {
        Authorization: 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      },
      body: JSON.stringify({
        from: env.EVENTPROOF_EMAIL_FROM,
        to: [to],
        subject: 'Event update · ' + notice.activity,
        text: message,
      }),
    };
  } else {
    url = 'https://api.twilio.com/2010-04-01/Accounts/' + env.TWILIO_ACCOUNT_SID + '/Messages.json';
    const params =
      channel === 'sms'
        ? { From: env.TWILIO_SMS_FROM, To: to, Body: message }
        : sandbox(env) ? {From:'whatsapp:'+env.TWILIO_WHATSAPP_FROM,To:'whatsapp:'+to,Body:message} : {
            From: 'whatsapp:' + env.TWILIO_WHATSAPP_FROM,
            To: 'whatsapp:' + to,
            ContentSid: env.TWILIO_WHATSAPP_CONTENT_SID,
            ContentVariables: JSON.stringify({
              1: data.published.facts.event,
              2: data.published.facts.venue,
              3: notice.activity,
              4: notice.room || 'Room unconfirmed',
              5: notice.message,
              6: origin + '/guide/' + data.id,
            }),
          };
    options = {
      headers: {
        Authorization:
          'Basic ' +
          Buffer.from(hasMessagingKey(env) ? env.TWILIO_API_KEY_SID + ':' + env.TWILIO_API_KEY_SECRET : env.TWILIO_ACCOUNT_SID + ':' + env.TWILIO_AUTH_TOKEN).toString('base64'),
      },
      body: new URLSearchParams(params),
    };
  }
  const response = await network(url, {
    ...options,
    method: 'POST',
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) return response.status >= 500 ? 'uncertain' : 'rejected';
  const result = await response.json();
  return (channel === 'email' ? result.id : result.sid) ? 'accepted' : 'uncertain';
}
export async function sendNotice(
  data,
  input,
  { env = process.env, network = fetch, read = readCase, write = saveCase } = {},
) {
  const channel = input.channel;
  if (!['email', 'sms', 'whatsapp'].includes(channel)) fail(422, 'Select a channel.');
  if (!channels(data.id, env)[channel])
    fail(503, 'This sender is not configured for this workspace.');
  const n = publishedNotices(data).find((x) => x.id === input.noticeId);
  if (!n || input.edition !== n.edition)
    fail(409, 'This announcement changed. Review the current version.');
  if (input.approved !== true || input.consent !== true)
    fail(422, 'Confirm the message and channel permission.');
  if (!Array.isArray(input.to) || !input.to.length || input.to.length > 5)
    fail(422, 'Submit one to five recipients per batch.');
  const pattern =
    channel === 'email' ? /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/ : /^\+[1-9]\d{7,14}$/;
  const recipients = [
    ...new Set(
      input.to.map((v) =>
        typeof v === 'string' ? (channel === 'email' ? v.trim().toLowerCase() : v.trim()) : '',
      ),
    ),
  ];
  if (recipients.some((v) => v.length > 254 || !pattern.test(v)))
    fail(422, 'Check recipient addresses or use international numbers starting with +.');
  async function sendOne(to) {
    const key =
      'dispatch-' +
      createHmac('sha256', data.owner)
        .update([data.id, n.id, channel, to].join('\n'))
        .digest('hex');
    const existing = await read(key);
    if (existing) return { status: existing.data.status, repeated: true };
    const receipt = { id: key, revision: 1, status: 'pending' };
    try {
      await write(receipt);
    } catch (error) {
      const concurrent = await read(key);
      if (concurrent) return { status: concurrent.data.status, repeated: true };
      throw error;
    }
    const saved = await read(key);
    let status;
    try {
      status = await deliver(channel, to, data, n, env, network, key);
    } catch {
      status = 'uncertain';
    }
    await write({ ...receipt, revision: 2, status }, saved.tag);
    return { status, repeated: false };
  }
  return { results: await Promise.all(recipients.map(sendOne)) };
}
