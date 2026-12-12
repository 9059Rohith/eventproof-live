import { randomUUID } from 'node:crypto';
import { fail } from './workflow.js';

const idPattern = /^[A-Za-z0-9_-]{1,80}$/;
export function safeScheduleURL(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    fail(422, 'Enter a published Sessionize All JSON URL.');
  }
  if (
    url.origin !== 'https://sessionize.com' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/api\/v2\/[a-z0-9]{8}\/view\/all\/?$/i.test(url.pathname)
  ) {
    fail(422, 'Use the HTTPS Sessionize All JSON endpoint without parameters.');
  }
  return 'https://sessionize.com/api/v2/' + url.pathname.split('/')[3].toLowerCase() + '/view/All';
}
function key(value) {
  const text = String(value ?? '');
  if (!idPattern.test(text)) fail(422, 'Schedule contains an unsupported identifier.');
  return text;
}
function label(value, name) {
  if (typeof value !== 'string' || !value.trim() || value.length > 500)
    fail(422, 'Schedule contains an invalid ' + name + '.');
  return value.trim();
}
function distinct(rows) {
  if (new Set(rows.map((row) => row.id)).size !== rows.length)
    fail(422, 'Schedule contains duplicate identifiers.');
  return rows;
}
export function parseSchedule(body, input) {
  const url = safeScheduleURL(input),
    endpoint = url.split('/')[5];
  if (!Array.isArray(body?.sessions) || !Array.isArray(body?.rooms))
    fail(422, 'Sessionize did not return an All schedule.');
  if (body.sessions.length > 1200 || body.rooms.length > 500)
    fail(422, 'This endpoint exceeds the supported schedule size.');
  const rooms = distinct(
    body.rooms.map((room, i) => ({
      id: key(room.id),
      name: label(room.name, 'room'),
      pointer: '/rooms/' + i,
    })),
  );
  const sessions = distinct(
    body.sessions.map((item, i) => {
      const id = key(item.id);
      return {
        id: endpoint + '-' + id,
        providerSessionId: id,
        title: label(item.title, 'title'),
        startsAt: typeof item.startsAt === 'string' ? item.startsAt.slice(0, 64) : null,
        roomId: item.roomId == null ? null : key(item.roomId),
        pointer: '/sessions/' + i,
      };
    }),
  );
  return {
    url,
    rooms,
    sessions,
    observed: new Date().toISOString(),
    observationId: randomUUID(),
    error: null,
  };
}
export async function readSchedule(url, fetcher) {
  const response = await fetcher(safeScheduleURL(url), {
    redirect: 'error',
    signal: AbortSignal.timeout(8500),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error('Sessionize returned HTTP ' + response.status + '.');
  }
  const reader = response.body.getReader(),
    chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4 * 1024 * 1024) {
        await reader.cancel();
        throw new Error('Sessionize response exceeded 4 MiB.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('Sessionize response was not JSON.');
  }
  return parseSchedule(body, url);
}
export function observedFacts(schedule, item) {
  const room = schedule.rooms.find((row) => row.id === item.roomId);
  return {
    title: item.title,
    startsAt: item.startsAt,
    roomId: item.roomId,
    room: room?.name ?? null,
  };
}
export function differences(previous, next) {
  if (!previous) return [];
  const before = new Map(previous.sessions.map((s) => [s.id, observedFacts(previous, s)]));
  const after = new Map(next.sessions.map((s) => [s.id, observedFacts(next, s)]));
  return Array.from(new Set([...before.keys(), ...after.keys()])).flatMap((id) => {
    const a = before.get(id) ?? null,
      b = after.get(id) ?? null;
    return JSON.stringify(a) === JSON.stringify(b) ? [] : [{ id, before: a, after: b }];
  });
}
export function resolveSession(schedule, selected) {
  if (typeof selected !== 'string' || !selected.trim())
    fail(422, 'Select a session from the schedule.');
  const byId = schedule.sessions.find((row) => row.id === selected);
  if (byId) return byId;
  const matches = schedule.sessions.filter(
    (row) => row.title.toLowerCase() === selected.trim().toLowerCase(),
  );
  if (matches.length > 1)
    fail(422, 'More than one session has this title. Choose its schedule ID.');
  if (matches.length !== 1) fail(422, 'The selected session is absent from the current schedule.');
  return matches[0];
}

// An optional session-specific announcement has to identify both the session and destination.
// Keep the exact supplied lines next to the binding so an organizer can inspect them later.
export function bindAnnouncement(text, schedule, selected, room) {
  if (text == null || text === '') return null;
  if (typeof text !== 'string' || !text.trim() || text.length > 2000)
    fail(422, 'Use up to 2,000 characters of the actual session announcement.');
  const lines = text.split(/\r?\n/);
  const values = (pattern) =>
    lines.map((line) => ({ line, match: line.trim().match(pattern) })).filter((x) => x.match);
  const titles = values(/^Session:\s*(.+)$/i);
  const ids = values(/^Session ID:\s*(.+)$/i);
  const rooms = values(/^Room:\s*(.+)$/i);
  const moved = values(/^["“](.+?)["”]\s+(?:moves|moved|relocates)\s+to\s+(.+?)[.!]?$/i);
  if (ids.length > 1 || titles.length > 1 || rooms.length > 1 || moved.length > 1)
    fail(422, 'Choose one session and one room from the announcement.');
  const id = ids[0]?.match[1].trim();
  const title = titles[0]?.match[1].trim() || moved[0]?.match[1].trim();
  const destination = rooms[0]?.match[1].trim() || moved[0]?.match[2].trim();
  if (!id && !title) fail(422, 'Identify the session using its Session ID or full session title.');
  if (id && id !== selected.providerSessionId && id !== selected.id)
    fail(422, 'The announcement identifies a different session ID.');
  if (title && title.toLowerCase() !== selected.title.toLowerCase())
    fail(422, 'The announcement identifies a different session title.');
  if (!id && resolveSession(schedule, title).id !== selected.id)
    fail(422, 'Choose the session identified by the announcement.');
  if (!destination || destination.toLowerCase() !== room.name.toLowerCase())
    fail(422, 'The announced room must match the selected room. Review the source wording.');
  if (
    moved.length &&
    (moved[0].match[1].trim().toLowerCase() !== selected.title.toLowerCase() ||
      moved[0].match[2].trim().toLowerCase() !== room.name.toLowerCase())
  )
    fail(422, 'The announcement contains conflicting session details.');
  return {
    id: randomUUID(),
    observed: new Date().toISOString(),
    kind: 'organizer-entered announcement',
    text,
    scopeExcerpt: (ids[0] || titles[0] || moved[0]).line,
    roomExcerpt: (rooms[0] || moved[0]).line,
  };
}
