import { verifyGuide, verifyCalendar } from '../shared/readback.js';
import { sessionQuery } from './attendee.js';
export async function request(path, options = {}) {
  const res = await fetch('/api/' + path, {
    ...options,
    cache: 'no-store',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const data = await res.json().catch(() => ({ error: 'Unexpected server response.' }));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed.');
    err.status = res.status;
    throw err;
  }
  return data;
}
export function getSession() {
  try {
    return JSON.parse(localStorage.getItem('eventproof.workspace') || 'null');
  } catch {
    return null;
  }
}
export async function openDesk() {
  const saved = getSession();
  if (saved) {
    try {
      return await request('cases/' + saved.id, {
        headers: { Authorization: 'Bearer ' + saved.token },
      });
    } catch (e) {
      if (![403, 404].includes(e.status)) throw e;
    }
  }
  const { workspace, token } = await request('cases', { method: 'POST', body: '{}' });
  localStorage.setItem('eventproof.workspace', JSON.stringify({ id: workspace.id, token }));
  return workspace;
}
export async function change(desk, op, values = {}) {
  const s = getSession();
  return request('cases/' + desk.id + '/' + op, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + s?.token },
    body: JSON.stringify({ revision: desk.revision, ...values }),
  });
}
export async function readOutputs(id, published, session = published.sessionId || null) {
  const path = 'public/' + id + '/',
    query = sessionQuery(session);
  async function checked(run) {
    const checkedAt = new Date().toISOString();
    try {
      return { ...(await run()), checkedAt };
    } catch (e) {
      return { status: 'Unavailable', fields: [], error: e.message, checkedAt };
    }
  }
  const [guide, calendar] = await Promise.all([
    checked(async () =>
      verifyGuide(
        id,
        published,
        await request(path + 'guide' + query, { signal: AbortSignal.timeout(9000) }),
        session,
      ),
    ),
    checked(async () => {
      const response = await fetch('/api/' + path + 'calendar.ics' + query, {
        cache: 'no-store',
        signal: AbortSignal.timeout(9000),
      });
      if (!response.ok) throw new Error('Calendar returned HTTP ' + response.status + '.');
      return verifyCalendar(id, published, await response.text(), session);
    }),
  ]);
  return {
    guide: guide.status,
    calendar: calendar.status,
    details: { guide, calendar },
    at: new Date().toISOString(),
  };
}
