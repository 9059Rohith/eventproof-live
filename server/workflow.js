import { randomUUID, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import {
  seedSources,
  observation,
  importUrl,
  safeUrl,
  obsId,
  identityConfirmed,
} from './sources.js';
import { auditCase, retainAudit, rememberSources, fieldChanges, traceStep } from './audits.js';
import { compare, keyFor, sameIdentity, aliasScope } from './evidence.js';
import { publicFields, publicationBlocker } from './agents.js';

export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const fail = (status, message) => {
  throw new Problem(status, message);
};
const digest = (token) => createHash('sha256').update(token).digest('hex');
export function createCase() {
  const token = randomBytes(32).toString('base64url'),
    now = new Date().toISOString();
  return {
    token,
    data: {
      id: randomUUID(),
      owner: digest(token),
      revision: 1,
      created: now,
      ...seedSources(),
      aliases: [],
      proposal: null,
      published: null,
      history: [{ at: now, action: 'Workspace opened with archived evidence', revision: 1 }],
    },
  };
}
export function authorized(data, token) {
  return (
    typeof token === 'string' &&
    token.length === 43 &&
    timingSafeEqual(Buffer.from(data.owner, 'hex'), Buffer.from(digest(token), 'hex'))
  );
}
export function desk(data) {
  const { owner, observationRecords, ...safe } = data;
  const findings = compare(data.official, data.listing, data.aliases, identityConfirmed(data));
  let externalCheck = null;
  if (data.published) {
    const observedRef =
      data.observationRecords?.[data.published.observations?.official] || data.official;
    const comparable =
      sameIdentity(observedRef, data.listing) ||
      (obsId(observedRef) === obsId(data.official) && identityConfirmed(data));
    const fields = Object.entries(data.published.facts).map(([field, expected]) => {
      const claim = data.listing.claims[field];
      const status = data.listing.error
        ? 'Unable to verify'
        : !comparable || !claim?.key || claim.ambiguous
          ? 'Needs review'
          : claim.key === keyFor(field, expected)
            ? 'Matches'
            : 'Differs';
      return { field, expected, observed: claim?.value || null, status };
    });
    const status = data.listing.error
      ? 'Unable to verify'
      : data.listing.kind !== 'live'
        ? 'Supplied observation only'
        : observedRef.url && observedRef.url === data.listing.url
          ? 'Same publisher URL'
          : !comparable
            ? 'Event identity needs review'
            : fields.some((f) => f.status === 'Differs')
              ? 'Still conflicts'
              : fields.some((f) => f.status === 'Needs review')
                ? 'Needs review'
                : 'Observed match';
    externalCheck = { status, fields, observedAt: data.listing.observed };
  }
  return {
    ...safe,
    findings,
    externalCheck,
    sourceFresh: !data.official.error && !data.listing.error,
  };
}
function log(data, message) {
  data.revision++;
  data.history = [
    ...data.history,
    { at: new Date().toISOString(), action: message, revision: data.revision },
  ].slice(-60);
  return data;
}
export function checkRevision(data, input) {
  if (input.revision !== data.revision)
    fail(409, 'This workspace changed. Reload it and review the current evidence.');
}
async function readInput(input) {
  try {
    if (input.mode === 'url') return await importUrl(input.url);
    if (!['paste', 'ocr'].includes(input.mode)) fail(400, 'Select a supported evidence type.');
    const source = observation(input.text, input.mode);
    if (input.mode === 'ocr' && input.artifact) {
      const a = input.artifact;
      if (
        typeof a.name !== 'string' ||
        !/^[0-9a-f]{64}$/i.test(a.sha256 || '') ||
        typeof a.originalText !== 'string' ||
        a.originalText.length > 12000 ||
        !Array.isArray(a.lowConfidence)
      )
        fail(422, 'Invalid OCR provenance.');
      source.artifact = {
        name: a.name.slice(0, 160),
        sha256: a.sha256,
        method: String(a.method || '').slice(0, 80),
        originalText: a.originalText,
        lowConfidence: a.lowConfidence.slice(0, 100).map((l) => ({
          line: Number(l.line),
          text: String(l.text || '').slice(0, 500),
          confidence: Number(l.confidence),
        })),
      };
    }
    return source;
  } catch (e) {
    throw new Problem(422, e.message);
  }
}
export async function mutate(original, op, input) {
  if (op.startsWith('session-'))
    return (await import('./sessions.js')).sessionOperation(original, op, input);
  if (op.startsWith('op-'))
    return (await import('./operations.js')).operationsMutation(original, op, input);
  const data = structuredClone(original);
  const at = new Date().toISOString(),
    start = performance.now();
  const refs = () => [obsId(data.official), obsId(data.listing)];
  function action(role, tool, result) {
    data.actionTrace = [
      ...(data.actionTrace || []),
      traceStep(role, tool, at, result, refs()),
    ].slice(-60);
  }
  if (
    op === 'approve' &&
    data.published?.proposalId &&
    input.proposalId === data.published.proposalId
  )
    return original;
  checkRevision(data, input);
  if (op === 'notice-publish') {
    const { makeNotice } = await import('./notices.js');
    data.notices = makeNotice(data, input);
    return log(data, 'Organizer published on-site instructions');
  }
  // Bind legacy aliases to the original event before a source can be replaced.
  data.aliases = (data.aliases || []).map((pair) =>
    pair.length === 2 ? [...pair, aliasScope(data.official)] : pair,
  );
  if (op === 'intake') {
    if (!input.official || !input.listing)
      fail(422, 'Provide an organizer source and a compared source.');
    const trace = [];
    const sources = await Promise.all(
      ['official', 'listing'].map(async (side) => {
        const startedAt = new Date().toISOString();
        const source = await readInput(input[side]).catch((error) => {
          throw new Problem(
            error.status || 422,
            (side === 'official' ? 'Organizer reference' : 'Compared source') +
              ' — ' +
              error.message,
          );
        });
        if (source.kind === 'live')
          trace.push(
            traceStep(
              21,
              'fetch supplied event URL',
              startedAt,
              { side, url: source.url, observed: source.observed },
              [obsId(source)],
            ),
          );
        return source;
      }),
    );
    [data.official, data.listing] = sources;
    const { auditPurpose, pilotScope } = await import('./operations.js');
    const run = auditCase(data, {
      at,
      revision: data.revision + 1,
      trace,
      purpose: auditPurpose(data),
      pilotScope: pilotScope(data),
      elapsedMs: performance.now() - start,
    });
    retainAudit(data, run);
    return log(data, 'Checked two organizer-selected sources');
  }
  if (op === 'source') {
    if (!['official', 'listing'].includes(input.side)) fail(400, 'Choose a source.');
    data[input.side] = await readInput(input);
    return log(
      data,
      (input.side === 'official' ? 'Organizer reference' : 'Compared listing') + ' updated',
    );
  }
  if (op === 'refresh') {
    const trace = [];
    await Promise.all(
      ['official', 'listing'].map(async (side) => {
        const previous = data[side];
        if (!previous.url) return;
        const startedAt = new Date().toISOString();
        try {
          data[side] = await importUrl(safeUrl(previous.requestedUrl || previous.url));
          trace.push(
            traceStep(
              21,
              'read public publisher',
              startedAt,
              { side, url: data[side].url, observed: data[side].observed },
              [obsId(data[side])],
            ),
          );
        } catch (e) {
          data[side] = {
            ...previous,
            error: { at: new Date().toISOString(), message: e.message.slice(0, 220) },
          };
          trace.push(
            traceStep(
              21,
              'read public publisher',
              startedAt,
              { side, lastSuccessfulRead: previous.observed, error: data[side].error.message },
              [obsId(previous)],
              'failed',
            ),
          );
        }
      }),
    );
    const { auditPurpose, pilotScope } = await import('./operations.js');
    const run = auditCase(data, {
      at,
      revision: data.revision + 1,
      trace,
      purpose: auditPurpose(data),
      pilotScope: pilotScope(data),
      elapsedMs: performance.now() - start,
    });
    retainAudit(data, run);
    return log(data, 'Sources rechecked; pasted evidence retained as supplied');
  }
  if (op === 'identity') {
    if (
      !data.official.claims.event?.key ||
      !data.listing.claims.event?.key ||
      data.official.claims.event.ambiguous ||
      data.listing.claims.event.ambiguous
    )
      fail(422, 'Provide one clear event name on each source.');
    data.identity = { official: obsId(data.official), listing: obsId(data.listing), at };
    return log(data, 'Organizer confirmed the event identity for these observations');
  }
  if (op === 'alias') {
    const x = data.official.claims.venue?.value,
      y = data.listing.claims.venue?.value;
    if (!x || !y || x === y || data.aliases.length >= 30)
      fail(422, 'Two distinct named venues are required, with up to 30 saved aliases.');
    const venueFinding = compare(
      data.official,
      data.listing,
      data.aliases,
      identityConfirmed(data),
    ).find((f) => f.field === 'venue');
    if (venueFinding?.status !== 'conflict')
      fail(422, 'Confirm event identity and a distinct, unambiguous venue on both sources.');
    data.aliases.push([x, y, aliasScope(data.official)]);
    return log(data, 'Organizer confirmed venue alias');
  }
  if (op === 'propose') {
    const blocker = publicationBlocker(data);
    if (blocker) fail(422, blocker);
    const facts = publicFields(data.official);
    const issues = compare(
      data.official,
      data.listing,
      data.aliases,
      identityConfirmed(data),
    ).filter((f) => f.status === 'conflict');
    const lines = Object.entries(facts).map(
      ([k, v]) => k.charAt(0).toUpperCase() + k.slice(1) + ': ' + v,
    );
    data.proposal = {
      id: randomUUID(),
      observations: { official: obsId(data.official), listing: obsId(data.listing) },
      changes: fieldChanges(data.published?.facts || {}, facts),
      base: data.revision + 1,
      facts,
      dateKey: data.official.claims.date.key,
      correction: lines.join('\n'),
      impact: issues.map((f) => f.field),
      external: issues.length ? 'Request review from the listing owner' : 'Review source coverage',
    };
    action(16, 'draft event correction', {
      proposal: data.proposal.id,
      changedFields: data.proposal.changes.map((x) => x.field),
    });
    rememberSources(data);
    return log(data, 'Correction prepared for approval');
  }
  if (op === 'approve') {
    const p = data.proposal;
    if (!p || p.id !== input.proposalId || p.base !== data.revision)
      fail(409, 'This proposal is stale. Prepare a new correction using the latest evidence.');
    if (
      p.observations &&
      (p.observations.official !== obsId(data.official) ||
        p.observations.listing !== obsId(data.listing))
    )
      fail(409, 'The source observations changed. Prepare a new correction.');
    action(17, 'validate approval', { proposal: p.id, revision: data.revision });
    const { auditPurpose, pilotScope } = await import('./operations.js');
    data.published = {
      proposalId: p.id,
      edition: (data.published?.edition || 0) + 1,
      publishedAt: new Date().toISOString(),
      facts: p.facts,
      date: p.dateKey,
      correction: p.correction,
      observations: p.observations,
      impact: p.impact,
      changes: p.changes || [],
      purpose: auditPurpose(data),
      pilotScope: pilotScope(data),
    };
    data.proposal = null;
    action(18, 'publish event edition', { proposal: p.id, edition: data.published.edition });
    return log(data, 'Arrival guide and calendar published');
  }
  fail(404, 'Unknown workspace action.');
}
