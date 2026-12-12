import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock3,
  FileSearch,
  GitBranch,
  MapPin,
  Pause,
  Play,
  Search,
  Settings2,
  ShieldCheck,
  Square,
  XCircle,
} from 'lucide-react';
import {
  makePlan,
  roleContracts,
  scenarios,
  stageDefinitions,
  stagesOfWork,
} from '../shared/studioPlan.js';
import {
  briefingLine,
  startStudioRun,
  studioActive,
  studioControl,
  studioHistory,
} from './studioRunner.js';
import './studio.css';

const pad = (n) => String(n).padStart(2, '0');
const clock = (v) =>
  v
    ? new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '—';
const elapsed = (a, b) => {
  const ms = Date.parse(b) - Date.parse(a);
  return Number.isFinite(ms)
    ? ms >= 1000
      ? (ms / 1000).toFixed(1) + ' s'
      : Math.max(0, ms) + ' ms'
    : '—';
};
const iconForGroup = [FileSearch, MapPin, GitBranch, ShieldCheck];
const roleArt = (id) => '/art/role-' + pad(id) + '.webp';
const classStatus = (s) => 'studio-state ' + (s || 'ready');
const textStatus = {
  complete: 'Completed',
  running: 'Running',
  failed: 'Failed',
  blocked: 'Blocked',
  cancelled: 'Stopped',
  interrupted: 'Interrupted',
  partial: 'Partial',
  waiting: 'Waiting',
  ready: 'Ready',
};
const stateIcon = {
  complete: CheckCircle2,
  running: Activity,
  failed: XCircle,
  blocked: Square,
  cancelled: Square,
  waiting: Clock3,
  ready: Circle,
};
function Status({ state = 'ready' }) {
  const Icon = stateIcon[state] || Circle;
  return (
    <span className={classStatus(state)}>
      <Icon size={13} />
      {textStatus[state] || state}
    </span>
  );
}
function useHistory(id) {
  const [runs, set] = useState(() => studioHistory(id));
  useEffect(() => {
    const refresh = () => set(studioHistory(id));
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('eventproof-studio-update', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('eventproof-studio-update', refresh);
    };
  }, [id]);
  return runs;
}
function traceFor(runs, id) {
  return runs.flatMap((run) =>
    run.steps.flatMap((s) =>
      (s.records || []).filter((r) => r.role === id).map((rec) => ({ rec, run, stage: s })),
    ),
  );
}
function inspect(value) {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}
function Receipt({ record }) {
  return (
    <details className="studio-receipt">
      <summary>
        <span>
          {pad(record.role)} · {roleContracts[record.role - 1]?.name}
        </span>
        <small>{elapsed(record.startedAt, record.finishedAt)}</small>
      </summary>
      <p>
        {record.tool} · {clock(record.startedAt)} – {clock(record.finishedAt)}
      </p>
      <pre>{inspect(record.result)}</pre>
      {record.evidenceRefs?.length > 0 && (
        <p className="studio-evidence">Evidence · {record.evidenceRefs.join(', ')}</p>
      )}
    </details>
  );
}
function Editor({ id, options, setOptions }) {
  const update = (key, value) => setOptions((p) => ({ ...p, [key]: value }));
  if (id === 5)
    return (
      <label>
        Poster image{' '}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => update('file', e.target.files?.[0])}
        />
        <small>Defaults to the EventProof project poster.</small>
      </label>
    );
  if (id === 6)
    return (
      <label>
        Announcement to inspect
        <textarea
          rows={3}
          maxLength={12000}
          value={options.text ?? briefingLine}
          onChange={(e) => update('text', e.target.value)}
        />
      </label>
    );
  if (id === 4 || id === 8)
    return (
      <div>
        <p className="studio-caption">
          KubeCon + CloudNativeCon North America 2026 · published Sessionize schedule
        </p>
        {id === 8 && (
          <label>
            Provider session ID
            <input
              maxLength={90}
              value={options.sessionId ?? '1304040'}
              onChange={(e) => update('sessionId', e.target.value)}
            />
          </label>
        )}
      </div>
    );
  if (id === 21)
    return (
      <div className="studio-editor-fields">
        <label>
          Organizer URL
          <input
            type="url"
            value={options.officialUrl ?? 'https://luma.com/t1bhjc0d'}
            onChange={(e) => update('officialUrl', e.target.value)}
          />
        </label>
        <label>
          Compared URL
          <input
            type="url"
            value={options.listingUrl ?? 'https://palaner.com/events/luma-a41a412588'}
            onChange={(e) => update('listingUrl', e.target.value)}
          />
        </label>
      </div>
    );
  if (id < 16)
    return (
      <label>
        {id === 2 ? 'Organizer reference override' : 'Compared announcement override'}
        <textarea
          rows={3}
          maxLength={12000}
          value={(id === 2 ? options.referenceText : options.text) || ''}
          placeholder="Leave empty to use the archived Bengaluru observation."
          onChange={(e) => update(id === 2 ? 'referenceText' : 'text', e.target.value)}
        />
      </label>
    );
  return (
    <p className="studio-caption">
      {id === 24
        ? 'Reads the new practice workspace’s ledger. Practice activity is excluded from participant totals.'
        : 'Uses the archived Bengaluru observations in a separate practice workspace. Publication targets OJone.'}
    </p>
  );
}
function Directory({ runs, onRun, pending }) {
  const hashRole = () => {
    const m = location.hash.match(/^#agent-directory\/(\d{1,2})$/);
    return m && roleContracts[Number(m[1]) - 1] ? Number(m[1]) : null;
  };
  const [selected, show] = useState(hashRole),
    [filter, group] = useState('All'),
    [query, search] = useState(''),
    [options, configure] = useState({}),
    [error, setError] = useState('');
  const item = roleContracts.find((r) => r.id === selected);
  useEffect(() => {
    const sync = () => show(hashRole());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const open = (id) => {
    show(id);
    configure({});
    setError('');
    history.replaceState(null, '', id ? '#agent-directory/' + id : '#agent-directory');
  };
  if (item) {
    const history = traceFor(runs, item.id);
    const needsPublish = makePlan({ roles: [item.id] }).some((s) => s.id === 'publish');
    const latest = runs.find((r) => r.requestedRoles?.includes(item.id));
    return (
      <section className="studio studio-profile">
        <button onClick={() => open(null)} className="studio-link">
          <ArrowLeft size={16} />
          All specialists
        </button>
        <header
          className="studio-profile-header"
          style={{
            backgroundImage:
              'linear-gradient(90deg, rgba(12,20,27,.94),rgba(12,20,27,.60)),url(' +
              roleArt(item.id) +
              ')',
          }}
        >
          <small>
            {item.group} / {pad(item.id)}
          </small>
          <h2>{item.name}</h2>
          <p>{item.description}</p>
        </header>
        <div className="studio-profile-grid">
          <section className="studio-pane">
            <h3>Execution contract</h3>
            <dl className="studio-contract">
              {[
                ['Input', item.input],
                ['Tool', item.tool],
                ['Output', item.output],
              ].map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </React.Fragment>
              ))}
            </dl>
          </section>
          <form
            className="studio-pane"
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              try {
                await onRun({
                  roles: [item.id],
                  title: item.name,
                  approvePractice: needsPublish,
                  ...options,
                });
              } catch (e) {
                setError(e.message);
              }
            }}
          >
            <h3>Run this specialist</h3>
            <Editor id={item.id} options={options} setOptions={configure} />
            {needsPublish && (
              <p className="studio-caption">
                This action approves and publishes the separate OJone practice guide.
              </p>
            )}
            <button className="primary" disabled={pending}>
              <Play size={15} />
              {needsPublish ? 'Publish practice guide and run specialist' : 'Run specialist'}
            </button>
            {error && <p role="alert">{error}</p>}
          </form>
        </div>
        {latest && <RunDetail run={latest} compact />}
        <section className="studio-pane">
          <h3>
            Specialist history <small>{history.length}</small>
          </h3>
          {history.length ? (
            history.slice(0, 8).map(({ rec, run }, i) => (
              <div key={run.id + i}>
                <small>
                  {run.title} · {new Date(rec.startedAt).toLocaleString()}
                </small>
                <Receipt record={rec} />
              </div>
            ))
          ) : (
            <p>No stored execution for this specialist in this browser workspace.</p>
          )}
        </section>
      </section>
    );
  }
  const filtered = roleContracts.filter(
    (r) =>
      (filter === 'All' || r.group === filter) &&
      (r.name + ' ' + r.description + ' ' + r.tool).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <section className="studio">
      <details className="role-map">
        <summary>Architecture map · all 24 agents</summary>
        <a href="/agent-architecture.svg" target="_blank" rel="noreferrer">
          <img
            src="/agent-architecture.svg"
            alt="24 named specialists grouped by collection, interpretation, publication and verification. Open the full map to read each role."
          />
        </a>
      </details>
      <div className="studio-directory-tools">
        <div className="studio-search">
          <Search size={18} />
          <input
            aria-label="Search specialists"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Find a specialist or tool"
          />
        </div>
        <select
          aria-label="Specialist phase"
          value={filter}
          onChange={(e) => group(e.target.value)}
        >
          {['All', ...stagesOfWork].map((g) => (
            <option key={g} value={g}>
              {g === 'All' ? 'All phases' : g}
            </option>
          ))}
        </select>
      </div>
      <div className="studio-card-grid">
        {filtered.map((r) => {
          const Icon = iconForGroup[Math.floor((r.id - 1) / 6)];
          const last = traceFor(runs, r.id)[0];
          return (
            <article key={r.id} className="studio-agent-card">
              <span className="studio-art">
                <img src={roleArt(r.id)} loading="lazy" alt="" />
                <span className="studio-tile-index">{pad(r.id)}</span>
                <Icon size={20} aria-hidden="true" />
              </span>
              <span className="studio-tile-text">
                <small>{r.group}</small>
                <h3>
                  <button
                    type="button"
                    className="studio-tile-open"
                    aria-label={'Open ' + r.name}
                    onClick={() => open(r.id)}
                  >
                    {r.name}
                  </button>
                </h3>
                <span>{r.description}</span>
                <span className="studio-tile-foot">
                  <Status state={last?.rec.status || 'ready'} />
                  <ArrowUpRight size={16} />
                </span>
              </span>
            </article>
          );
        })}
      </div>
      {!filtered.length && <p>No specialist matches this search.</p>}
    </section>
  );
}
const shortStage = {
  audit: 'Compare claims',
  poster: 'Poster OCR',
  announcement: 'Read briefing',
  schedule: 'Import sessions',
  resolve: 'Resolve session',
  draft: 'Prepare draft',
  publish: 'Publish edition',
  verify: 'Verify outputs',
  external: 'Read publishers',
  handoff: 'Draft handoff',
  recover: 'Guest recovery',
  report: 'Pilot report',
};
function Graph({ steps, selected, onSelect }) {
  const levels = new Map();
  function level(s) {
    if (levels.has(s.id)) return levels.get(s.id);
    const l = s.deps.length
      ? 1 + Math.max(...s.deps.map((d) => level(steps.find((r) => r.id === d))))
      : 0;
    levels.set(s.id, l);
    return l;
  }
  const counts = [],
    nodes = {};
  for (const s of steps) {
    const depth = level(s),
      index = counts[depth] || 0;
    counts[depth] = index + 1;
    nodes[s.id] = { x: 22 + depth * 166, y: 16 + index * 56 };
  }
  const width = 44 + counts.length * 166,
    height = 26 + Math.max(...counts) * 56;
  return (
    <div className="studio-graph" aria-label="Workflow dependency graph" tabIndex={0}>
      <svg
        width={width}
        height={height}
        role="group"
        aria-label="Stages connected to their prerequisites"
      >
        {steps.flatMap((s) =>
          s.deps.map((dep) => {
            const a = nodes[dep],
              b = nodes[s.id];
            return (
              <path
                key={dep + s.id}
                className={s.status === 'running' ? 'flow-active' : ''}
                d={
                  'M' +
                  (a.x + 135) +
                  ' ' +
                  (a.y + 18) +
                  ' C' +
                  (a.x + 160) +
                  ' ' +
                  (a.y + 18) +
                  ' ' +
                  (b.x - 22) +
                  ' ' +
                  (b.y + 18) +
                  ' ' +
                  b.x +
                  ' ' +
                  (b.y + 18)
                }
                fill="none"
              />
            );
          }),
        )}
        {steps.map((s) => {
          const { x, y } = nodes[s.id];
          return (
            <g
              key={s.id}
              transform={'translate(' + x + ' ' + y + ')'}
              className={'studio-node ' + s.status + (selected === s.id ? ' selected' : '')}
              role="button"
              tabIndex={0}
              aria-label={s.label + ' · ' + textStatus[s.status]}
              onClick={() => onSelect(s.id)}
              onKeyDown={(e) => {
                if (['Enter', ' '].includes(e.key)) {
                  e.preventDefault();
                  onSelect(s.id);
                }
              }}
            >
              <rect width="135" height="36" rx="8" />
              <circle cx="12" cy="18" r="3.6" />
              <text x="22" y="23">
                {shortStage[s.id]}
              </text>
              <title>{s.label}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
function RunDetail({ run, compact = false, onRetry = null }) {
  const [pick, set] = useState(null);
  const stage =
    run.steps.find((s) => s.id === pick) ||
    run.steps.find((s) => s.status === 'running') ||
    run.steps.find((s) => s.status === 'failed') ||
    run.steps[0];
  const n = run.steps.filter((s) => s.status === 'complete').length;
  const records = run.steps.flatMap((s) => s.records);
  const status =
    run.status === 'running' && !studioActive(run.parentId, run.id)
      ? 'Open in another tab or interrupted'
      : run.paused
        ? 'Paused'
        : run.status === 'complete'
          ? 'Run complete'
          : textStatus[run.status];
  return (
    <section
      className="studio-pane studio-monitor"
      data-testid="studio-run"
      data-status={run.status}
    >
      <div className="studio-block-head">
        <div>
          <small>{new Date(run.startedAt).toLocaleString()}</small>
          <h3>{run.title}</h3>
        </div>
        <span role="status" className={'studio-state ' + run.status}>
          {status}
        </span>
      </div>
      <div className="studio-run-stats">
        <span>
          {n} / {run.steps.length} stages
        </span>
        <span>{new Set(records.map((s) => s.role)).size} roles recorded</span>
        <span>{elapsed(run.startedAt, run.finishedAt)}</span>
      </div>
      <progress value={n} max={run.steps.length} aria-label="Completed stages" />
      {!compact && <Graph steps={run.steps} selected={stage?.id} onSelect={set} />}
      <h4>Execution trace</h4>
      <div className="studio-trace-layout">
        <div className="studio-stage-list">
          {run.steps.map((s) => (
            <button
              type="button"
              key={s.id}
              data-stage-id={s.id}
              aria-pressed={stage?.id === s.id}
              onClick={() => set(s.id)}
            >
              <span>{shortStage[s.id]}</span>
              <Status state={s.status} />
            </button>
          ))}
        </div>
        {stage && (
          <article className="studio-inspector">
            <h4>{stage.label}</h4>
            <p>{stage.summary || 'Awaiting a tool result.'}</p>
            <dl>
              <dt>Requires</dt>
              <dd>{stage.deps.map((d) => shortStage[d]).join(', ') || 'No previous stage'}</dd>
              <dt>Started</dt>
              <dd>{clock(stage.startedAt)}</dd>
              <dt>Finished</dt>
              <dd>{clock(stage.finishedAt)}</dd>
            </dl>
            {stage.details != null && (
              <details className="studio-receipt">
                <summary>Stage output</summary>
                <pre>{inspect(stage.details)}</pre>
              </details>
            )}
            {stage.records.map((r, i) => (
              <Receipt key={r.role + '-' + i} record={r} />
            ))}
            {onRetry &&
              ['failed', 'blocked', 'interrupted', 'cancelled'].includes(stage.status) &&
              (!run.usesUpload || stage.id !== 'poster') && (
                <button
                  type="button"
                  disabled={studioActive(run.parentId)}
                  onClick={() => onRetry(stage, run)}
                >
                  {makePlan({ roles: stage.roles }).some((s) => s.id === 'publish')
                    ? 'Approve a fresh OJone practice edition and retry'
                    : 'Retry this stage and its prerequisites'}
                </button>
              )}
          </article>
        )}
      </div>
      {run.error && <p role="alert">{run.error}</p>}
      {run.publicGuide && (
        <a className="outline" href={run.publicGuide} target="_blank" rel="noreferrer">
          Open practice guide <ArrowUpRight size={15} />
        </a>
      )}
    </section>
  );
}
function Builder({ id, runs, onRun, pending }) {
  const key = 'eventproof.studio.recipe.' + id;
  const [saved, setSaved] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null');
    } catch {
      return null;
    }
  });
  const [scenario, preset] = useState('all'),
    [custom, edit] = useState(false),
    [ids, choose] = useState(() => roleContracts.map((r) => r.id)),
    [name, title] = useState('My practice workflow'),
    [after, setAfter] = useState({}),
    [source, from] = useState('audit'),
    [target, to] = useState('report'),
    [selected, focus] = useState('audit'),
    [error, err] = useState(''),
    [feedback, note] = useState(''),
    [inspectId, inspectRun] = useState(null);
  const config = custom ? { roles: ids, after, title: name } : { scenario };
  let steps = [],
    planIssue = '';
  try {
    steps = makePlan(config);
  } catch (e) {
    planIssue = e.message;
  }
  const needsApproval = steps.some((s) => s.id === 'publish');
  const current = runs.find((r) => r.id === inspectId) || runs[0];
  const operation = async () => {
    err('');
    note('');
    inspectRun(null);
    try {
      await onRun({ ...config, approvePractice: needsApproval });
    } catch (e) {
      err(e.message);
    }
  };
  function saveRecipe() {
    try {
      if (!name.trim() || !steps.length) throw Error('Provide a workflow name and valid stages.');
      const value = { ids, after, name: name.trim() };
      localStorage.setItem(key, JSON.stringify(value));
      setSaved(value);
      note('Workflow saved in this browser.');
    } catch (e) {
      err(e.message);
    }
  }
  return (
    <section className="studio">
      <section className="studio-pane studio-launch">
        <div className="studio-block-head">
          <div>
            <h2>Run a practice workflow</h2>
            <p>Run real tools against isolated evidence and inspect each handoff.</p>
          </div>
          <GitBranch size={30} />
        </div>
        <div className="studio-launch-controls">
          <label>
            Scenario
            <select
              value={custom ? 'custom' : scenario}
              onChange={(e) => {
                edit(e.target.value === 'custom');
                if (e.target.value !== 'custom') preset(e.target.value);
                note('');
                err('');
              }}
            >
              {Object.entries(scenarios).map(([v, s]) => (
                <option key={v} value={v}>
                  {s.label}
                </option>
              ))}
              <option value="custom">Build a workflow</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              edit(!custom);
              note('');
            }}
          >
            <Settings2 size={16} />
            {custom ? 'Use preset' : 'Configure steps'}
          </button>
          {saved && (
            <button
              type="button"
              onClick={() => {
                edit(true);
                choose(saved.ids);
                setAfter(saved.after);
                title(saved.name);
                note('Loaded saved workflow.');
              }}
            >
              Load saved workflow
            </button>
          )}
        </div>
        {custom ? (
          <div className="studio-config">
            <label>
              Workflow name
              <input maxLength={80} value={name} onChange={(e) => title(e.target.value)} />
            </label>
            <fieldset>
              <legend>Select specialists</legend>
              <div className="studio-role-select">
                {roleContracts.map((r) => (
                  <label key={r.id}>
                    <input
                      type="checkbox"
                      checked={ids.includes(r.id)}
                      onChange={(e) =>
                        choose(e.target.checked ? [...ids, r.id] : ids.filter((n) => n !== r.id))
                      }
                    />
                    {pad(r.id)} {r.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="studio-deps">
              <label>
                Require stage
                <select value={source} onChange={(e) => from(e.target.value)}>
                  {stageDefinitions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {shortStage[s.id]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Before stage
                <select value={target} onChange={(e) => to(e.target.value)}>
                  {stageDefinitions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {shortStage[s.id]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  try {
                    if (!steps.some((s) => s.id === target))
                      throw Error('Select a specialist in the destination stage first.');
                    const next = {
                      ...after,
                      [target]: [...new Set([...(after[target] || []), source])],
                    };
                    makePlan({ ...config, after: next });
                    setAfter(next);
                    err('');
                  } catch (e) {
                    err(e.message);
                  }
                }}
              >
                Add dependency
              </button>
            </div>
            {Object.entries(after).flatMap(([to, deps]) =>
              deps.map((from) => (
                <button
                  key={from + to}
                  onClick={() => setAfter({ ...after, [to]: deps.filter((d) => d !== from) })}
                  aria-label={'Remove ' + from + ' before ' + to}
                >
                  {shortStage[from]} → {shortStage[to]} ×
                </button>
              )),
            )}
            <button type="button" onClick={saveRecipe} disabled={Boolean(planIssue)}>
              Save workflow
            </button>
          </div>
        ) : (
          <p>{scenarios[scenario].description}</p>
        )}
        {!!steps.length && (
          <details className="studio-preview">
            <summary>Preview dependencies · {steps.length} stages</summary>
            <Graph steps={steps} selected={selected} onSelect={focus} />
            <p>
              {steps.find((s) => s.id === selected)?.label || 'Select a stage'} ·{' '}
              {steps
                .find((s) => s.id === selected)
                ?.roles.map((r) => roleContracts[r - 1].name)
                .join(', ')}
            </p>
          </details>
        )}
        {needsApproval && (
          <p className="studio-caption">
            This run approves an OJone arrival guide in a new practice workspace. The source listing
            stays under its publisher’s control.
          </p>
        )}
        <div className="studio-buttons">
          <button className="primary" disabled={pending || Boolean(planIssue)} onClick={operation}>
            <Play size={16} />
            {needsApproval ? 'Publish practice guide and run' : 'Run workflow'}
          </button>
          {pending && (
            <>
              <button onClick={() => studioControl(id, runs[0]?.paused ? 'resume' : 'pause')}>
                {runs[0]?.paused ? <Play size={14} /> : <Pause size={14} />}{' '}
                {runs[0]?.paused ? 'Resume' : 'Pause between stages'}
              </button>
              <button onClick={() => studioControl(id, 'stop')}>
                <Square size={14} />
                Stop queued stages
              </button>
            </>
          )}
        </div>
        {(error || planIssue) && <p role="alert">{error || planIssue}</p>}
        {feedback && <p role="status">{feedback}</p>}
      </section>
      {runs.length > 1 && (
        <label className="studio-run-picker">
          Execution history
          <select value={current?.id || ''} onChange={(e) => inspectRun(e.target.value)}>
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} · {clock(r.startedAt)} · {r.status}
              </option>
            ))}
          </select>
        </label>
      )}
      {current && (
        <RunDetail
          key={current.id}
          run={current}
          onRetry={async (stage, previous) => {
            err('');
            inspectRun(null);
            try {
              await onRun({
                ...previous.inputs,
                roles: stage.roles,
                title: 'Retry · ' + stage.label,
                retryOf: previous.id,
                approvePractice: true,
              });
            } catch (e) {
              err(e.message);
            }
          }}
        />
      )}
    </section>
  );
}
function Analytics({ runs }) {
  const [view, setView] = useState(null),
    [phase, setPhase] = useState(null),
    [agent, setAgent] = useState(null);
  const finished = runs.filter((r) => r.finishedAt),
    complete = finished.filter((r) => r.status === 'complete'),
    failed = finished.filter((r) => r.status === 'failed');
  const records = runs.flatMap((r) => r.steps.flatMap((s) => s.records));
  const duration = finished.length
    ? Math.round(
        finished.reduce((sum, r) => sum + Date.parse(r.finishedAt) - Date.parse(r.startedAt), 0) /
          finished.length,
      )
    : null;
  const groups = stagesOfWork.map(
    (g) => records.filter((rec) => roleContracts[rec.role - 1]?.group === g).length,
  );
  const activeRuns = runs.filter((r) => r.status === 'running' && studioActive(r.parentId, r.id));
  const busyStages = activeRuns.flatMap((r) => r.steps.filter((s) => s.status === 'running'));
  const usedRoles = new Set(records.map((r) => r.role)).size;
  const roleStats = roleContracts
    .filter((r) => !phase || r.group === phase)
    .map((role) => {
      const items = records.filter((r) => r.role === role.id);
      const times = items
        .map((i) => Date.parse(i.finishedAt) - Date.parse(i.startedAt))
        .filter(Number.isFinite);
      return { role, items, total: times.reduce((a, b) => a + b, 0), samples: times.length };
    })
    .sort((a, b) => b.items.length - a.items.length || a.role.id - b.role.id);
  const inspected = runs.find((r) => r.id === view);
  return (
    <section className="studio">
      <div className="studio-metrics">
        {[
          ['Specialists', 24],
          ['Completed runs', complete.length],
          ['Running stages', busyStages.length],
          ['Roles observed', usedRoles + '/24'],
          ['Failed runs', failed.length],
          ['Mean run time', duration == null ? '—' : (duration / 1000).toFixed(2) + ' s'],
          [
            'Run success',
            finished.length ? Math.round((100 * complete.length) / finished.length) + '%' : '—',
          ],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <section className="studio-pane">
        <h3>Recorded specialist activity</h3>
        <p className="studio-caption">
          Actual tool records across the last {runs.length} studio runs saved for this workspace on
          this browser.
        </p>
        {stagesOfWork.map((g, i) => (
          <button
            type="button"
            className="studio-bar"
            key={g}
            aria-pressed={phase === g}
            onClick={() => setPhase(phase === g ? null : g)}
          >
            <span>{g}</span>
            <meter min={0} max={Math.max(1, ...groups)} value={groups[i]} aria-label={g} />
            <strong>{groups[i]}</strong>
          </button>
        ))}
      </section>
      <section className="studio-pane">
        <h3>Specialist utilization</h3>
        <p className="studio-caption">
          Select a phase above to filter. Tool time uses the start and finish recorded by the tool;
          some in-process checks finish within the same millisecond.
        </p>
        <div className="studio-util-list">
          {roleStats.map(({ role, items, total, samples }) => (
            <div key={role.id}>
              <button
                type="button"
                className="studio-run-row"
                onClick={() => setAgent(agent === role.id ? null : role.id)}
                aria-expanded={agent === role.id}
              >
                <span>
                  {pad(role.id)} · {role.name}
                </span>
                <small>
                  {items.length} records ·{' '}
                  {samples ? Math.round(total / samples) + ' ms mean' : 'no timing'}
                </small>
                <ChevronDown size={14} />
              </button>
              {agent === role.id &&
                (items.length ? (
                  items.slice(0, 4).map((rec, i) => <Receipt key={i} record={rec} />)
                ) : (
                  <p>No tool record for this role in the retained history.</p>
                ))}
            </div>
          ))}
        </div>
      </section>
      <section className="studio-pane">
        <h3>Recent executions</h3>
        {!runs.length ? (
          <p>Run a workflow or specialist to begin recording activity.</p>
        ) : (
          runs.map((r) => (
            <button className="studio-run-row" key={r.id} onClick={() => setView(r.id)}>
              <strong>{r.title}</strong>
              <small>
                {clock(r.startedAt)} · {elapsed(r.startedAt, r.finishedAt)}
              </small>
              <Status state={r.status} />
              <ArrowRight size={14} />
            </button>
          ))
        )}
      </section>
      {inspected && <RunDetail run={inspected} />}
    </section>
  );
}
const consumedDemoRequests = new Map();
export default function Studio({ d, tab, demoRequest = 0 }) {
  const id = d.id,
    runs = useHistory(id),
    pending = studioActive(id);
  const onRun = (options) => startStudioRun({ ...options, parentId: id });
  useEffect(() => {
    if (tab !== 'Workflow studio' || !demoRequest || consumedDemoRequests.get(id) === demoRequest)
      return;
    consumedDemoRequests.set(id, demoRequest);
    if (!studioActive(id))
      startStudioRun({ scenario: 'all', parentId: id, approvePractice: true }).catch((error) =>
        console.warn('Studio could not start:', error.message),
      );
  }, [id, tab, demoRequest]);
  if (tab === 'Agent directory')
    return <Directory key={id} runs={runs} onRun={onRun} pending={pending} />;
  if (tab === 'Run analytics') return <Analytics key={id} runs={runs} />;
  return <Builder key={id} id={id} runs={runs} onRun={onRun} pending={pending} />;
}
