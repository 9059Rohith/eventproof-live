import React, { useState } from 'react';
export default function CheckEvent({ act, select, busy }) {
  const [sources, setSources] = useState({
    official: { mode: 'url', value: '' },
    listing: { mode: 'url', value: '' },
  });
  function update(side, patch) {
    setSources((s) => ({ ...s, [side]: { ...s[side], ...patch } }));
  }
  async function submit(e) {
    e.preventDefault();
    const payload = {};
    for (const [side, { mode, value }] of Object.entries(sources))
      payload[side] = { mode, [mode === 'url' ? 'url' : 'text']: value };
    const result = await act('intake', payload, 'Sources checked');
    if (result) select('Evidence desk');
  }
  return (
    <form className="panel" onSubmit={submit}>
      <span className="eyebrow">Organizer pre-opening audit</span>
      <h2>Compare two sources</h2>
      <p>
        Choose the source you trust for this event and the listing or announcement attendees also
        see.
      </p>
      <div className="twocol">
        {Object.entries(sources).map(([side, s]) => (
          <fieldset className="editor" key={side}>
            <legend>{side === 'official' ? 'Organizer reference' : 'Compared listing'}</legend>
            <label>
              Input type
              <select
                value={s.mode}
                onChange={(e) => update(side, { mode: e.target.value, value: '' })}
              >
                <option value="url">Public Luma or Palaner URL</option>
                <option value="paste">Paste announcement</option>
              </select>
            </label>
            <label>
              {side === 'official' ? 'Organizer' : 'Compared'} {s.mode === 'url' ? 'URL' : 'text'}
              {s.mode === 'url' ? (
                <input
                  required
                  type="url"
                  value={s.value}
                  onChange={(e) => update(side, { value: e.target.value })}
                />
              ) : (
                <textarea
                  required
                  rows={5}
                  maxLength={12000}
                  value={s.value}
                  onChange={(e) => update(side, { value: e.target.value })}
                />
              )}
            </label>
          </fieldset>
        ))}
      </div>
      <div className="actions">
        <button className="primary" disabled={busy}>
          Check these sources
        </button>
        <button type="button" onClick={() => select('Sources')}>
          Use a poster or edit saved sources
        </button>
      </div>
      <p className="hint">
        A successful check replaces both source observations in this workspace. Previously published
        guides require a new approval to change.
      </p>
    </form>
  );
}
