import { createCase, authorized, desk, mutate, Problem, fail, checkRevision } from './workflow.js';
import { runReview } from './agents.js';
import { publicSession, listPublishedSessions, sessionUID } from './sessions.js';
import { pilotReport, publicAuditSummary, recordInteraction } from './operations.js';
import { readCase, saveCase } from './store.js';
import { channels, publishedNotices, sendNotice } from './notices.js';
import { calendar } from './calendar.js';
import { answerQuestion } from './assistant.js';
import { gmailStatus, startGoogle, finishGoogle, disconnectGoogle, searchGoogle } from './gmail.js';
import {
  whatsappStatus,
  verifyWhatsAppSubscription,
  receiveWhatsApp,
  rawWebhook,
} from './whatsapp.js';
const validId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const buckets = new Map();
function rate(req) {
  const now = Date.now(),
    key = String(
      req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local',
    ).slice(0, 80);
  if (buckets.size >= 4096)
    for (const [k, v] of buckets) {
      if (v.until <= now) buckets.delete(k);
    }
  let b = buckets.get(key);
  if (!b || b.until < now) {
    if (buckets.size >= 4096) fail(429, 'Please try again shortly.');
    b = { until: now + 60000, count: 0 };
    buckets.set(key, b);
  }
  if (++b.count > 80) fail(429, 'Please try again in a minute.');
}
async function input(req) {
  if (!String(req.headers['content-type']).startsWith('application/json')) fail(415, 'Send JSON.');
  let raw = req.body;
  if (raw === undefined) {
    let bytes = 0;
    const chunks = [];
    for await (const chunk of req) {
      bytes += Buffer.byteLength(chunk);
      if (bytes > 131072) fail(413, 'Request too large.');
      chunks.push(chunk);
    }
    raw = Buffer.concat(chunks).toString();
  }
  if (Buffer.byteLength(typeof raw === 'string' ? raw : JSON.stringify(raw)) > 131072)
    fail(413, 'Request too large.');
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw || '{}');
    } catch {
      fail(400, 'Invalid JSON.');
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail(400, 'Expected a JSON object.');
  return raw;
}
export async function api(req, res) {
  const start = performance.now();
  const send = (status, data, type = 'application/json; charset=utf-8') => {
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('server-timing', 'app;dur=' + (performance.now() - start).toFixed(1));
    res.statusCode = status;
    res.setHeader('content-type', type);
    res.end(typeof data === 'string' ? data : JSON.stringify(data));
  };
  try {
    const u = new URL(req.url, 'http://localhost'),
      path = u.searchParams.get('route') || u.pathname.replace(/^\/api\/?/, '');
    if (req.method === 'GET' && path === 'health')
      return send(200, { status: 'ok', service: 'EventProof', version: '1.0.0' });
    if (path === 'integrations/gmail/callback' && req.method === 'GET')
      return await finishGoogle(u, req, res);
    if (path === 'integrations/whatsapp' && req.method === 'GET')
      return send(200, verifyWhatsAppSubscription(u.searchParams), 'text/plain; charset=utf-8');
    if (path === 'integrations/whatsapp' && req.method === 'POST')
      return send(
        200,
        await receiveWhatsApp(await rawWebhook(req), req.headers['x-hub-signature-256']),
      );
    const post = req.method === 'POST';
    if (!post && req.method !== 'GET') fail(405, 'Unsupported method.');
    if (post) {
      rate(req);
      if (
        req.headers.origin &&
        (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host)
      )
        fail(403, 'Origin mismatch.');
    }
    if (post && path === 'cases') {
      await input(req);
      const { data, token } = createCase();
      await saveCase(data);
      return send(201, { token, workspace: desk(data) });
    }
    const [prefix, id, action, ...rest] = path.split('/');
    if (!validId.test(id || '') || rest.length) fail(404, 'Workspace not found.');
    const rec = await readCase(id);
    if (!rec) fail(404, 'Workspace not found.');
    const canEdit = authorized(
      rec.data,
      String(req.headers.authorization || '').match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1],
    );
    if (prefix === 'public' && !post && action === 'summary')
      return send(200, publicAuditSummary(rec.data));
    if (prefix === 'public' && post && action === 'interaction') {
      const body = await input(req);
      const result = await recordInteraction(rec.data, body, {
        organizer:
          canEdit ||
          /HeadlessChrome|Playwright|webdriver|bot\b/i.test(
            String(req.headers['user-agent'] || ''),
          ),
      });
      return send(200, result || { recorded: false });
    }
    if (prefix === 'public' && !post && ['guide', 'calendar.ics'].includes(action)) {
      const scope = u.searchParams.get('session');
      const p = scope ? publicSession(rec.data, scope) : rec.data.published;
      if (!p) fail(404, 'The organizer has not published this guide.');
      if (action === 'calendar.ics') {
        res.setHeader('content-disposition', 'attachment; filename="eventproof.ics"');
        return send(
          200,
          calendar(scope ? sessionUID(id, scope) : id, p),
          'text/calendar; charset=utf-8',
        );
      }
      const sessions = listPublishedSessions(rec.data);
      return send(200, {
        id,
        edition: p.edition,
        publishedAt: p.publishedAt,
        facts: p.facts,
        ...(scope ? { sessionId: scope, publicEventAvailable: Boolean(rec.data.published) } : {}),
        ...(!scope && publishedNotices(rec.data).length
          ? { notices: publishedNotices(rec.data) }
          : {}),
        ...(sessions.length ? { publicSessions: sessions } : {}),
      });
    }
    if (prefix !== 'cases') fail(404, 'Unknown endpoint.');
    if (!canEdit)
      fail(403, 'Organizer access required. Use the browser that created this workspace.');
    if (!post && !action) return send(200, desk(rec.data));
    if (!post && action === 'integrations')
      return send(200, {
        gmail: await gmailStatus(id),
        whatsapp: whatsappStatus(id),
        openai: {
          configured: Boolean(process.env.OPENAI_API_KEY),
          model: process.env.EVENTPROOF_OPENAI_MODEL || 'gpt-4.1-mini',
        },
      });
    if (!post && action === 'alert-channels') return send(200, channels(id));
    if (!post && action === 'report') return send(200, await pilotReport(rec.data));
    if (!post && action === 'observation') {
      const item = rec.data.observationRecords?.[u.searchParams.get('id')];
      if (!item?.id) fail(404, 'Observation is outside the saved audit window.');
      return send(200, item);
    }
    if (!post || !action) fail(405, 'Unsupported method.');
    const payload = await input(req);
    if (action === 'alert-send') return send(200, await sendNotice(rec.data, payload));
    if (action === 'gmail-connect') return send(200, await startGoogle(id, res));
    if (action === 'gmail-disconnect') return send(200, await disconnectGoogle(id));
    if (action === 'gmail-search')
      return send(200, { messages: await searchGoogle(id, payload.query) });
    if (action === 'assistant') {
      if (!String(req.headers.accept || '').includes('application/x-ndjson'))
        return send(
          200,
          await answerQuestion(rec.data, payload, undefined, { fetchMail: searchGoogle }),
        );
      res.writeHead(200, {
        'content-type': 'application/x-ndjson; charset=utf-8',
        'cache-control': 'no-store, no-transform',
        'x-content-type-options': 'nosniff',
      });
      const emit = (event) => {
        if (!res.destroyed) res.write(JSON.stringify(event) + '\n');
      };
      try {
        const result = await answerQuestion(rec.data, payload, emit, { fetchMail: searchGoogle });
        emit({ type: 'done', result });
      } catch (error) {
        emit({
          type: 'error',
          text:
            error instanceof Problem
              ? error.message
              : 'The assistant could not finish this request.',
        });
      }
      return res.end();
    }
    if (action === 'review') {
      checkRevision(rec.data, payload);
      return send(200, runReview(rec.data));
    }
    const updated = await mutate(rec.data, action, payload);
    if (updated !== rec.data) await saveCase(updated, rec.tag);
    send(200, desk(updated));
  } catch (e) {
    if (!(e instanceof Problem))
      console.error(
        'EventProof request failed:',
        e.name,
        String(e.message)
          .replace(/https?:\/\/\S+/g, '[endpoint]')
          .slice(0, 140),
      );
    send(e.status || 500, {
      error: e instanceof Problem ? e.message : 'Workspace service unavailable. Retry shortly.',
    });
  }
}
