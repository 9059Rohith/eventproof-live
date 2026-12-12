import React, { useState } from 'react';
import Share from './Share';
import { OutputDetails, Trace } from './AuditResult';
import './sessions.css';

function ScheduleImport({ data, act, busy }) {
  const [url, setUrl] = useState(data.schedule?.url || ''),
    [confirmed, setConfirmed] = useState(false);
  return (
    <form
      className="editor session-form"
      onSubmit={(e) => {
        e.preventDefault();
        act('session-import', { url, confirmEvent: confirmed }, 'Schedule checked');
      }}
    >
      <label>
        Published Sessionize All JSON URL
        <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} required />
      </label>
      <label className="session-check">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
        />
        I confirm this schedule belongs to{' '}
        {data.official.claims.event?.value || 'the organizer event'}.
      </label>
      <button className="primary" disabled={busy || !confirmed}>
        Import published schedule
      </button>
    </form>
  );
}

function ScopeEditor({ data, session, act, busy }) {
  const schedule = data.schedule,
    observedRoom = schedule.rooms.find((r) => r.id === session.roomId);
  const published = data.sessionEditions?.[session.id],
    draft = data.sessionDraft?.sessionId === session.id ? data.sessionDraft : null;
  const sourceCheck = schedule.publicationChecks?.[session.id];
  const check = sourceCheck?.edition === published?.edition ? sourceCheck : null;
  const [roomId, setRoom] = useState(published?.roomId || session.roomId || ''),
    [offset, setOffset] = useState(''),
    [announcement, setAnnouncement] = useState(''),
    [confirmed, confirm] = useState(false);
  const verified = data.operations?.proofs?.findLast(
    (row) => row.session === session.id && row.edition === published?.edition,
  );
  const proof = verified && {
    guide: verified.guide.status,
    calendar: verified.calendar.status,
    details: { guide: verified.guide, calendar: verified.calendar },
  };
  return (
    <>
      <div className="evidence">
        <span className="eyebrow">Observed schedule</span>
        <h3>{session.title}</h3>
        <p>
          {observedRoom?.name || 'Room unavailable'} · {session.startsAt || 'Start unavailable'}
        </p>
        <p className="hint">
          Provider session {session.providerSessionId} · Room {session.roomId || 'unassigned'} ·{' '}
          <a href={schedule.url} target="_blank" rel="noreferrer">
            Sessionize source
          </a>{' '}
          {session.pointer}
        </p>
        {published && (
          <p>
            Approved guide room: <b>{published.facts.room}</b> ·{' '}
            {schedule.error
              ? 'Unable to verify'
              : check?.status ||
                'Refresh the schedule to check this edition against the publisher.'}
          </p>
        )}
        {check && !schedule.error && (
          <details>
            <summary>Expected and observed session values</summary>
            <p>Checked {check.at}</p>
            <pre>
              {JSON.stringify({ approved: check.expected, observed: check.observed }, null, 2)}
            </pre>
          </details>
        )}
      </div>
      <form
        className="editor session-form"
        onSubmit={(e) => {
          e.preventDefault();
          act(
            'session-propose',
            {
              sessionId: session.id,
              roomId,
              timezoneOffset: offset,
              confirmEvent: confirmed,
              announcement,
            },
            'Session draft ready for review',
          );
        }}
      >
        <label>
          Organizer-confirmed room
          <select value={roomId} onChange={(e) => setRoom(e.target.value)} required>
            <option value="">Choose a room</option>
            {schedule.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} · {r.id}
              </option>
            ))}
          </select>
        </label>
        {session.startsAt && !/(Z|[+-]\d\d:\d\d)$/.test(session.startsAt) && (
          <label>
            UTC offset on the session date
            <input
              value={offset}
              onChange={(e) => setOffset(e.target.value)}
              placeholder="+05:30 or Z"
              required
            />
          </label>
        )}
        <details>
          <summary>Attach a session announcement</summary>
          <label>
            Announcement excerpt
            <textarea
              rows={3}
              maxLength={2000}
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
            />
          </label>
          <p className="hint">
            Use a source that identifies one session and room. Supported wording includes a quoted
            session title followed by “moves to” and the room, or separate Session ID and Room
            lines.
          </p>
        </details>
        <label className="session-check">
          <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} />I
          confirm the destination for this session.
        </label>
        <button disabled={busy || !confirmed || !!schedule.error}>
          Prepare session correction
        </button>
      </form>
      {draft && (
        <div className="proposal">
          <span className="eyebrow">Session draft · revision {draft.base}</span>
          <h3>{draft.sessionTitle}</h3>
          <p>
            <strong>Guide and calendar</strong> · {draft.before.room || 'No previous room'} →{' '}
            {draft.facts.room}
          </p>
          <pre>{draft.correction}</pre>
          {draft.announcement && <blockquote>{draft.announcement.roomExcerpt}</blockquote>}
          <p className="hint">
            Source {draft.source.pointer} · {draft.source.observed} · Organizer selected room ID{' '}
            {draft.roomId}.{' '}
            {draft.offsetOrigin === 'organizer' ? 'UTC offset supplied by organizer.' : ''}
          </p>
          {draft.base !== data.revision && (
            <p role="alert">Evidence changed. Prepare a fresh session draft.</p>
          )}
          <button
            className="primary"
            disabled={busy || draft.base !== data.revision}
            onClick={() =>
              act(
                'session-approve',
                { sessionId: session.id, proposalId: draft.id },
                'Session edition published',
              )
            }
          >
            Approve session edition
          </button>
        </div>
      )}
      {published && (
        <section className="notice">
          <span className="eyebrow">Published session · edition {published.edition}</span>
          <h3>{published.facts.room}</h3>
          <div className="actions">
            <a
              href={'/guide/' + data.id + '?session=' + encodeURIComponent(session.id)}
              target="_blank"
              rel="noreferrer"
              className="outline"
            >
              Open session guide
            </a>
            <Share id={data.id} session={session.id} />
          </div>
          <button
            disabled={busy}
            onClick={() =>
              act('op-verify', { session: session.id }, 'Public session verification recorded')
            }
          >
            Verify session outputs
          </button>
          {proof && (
            <>
              <p role="status">
                Guide: {proof.guide} · Calendar: {proof.calendar}
              </p>
              <OutputDetails proof={proof} />
            </>
          )}
        </section>
      )}
    </>
  );
}

export function Sessions({ data, act, busy }) {
  const schedule = data.schedule,
    [query, setQuery] = useState(''),
    [id, setId] = useState('');
  const session = schedule?.sessions.find((row) => row.id === id);
  return (
    <section className="panel">
      <span className="eyebrow">Sessionize</span>
      <h2>Session schedule</h2>
      {!schedule ? (
        <ScheduleImport data={data} act={act} busy={busy} />
      ) : (
        <>
          <p>
            {schedule.sessions.length} sessions · {schedule.rooms.length} rooms
          </p>
          <p className="hint">
            Last successful read {schedule.observed}. Sessionize may cache its endpoint for up to
            five minutes.
          </p>
          {schedule.error && (
            <p className="warn" role="alert">
              Unable to verify at {schedule.error.at}. {schedule.error.message}
            </p>
          )}
          <button
            onClick={() => act('session-refresh', {}, 'Schedule check finished')}
            disabled={busy}
          >
            Refresh session schedule
          </button>
          {schedule.eventKey !== data.official.claims.event?.key && (
            <ScheduleImport data={data} act={act} busy={busy} />
          )}
          {schedule.previousObserved && (
            <details>
              <summary>
                {schedule.changes.length} session changes since {schedule.previousObserved}
              </summary>
              <ul>
                {schedule.changes.map((c) => (
                  <li key={c.id}>
                    {c.after?.title || c.before.title} · {c.before?.room || 'Unassigned'} /{' '}
                    {c.before?.startsAt || 'Unscheduled'} →{' '}
                    {c.after?.room || 'Removed or unassigned'} /{' '}
                    {c.after?.startsAt || 'Unscheduled'}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="editor session-form">
            <label>
              Find a session
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setId('');
                }}
                placeholder="Session title or ID"
              />
            </label>
            <label>
              Session to review
              <select value={id} onChange={(e) => setId(e.target.value)}>
                <option value="">Choose a session</option>
                {schedule.sessions
                  .filter((row) =>
                    (row.title + ' ' + row.providerSessionId)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title} · {row.startsAt || 'Unscheduled'} · {row.providerSessionId}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {session && (
            <ScopeEditor
              key={
                session.id +
                '-' +
                schedule.observationId +
                '-' +
                (data.sessionEditions?.[session.id]?.edition || 0)
              }
              {...{ data, session, act, busy }}
            />
          )}
          {data.sessionRun && <Trace steps={data.sessionRun.steps} />}
        </>
      )}
    </section>
  );
}
