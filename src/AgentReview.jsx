import React from 'react';
import { Trace } from './AuditResult';
export default function AgentReview({ review, revision, busy, run, follow }) {
  const stale = review && review.revision !== revision;
  return (
    <section className="panel">
      <div className="sectionhead">
        <div>
          <span className="eyebrow">Private workspace</span>
          <h2>Evidence review</h2>
        </div>
        <button className="primary" onClick={run} disabled={busy}>
          {review ? 'Run review again' : 'Run agent review'}
        </button>
      </div>
      <p className="muted">
        Inspect the saved evidence and decide the next organizer action. Use Recheck sources to refresh
        external listings.
      </p>
      {review && (
        <>
          <p className="hint">
            Reviewed revision {review.revision} · {new Date(review.checkedAt).toLocaleTimeString()}
          </p>
          <div className="twocol">
            <article className="evidence">
              <span className="eyebrow">Source scout</span>
              <h3>Evidence coverage</h3>
              {review.sources.map((s) => (
                <p key={s.role}>
                  <strong>{s.role}</strong>
                  <br />
                  {s.status} · {s.kind} · {s.usableClaims} usable claims
                </p>
              ))}
            </article>
            <article className="evidence">
              <span className="eyebrow">Claim verifier</span>
              <h3>Field decisions</h3>
              {review.findings.length ? (
                <ul>
                  {review.findings.map((f) => (
                    <li key={f.field}>
                      <strong>{f.field}</strong> · {f.status} <small>({f.reason})</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No comparable fields found.</p>
              )}
            </article>
          </div>
          <div className="proposal">
            <span className="eyebrow">Review coordinator</span>
            <h3>Recommended action</h3>
            <p>{review.decision.reason}</p>
            {stale && (
              <p className="warn">
                This review is stale. Run it again before using its recommendation.
              </p>
            )}
            <button disabled={busy || stale} onClick={follow}>
              {review.decision.label}
            </button>
          </div>
          <Trace steps={review.run?.trace} />
        </>
      )}
    </section>
  );
}
