import { request } from './client.js';
import { recoveryDecision } from './attendee.js';
import { makePlan, runGraph, scenarios } from '../shared/studioPlan.js';

export const briefingLine = '📍 *Venue:* AI House, OJone, Marathahalli';
const sourceURL = 'https://sessionize.com/api/v2/svi82w6c/view/All';
const conference =
  'Event: KubeCon + CloudNativeCon North America 2026\nVenue: Salt Palace Convention Center, Salt Lake City\nDate: 2026-11-09\nSource: https://events.linuxfoundation.org/kubecon-cloudnativecon-north-america/program/schedule/';
const active = new Map(),
  memory = new Map();
const keyFor = (id) => 'eventproof.studio.runs.v1.' + id;
const notify = (id) =>
  window.dispatchEvent(new CustomEvent('eventproof-studio-update', { detail: id }));
export function studioHistory(parentId) {
  let stored = [];
  try {
    stored = JSON.parse(localStorage.getItem(keyFor(parentId)) || '[]');
  } catch {}
  const merged = new Map();
  for (const run of [...(Array.isArray(stored) ? stored : []), ...(memory.get(parentId) || [])]) {
    if (!run?.id || !Array.isArray(run.steps)) continue;
    const old = merged.get(run.id);
    if (!old || (old.updatedAt || old.startedAt) <= (run.updatedAt || run.startedAt)) {
      merged.set(run.id, run);
    }
  }
  return [...merged.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 16);
}
function save(parentId, run) {
  run.updatedAt = new Date().toISOString();
  const recent = [run, ...studioHistory(parentId).filter((r) => r.id !== run.id)].slice(0, 16);
  const copy = structuredClone(recent);
  memory.set(parentId, copy);
  try {
    localStorage.setItem(keyFor(parentId), JSON.stringify(copy));
  } catch {}
  notify(parentId);
}
export function studioControl(parentId, action) {
  const control = active.get(parentId);
  if (!control) return false;
  if (action === 'pause') control.paused = true;
  if (action === 'resume') control.paused = false;
  if (action === 'stop') {
    control.paused = false;
    control.cancelled = true;
  }
  control.wake?.();
  control.wake = null;
  control.onChange();
  return true;
}
export function studioActive(parentId, runId) {
  const current = active.get(parentId);
  return Boolean(current && (!runId || current.runId === runId));
}
function printable(result) {
  // Bound long excerpts before keeping the trace on this device.
  const value = JSON.stringify(result);
  return value?.length > 3500 ? value.slice(0, 3500) + '…' : result;
}
function results(records, summary, details, failed = false) {
  return {
    records: records.map((r) => ({ ...r, result: printable(r.result) })),
    summary,
    details: printable(details),
    failed,
  };
}
async function newCase() {
  const { workspace, token } = await request('cases', { method: 'POST', body: '{}' });
  return {
    desk: workspace,
    async op(action, values = {}, write = true) {
      const result = await request('cases/' + this.desk.id + '/' + action, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        body: JSON.stringify({ revision: this.desk.revision, ...values }),
      });
      if (write) this.desk = result;
      return result;
    },
    report() {
      return request('cases/' + this.desk.id + '/report', {
        headers: { Authorization: 'Bearer ' + token },
      });
    },
  };
}
function createExecutor(options, run) {
  const cases = new Map();
  const caseFor = (name) => {
    if (!cases.has(name)) cases.set(name, newCase());
    return cases.get(name);
  };
  return async (stage) => {
    if (stage.id === 'audit') {
      const c = await caseFor('venue');
      if (options.referenceText && !run.steps.some((s) => s.id === 'publish'))
        await c.op('source', { side: 'official', mode: 'paste', text: options.referenceText });
      if (options.text && !run.steps.some((s) => s.id === 'publish')) {
        await c.op('source', { side: 'listing', mode: 'paste', text: options.text });
      }
      const { run: a } = await c.op('review', {}, false);
      return results(a.trace, a.priority.reason, {
        runId: a.id,
        status: a.status,
        issues: a.issues,
        questions: a.questions,
      });
    }
    if (stage.id === 'poster') {
      const start = new Date().toISOString();
      let file = options.file;
      if (!file) {
        const response = await fetch('/studio/project-poster.webp');
        if (!response.ok) throw Error('The project poster could not be fetched.');
        file = new File([await response.blob()], 'EventProof project poster.webp', {
          type: 'image/webp',
        });
      }
      const { readPoster } = await import('./ocr.js');
      const artifact = await readPoster(file);
      // The project poster demonstrates OCR only. No poster claim becomes a published event fact.
      const c = await caseFor('poster');
      await c.op('source', { side: 'listing', mode: 'ocr', text: artifact.originalText, artifact });
      const { run: a } = await c.op('review', {}, false);
      const records = a.trace.filter((r) => r.role === 5);
      if (!records.length) throw Error('The audit returned no poster observation.');
      return results(
        records,
        artifact.name + ' · ' + artifact.originalText.length + ' characters read.',
        {
          ocrStartedAt: start,
          source: artifact.name,
          sha256: artifact.sha256,
          transcript: artifact.originalText,
          uncertainLines: artifact.lowConfidence,
        },
      );
    }
    if (stage.id === 'announcement') {
      const c = await caseFor('announcement');
      await c.op('source', { side: 'listing', mode: 'paste', text: options.text || briefingLine });
      const { run: a } = await c.op('review', {}, false);
      return results(
        a.trace.filter((r) => r.role === 6),
        'Read the supplied announcement and checked event identity.',
        {
          wording: c.desk.listing.text,
          questions: a.questions,
          venue: c.desk.listing.claims.venue?.value,
        },
      );
    }
    if (stage.id === 'schedule') {
      const c = await caseFor('schedule');
      await c.op('source', { side: 'official', mode: 'paste', text: conference });
      const d = await c.op('session-import', { url: sourceURL, confirmEvent: true });
      return results(
        d.sessionRun.steps,
        'Read ' +
          d.schedule.sessions.length +
          ' sessions and ' +
          d.schedule.rooms.length +
          ' rooms.',
        {
          url: d.schedule.url,
          observationId: d.schedule.observationId,
          observed: d.schedule.observed,
        },
      );
    }
    if (stage.id === 'resolve') {
      const c = await caseFor('schedule'),
        schedule = c.desk.schedule;
      const id = options.sessionId?.trim() || '1304040';
      const row = schedule.sessions.find((s) => s.providerSessionId === id || s.id === id);
      if (!row) throw Error('Session ID ' + id + ' was absent from the observed schedule.');
      if (!row.roomId || !row.startsAt)
        throw Error('The selected session is missing a room or start.');
      const d = await c.op('session-propose', {
        sessionId: row.id,
        roomId: row.roomId,
        timezoneOffset: '-07:00',
        confirmEvent: true,
      });
      return results(
        d.sessionRun.steps,
        'Resolved ' + row.title + ' in ' + d.sessionDraft.facts.room + '.',
        {
          providerSessionId: row.providerSessionId,
          pointer: row.pointer,
          preview: d.sessionDraft.facts,
          offsetSource: d.sessionDraft.offsetOrigin,
        },
      );
    }
    if (stage.id === 'external') {
      const c = await caseFor('publishers');
      const d =
        options.officialUrl || options.listingUrl
          ? await c.op('intake', {
              official: { mode: 'url', url: options.officialUrl || 'https://luma.com/t1bhjc0d' },
              listing: {
                mode: 'url',
                url: options.listingUrl || 'https://palaner.com/events/luma-a41a412588',
              },
            })
          : await c.op('refresh');
      const a = d.audits.at(-1);
      return results(
        a.trace,
        a.priority.reason,
        { status: a.status, observations: a.observations },
        a.status === 'unavailable',
      );
    }
    const c = await caseFor('venue');
    if (stage.id === 'draft') {
      const d = await c.op('propose');
      return results(
        d.actionTrace.slice(-1),
        'Prepared ' + d.proposal.changes.length + ' proposed field changes.',
        {
          proposalId: d.proposal.id,
          observations: d.proposal.observations,
          changes: d.proposal.changes,
        },
      );
    }
    if (stage.id === 'publish') {
      // Only the seeded historical reference is eligible for one-click practice approval.
      const p = c.desk.proposal;
      if (
        !options.approvePractice ||
        c.desk.official.kind !== 'snapshot' ||
        p?.facts?.venue !== 'OJone'
      )
        throw Error('Approve the archived OJone practice edition explicitly before publication.');
      const d = await c.op('approve', { proposalId: p.id });
      run.publicGuide = '/guide/' + d.id;
      return results(
        d.actionTrace.slice(-2),
        'Published practice edition ' +
          d.published.edition +
          ' for ' +
          d.published.facts.venue +
          '.',
        {
          edition: d.published.edition,
          proposalId: p.id,
          guide: run.publicGuide,
          approved: d.published.facts,
        },
      );
    }
    if (stage.id === 'verify') {
      // Verification and the handoff both persist receipts. Give their writes a fixed order.
      const d = await c.op('op-verify');
      const proof = d.operations.proofs.at(-1);
      const failed = [proof.guide, proof.calendar].some((x) => x.status !== 'Verified');
      return results(
        d.operations.lastRun.steps,
        'Guide ' + proof.guide.status + ' · Calendar ' + proof.calendar.status + '.',
        { guide: proof.guide, calendar: proof.calendar },
        failed,
      );
    }
    if (stage.id === 'handoff') {
      const d = await c.op('op-handoff');
      const handoff = d.operations.handoff;
      return results(d.operations.lastRun.steps, 'Prepared the listing owner’s draft.', {
        state: handoff.state,
        text: handoff.text,
      });
    }
    if (stage.id === 'recover') {
      const guide = await request('public/' + c.desk.id + '/guide');
      const recovered = recoveryDecision(c.desk.id, null, guide);
      return results(
        [
          {
            role: 23,
            tool: recovered.tool,
            startedAt: stage.startedAt,
            finishedAt: recovered.at,
            evidenceRefs: [recovered.evidence],
            result: recovered.outcome,
            status: 'complete',
          },
        ],
        recovered.destination,
        recovered,
      );
    }
    if (stage.id === 'report') {
      const report = await c.report();
      return results(
        [report.trace],
        'Read the practice ledger. ' +
          report.counts.verifiedCorrections +
          ' qualifying pilot corrections.',
        report.counts,
      );
    }
    throw Error('Unknown execution stage.');
  };
}
const stageRoleIds = (steps) => [...new Set(steps.flatMap((s) => s.roles))];
/**
 * @param {import('../shared/studioPlan.js').StudioPlanOptions & {
 * parentId?:string, title?:string, approvePractice?:boolean, retryOf?:string,
 * file?:File, text?:string, referenceText?:string, sessionId?:string,
 * officialUrl?:string, listingUrl?:string, onUpdate?:(run:object)=>void
 * }} options
 */
export async function startStudioRun(options = {}) {
  const { scenario = 'all', parentId, roles, onUpdate, after = {} } = options;
  if (!parentId) throw Error('Open a workspace before running the studio.');
  if (active.has(parentId)) throw Error('A studio workflow is already running in this tab.');
  const steps = makePlan({ scenario, roles, after });
  if (steps.some((s) => s.id === 'publish') && options.approvePractice !== true)
    throw Error(
      'This workflow needs explicit approval to publish its separate OJone practice guide.',
    );
  const run = {
    id: crypto.randomUUID(),
    parentId,
    title: options.title || scenarios[scenario].label,
    scenario,
    status: 'running',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    steps,
    retryOf: options.retryOf || null,
    usesUpload: Boolean(options.file),
    inputs: Object.fromEntries(
      ['text', 'referenceText', 'officialUrl', 'listingUrl', 'sessionId']
        .filter((k) => options[k])
        .map((k) => [k, options[k]]),
    ),
    requestedRoles: roles || null,
    publicGuide: null,
  };
  const control = { runId: run.id, paused: false, cancelled: false };
  let detached = false;
  function interrupt(event) {
    if (event.persisted) return;
    detached = true;
    control.cancelled = true;
    control.paused = false;
    control.wake?.();
    run.status = 'interrupted';
    run.finishedAt = new Date().toISOString();
    const snapshot = structuredClone(run);
    for (const step of snapshot.steps) {
      if (step.status === 'running') step.status = 'interrupted';
      if (step.status === 'waiting') step.status = 'cancelled';
    }
    save(parentId, snapshot);
  }
  function changed() {
    if (detached) return;
    run.paused = control.paused;
    save(parentId, run);
    onUpdate?.(structuredClone(run));
  }
  control.onChange = changed;
  active.set(parentId, control);
  window.addEventListener('pagehide', interrupt);
  try {
    changed();
    await runGraph(steps, createExecutor(options, run), changed, control);
    const expectedRoles = roles || (scenario === 'all' ? stageRoleIds(steps) : []);
    const recorded = new Set(steps.flatMap((s) => s.records.map((r) => r.role)));
    run.missingRoles = expectedRoles.filter((id) => !recorded.has(id));
    run.status = control.cancelled
      ? 'cancelled'
      : steps.some((s) => s.status !== 'complete')
        ? 'failed'
        : run.missingRoles.length
          ? 'partial'
          : 'complete';
    if (run.status === 'partial')
      run.error = 'Supplied evidence did not activate roles ' + run.missingRoles.join(', ') + '.';
  } catch (err) {
    run.status = 'failed';
    run.error = err.message;
  } finally {
    window.removeEventListener('pagehide', interrupt);
    active.delete(parentId);
    run.finishedAt = new Date().toISOString();
    changed();
  }
  return run;
}
