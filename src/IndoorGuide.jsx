import React from 'react';
import { Signpost } from 'lucide-react';
import { attendeeUrl } from './attendee';
export default function IndoorGuide({ data }) {
  const notes = data.notices || [],
    sessions = data.sessionId ? [] : data.publicSessions || [],
    f = data.facts;
  return (
    <section className="indoor-guide" aria-label="On-site directions">
      <h2>
        <Signpost size={22} /> Already at {f.venue || 'the venue'}?
      </h2>
      {notes.length > 0 && (
        <>
          <h3>Organizer instructions</h3>
          {notes.map((n) => (
            <article key={n.id}>
              <strong>{n.activity}</strong>
              <p>{n.room ? 'Go to ' + n.room : 'Hall not confirmed for this activity'}</p>
              <p>{n.message}</p>
              <small>
                Updated{' '}
                <time dateTime={n.at}>
                  {new Date(n.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </time>
              </small>
            </article>
          ))}
        </>
      )}
      {sessions.length > 0 && (
        <>
          <h3>Find your session</h3>
          <ul>
            {sessions.map((s) => (
              <li key={s.id}>
                <a href={attendeeUrl(data.id, s.id)}>{s.title}</a> · {s.room || 'Room unconfirmed'}
              </li>
            ))}
          </ul>
        </>
      )}
      {data.sessionId && data.publicEventAvailable && (
        <a href={attendeeUrl(data.id, null)}>View event-wide organizer instructions</a>
      )}
      {f.room && (
        <p>
          <strong>{f.session || 'Published room'}</strong> · {f.room}
        </p>
      )}
      {!f.room && !notes.length && !sessions.length && (
        <p>
          The organizer hasn’t published a hall for {f.session || 'this event'}. Ask the event
          organizer where your activity meets before choosing a room.
        </p>
      )}
    </section>
  );
}
