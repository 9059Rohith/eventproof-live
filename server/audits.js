import { randomUUID } from 'node:crypto';
import { compare, sameIdentity } from './evidence.js';
import { obsId, identityConfirmed } from './sources.js';
export { obsId };
const now = () => new Date().toISOString();
const sides = ['official', 'listing'];
const locationFields = ['venue', 'entrance', 'room', 'building', 'campus', 'address', 'pin'];
const clockFields = ['date', 'start', 'doors', 'breakfast'];
export function traceStep(role, tool, startedAt, result, evidenceRefs, status = 'complete') {
  return { role, tool, startedAt, finishedAt: now(), result, evidenceRefs, status };
}
export function fieldChanges(before = {}, after = {}) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((k) => before[k] !== after[k])
    .map((field) => ({ field, before: before[field] ?? null, after: after[field] ?? null }));
}
const values = (s) => Object.fromEntries(Object.entries(s.claims).map(([k, c]) => [k, c.value]));
function summary(source) {
  return {
    id: obsId(source),
    kind: source.kind,
    observed: source.observed,
    url: source.url,
    requestedUrl: source.requestedUrl || source.url,
    readError: source.error?.message || null,
    values: values(source),
  };
}
export function auditCase(data, options = {}) {
  const started = performance.now(),
    at = options.at || now(),
    trace = [...(options.trace || [])];
  const observations = Object.fromEntries(sides.map((side) => [side, summary(data[side])]));
  const refs = sides.map((side) => obsId(data[side]));
  function step(role, tool, fn, refsForStep = refs) {
    const start = now();
    const result = fn();
    trace.push(traceStep(role, tool, start, result, refsForStep));
    return result;
  }
  const intake = step(1, 'inspect input types', () =>
    sides.map((side) => ({ side, method: data[side].kind })),
  );
  const questions = [];
  for (const { side, method } of intake) {
    const s = data[side],
      ref = [obsId(s)];
    step(
      side === 'official' ? 2 : 3,
      'inspect saved observation',
      () => ({
        source: side,
        origin: method,
        url: s.url,
        observed: s.observed,
        fields: Object.keys(s.claims),
      }),
      ref,
    );
    if (method === 'ocr' && s.artifact)
      step(
        5,
        'inspect reviewed OCR transcript',
        () => ({
          file: s.artifact.name,
          digest: s.artifact.sha256,
          uncertainLines: s.artifact.lowConfidence.length,
          reviewEdited: s.text !== s.artifact.originalText,
        }),
        ref,
      );
    if (method === 'paste')
      step(
        6,
        'inspect announcement lines',
        () => {
          const mentions = s.text
            .split(/\r?\n/)
            .filter((l) => /different entrance|change.{0,12}entrance|instead.{0,20}gate/i.test(l))
            .slice(0, 4);
          if (mentions.length && !s.claims.entrance?.key)
            questions.push(
              'Which entrance should attendees use? Add its confirmed name to the source.',
            );
          return { side, lines: s.text.split(/\r?\n/).length, entranceUpdates: mentions };
        },
        ref,
      );
  }
  const identity = step(7, 'resolve event identity', () => ({
    matched: Boolean(identityConfirmed(data) || sameIdentity(data.official, data.listing)),
    basis: identityConfirmed(data)
      ? 'organizer confirmation'
      : 'source titles and edition qualifiers',
  }));
  if (!identity.matched)
    questions.push(
      'Do these records describe the same event and edition? Confirm the identity or replace a source.',
    );
  const findings = compare(data.official, data.listing, data.aliases, identityConfirmed(data));
  const selectFields = (keys) =>
    findings
      .filter((f) => keys.includes(f.field))
      .map((f) => ({ field: f.field, status: f.status }));
  if (findings.some((f) => locationFields.includes(f.field)))
    step(9, 'resolve destination fields and aliases', () => selectFields(locationFields));
  if (findings.some((f) => clockFields.includes(f.field)))
    step(10, 'compare activity clocks and offsets', () => selectFields(clockFields));
  const unsupported = step(11, 'check excerpts against saved source', () =>
    sides.flatMap((side) =>
      Object.entries(data[side].claims)
        .filter(([, c]) => !data[side].text.includes(c.excerpt))
        .map(([field]) => ({ side, field })),
    ),
  );
  if (unsupported.length) questions.push('Supply the original line for each unsupported claim.');
  step(12, 'classify observation freshness', () =>
    sides.map((side) => ({
      side,
      kind: data[side].kind,
      lastSuccess: data[side].observed,
      lastFailure: data[side].error?.at || null,
    })),
  );
  const issues = step(13, 'classify comparable claims', () =>
    findings
      .filter((f) => f.status !== 'consistent')
      .map((f) => ({
        field: f.field,
        status: f.status,
        reason: f.reason,
        expected: f.left?.value || null,
        observed: f.right?.value || null,
      })),
  );
  const missing = ['event', 'venue', 'date'].filter(
    (k) => !data.official.claims[k]?.key || data.official.claims[k].ambiguous,
  );
  if (missing.length) questions.push('Which organizer source confirms ' + missing.join(', ') + '?');
  for (const f of findings.filter(
    (f) =>
      f.status === 'uncertain' &&
      (locationFields.includes(f.field) || clockFields.includes(f.field)),
  ))
    questions.push('Which source confirms ' + f.field + ' for this event?');
  const impact = step(14, 'map attendee instructions to outputs', () => ({
    scope: 'Event-wide',
    fields: issues.map((f) => f.field),
    outputs: issues.length ? ['Arrival guide', 'Calendar file'] : [],
    audienceSize: null,
  }));
  const date = data.official.claims.date?.key;
  const day = date
    ? Math.round(
        (Date.parse(date + 'T00:00:00Z') - Date.parse(at.slice(0, 10) + 'T00:00:00Z')) / 86400000,
      )
    : null;
  const priority = step(15, 'rank by attendee consequence and event date', () => {
    const weight = (f) =>
      (({ unavailable: 60, conflict: 30, uncertain: 10 })[f.status] || 0) +
      (locationFields.includes(f.field) ? (day !== null && day >= 0 && day <= 1 ? 20 : 10) : 0) +
      (f.field === 'event' ? 12 : 0);
    const lead = [...issues].sort((a, b) => weight(b) - weight(a))[0];
    return {
      field: lead?.field || null,
      daysToEvent: day,
      reason: lead
        ? lead.field +
          ' needs attention. ' +
          lead.reason +
          (day === 0 ? ' The event is today.' : '')
        : 'All compared fields agree.',
    };
  });
  const status = sides.some((s) => data[s].error)
    ? 'unavailable'
    : issues.some((f) => f.status === 'conflict')
      ? 'conflict'
      : issues.length || questions.length || !findings.length
        ? 'uncertain'
        : 'consistent';
  const previous = data.audits?.at(-1)?.observations;
  const changes = sides.flatMap((side) =>
    previous?.[side]
      ? fieldChanges(previous[side].values, observations[side].values).map((x) => ({ ...x, side }))
      : [],
  );
  return {
    id: randomUUID(),
    at,
    revision: options.revision ?? data.revision,
    pilotScope: options.pilotScope || null,
    purpose: options.purpose || 'practice',
    status,
    issues,
    impact,
    priority,
    questions: [...new Set(questions)],
    changes,
    observations,
    trace,
    elapsedMs: Math.round((options.elapsedMs || 0) + performance.now() - started),
  };
}
export function retainAudit(data, run) {
  data.audits = [...(data.audits || []), run].slice(-30);
  rememberSources(data);
}
export function rememberSources(data) {
  const vault = { ...(data.observationRecords || {}) };
  for (const side of sides) {
    const s = data[side];
    vault[obsId(s)] ??= { ...s, id: obsId(s), error: null };
  }
  const retained = new Set(
    (data.audits || []).flatMap((a) => Object.values(a.observations).map((o) => o.id)),
  );
  for (const id of [
    ...sides.map((s) => obsId(data[s])),
    ...Object.values(data.proposal?.observations || {}),
    ...Object.values(data.published?.observations || {}),
  ])
    retained.add(id);
  data.observationRecords = Object.fromEntries(
    Object.entries(vault).filter(([id]) => retained.has(id)),
  );
}
