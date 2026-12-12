import React, { useEffect, useState } from 'react';
import { getSession, request } from './client';
import { Trace } from './AuditResult';

const titleFor = {
  realAudits: 'Real-event audits',
  failedSources: 'Unreadable sources in latest audit',
  returnDays: 'Later UTC dates with an audit',
  verifiedCorrections: 'Verified corrections',
  unresolvedFindings: 'Unresolved comparisons in latest audit',
  directions: 'Directions actions',
  calendars: 'Calendar actions',
  attendeeBrowsers: 'Consenting browser estimate',
  feedbackReleases: 'Feedback-linked releases',
  repeatRequests: 'Reported repeat requests',
  paidPilots: 'Documented paid-pilot reports',
};
const groupFor = {
  realAudits: 'audits',
  failedSources: 'audits',
  returnDays: 'audits',
  verifiedCorrections: 'proofs',
  unresolvedFindings: 'audits',
  directions: 'interactions',
  calendars: 'interactions',
  attendeeBrowsers: 'interactions',
  feedbackReleases: 'feedback',
  repeatRequests: 'feedback',
  paidPilots: 'feedback',
};

function Verification({ data, act, busy }) {
  const [session, choose] = useState('');
  const result = data.operations?.proofs?.at(-1);
  const scoped = Object.entries(data.sessionEditions || {});
  return (
    <section className="panel">
      <span className="eyebrow">Verification record</span>
      <h2>Check public outputs</h2>
      <p>
        Fetch the selected public guide and calendar again. A recorded check preserves the observed
        values and inspection time.
      </p>
      <label>
        Publication{' '}
        <select value={session} onChange={(e) => choose(e.target.value)}>
          <option value="">Event guide</option>
          {scoped.map(([id, p]) => (
            <option key={id} value={id}>
              {p.facts?.event || id}
            </option>
          ))}
        </select>
      </label>{' '}
      <button
        disabled={busy || !(session ? data.sessionEditions?.[session] : data.published)}
        onClick={() =>
          act('op-verify', { session: session || null }, 'Public output check recorded')
        }
      >
        Record public verification
      </button>
      {result && (
        <div className="checks">
          <p>
            Edition {result.edition} · {result.session || 'event'} ·{' '}
            {new Date(result.at).toLocaleString()}
          </p>
          {['guide', 'calendar'].map((kind) => (
            <details key={kind}>
              <summary>
                {kind === 'guide' ? 'Arrival guide' : 'Published ICS file'} · {result[kind].status}
              </summary>
              <p>
                <a href={result[kind].url} rel="noreferrer" target="_blank">
                  Inspected endpoint
                </a>
              </p>
              {result[kind].reason && <p>{result[kind].reason}</p>}
              <ul>
                {result[kind].fields.map((f) => (
                  <li key={f.field}>
                    <b>{f.field}</b> · expected {String(f.expected ?? 'missing')} · observed{' '}
                    {String(f.observed ?? 'missing')}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
function Handoff({ data, act, busy }) {
  const h = data.operations?.handoff;
  const [copied, setCopied] = useState('');
  useEffect(() => {
    setCopied('');
  }, [h?.id]);
  return (
    <section className="panel">
      <span className="eyebrow">External listing</span>
      <h2>Publisher handoff</h2>
      <p>
        Prepare a correction using an approved event edition and the conflicting listing. Copy the
        draft when you are ready to contact the publisher.
      </p>
      <button
        disabled={busy || !data.published}
        onClick={() => act('op-handoff', {}, 'Handoff drafted')}
      >
        Prepare publisher handoff
      </button>
      {h && (
        <div className="proposal">
          <strong>{h.state}</strong>
          <pre>{h.text}</pre>
          <div className="actions">
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(h.text);
                  setCopied('Copied');
                } catch {
                  setCopied('Select the text above to copy it.');
                }
              }}
            >
              Copy correction
            </button>
            {h.state === 'Draft' && (
              <button
                disabled={busy}
                onClick={() =>
                  act('op-contact', { attested: true }, 'Contact recorded as organizer-reported')
                }
              >
                I contacted the publisher
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => act('op-recheck', {}, 'External check recorded')}
            >
              Check publisher again
            </button>
          </div>
          <span role="status">{copied}</span>
          {h.check && (
            <p>
              {h.check.result} · {new Date(h.check.at).toLocaleString()}
            </p>
          )}
          {h.check?.fields?.length > 0 && (
            <ul>
              {h.check.fields.map((f) => (
                <li key={f.field}>
                  {f.field} · expected {f.expected} · observed {f.observed || 'missing'}
                </li>
              ))}
            </ul>
          )}
          <details>
            <summary>Evidence used in the draft</summary>
            <ul>
              {h.fields.map((f) => (
                <li key={f.field}>
                  <b>{f.field}</b>
                  <blockquote>{f.excerpt}</blockquote>
                </li>
              ))}
            </ul>
            <p>
              Observed listing {h.listingId} · Reference {h.referenceId}
            </p>
          </details>
        </div>
      )}
    </section>
  );
}
function Feedback({ act, busy, runs }) {
  const [auditId, pickAudit] = useState('');
  const [kind, setKind] = useState('repeat-request'),
    [note, setNote] = useState(''),
    [reference, setRef] = useState(''),
    [commit, setCommit] = useState(''),
    [confirmed, confirm] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const next = await act(
      'op-feedback',
      { kind, note, reference, commit, auditId, attested: confirmed },
      'Documented feedback recorded',
    );
    if (next) {
      setNote('');
      setRef('');
      setCommit('');
      confirm(false);
    }
  }
  return (
    <details>
      <summary>Record documented organizer feedback</summary>
      <form className="editor" onSubmit={submit}>
        <label>
          Evidence type{' '}
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="repeat-request">Another audit requested</option>
            <option value="completed-pilot">Unaided audit completed by an organizer</option>
            <option value="paid-pilot">Paid pilot agreed</option>
            <option value="feedback-release">Feedback-linked release</option>
          </select>
        </label>
        {kind === 'completed-pilot' && (
          <label>
            Completed real-event audit
            <select required value={auditId} onChange={(e) => pickAudit(e.target.value)}>
              <option value="">Choose an audit</option>
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          What happened?
          <textarea
            required
            maxLength={600}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <label>
          Private evidence reference
          <input
            required
            maxLength={300}
            value={reference}
            onChange={(e) => setRef(e.target.value)}
            placeholder="Date and location of the permissioned feedback record"
          />
        </label>
        {kind === 'feedback-release' && (
          <label>
            Published EventProof commit SHA
            <input
              required
              pattern="[A-Fa-f0-9]{40}"
              value={commit}
              onChange={(e) => setCommit(e.target.value)}
            />
          </label>
        )}
        <label>
          <input
            type="checkbox"
            style={{ width: 'auto' }}
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />{' '}
          I have the record and permission to document this feedback.
        </label>
        <button disabled={busy || !confirmed}>Save evidence</button>
      </form>
    </details>
  );
}
export default function Operations({ data, act, busy = false }) {
  const [report, setReport] = useState(null),
    [error, setError] = useState(''),
    [refresh, reload] = useState(0),
    [attested, confirm] = useState(false),
    [auditId, selectAudit] = useState('');
  useEffect(() => {
    let live = true;
    setError('');
    request('cases/' + data.id + '/report', {
      headers: { Authorization: 'Bearer ' + getSession()?.token },
    })
      .then((r) => {
        if (live) setReport(r);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [data.id, data.revision, refresh]);
  const reportReady = report?.revision === data.revision;
  const active = reportReady && report.workspacePurpose === 'pilot';
  const runs = data.audits || [],
    selection = auditId || runs.at(-1)?.id;
  return (
    <>
      <Verification data={data} act={act} busy={busy} />
      <Handoff data={data} act={act} busy={busy} />
      {data.operations?.lastRun && (
        <section className="panel">
          <span className="eyebrow">Last operations run · {data.operations.lastRun.id}</span>
          <Trace steps={data.operations.lastRun.steps} />
        </section>
      )}
      <section className="panel">
        <h2>Share an audit summary</h2>
        <p>
          Share the selected run’s timestamp, revision and finding counts. Source excerpts, URLs and
          editing credentials stay in the organizer workspace.
        </p>
        <label>
          Completed audit{' '}
          <select value={selection || ''} onChange={(e) => selectAudit(e.target.value)}>
            <option value="" disabled>
              Select a run
            </option>
            {runs.map((a) => (
              <option key={a.id} value={a.id}>
                {new Date(a.at).toLocaleString()} · {a.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>{' '}
        <button
          disabled={busy || !selection}
          onClick={() =>
            act('op-share', { enable: true, auditId: selection }, 'Read-only summary shared')
          }
        >
          Share this summary
        </button>
        {data.operations?.summary && (
          <div className="actions">
            <a href={'/summary/' + data.id} target="_blank" rel="noreferrer">
              Open shared summary ↗
            </a>
            <button
              disabled={busy}
              onClick={() => act('op-share', { enable: false }, 'Public summary withdrawn')}
            >
              Withdraw summary
            </button>
          </div>
        )}
      </section>
      <section className="panel">
        <span className="eyebrow">Private organizer report</span>
        <h2>Pilot evidence</h2>
        <p>
          {!reportReady
            ? 'Loading current event report…'
            : active
              ? 'Organizer declared this workspace a real event.'
              : 'Practice workspace. Real-event reporting starts after the organizer enrolls an event.'}
        </p>
        {reportReady && !active && (
          <label>
            <input
              type="checkbox"
              style={{ width: 'auto' }}
              checked={attested}
              onChange={(e) => confirm(e.target.checked)}
            />{' '}
            I organize this event, supplied its reference and am using it for real operations.
          </label>
        )}
        <div className="actions">
          <button
            disabled={busy || !reportReady || (!active && !attested)}
            onClick={() =>
              act('op-enroll', { enable: !active, attested }, 'Workspace purpose updated')
            }
          >
            {active ? 'Switch to practice' : 'Enroll my event'}
          </button>
          <button onClick={() => reload((n) => n + 1)}>Refresh report</button>
        </div>
        {error && <p role="alert">{error}</p>}
        {reportReady && (
          <>
            <p>{report.pilotStatus}. Reporting covers the current event in this workspace.</p>
            <dl className="checks">
              {Object.entries(report.counts).map(([key, count]) => (
                <div key={key}>
                  <dt>
                    <a href={'#ops-' + groupFor[key]}>{titleFor[key]}</a>
                  </dt>
                  <dd>{count}</dd>
                </div>
              ))}
            </dl>
            <p className="hint">
              Real-event audits are organizer-declared. Later visits use distinct UTC dates.
              Directions and downloads count voluntary clicks. The browser estimate uses a
              workspace-specific pseudonym. It cannot establish identity or arrival. Automatic reads
              and page views are excluded.
            </p>
            {Object.entries(report.records).map(([group, records]) => (
              <details key={group} id={'ops-' + group}>
                <summary>
                  {group} · {records.length} supporting records
                </summary>
                {records.length === 0 ? (
                  <p>No recorded evidence.</p>
                ) : (
                  <ul>
                    {records
                      .slice()
                      .reverse()
                      .map((r) => (
                        <li key={r.id}>
                          <b>{r.id}</b> · {new Date(r.at).toLocaleString()}
                          {r.action && ' · ' + r.action}
                          {r.scope && ' · ' + r.scope}
                          {r.edition && ' · edition ' + r.edition}
                          {r.elapsedMs != null && ' · ' + r.elapsedMs + ' ms'}
                          {r.kind && ' · ' + r.kind}
                          {r.note && (
                            <p>
                              {r.note} · {r.reference}
                            </p>
                          )}
                          {r.commit && (
                            <a
                              href={
                                'https://github.com/9059Rohith/eventproof-live/commit/' + r.commit
                              }
                            >
                              Verified commit
                            </a>
                          )}
                        </li>
                      ))}
                  </ul>
                )}
              </details>
            ))}
            <p className="hint">
              The report covers retained audit history, the latest 60 verification checks, 100
              feedback records and 1,000 voluntary actions.
            </p>
            {report.trace && (
              <details>
                <summary>Report calculation</summary>
                <p>
                  Role 24 · {report.trace.tool} · {report.trace.id}
                </p>
                <p>
                  {report.trace.evidenceRefs.length} record references at{' '}
                  {new Date(report.trace.finishedAt).toLocaleString()}.
                </p>
              </details>
            )}
          </>
        )}
        {active && <Feedback act={act} busy={busy} runs={report.records.audits} />}
      </section>
    </>
  );
}
export function Summary({ id }) {
  const [summary, set] = useState(null),
    [error, fail] = useState('');
  useEffect(() => {
    let live = true;
    request('public/' + id + '/summary')
      .then((r) => {
        if (live) set(r);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [id]);
  return (
    <main className="guest">
      <div className="brand">
        <img src="/mark.svg" alt="" />
        EventProof
      </div>
      <section className="panel">
        <span className="eyebrow">Organizer-shared snapshot</span>
        <h1>Audit summary</h1>
        {error && <p role="alert">{error}</p>}
        {summary ? (
          <>
            <p>
              Audit {summary.auditId} · revision {summary.revision}
            </p>
            <p>
              Checked {new Date(summary.checkedAt).toLocaleString()}
              {summary.elapsedMs != null && ' · ' + summary.elapsedMs + ' ms'}
            </p>
            <p>
              {summary.status === 'consistent'
                ? 'No conflict found in the checked sources.'
                : 'Audit result · ' + summary.status}
            </p>
            <ul>
              {Object.entries(summary.counts).map(([s, n]) => (
                <li key={s}>
                  {s}: {n}
                </li>
              ))}
            </ul>
          </>
        ) : (
          !error && <p role="status">Reading summary…</p>
        )}
      </section>
    </main>
  );
}
