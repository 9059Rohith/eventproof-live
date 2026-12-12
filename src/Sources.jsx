import React, { useState } from 'react';
import { Link, ScanLine, FileText, Upload, ExternalLink } from 'lucide-react';
export function Sources({ data, act, busy }) {
  const [side, setSide] = useState('official');
  const s = data[side];
  return (
    <section className="panel">
      <div className="sectionhead">
        <div>
          <span className="eyebrow">Source library</span>
          <h2>Source evidence</h2>
        </div>
      </div>
      <div className="segmented">
        {['official', 'listing'].map((k) => (
          <button className={side === k ? 'selected' : ''} key={k} onClick={() => setSide(k)}>
            {k === 'official' ? 'Organizer reference' : 'Compared listing'}
          </button>
        ))}
      </div>
      <Editor
        key={side + '-' + s.observed + '-' + s.kind}
        side={side}
        source={s}
        act={act}
        busy={busy}
      />
    </section>
  );
}
function Editor({ side, source, act, busy }) {
  const [mode, setMode] = useState('paste'),
    [text, setText] = useState(source.text),
    [url, setUrl] = useState(source.url || ''),
    [error, setError] = useState(''),
    [scanning, scan] = useState(false);
  async function upload(e) {
    const file = e.target.files[0];
    if (!file) return;
    scan(true);
    setError('');
    try {
      const { readPoster } = await import('./ocr');
      setText(await readPoster(file));
    } catch (x) {
      setError(x.message);
    } finally {
      scan(false);
    }
  }
  return (
    <div className="editor">
      <p className="muted">
        Evidence type: {source.kind} · Observed {source.observed.slice(0, 10)}{' '}
        {source.url && (
          <a href={source.url} target="_blank" rel="noreferrer">
            Open source <ExternalLink size={13} />
          </a>
        )}
      </p>
      <div className="modes">
        {[
          ['paste', FileText, 'Paste text'],
          ['url', Link, 'Import URL'],
          ['ocr', ScanLine, 'Read poster'],
        ].map(([k, Icon, l]) => (
          <button
            key={k}
            className={mode === k ? 'chip active' : 'chip'}
            onClick={() => {
              setMode(k);
              setError('');
            }}
          >
            <Icon size={15} />
            {l}
          </button>
        ))}
      </div>
      {mode === 'url' ? (
        <label>
          Public Luma or Palaner event URL
          <input
            value={url}
            type="url"
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://luma.com/…"
          />
        </label>
      ) : (
        <>
          {mode === 'ocr' && (
            <label className="upload">
              <Upload size={17} />
              {scanning ? 'Reading image on this device…' : 'Choose an English event poster'}
              <input
                aria-label="Poster image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={upload}
                disabled={scanning}
              />
            </label>
          )}
          <label>
            {mode === 'ocr' ? 'Review recognized text' : 'Announcement text'}
            <textarea
              rows={8}
              maxLength={12000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <p className="hint">
            Use one detail per line: Event, Venue, Room, Date, Start, Doors, Breakfast. Include a
            full date and time zone.
          </p>
        </>
      )}
      {(error || source.error) && (
        <p role="alert" className="warn">
          {error || 'Last read failed: ' + source.error.message}
        </p>
      )}
      <button
        className="primary"
        disabled={busy || scanning}
        onClick={() => act('source', { side, mode, text, url }, 'Evidence saved')}
      >
        {mode === 'url' ? 'Import source' : 'Save evidence'}
      </button>
    </div>
  );
}
