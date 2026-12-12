import { compare } from './evidence.js';
import { identityConfirmed } from './sources.js';
import { auditCase } from './audits.js';

export function publicFields(source) {
  return Object.fromEntries(
    Object.entries(source.claims)
      .filter(([, claim]) => claim.key && !claim.ambiguous)
      .map(([field, claim]) => [field, claim.value]),
  );
}

function scout(source, role) {
  return {
    role,
    kind: source.kind,
    observed: source.observed,
    status: source.error ? 'Read failed' : 'Observed',
    usableClaims: Object.keys(publicFields(source)).length,
  };
}

export function publicationBlocker(data) {
  if (data.official.error)
    return 'The organizer reference could not be refreshed. Replace or refresh it before drafting.';
  const facts = publicFields(data.official);
  const missing = ['event', 'venue', 'date'].filter((field) => !facts[field]);
  return missing.length
    ? 'Supply an unambiguous organizer value for ' + missing.join(', ') + '.'
    : null;
}

function coordinate(data, findings) {
  const blocker = publicationBlocker(data);
  if (blocker) return { action: 'sources', label: 'Edit sources', reason: blocker };
  if (data.proposal) {
    if (data.proposal.base === data.revision)
      return {
        action: 'inspect',
        label: 'Inspect draft',
        reason: 'The draft uses the current revision. Review its details before approving.',
      };
    return {
      action: 'prepare',
      label: 'Prepare fresh correction',
      reason:
        'The workspace changed after drafting. Rebuild the proposal from the latest evidence.',
    };
  }
  const current = publicFields(data.official);
  if (
    data.published &&
    Object.keys(current).length === Object.keys(data.published.facts).length &&
    Object.entries(current).every(([key, value]) => data.published.facts[key] === value)
  ) {
    return {
      action: 'verify',
      label: 'Check published outputs',
      reason: 'The published facts match the reference. Read back the public guide and calendar.',
    };
  }
  const conflicts = findings.filter((f) => f.status === 'conflict').map((f) => f.field);
  return {
    action: 'prepare',
    label: 'Prepare correction',
    reason: conflicts.length
      ? 'Review a draft covering the disputed fields: ' + conflicts.join(', ') + '.'
      : findings.some((f) => f.reason === 'Event identity needs confirmation')
        ? 'Confirm that both records describe the same edition before acting on the comparison. The organizer reference can supply a standalone arrival guide.'
        : 'The organizer has sufficient evidence to draft an arrival guide.',
  };
}

// The scout inspects stored evidence. External network refresh is a separate organizer action.
export function runReview(data) {
  const sources = [
    scout(data.official, 'Organizer reference'),
    scout(data.listing, 'Compared listing'),
  ];
  const findings = compare(data.official, data.listing, data.aliases, identityConfirmed(data));
  return {
    revision: data.revision,
    checkedAt: new Date().toISOString(),
    sources,
    findings: findings.map(({ field, status, reason }) => ({ field, status, reason })),
    decision: coordinate(data, findings),
    run: auditCase(data),
  };
}
