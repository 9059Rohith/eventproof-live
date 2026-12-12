import { randomUUID } from 'node:crypto';
import { runReview } from './agents.js';
import { obsId } from './sources.js';
import { pilotReport } from './operations.js';
import { listPublishedSessions } from './sessions.js';
import { fail } from './workflow.js';
import { roleNames } from '../shared/roles.js';
import { claimModelBudget, composeAnswer, interpretQuestion } from './assistant-model.js';
export { claimModelBudget };
const routes = {
  gmail: /\bgmail\b|\binbox\b|\bemail\b/,
  whatsapp: /whats\s?app/,
  workflow: /\b(?:demonstrat\w*|demo|workflow|orchestrat\w*)\b|all (?:24|agents)/,
  pilot: /\b(pilot|adoption|users|usage|attendance|metrics|traffic)\b/,
  indoor: /\b(halls?|floors?|on[- ]site|already (?:at|inside)|which room|inside the venue)\b/,
  session: /\b(workshop|session|speaker|talk|track|sessionize)s?\b/,
  publication: /\b(publish\w*|approv\w*|calendar|public guide|readback|verify outputs)\b/,
  venue: /\b(venue|where|entrance|room|location|directions|address|destination|building)\b/,
  time: /\b(when|date|time|start|breakfast|doors|hour)\b/,
  sources:
    /\b(sources?|citations?|references?|excerpts?|observations?|freshness|evidence|links?)\b/,
  audit:
    /\b(issues?|tasks?|compare|comparison|conflicts?|mismatch|disagree\w*|audit|risks?|summary|summari[sz]e|priorit\w*|next|pending|overdue)\b/,
};
export function routeQuestion(question, previous) {
  const q = String(question).trim().toLowerCase();
  return (
    Object.entries(routes).find(([, pattern]) => pattern.test(q))?.[0] ||
    (/\b(that|it|again|more|those|explain why|why so)\b/.test(q) && Object.hasOwn(routes, previous)
      ? previous
      : 'help')
  );
}
const stamp = () => new Date().toISOString();
function sourceRefs(data) {
  return ['official', 'listing'].map((side) => ({
    side,
    label: side === 'official' ? 'Organizer reference' : 'Compared listing',
    id: obsId(data[side]),
    kind: data[side].kind,
    observed: data[side].observed,
    url: data[side].url || null,
  }));
}
const record = (tool, startedAt, result) => ({
  tool,
  startedAt,
  finishedAt: stamp(),
  result,
  status: 'complete',
});
async function ground(data, route, mailQuery, fetchMail, question) {
  const startedAt = stamp();
  if (route === 'gmail') {
    if (!mailQuery)
      return {
        answer:
          'Connect Gmail in Integrations, then type “Gmail: your search terms” here to read the five most recent matching message snippets.',
        destination: 'Integrations',
      };
    const messages = await fetchMail(data.id, mailQuery);
    return {
      answer: messages.length
        ? messages
            .map((m) => '**' + m.subject + '**\n' + m.from + ' · ' + m.date + '\n' + m.snippet)
            .join('\n\n')
        : 'Gmail returned no messages for this search.',
      trace: [record('Search authorized Gmail mailbox', startedAt, { matches: messages.length })],
      destination: 'Integrations',
    };
  }
  if (route === 'whatsapp')
    return {
      answer:
        'WhatsApp can answer an incoming guest question with an approved public destination, start time and guide link. Open Integrations to inspect the configuration for this workspace.',
      destination: 'Integrations',
    };
  if (route === 'workflow')
    return {
      answer:
        'Run a practice audit on the archived Bengaluru evidence. For the full event, session and poster journey, open Workflow studio and review the practice publication scope.',
      destination: 'Workflow studio',
      practice: true,
    };
  if (route === 'help')
    return {
      answer:
        'I can check the saved sources, compare venues and times, inspect session publications, report pilot actions or start a practice audit. What would you like to check?',
      destination: 'Agent directory',
    };
  if (route === 'pilot') {
    const report = await pilotReport(data),
      c = report.counts;
    return {
      answer:
        '**Recorded pilot activity**\n- Eligible audits: ' +
        c.realAudits +
        '\n- Independently verified corrections: ' +
        c.verifiedCorrections +
        '\n- Consented directions actions: ' +
        c.directions +
        '\n- Consented calendar actions: ' +
        c.calendars +
        '\n\nThese are retained records for this event. Attendance and arrival require separate evidence.',
      trace: [report.trace].flat().filter(Boolean),
      destination: 'Operations',
    };
  }
  if (route === 'indoor') {
    const p = data.published;
    const notes = (data.notices || []).filter((n) => n.edition === p?.edition);
    const lines = [
      ...notes.map((n) => n.activity + ' · ' + (n.room || 'Hall unconfirmed') + ' · ' + n.message),
      ...listPublishedSessions(data).map((s) => s.title + ' · ' + (s.room || 'Room unconfirmed')),
    ];
    if (p?.facts.room) lines.unshift('Event room · ' + p.facts.room);
    return {
      answer: lines.length
        ? lines.join('\n')
        : 'The organizer has not confirmed a hall for this activity. Ask the event organizer before choosing a room.',
      trace: [
        {
          ...record('Read published on-site instructions', startedAt, { activities: lines.length }),
          role: 23,
        },
      ],
    };
  }
  if (route === 'session') {
    const sessions = listPublishedSessions(data),
      list = sessions
        .slice(0, 8)
        .map((s) => '- ' + (s.title || s.label || s.id) + ' · ' + (s.room || s.id));
    return {
      answer: sessions.length
        ? '**Published workshops**\n' + list.join('\n')
        : 'This workspace has no published workshop edition. Open Sessions to import an authorized Sessionize schedule, select the session and review its room.',
      trace: [record('Read published session index', startedAt, { published: sessions.length })],
      destination: 'Sessions',
    };
  }
  if (route === 'publication') {
    const p = data.published,
      proof =
        p && data.operations?.proofs?.findLast((r) => !r.session && r.proposalId === p.proposalId);
    return {
      answer: p
        ? '**Published edition ' +
          p.edition +
          '**\n- Destination: ' +
          (p.facts.venue || 'unspecified') +
          '\n- Published: ' +
          p.publishedAt +
          '\n' +
          (proof
            ? 'Last independent check: guide ' +
              proof.guide.status +
              ', calendar ' +
              proof.calendar.status +
              ' at ' +
              proof.at +
              '.'
            : 'A recorded independent check for this edition is pending.')
        : 'The workspace has no approved public guide yet. In Evidence desk, compare the sources, prepare a correction and approve the reviewed edition.',
      trace: [
        record('Inspect approved edition and verification receipts', startedAt, {
          edition: p?.edition || null,
          receipt: proof?.id || null,
        }),
      ],
      destination: 'Evidence desk',
    };
  }
  const review = runReview(data),
    run = review.run,
    historical = [data.official, data.listing].some((s) => s.kind === 'snapshot');
  const refs = sourceRefs(data),
    fields =
      route === 'venue'
        ? [
            'venue',
            'building',
            'entrance',
            'room',
            'address',
            ...(routes.time.test(question.toLowerCase())
              ? ['date', 'doors', 'breakfast', 'start']
              : []),
          ]
        : route === 'time'
          ? ['date', 'doors', 'breakfast', 'start']
          : [];
  let answer;
  if (fields.length) {
    const lines = fields
      .filter((f) => data.official.claims[f] || data.listing.claims[f])
      .map(
        (f) =>
          '- **' +
          f +
          '** · organizer: ' +
          (data.official.claims[f]?.value || 'unspecified') +
          ' · compared: ' +
          (data.listing.claims[f]?.value || 'unspecified'),
      );
    answer =
      (historical ? '**Saved historical observations**' : '**Saved source observations**') +
      '\n' +
      (lines.join('\n') || 'Neither source supplies that information.') +
      '\n\n' +
      run.priority.reason;
  } else if (route === 'sources') {
    answer =
      refs
        .map(
          (s) =>
            '- **' +
            s.label +
            '** · ' +
            s.kind +
            ' · observed ' +
            (s.observed || 'time unavailable') +
            '\n  ' +
            (s.url || 'Supplied by the organizer'),
        )
        .join('\n') +
      '\n\nAudit status: ' +
      run.status +
      '.';
  } else {
    answer =
      '**' +
      (historical ? 'Archived evidence review' : 'Workspace evidence review') +
      '**\n' +
      run.priority.reason +
      (run.issues.length
        ? '\n' +
          run.issues
            .slice(0, 5)
            .map(
              (i) =>
                '- ' +
                i.field +
                ' (' +
                i.status +
                '): ' +
                (i.expected || 'unspecified') +
                ' / ' +
                (i.observed || 'unspecified'),
            )
            .join('\n')
        : '\nAll comparable fields agree.') +
      '\n\n' +
      review.decision.reason;
  }
  return {
    answer,
    trace: run.trace,
    destination: route === 'sources' ? 'Sources' : 'Evidence desk',
    sources: refs,
    runId: run.id,
  };
}

export async function answerQuestion(data, input, emit = () => {}, deps = {}) {
  const question = String(input.question || '').trim();
  if (!question || question.length > 2200) fail(422, 'Ask a question of 1–2,200 characters.');
  let route = routeQuestion(question, input.previousRoute);
  let routeIssue = null;
  emit({ type: 'stage', text: 'Routing your question', route });
  const startedAt = stamp();
  if (route === 'help' && input.hosted === true && process.env.OPENAI_API_KEY) {
    try {
      if (!(await (deps.budget || claimModelBudget)()))
        throw Error('Daily hosted answer budget reached.');
      route = await interpretQuestion(question, input.previousRoute, deps.fetch || fetch);
      emit({ type: 'stage', text: 'Reading selected workspace tool', route });
    } catch (error) {
      routeIssue =
        error.message === 'Daily hosted answer budget reached.'
          ? error.message
          : 'Hosted routing was unavailable.';
    }
  }
  const result = await ground(
    data,
    route,
    question.match(/^gmail\s*:\s*(.{1,256})$/i)?.[1],
    deps.fetchMail || (async () => fail(503, 'Gmail is not configured.')),
    question,
  );
  const trace = (result.trace || []).map((t) => ({
    role: t.role,
    name: roleNames[t.role] || t.tool,
    tool: t.tool,
    startedAt: t.startedAt,
    finishedAt: t.finishedAt,
    status: t.status || 'complete',
    evidenceRefs: t.evidenceRefs || [],
  }));
  let answer = result.answer,
    method = 'Local evidence tools',
    providerIssue = routeIssue;
  emit({ type: 'tools', trace });
  const useHosted =
    input.hosted === true &&
    ['audit', 'venue', 'time', 'sources', 'publication', 'session', 'pilot'].includes(route);
  if (useHosted && process.env.OPENAI_API_KEY) {
    try {
      if (!(await (deps.budget || claimModelBudget)()))
        throw Error('Daily hosted answer budget reached.');
      emit({ type: 'stage', text: 'OpenAI is composing from the tool results' });
      answer = await composeAnswer(question, result.answer, emit, deps.fetch || fetch);
      if (!answer) throw Error('The hosted response was empty.');
      method = 'OpenAI · ' + (process.env.EVENTPROOF_OPENAI_MODEL || 'gpt-4.1-mini');
    } catch (error) {
      answer = result.answer;
      providerIssue =
        error.message === 'Daily hosted answer budget reached.'
          ? error.message
          : 'Hosted composition was unavailable.';
      emit({ type: 'reset' });
    }
  } else if (useHosted) {
    providerIssue = 'Hosted composition is not configured.';
  }
  return {
    id: randomUUID(),
    route,
    answer,
    method,
    providerIssue,
    trace,
    sources: result.sources || [],
    destination: result.destination,
    practice: result.practice || false,
    runId: result.runId || null,
    startedAt,
    finishedAt: stamp(),
    revision: data.revision,
  };
}
