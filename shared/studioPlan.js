import { roleNames } from './roles.js';

export const stagesOfWork = [
  'Collect evidence',
  'Interpret claims',
  'Decide and publish',
  'Verify and follow up',
];
const contracts = [
  [
    'Identify usable evidence and missing inputs.',
    'Two source observations',
    'Source types and required checks',
    'Intake classifier',
  ],
  [
    'Read facts attributed to the organizer.',
    'Organizer reference',
    'Observed fields, URL and time',
    'Reference inspector',
  ],
  [
    'Preserve the second publisher’s independent wording.',
    'Compared observation',
    'Source-specific fields and date',
    'Listing inspector',
  ],
  [
    'Import real rooms and sessions from the selected schedule.',
    'Sessionize All JSON endpoint',
    'Room IDs, session IDs and evidence paths',
    'Sessionize reader',
  ],
  [
    'Read an English poster image in this browser.',
    'PNG, JPEG or WebP',
    'OCR transcript, file digest and uncertain lines',
    'Tesseract English OCR',
  ],
  [
    'Extract arrival details from an exact announcement.',
    'Pasted announcement',
    'Field excerpts and entrance questions',
    'Announcement parser',
  ],
  [
    'Determine whether the sources refer to one event.',
    'Event titles and edition qualifiers',
    'Identity match or clarification',
    'Event identity comparison',
  ],
  [
    'Select a specific workshop and its observed room.',
    'Provider session ID and room',
    'Scoped selection and evidence ID',
    'Session resolver',
  ],
  [
    'Reconcile venue, room and arrival instructions.',
    'Location claims and confirmed aliases',
    'Comparison for each destination field',
    'Venue resolver',
  ],
  [
    'Keep doors, start and breakfast clocks separate.',
    'Date and time claims with offsets',
    'Activity-specific time comparison',
    'Clock normalizer',
  ],
  [
    'Check that each material claim has source wording.',
    'Saved excerpts and source text',
    'Unsupported claims or an empty list',
    'Excerpt verifier',
  ],
  [
    'Distinguish an old snapshot from a failed reread.',
    'Observation kind, failure and timestamp',
    'Last successful observation per source',
    'Freshness classifier',
  ],
  [
    'Identify which attendee instructions disagree.',
    'Comparable fields from both sources',
    'Conflicts, uncertainty and exact values',
    'Claim comparator',
  ],
  [
    'Identify which instructions and outputs would change.',
    'Field-level findings',
    'Affected scope and materials',
    'Impact mapper',
  ],
  [
    'Prioritize unresolved issues before attendees arrive.',
    'Issues and event date',
    'Priority field and rationale',
    'Audit planner',
  ],
  [
    'Prepare a correction grounded in the organizer reference.',
    'Reviewed facts and source IDs',
    'Draft, field changes and proposal ID',
    'Correction drafter',
  ],
  [
    'Validate approval against its specific revision.',
    'Proposal ID and revision',
    'Accepted approval or stale rejection',
    'Approval coordinator',
  ],
  [
    'Publish an approved practice edition.',
    'Accepted proposal and scope',
    'Stable attendee URL and edition',
    'Conditional publisher',
  ],
  [
    'Compare the independently fetched guide with the approved edition.',
    'Public guide and expected facts',
    'Expected and observed values',
    'Public guide GET',
  ],
  [
    'Inspect the calendar actually served to attendees.',
    'Published ICS and expected edition',
    'UID, sequence, start, title and location',
    'ICS parser',
  ],
  [
    'Read current supported publisher pages.',
    'Two supported public URLs',
    'Fresh observations or a read failure',
    'Bounded publisher fetch',
  ],
  [
    'Prepare a correction for the owner of an outside listing.',
    'Approved guide and a documented discrepancy',
    'Copyable handoff draft',
    'Handoff composer',
  ],
  [
    'Recover the destination from a guest-readable guide.',
    'Public attendee guide',
    'Confirmed destination and edition',
    'Attendee recovery resolver',
  ],
  [
    'Report attributable actions from the private usage ledger.',
    'Practice case or enrolled event scope',
    'Counts, scope and supporting record IDs',
    'Pilot ledger reader',
  ],
];
export const roleContracts = contracts.map(([description, input, output, tool], i) => ({
  id: i + 1,
  name: roleNames[i + 1],
  group: stagesOfWork[Math.floor(i / 6)],
  description,
  input,
  output,
  tool,
}));
const stage = (id, label, roles, deps = []) => ({ id, label, roles, deps });
export const stageDefinitions = [
  stage('audit', 'Compare archived venue claims', [1, 2, 3, 7, 9, 10, 11, 12, 13, 14, 15]),
  stage('poster', 'Read the project poster', [5]),
  stage('announcement', 'Inspect the organizer briefing', [6]),
  stage('schedule', 'Import the KubeCon schedule', [4]),
  stage('resolve', 'Resolve a scheduled session', [8], ['schedule']),
  stage('draft', 'Prepare the venue correction', [16], ['audit']),
  stage('publish', 'Approve and publish a practice edition', [17, 18], ['draft']),
  stage('verify', 'Read back guide and calendar', [19, 20], ['publish']),
  stage('external', 'Read today’s public listings', [21]),
  stage('handoff', 'Draft a publisher handoff', [22], ['publish']),
  stage('recover', 'Open the guest destination', [23], ['publish']),
  stage('report', 'Read the practice ledger', [24]),
];
const allStageIds = stageDefinitions.map((s) => s.id);
export const scenarios = {
  all: {
    label: 'All 24 specialists',
    description:
      'Trace a venue correction, OCR a project poster, parse the kickoff briefing and resolve a live KubeCon session in separate practice cases.',
    stages: allStageIds,
  },
  archive: {
    label: 'Correct an arrival guide',
    description:
      'Replay the archived OJone / Zo House discrepancy, publish an OJone practice edition and read the public outputs.',
    stages: ['audit', 'draft', 'publish', 'verify', 'handoff', 'recover', 'report'],
  },
  audit: {
    label: 'Inspect archived evidence',
    description: 'Compare the stored Bengaluru observations and inspect the decision trace.',
    stages: ['audit'],
  },
  live: {
    label: 'Check current listings',
    description: 'Fetch the two public Bengaluru pages now and compare what each currently says.',
    stages: ['external'],
  },
  schedule: {
    label: 'Trace a workshop',
    description:
      'Read the public KubeCon schedule and resolve its registration session by stable provider ID.',
    stages: ['schedule', 'resolve'],
  },
  poster: {
    label: 'Read a poster',
    description: 'Run local English OCR and inspect the original transcript and digest.',
    stages: ['poster'],
  },
};
/** @typedef {{scenario?: string, roles?: number[], after?: Record<string, string[]>}} StudioPlanOptions */
/** @param {StudioPlanOptions} options */
export function makePlan({ scenario = 'all', roles, after = {} } = {}) {
  if (!Object.hasOwn(scenarios, scenario)) throw Error('Unknown practice scenario.');
  if (
    roles &&
    (!Array.isArray(roles) ||
      !roles.length ||
      roles.some((r) => !Number.isInteger(r) || r < 1 || r > 24))
  )
    throw Error('Select a valid role.');
  const wanted = roles
    ? stageDefinitions.filter((s) => roles.some((r) => s.roles.includes(r))).map((s) => s.id)
    : scenarios[scenario].stages;
  const selected = new Set(),
    visiting = new Set();
  function visit(id) {
    if (visiting.has(id)) throw Error('Dependencies contain a cycle.');
    if (selected.has(id)) return;
    const def = stageDefinitions.find((s) => s.id === id);
    if (!def) throw Error('Unknown workflow stage.');
    visiting.add(id);
    for (const dep of [...def.deps, ...(after[id] || [])]) visit(dep);
    visiting.delete(id);
    selected.add(id);
  }
  wanted.forEach(visit);
  // Both tools update the same versioned case. Verify first and record the handoff afterwards.
  const sequence = { ...after };
  if (selected.has('verify') && selected.has('handoff'))
    sequence.handoff = [...(after.handoff || []), 'verify'];
  if (selected.has('publish') && selected.has('report'))
    sequence.report = [...(after.report || []), selected.has('handoff') ? 'handoff' : 'publish'];
  for (const [target, needs] of Object.entries(sequence)) {
    if (!selected.has(target)) continue;
    const seen = new Set();
    function reachesTarget(id) {
      if (id === target) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      const s = stageDefinitions.find((n) => n.id === id);
      return [...s.deps, ...(sequence[id] || [])].some(reachesTarget);
    }
    if (needs.some(reachesTarget)) throw Error('Dependencies contain a cycle.');
  }
  return stageDefinitions
    .filter((s) => selected.has(s.id))
    .map((s) => ({
      ...s,
      deps: [...new Set([...s.deps, ...(sequence[s.id] || [])])],
      status: 'waiting',
      records: [],
      summary: '',
      startedAt: null,
      finishedAt: null,
    }));
}

// Run ready stages concurrently. Their actual source/approval prerequisites come from the plan.
export async function runGraph(steps, execute, notify, control = {}) {
  const pending = new Map(steps.map((s) => [s.id, s]));
  const jobs = new Map();
  for (const s of steps) s.status = 'waiting';
  while (pending.size || jobs.size) {
    for (const [id, s] of pending) {
      const deps = s.deps.map((dep) => steps.find((x) => x.id === dep));
      if (deps.some((x) => !x || ['failed', 'blocked', 'cancelled'].includes(x.status))) {
        s.status = 'blocked';
        s.summary = 'A required stage did not complete.';
        pending.delete(id);
        notify();
        continue;
      }
      if (control.cancelled) {
        s.status = 'cancelled';
        pending.delete(id);
        notify();
        continue;
      }
      if (control.paused || !deps.every((x) => x.status === 'complete')) continue;
      pending.delete(id);
      s.startedAt = new Date().toISOString();
      s.status = 'running';
      notify();
      const job = Promise.resolve()
        .then(() => execute(s))
        .then(
          (result) => {
            Object.assign(s, result);
            s.status = result.failed ? 'failed' : 'complete';
          },
          (err) => {
            s.status = 'failed';
            s.summary = err.message || String(err);
          },
        )
        .finally(() => {
          s.finishedAt = new Date().toISOString();
          jobs.delete(id);
          notify();
        });
      jobs.set(id, job);
    }
    if (jobs.size) await Promise.race(jobs.values());
    else if (control.paused && pending.size)
      await new Promise((resolve) => {
        control.wake = resolve;
      });
    else if (
      pending.size &&
      ![...pending.values()].some((s) => s.deps.every((d) => !pending.has(d)))
    )
      throw Error('Unresolved workflow dependency.');
  }
}
