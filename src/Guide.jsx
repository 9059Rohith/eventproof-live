import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Download, MapPin, Navigation, RefreshCw } from 'lucide-react';
import { getSession, request } from './client.js';
import {
  attendeeUrl,
  cachedGuide,
  directionsQuery,
  editionChanges,
  forgetGuide,
  interactionPayload,
  recoveryDecision,
  saveGuide,
  sessionQuery,
} from './attendee.js';
import IndoorGuide from './IndoorGuide';
import './attendee.css';

export default function Guide({ id }) {
  const session = new URLSearchParams(location.search).get('session') || null;
  const [record, setRecord] = useState(() => cachedGuide(id, session));
  const latest = useRef(record);
  const pending = useRef(null);
  const [error, setError] = useState(''),
    [recovery, setRecovery] = useState(null),
    [consent, setConsent] = useState(false);
  const [changes, setChanges] = useState([]),
    [connected, setConnected] = useState(navigator.onLine);
  const organizer = Boolean(getSession()),
    automated = Boolean(navigator.webdriver);
  const data = record?.data,
    facts = data?.facts || {};
  const publicPath = 'public/' + id + '/';
  const read = useCallback(async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const next = await request(publicPath + 'guide' + sessionQuery(session), {
        signal: controller.signal,
      });
      if (pending.current !== controller) return;
      const prior = latest.current?.data;
      if (prior && next.edition < prior.edition) return;
      const diff = editionChanges(prior, next);
      if (prior && next.edition !== prior.edition) {
        setChanges(diff);
        setRecovery((current) => (current ? recoveryDecision(id, session, next) : null));
      }
      const observed = { data: next, checkedAt: new Date().toISOString() };
      latest.current = observed;
      setRecord(observed);
      saveGuide(id, session, observed);
      setError('');
      setConnected(true);
    } catch (e) {
      if (pending.current !== controller) return;
      if (e.status === 403 || e.status === 404) {
        latest.current = null;
        setRecord(null);
        forgetGuide(id, session);
      }
      setError(e.status ? e.message : 'Could not confirm the latest edition.');
      setConnected(navigator.onLine);
    } finally {
      clearTimeout(timeout);
      if (pending.current === controller) pending.current = null;
    }
  }, [id, publicPath, session]);
  useEffect(() => {
    read();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) read();
    }, 8000);
    const offline = () => setConnected(false),
      online = () => {
        setConnected(true);
        read();
      };
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/guide-offline.js', { scope: '/guide/' }).catch(() => {});
    }
    return () => {
      clearInterval(timer);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
      pending.current?.abort();
      pending.current = null;
    };
  }, [read]);

  function track(action, event) {
    if (!consent || organizer || automated || !event.nativeEvent.isTrusted || !data) return;
    try {
      const key = 'eventproof.attendee.' + id;
      let visitorId = localStorage.getItem(key);
      if (!visitorId) {
        visitorId = crypto.randomUUID();
        localStorage.setItem(key, visitorId);
      }
      const payload = interactionPayload({
        action,
        consent,
        organizer,
        automated,
        trusted: event.nativeEvent.isTrusted,
        session,
        edition: data.edition,
        eventId: crypto.randomUUID(),
        visitorId,
      });
      if (payload)
        void request(publicPath + 'interaction', {
          method: 'POST',
          body: JSON.stringify(payload),
          keepalive: true,
        }).catch(() => {});
    } catch {
      /* An unavailable storage or analytics service never interrupts directions or downloads. */
    }
  }
  const query = directionsQuery(facts);
  const mapUrl = query
    ? 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query })
    : null;
  const sessions = data?.publicSessions || [];
  return (
    <main className="guest">
      <div className="brand">
        <img src="/mark.svg" alt="" />
        EventProof
      </div>
      <section className="panel" aria-label="Attendee arrival guide">
        <span className="eyebrow">Public arrival guide</span>
        <h1 className="guide-title">
          {data ? facts.venue || 'Destination pending' : 'Arrival guide'}
        </h1>
        {(!connected || error) && (
          <p role="alert" className="warn">
            {!connected ? 'You are offline.' : error}{' '}
            {data && 'Showing the last confirmed edition.'}
          </p>
        )}
        {!data && !error && connected && <p role="status">Checking the published guide…</p>}
        {data && (
          <>
            <IndoorGuide data={data} />
            <div className="location-lines">
              {facts.room && <h2>{facts.room}</h2>}
              {facts.entrance && (
                <p>
                  <strong>Entrance</strong> {facts.entrance}
                </p>
              )}
              {facts.building && (
                <p>
                  <strong>Building</strong> {facts.building}
                </p>
              )}
              {facts.campus && (
                <p>
                  <strong>Campus</strong> {facts.campus}
                </p>
              )}
              {facts.address && (
                <p>
                  <MapPin size={16} /> {facts.address}
                </p>
              )}
            </div>
            <p>
              {facts.event}
              {facts.session && facts.session !== facts.event && ' · ' + facts.session}
            </p>
            <p>
              <CalendarDays size={16} /> {facts.date}
              {facts.start && ' · ' + facts.start}
            </p>
            {['doors', 'breakfast']
              .filter((k) => facts[k])
              .map((k) => (
                <p key={k}>
                  {k === 'doors' ? 'Doors' : 'Breakfast'} · {facts[k]}
                </p>
              ))}
            {sessions.length > 0 && (
              <label className="session-options">
                Choose your session
                <select
                  value={session || ''}
                  onChange={(e) => location.assign(attendeeUrl(id, e.target.value))}
                >
                  {(!session || data.publicEventAvailable) && (
                    <option value="">Event arrival guide</option>
                  )}
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="actions">
              {mapUrl && (
                <a
                  className="primary"
                  target="_blank"
                  rel="noreferrer"
                  href={mapUrl}
                  onClick={(e) => track('directions', e)}
                >
                  <Navigation size={16} />
                  Directions
                </a>
              )}
              <a
                className="outline"
                href={'/api/' + publicPath + 'calendar.ics' + sessionQuery(session)}
                onClick={(e) => track('calendar', e)}
              >
                <Download size={16} />
                Download calendar
              </a>
              <button
                aria-expanded={Boolean(recovery)}
                onClick={() => setRecovery(recovery ? null : recoveryDecision(id, session, data))}
              >
                I followed the old listing
              </button>
            </div>
            {recovery && (
              <div className="notice">
                {recovery.needsSession && <p>Select your session above to confirm its room.</p>}
                Use the organizer’s confirmed destination:{' '}
                <strong>
                  {recovery.destination || 'Awaiting an organizer-confirmed location'}
                </strong>
                .
                {mapUrl && (
                  <>
                    {' '}
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => track('directions', e)}
                    >
                      View on map ↗
                    </a>
                  </>
                )}
                <details>
                  <summary>Recovery evidence</summary>
                  <p>
                    {recovery.outcome} · {recovery.tool}
                  </p>
                  <p>
                    Edition {recovery.edition} · Checked at{' '}
                    {new Date(recovery.at).toLocaleTimeString()}
                  </p>
                  <small>Run {recovery.runId}</small>
                </details>
              </div>
            )}
            <div aria-live="polite">
              {changes.length > 0 && (
                <div className="guide-changes">
                  <strong>What changed in edition {data.edition}</strong>
                  <ul>
                    {changes.map((c) => (
                      <li key={c.field}>
                        {c.field}: {c.from || 'Previously unspecified'} → {c.to || 'Removed'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="pill consistent">Published · edition {data.edition}</p>
            </div>
            <p className="hint">
              Published {new Date(data.publishedAt).toLocaleString()} · Last confirmed on this
              device {new Date(record.checkedAt).toLocaleString()}.
            </p>
            {!organizer && !automated && (
              <label className="consent-choice">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>
                  I’m an attendee. Share my directions and calendar clicks for this event using a
                  random browser ID.
                </span>
              </label>
            )}
          </>
        )}
        <button className="quiet" onClick={read}>
          <RefreshCw size={14} />
          Refresh guide
        </button>
      </section>
    </main>
  );
}
