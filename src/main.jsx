import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Layers,
  Files,
  History,
  Play,
  TriangleAlert,
  CheckCircle2,
  ChevronRight,
  ArrowUpRight,
  RefreshCw,
  BookOpenCheck,
  ClipboardCheck,
  ShieldCheck,
  Clock3,
  Menu,
  PanelTop,
  CalendarDays,
  Link2,
  Workflow,
} from 'lucide-react';
import { openDesk, change, readOutputs } from './client';
import { Sources } from './Sources';
import AgentReview from './AgentReview';
import CheckEvent from './CheckEvent';
import Share from './Share';
import { Sessions } from './Sessions';
import Operations, { Summary } from './Operations';
import { AuditResult, OutputDetails, Trace } from './AuditResult';
import Guide from './Guide';
import './style.css';

const tabs = [
  ['Evidence desk', Layers],
  ['Sources', Files],
  ['Agent review', Workflow],
  ['Sessions', CalendarDays],
  ['Operations', ClipboardCheck],
  ['Change history', History],
];
function Badge({ status }) {
  return (
    <span className={'pill ' + status}>
      {status === 'conflict' ? (
        <TriangleAlert size={14} />
      ) : status === 'consistent' ? (
        <CheckCircle2 size={14} />
      ) : (
        <Clock3 size={14} />
      )}{' '}
      {status}
    </span>
  );
}
function EvidenceCard({ side, claim, source }) {
  return (
    <article className="evidence">
      <span className="eyebrow">{side}</span>
      <h3>{claim?.value || 'Evidence missing'}</h3>
      <div className="excerpt">{claim?.excerpt || 'No equivalent claim supplied.'}</div>
      {claim?.document && (
        <small className="hint">
          {claim.document.path} · {claim.document.value}
        </small>
      )}
      <div className="sourcefoot">
        <span>
          {source.kind} · {source.observed?.slice(0, 10) || 'Observation date unavailable'}
        </span>
        {source.url && (
          <a href={source.url} rel="noreferrer" target="_blank">
            Source <ArrowUpRight size={13} />
          </a>
        )}
      </div>
    </article>
  );
}
function App() {
  const [d, set] = useState(null),
    [tab, show] = useState('Evidence desk'),
    [busy, wait] = useState(false),
    [notice, tell] = useState(''),
    [err, report] = useState(''),
    [field, choose] = useState('venue'),
    [proof, saveProof] = useState(null),
    [review, setReview] = useState(null),
    [elapsed, time] = useState(null),
    [nav, menu] = useState(false);
  const load = async () => {
    try {
      report('');
      set(await openDesk());
    } catch (e) {
      report(e.message);
    }
  };
  useEffect(() => {
    load();
  }, []);
  async function act(op, values = {}, message = '') {
    wait(true);
    report('');
    tell('');
    const t = performance.now();
    try {
      const next = await change(d, op, values);
      if (op === 'review') {
        setReview(next);
        return next;
      }
      set(next);
      saveProof(null);
      time(Math.round(performance.now() - t));
      tell(message);
      if (op === 'approve' || op === 'session-approve') {
        const scope = op === 'session-approve' ? values.sessionId : null;
        try {
          const recorded = await change(next, 'op-verify', { session: scope });
          const p = recorded.operations.proofs.at(-1);
          if (!scope)
            saveProof({
              guide: p.guide.status,
              calendar: p.calendar.status,
              details: { guide: p.guide, calendar: p.calendar },
            });
          set(recorded);
          return recorded;
        } catch {
          if (!scope) saveProof(await readOutputs(next.id, next.published));
          tell('Published. Use Operations to retry recording the verification.');
        }
      }
      return next;
    } catch (e) {
      report(e.message);
      if (e.status === 409) {
        try {
          set(await openDesk());
        } catch {}
      }
    } finally {
      wait(false);
    }
  }
  function select(t) {
    show(t);
    menu(false);
    tell('');
    report('');
  }
  async function followRecommendation() {
    if (!review || review.revision !== d.revision) return;
    const action = review.decision.action;
    if (action === 'sources') return select('Sources');
    if (action === 'prepare' && !(await act('propose'))) return;
    if (action === 'verify') {
      wait(true);
      try {
        saveProof(await readOutputs(d.id, d.published));
      } finally {
        wait(false);
      }
    }
    select('Evidence desk');
    requestAnimationFrame(() =>
      document
        .getElementById(action === 'verify' ? 'readback' : 'correction')
        ?.scrollIntoView({ block: 'center' }),
    );
  }
  async function audit() {
    const next = await act('refresh', {}, 'Source check finished');
    if (next?.audits?.at(-1)?.priority?.field) choose(next.audits.at(-1).priority.field);
    if (next?.published) saveProof(await readOutputs(next.id, next.published));
  }
  const f = d?.findings.find((x) => x.field === field) || d?.findings[0];
  const count = d?.findings.filter((x) => x.status === 'conflict').length || 0;
  const title = d?.official.claims.event?.value || 'Untitled event';
  return (
    <div className="shell">
      <aside className={nav ? 'side open' : 'side'}>
        <div className="brand">
          <img src="/mark.svg" alt="" />
          EventProof
        </div>
        <span className="eyebrow navlabel">Workspace</span>
        <nav>
          {tabs.map(([s, Icon]) => (
            <button
              key={s}
              className={s === tab ? 'navitem current' : 'navitem'}
              aria-current={s === tab ? 'page' : undefined}
              onClick={() => select(s)}
            >
              <Icon size={19} />
              {s}
            </button>
          ))}
        </nav>
        <div className="sidebottom">
          <ShieldCheck size={18} />
          <div>
            <b>Organizer workspace</b>
            <small>Private edit access</small>
          </div>
        </div>
      </aside>
      <main className="desk">
        <div className="bread">
          <button className="mobilemenu" aria-label="Toggle navigation" onClick={() => menu(!nav)}>
            <Menu size={18} />
          </button>
          Workspace <ChevronRight size={13} /> {tab}
        </div>
        <header className="pagehead">
          <div>
            <h1>{tab}</h1>
            <p>
              {tab === 'Check my event'
                ? 'Check the event information your attendees receive.'
                : tab === 'Operations'
                  ? 'Review pilot activity, publisher follow-up and evidence of delivery.'
                  : tab === 'Sessions'
                    ? 'Import a published schedule and review a change to one session.'
                    : tab === 'Evidence desk'
                      ? 'Compare event claims, approve corrections, and verify the published result.'
                      : tab === 'Sources'
                        ? 'Inspect or replace the evidence used in this workspace.'
                        : tab === 'Agent review'
                          ? 'Review the saved evidence and inspect the recommended next action.'
                          : 'A revision-by-revision record of organizer decisions.'}
            </p>
          </div>
          <div className="actions toolbar">
            {tab === 'Evidence desk' && (
              <button
                className="primary"
                disabled={!d || busy}
                onClick={() => select('Check my event')}
              >
                Check my event
              </button>
            )}
            <button className="primary run" disabled={!d || busy} onClick={audit}>
              {busy ? <RefreshCw className="spin" size={16} /> : <Play size={16} />}{' '}
              {busy ? 'Working…' : 'Run audit'}
            </button>
          </div>
        </header>
        {err && (
          <div role="alert" className="warn">
            {err} {!d && <button onClick={load}>Retry</button>}
          </div>
        )}
        {notice && (
          <div className="toast" role="status">
            <CheckCircle2 size={16} />
            {notice}
          </div>
        )}
        {!d ? (
          <div className="panel" role="status">
            Opening your private workspace…
          </div>
        ) : (
          <>
            <div className="caseband">
              <div>
                <span className="eyebrow">
                  {d.official.kind === 'snapshot' && d.listing.kind === 'snapshot'
                    ? 'Archived observations · ' + (d.official.observed || 'date unavailable')
                    : 'Active case'}
                </span>
                <h2>{title}</h2>
              </div>
              <div className="casemeta">
                <span>
                  Case ID<b>{d.id.slice(0, 8).toUpperCase()}</b>
                </span>
                <span>
                  Revision<b>{String(d.revision).padStart(2, '0')}</b>
                </span>
                <span>
                  Sources<b>02</b>
                </span>
              </div>
            </div>
            {tab === 'Check my event' ? (
              <CheckEvent act={act} select={select} busy={busy} />
            ) : tab === 'Sources' ? (
              <Sources data={d} act={act} busy={busy} />
            ) : tab === 'Sessions' ? (
              <Sessions data={d} act={act} busy={busy} />
            ) : tab === 'Operations' ? (
              <Operations data={d} act={act} busy={busy} />
            ) : tab === 'Agent review' ? (
              <AgentReview
                review={review}
                revision={d.revision}
                busy={busy}
                run={() => act('review')}
                follow={followRecommendation}
              />
            ) : tab === 'Change history' ? (
              <section className="panel">
                <span className="eyebrow">Activity</span>
                <h2>Revision history</h2>
                <ol className="timeline">
                  {[...d.history].reverse().map((x) => (
                    <li key={x.revision}>
                      <b>{x.action}</b>
                      <small>
                        Revision {x.revision} · {new Date(x.at).toLocaleString()}
                      </small>
                    </li>
                  ))}
                </ol>
                <Trace steps={d.actionTrace} />
                {d.audits?.map((run) => (
                  <details key={run.id}>
                    <summary>
                      Audit {new Date(run.at).toLocaleString()} · {run.status}
                    </summary>
                    <AuditResult
                      caseId={d.id}
                      run={run}
                      revision={d.revision}
                      act={act}
                      busy={busy}
                    />
                  </details>
                ))}
              </section>
            ) : (
              <>
                <AuditResult
                  caseId={d.id}
                  run={d.audits?.at(-1)}
                  revision={d.revision}
                  act={act}
                  busy={busy}
                />
                <section className="panel">
                  <div className="sectionhead">
                    <div>
                      <span className="eyebrow">Finding review</span>
                      <h2>
                        {f
                          ? f.field.charAt(0).toUpperCase() +
                            f.field.slice(1) +
                            (f.status === 'conflict'
                              ? ' mismatch'
                              : f.status === 'unavailable'
                                ? ' unable to verify'
                                : f.status === 'uncertain'
                                  ? ' needs review'
                                  : ' verified')
                          : 'Insufficient source details'}
                      </h2>
                    </div>
                    {f && <Badge status={f.status} />}
                  </div>
                  <div className="findings">
                    {d.findings.map((x) => (
                      <button
                        key={x.field}
                        className={'chip ' + (f?.field === x.field ? 'active' : '')}
                        onClick={() => choose(x.field)}
                      >
                        <i className={x.status} />
                        {x.field}
                      </button>
                    ))}
                  </div>
                  <div className="twocol">
                    <EvidenceCard side="Organizer reference" claim={f?.left} source={d.official} />
                    <EvidenceCard side="Compared listing" claim={f?.right} source={d.listing} />
                  </div>
                  <div className="findingfoot">
                    <span>
                      {!d.sourceFresh
                        ? 'Read failed · showing last observed evidence'
                        : f?.reason || 'Add source details'}{' '}
                      · {count} conflict{count === 1 ? '' : 's'}
                    </span>
                    <button className="textbtn" onClick={() => select('Sources')}>
                      Edit evidence <ChevronRight size={14} />
                    </button>
                  </div>
                  {f?.field === 'venue' && f.status === 'conflict' && (
                    <button
                      className="quiet"
                      disabled={busy}
                      onClick={() => act('alias', {}, 'Venue alias confirmed')}
                    >
                      Confirm these names refer to the same venue
                    </button>
                  )}
                </section>
                <section className="panel">
                  <div className="sectionhead">
                    <div id="correction">
                      <span className="eyebrow">Coordinator</span>
                      <h2>Correction review</h2>
                    </div>
                    <ClipboardCheck className="dim" />
                  </div>
                  <p className="muted">
                    Review the organizer’s details before updating the public arrival guide and
                    calendar.
                  </p>
                  <div className="actions">
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => act('propose', {}, 'Correction ready for review')}
                    >
                      <BookOpenCheck size={16} />
                      {d.proposal ? 'Prepare fresh correction' : 'Prepare correction'}
                    </button>
                    {d.published && (
                      <>
                        <a
                          className="outline"
                          href={'/guide/' + d.id}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open arrival guide <ArrowUpRight size={15} />
                        </a>
                        <Share id={d.id} />
                      </>
                    )}
                  </div>
                  {d.proposal && (
                    <div className="proposal">
                      <span className="eyebrow">Draft · revision {d.proposal.base}</span>
                      <pre>{d.proposal.correction}</pre>
                      <p>
                        <strong>Publication targets</strong> · Event-wide arrival guide and calendar
                        file
                      </p>
                      <ul>
                        {d.proposal.changes?.map((c) => (
                          <li key={c.field}>
                            {c.field}: {c.before ?? 'Previously unpublished'} →{' '}
                            {c.after ?? 'Removed'}
                          </li>
                        ))}
                      </ul>
                      {d.proposal.observations && (
                        <small className="hint">
                          Source observations · {Object.values(d.proposal.observations).join(' · ')}
                        </small>
                      )}
                      <p>
                        Affected claims:{' '}
                        {d.proposal.impact.join(', ') || 'none in supplied comparison'}.{' '}
                        {d.proposal.external}.
                      </p>
                      {d.proposal.base !== d.revision && (
                        <p className="warn">
                          Evidence changed after this draft. Prepare a fresh correction.
                        </p>
                      )}
                      <button
                        disabled={busy}
                        onClick={() =>
                          act('approve', { proposalId: d.proposal.id }, 'Correction published')
                        }
                      >
                        Approve and publish
                      </button>
                    </div>
                  )}
                </section>
                {d.published && (
                  <section className="panel">
                    <div className="sectionhead">
                      <div>
                        <span className="eyebrow">Verifier · edition {d.published.edition}</span>
                        <h2>Independent readback</h2>
                      </div>
                      <button
                        disabled={busy}
                        onClick={async () => saveProof(await readOutputs(d.id, d.published))}
                      >
                        <RefreshCw size={15} />
                        Verify outputs
                      </button>
                    </div>
                    <div className="checks" id="readback">
                      {[
                        [PanelTop, 'Attendee guide', proof?.guide],
                        [CalendarDays, 'Calendar file', proof?.calendar],
                        [Link2, 'External listing', d.externalCheck?.status],
                      ].map(([Icon, name, s]) => (
                        <div key={name}>
                          <Icon size={17} />
                          <b>{name}</b>
                          <span>{s || 'Awaiting check'}</span>
                        </div>
                      ))}
                    </div>
                    <OutputDetails proof={proof} />
                    <details className="trace">
                      <summary>External source compared with the approved edition</summary>
                      <p>{d.externalCheck?.status}</p>
                      {d.externalCheck?.fields.map((x) => (
                        <p className="hint" key={x.field}>
                          {x.field} · Approved: {x.expected} · Observed: {x.observed ?? 'Missing'} ·{' '}
                          {x.status}
                        </p>
                      ))}
                    </details>
                    <p className="hint">
                      Readback checks the published edition. Run audit to fetch current external
                      evidence. Third-party edits require their publisher.
                    </p>
                  </section>
                )}
              </>
            )}
            <footer>
              EventProof <span>·</span>{' '}
              {d.official.kind === 'snapshot'
                ? 'Historical case · refresh to check current listings'
                : 'Evidence workspace'}{' '}
              <a href="/demo/">Watch demo</a>
              <a href="https://github.com/9059Rohith/eventproof-live">GitHub</a>
              {elapsed !== null && <span>Last action {elapsed} ms</span>}
            </footer>
          </>
        )}
      </main>
    </div>
  );
}
const guide = location.pathname.match(/^\/guide\/([a-f0-9-]+)\/?$/);
const summary = location.pathname.match(/^\/summary\/([a-f0-9-]+)\/?$/);
createRoot(document.getElementById('root')).render(
  guide ? <Guide id={guide[1]} /> : summary ? <Summary id={summary[1]} /> : <App />,
);
