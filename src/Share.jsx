import React, { useEffect, useRef, useState } from 'react';
import { Copy, QrCode } from 'lucide-react';
import { attendeeUrl } from './attendee.js';
import './attendee.css';

export default function Share({ id, session = null }) {
  const [show, setShow] = useState(false),
    [message, setMessage] = useState(''),
    [fallback, setFallback] = useState(false);
  const canvas = useRef(null);
  const url = attendeeUrl(id, session);
  useEffect(() => {
    if (!show) return;
    let cancelled = false;
    const target = canvas.current;
    import('qrcode')
      .then(async ({ default: qr }) => {
        if (!cancelled)
          await qr.toCanvas(target, url, {
            scale: 6,
            margin: 4,
            errorCorrectionLevel: 'M',
            color: { dark: '#102e25', light: '#ffffff' },
          });
      })
      .catch(() => {
        if (!cancelled) setMessage('QR could not be generated. Copy the attendee link below.');
      });
    return () => {
      cancelled = true;
    };
  }, [show, url]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Attendee link copied.');
      setFallback(false);
    } catch {
      setFallback(true);
      setMessage('Select and copy the attendee link.');
    }
  }
  return (
    <>
      <button type="button" onClick={copy}>
        <Copy size={16} />
        Copy attendee link
      </button>
      <button
        type="button"
        aria-expanded={show}
        onClick={() => {
          setShow(!show);
          setMessage('');
        }}
      >
        <QrCode size={16} />
        {show ? 'Hide QR' : 'Show QR'}
      </button>
      {message && (
        <span className="hint" role="status">
          {message}
        </span>
      )}
      {show && (
        <figure className="guide-qr">
          <canvas
            key={url}
            ref={canvas}
            role="img"
            aria-label="QR code for the public attendee guide"
          />
          <figcaption>Scan to open the attendee guide</figcaption>
          <a href={url}>{url}</a>
        </figure>
      )}
      {fallback && (
        <label>
          Attendee link
          <input readOnly value={url} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  );
}
