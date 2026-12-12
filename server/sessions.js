import { randomUUID } from 'node:crypto';
import { fail, checkRevision } from './workflow.js';
import { publicFields } from './agents.js';
import { auditPurpose, pilotScope } from './operations.js';
import { parseClock, calendarStart } from '../shared/clock.js';
import { obsId } from './sources.js';
import {
  safeScheduleURL,
  readSchedule,
  differences,
  observedFacts,
  resolveSession,
  bindAnnouncement,
} from './sessionize.js';
export { safeScheduleURL, parseSchedule, resolveSession } from './sessionize.js';

const now = () => new Date().toISOString();
export const sessionUID = (id, sessionId) => id + '-' + sessionId;
export function publicSession(data, id) {
  return Object.hasOwn(data.sessionEditions ?? {}, id) ? data.sessionEditions[id] : null;
}
export function listPublishedSessions(data) {
  return Object.values(data.sessionEditions ?? {}).map((p) => ({
    id: p.sessionId,
    title: p.sessionTitle,
    room: p.facts.room,
  }));
}
function scheduledStart(value, fallback) {
  const m =
    typeof value === 'string' &&
    value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::00(?:\.0+)?)?(Z|[+-]\d{2}:\d{2})?$/);
  if (!m) fail(422, 'A minute-precision scheduled start is required before publishing.');
  const instant = new Date(m[1] + 'T00:00:00Z');
  if (!Number.isFinite(+instant) || instant.toISOString().slice(0, 10) !== m[1])
    fail(422, 'Schedule date is invalid.');
  const zone = m[3] || String(fallback || '').trim();
  const start = m[2] + ' ' + zone;
  if (!/^(?:Z|[+-]\d\d:\d\d)$/.test(zone) || !parseClock(start)?.zoned)
    fail(422, 'Confirm the UTC offset for this session on its scheduled date.');
  return { date: m[1], start, offsetOrigin: m[3] ? 'provider' : 'organizer' };
}
function eventIdentity(data) {
  const claim = data.official?.claims?.event;
  return !data.official?.error && !claim?.ambiguous && claim?.key;
}

export function checkScheduledEdition(schedule, publication) {
  const row = schedule.sessions.find((item) => item.id === publication.sessionId);
  const expected = {
    title: publication.sessionTitle,
    roomId: publication.roomId,
    room: publication.facts.room,
    date: publication.facts.date,
    start: publication.facts.start,
  };
  if (!row || schedule.error)
    return { status: 'Unable to verify', expected, observed: null, at: schedule.observed };
  const observed = observedFacts(schedule, row);
  // For a provider-local clock, the offset remains the organizer's explicit assertion.
  let timeMatches = false;
  try {
    const offset = publication.facts.start.split(' ').at(-1);
    const clock = scheduledStart(row.startsAt, offset);
    timeMatches =
      calendarStart(clock.date, clock.start) === calendarStart(expected.date, expected.start);
  } catch {
    return { status: 'Unable to verify', expected, observed, at: schedule.observed };
  }
  const matches =
    expected.title === observed.title &&
    expected.roomId === observed.roomId &&
    expected.room === observed.room &&
    timeMatches;
  const withinWindow =
    Date.parse(schedule.observed) - Date.parse(publication.publishedAt) < 300_000;
  const status = matches
    ? 'Observed match'
    : withinWindow
      ? 'Differs within provider cache window'
      : 'Still differs';
  return { status, expected, observed, at: schedule.observed };
}

export async function sessionOperation(original, op, input, { fetcher = globalThis.fetch } = {}) {
  const last = publicSession(original, input.sessionId);
  if (op === 'session-approve' && last && last.proposalId === input.proposalId) return original;
  checkRevision(original, input);
  const data = structuredClone(original),
    start = now(),
    steps = [];
  function record(role, tool, startedAt, result, refs = []) {
    steps.push({ role, tool, startedAt, finishedAt: now(), result, evidenceRefs: refs });
  }
  function finish(message) {
    const trace = { id: randomUUID(), startedAt: start, finishedAt: now(), steps };
    data.sessionRun = trace;
    data.sessionRuns = [...(data.sessionRuns ?? []), trace].slice(-32);
    data.revision++;
    data.history = [
      ...data.history,
      { revision: data.revision, at: now(), action: message, runId: trace.id },
    ].slice(-60);
    return data;
  }
  if (op === 'session-import' || op === 'session-refresh') {
    const refresh = op === 'session-refresh',
      previous = data.schedule;
    if (refresh && !previous) fail(422, 'Import a published schedule first.');
    const url = safeScheduleURL(refresh ? previous.url : input.url);
    if (!refresh && (input.confirmEvent !== true || !eventIdentity(data)))
      fail(422, 'Confirm the schedule belongs to the identified organizer event.');
    if (previous && previous.url !== url)
      fail(
        422,
        'This workspace is linked to another schedule. Use the linked endpoint to preserve its session IDs.',
      );
    let schedule;
    try {
      schedule = await readSchedule(url, fetcher);
    } catch (e) {
      if (!previous) fail(422, 'Unable to verify schedule: ' + String(e.message).slice(0, 160));
      const message = String(e.message).slice(0, 160);
      data.schedule = { ...previous, error: { at: now(), message } };
      record(4, 'Sessionize All JSON', start, 'Unable to verify: ' + message, [
        previous.observationId,
      ]);
      return finish('Schedule refresh failed; last successful observation retained');
    }
    schedule.eventKey = refresh ? previous.eventKey : eventIdentity(data);
    schedule.changes = differences(previous, schedule);
    schedule.previousObservationId = previous?.observationId ?? null;
    schedule.previousObserved = previous?.observed ?? null;
    data.schedule = schedule;
    record(
      4,
      'Sessionize All JSON',
      start,
      'Read ' + schedule.sessions.length + ' sessions and ' + schedule.rooms.length + ' rooms.',
      [schedule.observationId],
    );
    const editions = Object.values(data.sessionEditions ?? {});
    if (editions.length) {
      const checked = now();
      schedule.publicationChecks = Object.fromEntries(
        editions.map((p) => [
          p.sessionId,
          { ...checkScheduledEdition(schedule, p), edition: p.edition },
        ]),
      );
      record(
        21,
        'Compare freshly read Sessionize records',
        checked,
        'Compared ' + editions.length + ' approved session editions with the fetched schedule.',
        [schedule.observationId],
      );
    }
    return finish('Read published Sessionize schedule');
  }
  if (op === 'session-propose') {
    const schedule = data.schedule;
    if (!schedule || schedule.error)
      fail(422, 'Refresh an available session schedule before drafting.');
    if (
      input.confirmEvent !== true ||
      !eventIdentity(data) ||
      schedule.eventKey !== eventIdentity(data)
    )
      fail(
        422,
        'Confirm that the selected schedule and organizer event are the same before drafting.',
      );
    const session = resolveSession(schedule, input.sessionId),
      room = schedule.rooms.find((r) => r.id === input.roomId);
    if (!room) fail(422, 'Choose a published room ID from the schedule.');
    const announcement = bindAnnouncement(input.announcement, schedule, session, room);
    if (announcement)
      record(6, 'Bind organizer-entered announcement', start, announcement.roomExcerpt, [
        announcement.id,
      ]);
    record(
      8,
      'Resolve Sessionize session and room IDs',
      start,
      session.title + ' [' + session.providerSessionId + ']',
      [schedule.observationId],
    );
    const selectionTime = now(),
      official = publicFields(data.official);
    if (!official.venue)
      fail(422, 'Confirm the venue in the event reference before preparing an arrival guide.');
    const {
      date,
      start: clock,
      offsetOrigin,
    } = scheduledStart(session.startsAt, input.timezoneOffset);
    const facts = {
      event: session.title,
      session: session.title,
      parentEvent: official.event,
      venue: official.venue,
      room: room.name,
      date,
      start: clock,
    };
    for (const field of ['entrance', 'building', 'campus', 'address', 'pin'])
      if (official[field]) facts[field] = official[field];
    const prior = publicSession(data, session.id),
      source = observedFacts(schedule, session);
    const before = prior?.facts ?? { ...facts, room: source.room };
    const impact = Array.from(new Set([...Object.keys(before), ...Object.keys(facts)])).filter(
      (k) => before[k] !== facts[k],
    );
    const draft = {
      id: randomUUID(),
      base: data.revision + 1,
      sessionId: session.id,
      sessionTitle: session.title,
      roomId: room.id,
      providerSessionId: session.providerSessionId,
      sourceRoomId: session.roomId,
      announcement,
      before,
      facts,
      date,
      impact,
      offsetOrigin,
      source: {
        id: schedule.observationId,
        url: schedule.url,
        observed: schedule.observed,
        pointer: session.pointer,
        observedRoomPointer: schedule.rooms.find((r) => r.id === session.roomId)?.pointer ?? null,
        roomPointer: room.pointer,
        values: source,
      },
      assertion: {
        at: selectionTime,
        roomId: room.id,
        roomName: room.name,
        referenceObserved: data.official.observed,
        referenceId: obsId(data.official),
      },
      correction:
        session.title + ' — ' + facts.venue + ' · ' + facts.room + ' · ' + date + ' ' + clock,
    };
    data.sessionDraft = draft;
    record(
      16,
      'Build scoped guide and calendar preview',
      selectionTime,
      'Draft prepared for ' + session.title,
      [schedule.observationId, draft.id, ...(announcement ? [announcement.id] : [])],
    );
    return finish('Prepared session publication: ' + session.title);
  }
  if (op === 'session-approve') {
    const p = data.sessionDraft;
    if (
      !p ||
      p.id !== input.proposalId ||
      p.sessionId !== input.sessionId ||
      p.base !== data.revision ||
      p.assertion.referenceId !== obsId(data.official) ||
      p.source.id !== data.schedule?.observationId
    )
      fail(409, 'Session proposal is stale. Prepare a fresh draft.');
    record(
      17,
      'Compare revision, session and observation',
      start,
      'Organizer approved scoped draft.',
      [p.id, p.source.id],
    );
    const writeStart = now();
    const publication = {
      sessionId: p.sessionId,
      sessionTitle: p.sessionTitle,
      roomId: p.roomId,
      proposalId: p.id,
      facts: p.facts,
      date: p.date,
      edition: (last?.edition ?? 0) + 1,
      publishedAt: now(),
      correction: p.correction,
      impact: p.impact,
      sourceObservationId: p.source.id,
      purpose: auditPurpose(data),
      pilotScope: pilotScope(data),
    };
    data.sessionEditions = { ...(data.sessionEditions ?? {}), [p.sessionId]: publication };
    data.sessionApprovals = [
      ...(data.sessionApprovals ?? []),
      {
        proposalId: p.id,
        sessionId: p.sessionId,
        edition: publication.edition,
        approvedAt: publication.publishedAt,
        before: p.before,
        facts: p.facts,
        assertion: p.assertion,
        source: p.source,
        announcement: p.announcement,
        offsetOrigin: p.offsetOrigin,
      },
    ].slice(-60);
    data.sessionDraft = null;
    record(
      18,
      'Publish scoped edition',
      writeStart,
      'Edition ' + publication.edition + ' for ' + p.sessionTitle,
      [p.id, p.source.id],
    );
    return finish('Published session guide and calendar: ' + p.sessionTitle);
  }
  fail(404, 'Unknown session action.');
}
