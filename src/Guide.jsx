import React, { useEffect, useState } from 'react';
import { MapPin, CalendarDays, Download, RefreshCw } from 'lucide-react';
import { request } from './client';
export default function Guide({ id }) {
  const [data, set] = useState(null),
    [error, err] = useState(''),
    [lost, show] = useState(false);
  async function read() {
    try {
      const v = await request('public/' + id + '/guide');
      set(v);
      err('');
    } catch (e) {
      err(e.message);
    }
  }
  useEffect(() => {
    read();
    const t = setInterval(read, 8000);
    return () => clearInterval(t);
  }, [id]);
  return (
    <main className="guest">
      <div className="brand">
        <img src="/mark.svg" alt="" />
        EventProof
      </div>
      <section className="panel">
        <span className="eyebrow">Public arrival guide</span>
        <h1>{data?.facts.event || 'Arrival guide'}</h1>
        {error && <p role="alert">{error}</p>}
        {data && (
          <>
            <p className="pill consistent">Published · edition {data.edition}</p>
            <h2>
              <MapPin /> {data.facts.venue}
            </h2>
            {data.facts.room && <h3>{data.facts.room}</h3>}
            <p>
              <CalendarDays size={18} /> {data.facts.date}{' '}
              {data.facts.start && ' · ' + data.facts.start}
            </p>
            {['doors', 'breakfast']
              .filter((k) => data.facts[k])
              .map((k) => (
                <p key={k}>
                  {k}: {data.facts[k]}
                </p>
              ))}
            <div className="actions">
              <a className="primary" href={'/api/public/' + id + '/calendar.ics'}>
                <Download size={16} />
                Download calendar
              </a>
              <button onClick={() => show(!lost)}>I followed the old listing</button>
            </div>
            {lost && (
              <div className="notice">
                Use the organizer’s confirmed destination:{' '}
                <strong>
                  {data.facts.venue} {data.facts.room || ''}
                </strong>
                .{' '}
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    'https://www.google.com/maps/search/?api=1&query=' +
                    encodeURIComponent(data.facts.venue)
                  }
                >
                  View on map ↗
                </a>
              </div>
            )}
            <p className="hint">
              Updated {new Date(data.publishedAt).toLocaleString()}. This page checks for changes
              every eight seconds.
            </p>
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
