import {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual,
} from 'node:crypto';
import { readCase, saveCase } from './store.js';
import { fail } from './workflow.js';

const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const tokenEndpoint = 'https://oauth2.googleapis.com/token';
const nonce = () => randomBytes(32).toString('base64url');
const digest = (s) => createHash('sha256').update(s).digest('base64url');
const vaultId = (id) => 'providers/gmail/' + id;
const cookieName = 'eventproof_oauth';
const configured = () =>
  Boolean(
    process.env.GMAIL_CLIENT_ID &&
    process.env.GMAIL_CLIENT_SECRET &&
    /^[a-f0-9]{64}$/i.test(process.env.EVENTPROOF_TOKEN_KEY || '') &&
    callbackUrl(),
  );
function callbackUrl() {
  try {
    const u = new URL(process.env.GMAIL_REDIRECT_URI);
    if (
      u.pathname !== '/api/integrations/gmail/callback' ||
      u.search ||
      u.hash ||
      u.username ||
      u.password
    )
      return null;
    if (
      u.protocol !== 'https:' &&
      !(u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))
    )
      return null;
    return u.href;
  } catch {
    return null;
  }
}
function requireConfig() {
  if (!configured())
    fail(503, 'Gmail needs a registered Google OAuth client and encrypted token storage.');
}
export function seal(value, owner, key = process.env.EVENTPROOF_TOKEN_KEY) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  cipher.setAAD(Buffer.from(owner));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((b) => b.toString('base64url')).join('.');
}
export function unseal(value, owner, key = process.env.EVENTPROOF_TOKEN_KEY) {
  const [iv, tag, content] = value.split('.').map((s) => Buffer.from(s, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(content), decipher.final()]).toString());
}
const cookie = (value, age) =>
  cookieName +
  '=' +
  value +
  '; HttpOnly; Path=/api/integrations/gmail/callback; SameSite=Lax; Max-Age=' +
  age +
  (callbackUrl()?.startsWith('https:') ? '; Secure' : '');
export async function gmailStatus(id) {
  const ready = configured();
  const rec = ready ? await readCase(vaultId(id)) : null;
  return {
    configured: ready,
    connected: Boolean(ready && rec?.data.secret),
    scope: 'Read-only message search',
  };
}
export async function startGoogle(id, res) {
  requireConfig();
  const state = nonce(),
    binder = nonce(),
    verifier = nonce();
  await saveCase({
    id: 'oauth/' + digest(state),
    revision: 1,
    workspace: id,
    binding: digest(binder),
    verifier: seal(verifier, id),
    expires: Date.now() + 600000,
  });
  res.setHeader('Set-Cookie', cookie(binder, 600));
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({
    client_id: process.env.GMAIL_CLIENT_ID,
    redirect_uri: callbackUrl(),
    response_type: 'code',
    scope: SCOPE,
    state,
    access_type: 'offline',
    prompt: 'consent',
    code_challenge: digest(verifier),
    code_challenge_method: 'S256',
  }).toString();
  return { url: u.href };
}
async function oauthToken(params) {
  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      ...params,
      client_id: process.env.GMAIL_CLIENT_ID,
      client_secret: process.env.GMAIL_CLIENT_SECRET,
    }),
  });
  if (!response.ok)
    fail(
      response.status === 400 ? 409 : 502,
      'Google authorization failed. Reconnect your Google account.',
    );
  return response.json();
}
export async function finishGoogle(url, req, res) {
  requireConfig();
  const state = url.searchParams.get('state') || '';
  const binder = String(req.headers.cookie || '')
    .split(/;\s*/)
    .find((v) => v.startsWith(cookieName + '='))
    ?.split('=')[1];
  if (!/^[\w-]{43}$/.test(state) || !binder)
    fail(403, 'The original browser authorization is required.');
  const rec = await readCase('oauth/' + digest(state));
  const x = rec?.data;
  if (
    !x ||
    x.used ||
    Date.now() > x.expires ||
    !timingSafeEqual(Buffer.from(digest(binder)), Buffer.from(x.binding))
  )
    fail(403, 'This authorization expired or belongs to another browser.');
  const verifier = unseal(x.verifier, x.workspace);
  await saveCase({ ...x, used: true, verifier: null, revision: x.revision + 1 }, rec.tag);
  res.setHeader('Set-Cookie', cookie('', 0));
  const canceled = url.searchParams.has('error');
  if (!canceled) {
    const code = url.searchParams.get('code');
    if (!code) fail(422, 'Google did not return an authorization code.');
    const token = await oauthToken({
      grant_type: 'authorization_code',
      code,
      redirect_uri: callbackUrl(),
      code_verifier: verifier,
    });
    if (!token.scope?.split(' ').includes(SCOPE) || !token.refresh_token)
      fail(403, 'Read-only Gmail authorization with offline access is required.');
    const prior = await readCase(vaultId(x.workspace));
    await saveCase(
      {
        id: vaultId(x.workspace),
        revision: (prior?.data.revision || 0) + 1,
        secret: seal(token.refresh_token, x.workspace),
      },
      prior?.tag,
    );
  }
  res.writeHead(303, {
    Location: '/?ep_gmail=' + (canceled ? 'cancelled' : 'connected'),
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  });
  res.end();
}
export async function disconnectGoogle(id) {
  requireConfig();
  const rec = await readCase(vaultId(id));
  if (!rec?.data.secret) return { connected: false };
  const token = unseal(rec.data.secret, id);
  const response = await fetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ token }),
  });
  if (!response.ok && response.status !== 400)
    fail(502, 'Google could not revoke this connection. Retry disconnect.');
  await saveCase({ ...rec.data, secret: null, revision: rec.data.revision + 1 }, rec.tag);
  return { connected: false };
}
export async function searchGoogle(id, query) {
  requireConfig();
  if (typeof query !== 'string' || !query.trim() || query.length > 256)
    fail(422, 'Enter a Gmail search of 1–256 characters.');
  const rec = await readCase(vaultId(id));
  if (!rec?.data.secret) fail(409, 'Connect your Gmail account in Integrations first.');
  const token = await oauthToken({
    grant_type: 'refresh_token',
    refresh_token: unseal(rec.data.secret, id),
  });
  async function get(path) {
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages' + path, {
      headers: { Authorization: 'Bearer ' + token.access_token },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok)
      fail(502, 'Gmail could not complete this read. Check the connection and retry.');
    return response.json();
  }
  const found = await get('?' + new URLSearchParams({ q: query, maxResults: '5' }));
  return Promise.all(
    (found.messages || []).slice(0, 5).map(async (entry) => {
      const m = await get(
        '/' +
          encodeURIComponent(entry.id) +
          '?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date&fields=id,threadId,snippet,payload/headers',
      );
      const header = (k) =>
        String(m.payload?.headers?.find((h) => h.name.toLowerCase() === k)?.value || '').slice(
          0,
          400,
        );
      return {
        subject: header('subject') || 'Untitled message',
        from: header('from'),
        date: header('date'),
        snippet: String(m.snippet || '').slice(0, 700),
      };
    }),
  );
}
