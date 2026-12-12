import React, { useState } from 'react';
import { roleNames } from '../shared/roles';
import { request, getSession } from './client';
export function Trace({ steps = [] }) {
  if (!steps.length) return null;
  return (
    <details className="trace">
      <summary>Execution trace · {steps.length} recorded steps</summary>
      <ol>
        {steps.map((s, i) => (
          <li key={i}>
            <strong>{roleNames[s.role] || s.role}</strong> · {s.tool}{' '}
            {s.status === 'failed' ? '· Failed' : ''}
            <small>
              {s.startedAt} → {s.finishedAt}
            </small>
            <pre>{typeof s.result === 'string' ? s.result : JSON.stringify(s.result, null, 2)}</pre>
            {(s.evidenceRefs || []).length > 0 && (
              <small>Evidence · {s.evidenceRefs.join(' · ')}</small>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
function Original({ caseId, sourceId }) {
  const [text, show] = useState('');
  async function load() {
    try {
      const source = await request(
        'cases/' + caseId + '/observation?id=' + encodeURIComponent(sourceId),
        { headers: { Authorization: 'Bearer ' + getSession()?.token } },
      );
      show(source.text);
    } catch (e) {
      show(e.message);
    }
  }
  return (
    <>
      <button type="button" className="quiet" onClick={text ? () => show('') : load}>
        {text ? 'Hide observation' : 'Read saved observation'}
      </button>
      {text && <pre>{text}</pre>}
    </>
  );
}
export function AuditResult({ run, revision, act, busy, caseId }) {
  if (!run) return null;
  const headings = {
    consistent: 'No conflict found in the checked sources.',
    unavailable: 'Unable to verify',
    uncertain: 'Evidence needs review',
    conflict: 'Conflicting attendee instructions',
  };
  return (
    <section className="panel">
      <span className="eyebrow">Last completed audit · revision {run.revision}</span>
      <h2>{headings[run.status]}</h2>
      <p>{run.priority.reason}</p>
      <p className="hint">
        Checked {new Date(run.at).toLocaleString()} · {run.elapsedMs} ms · Run {run.id}
      </p>
      {revision !== run.revision && (
        <p className="hint">
          Workspace is now at revision {revision}. Recheck sources for a new comparison.
        </p>
      )}
      {Object.entries(run.observations).map(([side, s]) => (
        <div key={side} className="hint">
          {side === 'official' ? 'Organizer reference' : 'Compared listing'} · {s.kind} · last
          observation {s.observed || 'time unavailable'}
          {s.readError && ' · Unable to verify: ' + s.readError}{' '}
          {s.url && (
            <a href={s.url} rel="noreferrer" target="_blank">
              Source
            </a>
          )}
          {s.requestedUrl && s.requestedUrl !== s.url && (
            <small>
              {' '}
              · Redirected from{' '}
              <a href={s.requestedUrl} rel="noreferrer" target="_blank">
                submitted URL
              </a>
            </small>
          )}
          {caseId && <Original key={s.id} caseId={caseId} sourceId={s.id} />}
        </div>
      ))}
      {run.observations.official.url &&
        run.observations.official.url === run.observations.listing.url && (
          <p className="hint">Both links resolved to the same publisher URL.</p>
        )}
      {run.questions.length > 0 && (
        <ul>
          {run.questions.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      )}
      {run.questions.some((q) => q.startsWith('Do these records')) && revision === run.revision && (
        <button
          disabled={busy}
          onClick={() => act('identity', {}, 'Event identity confirmed for these observations')}
        >
          Confirm same event and edition
        </button>
      )}
      {run.changes.length > 0 && (
        <details>
          <summary>Changes since previous audit · {run.changes.length}</summary>
          <ul>
            {run.changes.map((x) => (
              <li key={x.side + x.field}>
                {x.side} {x.field}: {x.before || 'Unspecified'} → {x.after || 'Unspecified'}
              </li>
            ))}
          </ul>
        </details>
      )}
      <Trace steps={run.trace} />
    </section>
  );
}
export function OutputDetails({ proof }) {
  if (!proof?.details) return null;
  return (
    <details className="trace">
      <summary>Expected and observed publication values</summary>
      {Object.entries(proof.details).map(([key, d]) => (
        <section key={key}>
          <h3>
            {key === 'guide' ? 'Attendee guide' : 'Published calendar file'} · {d.status}
          </h3>
          {d.error && <p>{d.error}</p>}
          <dl>
            {d.fields?.map((f) => (
              <div key={f.field}>
                <dt>{f.field}</dt>
                <dd>
                  Expected: {String(f.expected ?? 'Missing')} · Observed:{' '}
                  {String(f.observed ?? 'Missing')}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </details>
  );
}
