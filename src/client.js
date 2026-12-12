import { calendarStart } from '../shared/clock.js';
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
export async function readOutputs(id, published) {
  const path = 'public/' + id + '/';
  const check = async (fn) => {
    try {
      return (await fn()) ? 'Verified' : 'Mismatch';
    } catch {
      return 'Unavailable';
    }
  };
  const [guide, calendar] = await Promise.all([
    check(async () => {
      const actual = await request(path + 'guide');
      return (
        actual.edition === published.edition &&
        Object.entries(published.facts).every(([k, v]) => actual.facts[k] === v)
      );
    }),
    check(async () => {
      const r = await fetch('/api/' + path + 'calendar.ics', { cache: 'no-store' });
      if (!r.ok) throw Error();
      const ics = (await r.text()).replace(/\r\n /g, '');
      const clean = (s) =>
        String(s).replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,');
      const loc = clean([published.facts.venue, published.facts.room].filter(Boolean).join(' · '));
      const lines = ics.split('\r\n');
      return (
        lines.includes(calendarStart(published.date, published.facts.start)) &&
        lines.includes('UID:' + id + '@eventproof') &&
        lines.includes('SEQUENCE:' + published.edition) &&
        lines.includes('LOCATION:' + loc) &&
        lines.includes('SUMMARY:' + clean(published.facts.event))
      );
    }),
  ]);
  return { guide, calendar, at: new Date().toISOString() };
}
