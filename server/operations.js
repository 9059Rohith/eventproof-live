import { randomUUID, createHmac, createHash } from 'node:crypto';
import { checkRevision, fail } from './workflow.js';
import { readCase, saveCase } from './store.js';
import { compare, keyFor, normalize, sameIdentity } from './evidence.js';
import { importUrl, obsId, identityConfirmed } from './sources.js';

const PRODUCTION_ORIGIN = 'https://eventproof-desk-9059.vercel.app';
const REPO = 'https://api.github.com/repos/9059Rohith/eventproof-live';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const cap = (items, entry, limit) => [...(items || []), entry].slice(-limit);
const timestamp = () => new Date().toISOString();
function eventScope(data) {
  const reference = data.official,
    event = reference?.claims?.event,
    date = reference?.claims?.date;
  if (
    reference?.error ||
    !event?.key ||
    event.ambiguous ||
    !date?.key ||
    date.ambiguous ||
    reference.kind === 'snapshot'
  )
    return null;
  return createHash('sha256')
    .update(
      JSON.stringify([
        normalize(event.value),
        date.key,
        reference.url || reference.claims.venue?.key || 'entered',
      ]),
    )
    .digest('hex');
}
export function pilotScope(data) {
  const scope = eventScope(data),
    enrollment = data.operations?.enrollment;
  return scope && enrollment?.active && enrollment.scope === scope ? scope : null;
}
export const auditPurpose = (data) => (pilotScope(data) ? 'pilot' : 'practice');
const ledgerKey = (id) => 'usage/' + id;
const approved = (data, session) =>
  session
    ? Object.hasOwn(data.sessionEditions || {}, session)
      ? data.sessionEditions[session]
      : null
    : data.published;
const appOrigin = () =>
  process.env.VERCEL ? PRODUCTION_ORIGIN : 'http://127.0.0.1:' + (Number(process.env.PORT) || 4173);

function auditCounts(audit) {
  const totals = { conflict: 0, uncertain: 0, unavailable: 0 };
  for (const issue of audit.issues || []) {
    if (Object.hasOwn(totals, issue.status)) totals[issue.status]++;
  }
  return totals;
}

export function publicAuditSummary(data) {
  const summary = data.operations?.summary;
  if (!summary) fail(404, 'The organizer has not shared an audit summary.');
  return summary;
}

export function compileReport(data, events = []) {
  const ops = data.operations || {};
  const scope = eventScope(data);
  const belongs = (record) =>
    Boolean(scope && record.pilotScope === scope && record.purpose === 'pilot');
  events = events.filter(belongs);
  const audits = (data.audits || []).filter(belongs);
  const days = new Set(audits.map((run) => run.at.slice(0, 10)));
  const proofs = (ops.proofs || []).filter(
    (p) =>
      belongs(p) &&
      p.correction &&
      (p.guide.status === 'Verified' || p.calendar.status === 'Verified'),
  );
  const feedback = (ops.feedback || []).filter(belongs);
  const last = audits.at(-1);
  const status = last ? auditCounts(last) : {};
  const failedSources = Object.entries(last?.observations || {})
    .filter(([, value]) => value?.readError)
    .map(([side]) => side);
  const counts = {
    realAudits: audits.length,
    returnDays: Math.max(0, days.size - 1),
    verifiedCorrections: new Set(proofs.map((p) => p.proposalId)).size,
    unresolvedFindings:
      (status.conflict || 0) + (status.uncertain || 0) + (status.unavailable || 0),
    failedSources: failedSources.length,
    directions: events.filter((e) => e.action === 'directions').length,
    calendars: events.filter((e) => e.action === 'calendar').length,
    attendeeBrowsers: new Set(events.map((e) => e.visitorKey)).size,
    feedbackReleases: feedback.filter((f) => f.kind === 'feedback-release').length,
    repeatRequests: feedback.filter((f) => f.kind === 'repeat-request').length,
    paidPilots: feedback.filter((f) => f.kind === 'paid-pilot').length,
  };
  const pilot = feedback.find((f) => f.kind === 'completed-pilot');
  return {
    revision: data.revision,
    workspacePurpose: auditPurpose(data),
    counts,
    pilotStatus: pilot
      ? 'Organizer-reported unaided pilot, evidence ' + pilot.id
      : 'Awaiting independent organizer pilot',
    measuredAt: timestamp(),
    records: {
      audits: audits.map((a) => ({
        id: a.id,
        at: a.at,
        elapsedMs: a.elapsedMs,
        counts: auditCounts(a),
        unreadableSources: Object.entries(a.observations || {})
          .filter(([, v]) => v?.readError)
          .map(([side]) => side),
      })),
      proofs: proofs.map((p) => ({
        id: p.id,
        at: p.at,
        scope: p.session || 'event',
        edition: p.edition,
        proposalId: p.proposalId,
      })),
      interactions: events.map((e) => ({
        id: e.id,
        at: e.at,
        action: e.action,
        scope: e.session || 'event',
        edition: e.edition,
        browser: e.visitorKey,
      })),
      feedback,
    },
  };
}

export async function pilotReport(data) {
  const started = timestamp();
  const rec = await readCase(ledgerKey(data.id));
  const report = compileReport(data, rec?.data.events || []);
  return {
    ...report,
    trace: {
      id: randomUUID(),
      ...step(
        24,
        'read private audit and action ledgers',
        started,
        report.counts,
        Object.values(report.records)
          .flat()
          .map((r) => r.id),
      ),
    },
  };
}

// Usage lives outside the edit document; intentional clicks can never stale a draft.
export async function recordInteraction(data, input, options = {}) {
  const ignored = { recorded: false };
  const scope = pilotScope(data);
  if (!scope || options.organizer || input.consent !== true) return ignored;
  if (
    !['directions', 'calendar'].includes(input.action) ||
    typeof input.eventId !== 'string' ||
    typeof input.visitorId !== 'string' ||
    !uuid.test(input.eventId) ||
    !uuid.test(input.visitorId)
  )
    return ignored;
  if (input.session != null && (typeof input.session !== 'string' || input.session.length > 128))
    return ignored;
  const publication = approved(data, input.session);
  if (
    !publication ||
    publication.edition !== input.edition ||
    publication.purpose !== 'pilot' ||
    publication.pilotScope !== scope ||
    publication.publishedAt < data.operations.enrollment.at
  )
    return ignored;
  const visitorKey = createHmac('sha256', data.owner)
    .update(scope + ':' + input.visitorId)
    .digest('hex')
    .slice(0, 24);
  const event = {
    id: input.eventId,
    purpose: 'pilot',
    pilotScope: scope,
    visitorKey,
    at: timestamp(),
    action: input.action,
    edition: input.edition,
    session: input.session || null,
  };
  const id = ledgerKey(data.id);
  const read = options.readLedger || readCase,
    save = options.saveLedger || saveCase;
  for (let attempt = 0; attempt < 5; attempt++) {
    const previous = await read(id);
    if (previous?.data.events.some((e) => e.id === event.id)) return ignored;
    const next = {
      id,
      revision: (previous?.data.revision || 0) + 1,
      events: cap(previous?.data.events, event, 1000),
    };
    try {
      await save(next, previous?.tag);
      return { recorded: true };
    } catch (e) {
      if (attempt === 4 || (previous && e.status !== 409)) throw e;
      // Concurrent ledger creation can surface as a storage-specific already-exists error.
      if (!previous && !(await read(id))) throw e;
    }
  }
}

function text(value, max, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    fail(422, 'Provide ' + label + ' (up to ' + max + ' characters).');
  return value.trim();
}
function update(data, op, message, trace = []) {
  data.revision++;
  const at = timestamp();
  data.history = cap(data.history, { at, revision: data.revision, action: message }, 60);
  if (trace.length) data.operations.lastRun = { id: randomUUID(), at, op, steps: trace };
  return data;
}
function step(role, tool, started, result, evidence = [], finishedAt = timestamp()) {
  return {
    role,
    tool,
    startedAt: started,
    finishedAt,
    result,
    evidenceRefs: evidence,
    status: result === 'Unavailable' || result === 'Unable to verify' ? 'failed' : 'complete',
  };
}
function sourceId(s) {
  return obsId(s);
}
function approvedGuideUrl(data) {
  return appOrigin() + '/guide/' + data.id;
}
function prepareHandoff(data) {
  const p = data.published;
  if (!p) fail(422, 'Publish the approved event guide first.');
  const disputed = compare(
    data.official,
    data.listing,
    data.aliases,
    identityConfirmed(data),
  ).filter(
    (f) => f.status === 'conflict' && f.field !== 'event' && p.facts[f.field] === f.left?.value,
  );
  if (!disputed.length)
    fail(422, 'A supported listing conflict and matching approved correction are required.');
  const fields = disputed.map((f) => ({
    field: f.field,
    was: f.right.value,
    expected: p.facts[f.field],
    excerpt: f.right.excerpt,
  }));
  const now = timestamp();
  return {
    id: randomUUID(),
    state: 'Draft',
    at: now,
    edition: p.edition,
    proposalId: p.proposalId,
    referenceId: sourceId(data.official),
    listingId: sourceId(data.listing),
    listingUrl: data.listing.url || null,
    officialUrl: data.official.url || null,
    fields,
    event: p.facts.event,
    identity: { event: data.listing.claims.event, date: data.official.claims.date },
    text:
      'Please update the listing for ' +
      p.facts.event +
      '.\n' +
      fields.map((f) => f.field + ': change “' + f.was + '” to “' + f.expected + '”.').join('\n') +
      '\nOrganizer-approved arrival guide: ' +
      approvedGuideUrl(data),
  };
}
function matchesHandoff(handoff, current) {
  const recorded = handoff.identity,
    date = current.claims.date;
  return Boolean(
    recorded?.date?.key &&
    !recorded.date.ambiguous &&
    date?.key === recorded.date.key &&
    !date.ambiguous &&
    sameIdentity({ claims: recorded }, current),
  );
}
async function recheck(data, handoff, readSource) {
  const started = timestamp();
  if (handoff.proposalId !== data.published?.proposalId)
    fail(409, 'A new edition exists. Prepare a new handoff.');
  if (!handoff.listingUrl || !data.listing.url) {
    const source = data.listing;
    if (
      ['ocr', 'paste'].includes(source.kind) &&
      !source.error &&
      sourceId(source) !== handoff.listingId &&
      Date.parse(source.observed) >= Date.parse(handoff.at)
    ) {
      const fields = handoff.fields.map((f) => ({
        field: f.field,
        expected: f.expected,
        observed: source.claims[f.field]?.value || null,
        match:
          source.claims[f.field]?.key === keyFor(f.field, f.expected) &&
          !source.claims[f.field]?.ambiguous,
      }));
      return {
        at: started,
        observedAt: source.observed,
        observationId: sourceId(source),
        fields,
        result:
          matchesHandoff(handoff, source) && fields.every((f) => f.match)
            ? 'New supplied evidence matches'
            : 'New supplied evidence needs review',
      };
    }
    return { at: started, result: 'New supplied observation required' };
  }
  if (handoff.listingUrl !== data.listing.url)
    fail(409, 'The compared publisher changed. Prepare a new handoff.');
  try {
    const current = await readSource(handoff.listingUrl);
    if (
      !current.url ||
      current.kind !== 'live' ||
      current.error ||
      !Date.parse(current.observed) ||
      Date.parse(current.observed) < Date.parse(handoff.at)
    )
      return { at: started, result: 'Unable to verify' };
    if (
      current.url === handoff.officialUrl ||
      (handoff.officialUrl &&
        new URL(current.url).hostname === new URL(handoff.officialUrl).hostname)
    )
      return {
        at: started,
        result: 'Reference redirect',
        observedAt: current.observed,
        source: current.url,
      };
    if (current.url !== handoff.listingUrl)
      return {
        at: started,
        result: 'Publisher redirect requires review',
        source: current.url,
        observedAt: current.observed,
      };
    const matchesIdentity = matchesHandoff(handoff, current);
    const fields = handoff.fields.map((f) => {
      const actual = current.claims[f.field];
      return {
        field: f.field,
        expected: f.expected,
        observed: actual?.value || null,
        match: Boolean(actual && !actual.ambiguous && actual.key === keyFor(f.field, f.expected)),
      };
    });
    const result = !matchesIdentity
      ? 'Event identity unclear'
      : fields.every((f) => f.match)
        ? 'Observed match'
        : 'Still differs or incomplete';
    return {
      at: started,
      result,
      fields,
      observedAt: current.observed,
      source: current.url,
      observationId: sourceId(current),
    };
  } catch {
    return { at: started, result: 'Unable to verify' };
  }
}
async function checkPublicOutput(kind, url, check, fetchPublic) {
  const start = timestamp();
  try {
    const response = await fetchPublic(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
      cache: 'no-store',
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    const value = kind === 'guide' ? await response.json() : await response.text();
    return { ...check(value), at: start, completedAt: timestamp(), url };
  } catch (e) {
    return {
      at: start,
      completedAt: timestamp(),
      url,
      status: 'Unavailable',
      fields: [],
      reason: e.message.slice(0, 140),
    };
  }
}
async function verifyPublication(data, session, fetchPublic) {
  const publication = approved(data, session);
  if (!publication) fail(422, 'Publish the selected guide before verifying it.');
  const { verifyGuide, verifyCalendar } = await import('../shared/readback.js');
  const prefix = appOrigin() + '/api/public/' + encodeURIComponent(data.id) + '/';
  const suffix = session ? '?session=' + encodeURIComponent(session) : '';
  const [guide, calendar] = await Promise.all([
    checkPublicOutput(
      'guide',
      prefix + 'guide' + suffix,
      (observed) => verifyGuide(data.id, publication, observed, session),
      fetchPublic,
    ),
    checkPublicOutput(
      'calendar',
      prefix + 'calendar.ics' + suffix,
      (observed) => verifyCalendar(data.id, publication, observed, session),
      fetchPublic,
    ),
  ]);
  return {
    id: randomUUID(),
    at: timestamp(),
    pilotScope: pilotScope(data),
    purpose:
      publication.purpose === 'pilot' &&
      pilotScope(data) &&
      publication.pilotScope === pilotScope(data) &&
      publication.publishedAt >= data.operations.enrollment.at
        ? 'pilot'
        : 'practice',
    session: session || null,
    edition: publication.edition,
    proposalId: publication.proposalId,
    correction: Boolean(
      publication.impact?.length || (publication.edition > 1 && publication.changes?.length),
    ),
    guide,
    calendar,
  };
}

export async function operationsMutation(original, op, input, deps = {}) {
  checkRevision(original, input);
  const data = structuredClone(original),
    started = timestamp();
  const ops = (data.operations ||= {});
  if (op === 'op-enroll') {
    if (typeof input.enable !== 'boolean') fail(422, 'Choose the workspace purpose.');
    const scope = eventScope(data);
    if (input.enable && (input.attested !== true || !scope))
      fail(422, 'Load your own event reference and confirm that you organize it.');
    if (input.enable ? Boolean(pilotScope(data)) : !ops.enrollment?.active) return original;
    ops.enrollment = { active: input.enable, at: started, scope };
    return update(
      data,
      op,
      input.enable
        ? 'Organizer enrolled this event for pilot reporting'
        : 'Organizer switched this workspace to practice',
    );
  }
  if (op === 'op-share') {
    if (input.enable === false) {
      delete ops.summary;
      return update(data, op, 'Shared audit summary withdrawn');
    }
    if (input.enable !== true) fail(422, 'Confirm sharing first.');
    const audit = data.audits?.find((a) => a.id === input.auditId);
    if (!audit) fail(422, 'Complete an audit and select it for sharing.');
    ops.summary = {
      auditId: audit.id,
      checkedAt: audit.at,
      sharedAt: started,
      revision: audit.revision,
      status: ['consistent', 'conflict', 'uncertain', 'unavailable'].includes(audit.status)
        ? audit.status
        : 'uncertain',
      counts: auditCounts(audit),
      elapsedMs: Number.isFinite(audit.elapsedMs) ? audit.elapsedMs : null,
    };
    return update(data, op, 'Shared a read-only audit summary');
  }
  if (op === 'op-handoff') {
    ops.handoff = prepareHandoff(data);
    return update(data, op, 'Drafted external publisher handoff', [
      step(22, 'compose-from-publication', started, 'Draft', [
        ops.handoff.listingId,
        ops.handoff.referenceId,
      ]),
    ]);
  }
  if (op === 'op-contact' || op === 'op-recheck') {
    const handoff = ops.handoff;
    if (!handoff) fail(422, 'Prepare a publisher handoff first.');
    if (op === 'op-contact') {
      if (handoff.proposalId !== data.published?.proposalId)
        fail(409, 'A new edition exists. Prepare a new handoff.');
      if (input.attested !== true || handoff.state !== 'Draft')
        fail(422, 'Confirm that you contacted this publisher about the draft.');
      handoff.state = 'Contact reported by organizer';
      handoff.contactedAt = started;
    } else {
      handoff.check = await recheck(data, handoff, deps.readSource || importUrl);
      if (handoff.check.result === 'Observed match') {
        handoff.state = 'Resolution observed';
        handoff.resolvedAt = handoff.check.observedAt;
      } else {
        handoff.state = handoff.contactedAt ? 'Contact reported by organizer' : 'Draft';
        delete handoff.resolvedAt;
      }
    }
    return update(
      data,
      op,
      op === 'op-contact' ? 'Organizer reported publisher contact' : 'Rechecked publisher handoff',
      [
        step(
          op === 'op-contact' ? 22 : 21,
          op === 'op-contact' ? 'organizer-attestation' : 'read-supported-listing',
          started,
          handoff.check?.result || handoff.state,
          [handoff.id],
        ),
      ],
    );
  }
  if (op === 'op-verify') {
    if (input.session != null && (typeof input.session !== 'string' || input.session.length > 128))
      fail(422, 'Choose a valid session.');
    const proof = await verifyPublication(data, input.session || null, deps.fetchPublic || fetch);
    ops.proofs = cap(ops.proofs, proof, 60);
    return update(data, op, 'Checked the published guide and calendar', [
      step(
        19,
        'GET public guide',
        proof.guide.at,
        proof.guide.status,
        [proof.id],
        proof.guide.completedAt,
      ),
      step(
        20,
        'GET public calendar',
        proof.calendar.at,
        proof.calendar.status,
        [proof.id],
        proof.calendar.completedAt,
      ),
    ]);
  }
  if (op === 'op-feedback') {
    if (
      !['feedback-release', 'repeat-request', 'paid-pilot', 'completed-pilot'].includes(
        input.kind,
      ) ||
      input.attested !== true ||
      auditPurpose(data) !== 'pilot'
    )
      fail(422, 'Enroll your own event and confirm the feedback evidence.');
    const feedback = {
      id: randomUUID(),
      at: started,
      purpose: 'pilot',
      pilotScope: pilotScope(data),
      kind: input.kind,
      note: text(input.note, 600, 'the actual feedback'),
      reference: text(input.reference, 300, 'a private evidence reference'),
    };
    if (input.kind === 'completed-pilot') {
      const audit = data.audits?.find(
        (a) =>
          a.id === input.auditId && a.purpose === 'pilot' && a.pilotScope === feedback.pilotScope,
      );
      if (!audit) fail(422, 'Choose a completed real-event audit for this pilot record.');
      feedback.auditId = audit.id;
    }
    if (input.kind === 'feedback-release') {
      if (!/^[a-f0-9]{40}$/i.test(input.commit || ''))
        fail(422, 'Enter the full published Git commit SHA.');
      const sha = input.commit.toLowerCase();
      try {
        const response = await (deps.fetchPublic || fetch)(REPO + '/commits/' + sha, {
          headers: { 'User-Agent': 'EventProof-pilot-report' },
          redirect: 'error',
          signal: AbortSignal.timeout(6000),
        });
        if (!response.ok || (await response.json()).sha !== sha) throw Error();
      } catch {
        fail(422, 'Could not verify that commit in the public EventProof repository.');
      }
      feedback.commit = sha;
    }
    if (
      ops.feedback?.some(
        (f) =>
          f.pilotScope === feedback.pilotScope &&
          f.kind === feedback.kind &&
          f.note === feedback.note &&
          f.reference === feedback.reference &&
          f.commit === feedback.commit,
      )
    )
      return original;
    ops.feedback = cap(ops.feedback, feedback, 100);
    return update(data, op, 'Organizer recorded documented pilot feedback', [
      step(24, 'record-feedback-evidence', started, feedback.kind, [feedback.id]),
    ]);
  }
  fail(404, 'Unknown operations action.');
}
