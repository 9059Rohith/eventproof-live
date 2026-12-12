import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  GitBranch,
  Inbox,
  LoaderCircle,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getSession, request } from './client';
import NoticeDesk from './NoticeDesk';
import './assistant.css';
const auth = () => ({ Authorization: 'Bearer ' + getSession()?.token });
const key = (id) => 'eventproof.assistant.v1.' + id;
const fresh = () => ({ id: crypto.randomUUID(), title: 'New conversation', messages: [] });
function restore(id) {
  try {
    const v = JSON.parse(localStorage.getItem(key(id)));
    if (Array.isArray(v) && v[0]?.id) return v;
  } catch {}
  return [fresh()];
}
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function inline(line) {
  return line
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .map((part, i) =>
      part.startsWith('**') ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : part.startsWith('`') ? (
        <code key={i}>{part.slice(1, -1)}</code>
      ) : (
        part
      ),
    );
}
function Markdown({ text }) {
  return (
    <div className="ep-message-content">
      {String(text)
        .split('```')
        .map((block, index) => {
          if (index % 2)
            return (
              <pre key={index}>
                <code>{block.replace(/^[\w+-]*\n/, '')}</code>
              </pre>
            );
          return block.split(/\n\s*\n/).map((para, j) => (
            <div className="ep-paragraph" key={index + '-' + j}>
              {para
                .split('\n')
                .filter(Boolean)
                .map((line, i) =>
                  line.startsWith('- ') ? (
                    <div className="ep-line" key={i}>
                      <span aria-hidden="true">•</span> {inline(line.slice(2))}
                    </div>
                  ) : (
                    <div key={i}>{inline(line.replace(/^#{1,4} /, ''))}</div>
                  ),
                )}
            </div>
          ));
        })}
    </div>
  );
}
const suggestions = [
  'Which venue do the two listings name?',
  'What needs my attention next?',
  'Which evidence supports the event time?',
  'Start a practice audit workflow',
];
async function streamAnswer(id, input, receive, signal) {
  const response = await fetch('/api/cases/' + id + '/assistant', {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
    body: JSON.stringify(input),
    signal,
    cache: 'no-store',
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw Error(err.error || 'Assistant request failed.');
  }
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let buffer = '',
    final;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines.filter(Boolean)) {
      const e = JSON.parse(line);
      if (e.type === 'error') throw Error(e.text);
      if (e.type === 'done') final = e.result;
      receive(e);
    }
  }
  if (!final) throw Error('The connection ended early. Retry your question.');
  return final;
}
function useProviders(id) {
  const [state, set] = useState(null),
    [error, fail] = useState('');
  const load = () =>
    request('cases/' + id + '/integrations', { headers: auth() })
      .then((s) => {
        set(s);
        fail('');
      })
      .catch((e) => fail(e.message));
  useEffect(() => {
    load();
  }, [id]);
  return { state, error, load };
}
export function Assistant({ d, select, act }) {
  return <AssistantDesk key={d.id} d={d} select={select} act={act} />;
}
function AssistantDesk({ d, select, act }) {
  const [announcement, openAnnouncement] = useState(null);
  const [threads, setThreads] = useState(() => restore(d.id)),
    [active, setActive] = useState(null);
  const current = threads.find((t) => t.id === active) || threads[0];
  const [input, setInput] = useState(''),
    [busy, setBusy] = useState(false),
    [stage, setStage] = useState(''),
    [partial, setPartial] = useState(''),
    [trace, setTrace] = useState([]),
    [error, fail] = useState(''),
    [hosted, setHosted] = useState(false),
    [copied, setCopied] = useState(''),
    [practice, setPractice] = useState(null);
  const ctl = useRef(null),
    running = useRef(false),
    practiceBusy = useRef(false),
    mounted = useRef(true);
  const { state: providers } = useProviders(d.id);
  useEffect(() => {
    try {
      const safe = threads.map((t) => ({
        ...t,
        title: /^gmail\s*:/i.test(t.title) ? 'Mailbox search' : t.title,
        messages: t.messages.filter(
          (m) => m.result?.route !== 'gmail' && !/^gmail\s*:/i.test(m.text),
        ),
      }));
      localStorage.setItem(key(d.id), JSON.stringify(safe));
    } catch {}
  }, [threads, d.id]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      ctl.current?.abort();
    };
  }, []);
  function update(id, fn) {
    setThreads((all) => all.map((t) => (t.id === id ? fn(t) : t)));
  }
  function addThread() {
    if (!current.messages.length) return;
    const t = fresh();
    setThreads((prev) => [t, ...prev].slice(0, 12));
    setActive(t.id);
    fail('');
    setInput('');
    setPractice(null);
  }
  async function ask(raw, { regenerate = false } = {}) {
    const question = raw.trim();
    if (!question || running.current) return;
    if (
      /^(?:announce|notify|broadcast|tell (?:all |the )?(?:participants|attendees)|send (?:an? )?(?:update|alert|email|message)|(?:the )?(?:event )?(?:destination|venue|hall|room) (?:(?:has|have) been |has |was |is )?(?:changed|moved))\b/i.test(
        question,
      )
    ) {
      openAnnouncement({
        key: crypto.randomUUID(),
        text: question.replace(/^(?:announce|notify attendees|broadcast)\s*:\s*/i, ''),
      });
      setInput('');
      return;
    }
    running.current = true;
    setBusy(true);
    fail('');
    setStage('Reading workspace evidence');
    setPartial('');
    setTrace([]);
    setInput('');
    const id = current.id,
      old = current.messages;
    const previousRoute = old.filter((m) => m.speaker === 'assistant').at(-1)?.result?.route;
    const user = {
      id: crypto.randomUUID(),
      speaker: 'user',
      at: new Date().toISOString(),
      text: question,
    };
    update(id, (t) => ({
      ...t,
      title: t.messages.length ? t.title : question.slice(0, 55),
      messages: regenerate ? t.messages.slice(0, -1) : [...t.messages, user].slice(-40),
    }));
    const controller = new AbortController();
    ctl.current = controller;
    try {
      const result = await streamAnswer(
        d.id,
        { question, hosted, previousRoute },
        (e) => {
          if (e.type === 'stage') setStage(e.text);
          if (e.type === 'tools') setTrace(e.trace);
          if (e.type === 'delta') setPartial((v) => v + e.text);
          if (e.type === 'reset') setPartial('');
        },
        controller.signal,
      );
      update(id, (t) => ({
        ...t,
        messages: [
          ...t.messages,
          {
            id: result.id,
            speaker: 'assistant',
            at: result.finishedAt,
            text: result.answer,
            result,
          },
        ].slice(-40),
      }));
    } catch (e) {
      if (e.name !== 'AbortError') {
        fail(e.message);
        setInput(question);
      }
    } finally {
      running.current = false;
      if (mounted.current) {
        setBusy(false);
        setPartial('');
        setStage('');
        setTrace([]);
      }
    }
  }
  async function copy(m) {
    try {
      await navigator.clipboard.writeText(m.text);
      setCopied(m.id);
    } catch {
      fail('Copy was unavailable. Select the answer text to copy it.');
    }
  }
  async function runPractice() {
    if (practiceBusy.current) return;
    practiceBusy.current = true;
    setPractice({ status: 'running', steps: [] });
    fail('');
    try {
      const { startStudioRun } = await import('./studioRunner.js');
      const result = await startStudioRun({
        scenario: 'audit',
        title: 'Assistant practice audit',
        parentId: d.id,
        onUpdate: (r) => {
          if (mounted.current) setPractice({ ...r });
        },
      });
      if (mounted.current) setPractice(result);
    } catch (e) {
      if (mounted.current) {
        fail(e.message);
        setPractice(null);
      }
    } finally {
      practiceBusy.current = false;
    }
  }
  const lastUser = current.messages.findLast((m) => m.speaker === 'user');
  return (
    <section className="ep-assistant">
      <div className="ep-announcement-entry">
        <button
          type="button"
          aria-expanded={Boolean(announcement)}
          onClick={() =>
            openAnnouncement(announcement ? null : { key: crypto.randomUUID(), text: input })
          }
        >
          {announcement ? 'Close announcement editor' : 'Draft attendee announcement'}
        </button>
      </div>
      {announcement && (
        <NoticeDesk
          key={announcement.key}
          d={d}
          act={act}
          select={select}
          seed={announcement.text}
        />
      )}
      <div className="ep-assistant-bar">
        <label>
          <MessageCircle size={16} />
          <span className="ep-sr">Conversation history</span>
          <select
            aria-label="Conversation history"
            disabled={busy}
            value={current.id}
            onChange={(e) => {
              setActive(e.target.value);
              fail('');
              setPractice(null);
            }}
          >
            {threads.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        <div>
          <button type="button" onClick={addThread} disabled={busy || !current.messages.length}>
            <Plus size={16} />
            New chat
          </button>
          <button
            type="button"
            aria-label="Delete current conversation"
            disabled={busy || !current.messages.length}
            onClick={() => {
              const left = threads.filter((x) => x.id !== current.id);
              if (!left.length) left.push(fresh());
              setThreads(left);
              setActive(left[0].id);
              setPractice(null);
              fail('');
            }}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      {!current.messages.length && (
        <div className="ep-chat-intro">
          <div className="ep-chat-mark">
            <Sparkles size={24} />
          </div>
          <h2>Ask about your event</h2>
          <p>Compare sources, inspect a published edition or run a practice audit.</p>
          <div className="ep-suggestions">
            {suggestions.map((s) => (
              <button key={s} onClick={() => ask(s)} disabled={busy}>
                {s}
                <ArrowUpRight size={16} />
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="ep-dialogue">
        {current.messages.map((m, i) => (
          <article
            className={'ep-bubble ' + m.speaker}
            key={m.id}
            aria-label={m.speaker === 'user' ? 'Your question' : 'Assistant answer'}
          >
            <div className="ep-bubble-meta">
              <b>{m.speaker === 'user' ? 'You' : m.result.method}</b>
              <time dateTime={m.at}>{clock(m.at)}</time>
            </div>
            <Markdown text={m.text} />
            {m.result && (
              <>
                <div className="ep-citations">
                  {m.result.sources?.map((s) => (
                    <span key={s.side} title={s.id}>
                      {s.label} · {s.kind}
                    </span>
                  ))}
                </div>
                {m.result.providerIssue && (
                  <p className="ep-small">
                    {m.result.providerIssue} Showing the local evidence result.
                  </p>
                )}
                {m.result.trace.length > 0 && (
                  <details>
                    <summary>Execution trace · {m.result.trace.length} tools</summary>
                    <ol>
                      {m.result.trace.map((s, k) => (
                        <li key={k}>
                          <strong>{s.name || s.tool}</strong> · {s.tool}{' '}
                          <time>{s.finishedAt ? clock(s.finishedAt) : ''}</time>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
                <div className="ep-bubble-actions">
                  <button onClick={() => copy(m)}>
                    {copied === m.id ? <Check size={14} /> : <Copy size={14} />}{' '}
                    {copied === m.id ? 'Copied' : 'Copy response'}
                  </button>
                  {i === current.messages.length - 1 && lastUser && (
                    <button
                      disabled={busy}
                      onClick={() => ask(lastUser.text, { regenerate: true })}
                    >
                      <RefreshCw size={14} />
                      Regenerate
                    </button>
                  )}
                  <button onClick={() => select(m.result.destination)}>
                    {m.result.destination}
                    <ArrowUpRight size={14} />
                  </button>
                  {m.result.practice && (
                    <button disabled={busy || practice?.status === 'running'} onClick={runPractice}>
                      <GitBranch size={14} />
                      Run practice audit
                    </button>
                  )}
                </div>
              </>
            )}
          </article>
        ))}
        {practice && (
          <div className="ep-practice" role="status">
            <GitBranch size={16} />
            <div>
              <b>Practice audit · {practice.status}</b>
              <p>
                {practice.steps?.filter((s) => s.status === 'complete' || s.status === 'completed')
                  .length || 0}{' '}
                completed steps · see the full record in Workflow studio.
              </p>
            </div>
          </div>
        )}
        {busy && (
          <div className="ep-bubble pending" aria-live="polite">
            <span>
              <LoaderCircle className="spin" size={15} /> {stage}
              {trace.length ? ' · ' + trace.length + ' tool records' : ''}
            </span>
            {partial && <Markdown text={partial} />}
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="warn">
          {error}
        </p>
      )}
      <form
        className="ep-composer"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <label htmlFor="ep-question">Ask the event assistant</label>
        <textarea
          id="ep-question"
          maxLength={2200}
          rows={2}
          placeholder="What should I check before publishing?"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              ask(input);
            }
          }}
        />
        <div>
          {providers?.openai.configured ? (
            <label className="ep-opt">
              <input
                type="checkbox"
                checked={hosted}
                onChange={(e) => setHosted(e.target.checked)}
              />
              Compose with OpenAI
            </label>
          ) : (
            <small>Local evidence tools</small>
          )}
          <button type="submit" className="primary" disabled={busy || !input.trim()}>
            <Send size={15} />
            Send question
          </button>
        </div>
        {hosted && (
          <small>
            Your question and selected findings are sent to OpenAI. Gmail results stay in the local
            answer.
          </small>
        )}
      </form>
    </section>
  );
}
export function Integrations({ d }) {
  const { state, error, load } = useProviders(d.id),
    [q, query] = useState(''),
    [matches, setMatches] = useState(null),
    [draft, setDraft] = useState(null),
    [copied, setCopied] = useState(false),
    [working, wait] = useState(false),
    [issue, fail] = useState('');
  async function action(op, body = {}) {
    wait(true);
    fail('');
    setDraft(null);
    setCopied(false);
    try {
      const v = await request('cases/' + d.id + '/' + op, {
        method: 'POST',
        headers: auth(),
        body: JSON.stringify(body),
      });
      if (op === 'gmail-connect') location.assign(v.url);
      else if (op === 'gmail-search') setMatches(v.messages);
      else {
        setMatches(null);
        await load();
      }
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  if (!state)
    return (
      <div className="panel" role="status">
        {error || 'Loading connector configuration…'}{' '}
        {error && <button onClick={load}>Retry</button>}
      </div>
    );
  return (
    <section className="ep-connectors">
      {
        /** @type {Array<[string, typeof Inbox, string, string]>} */ ([
          [
            'Gmail',
            Inbox,
            state.gmail.connected
              ? 'Connected'
              : state.gmail.configured
                ? 'Ready to connect'
                : 'Setup required',
            'Search your authorized mailbox for organizer announcements. Results stay private to this browser session.',
          ],
          [
            'WhatsApp',
            MessageCircle,
            state.whatsapp.bound
              ? 'Configured for this event'
              : state.whatsapp.configured
                ? 'Configured for a different event'
                : 'Setup required',
            'Answer an incoming guest question using the approved public arrival guide.',
          ],
          [
            'OpenAI',
            Sparkles,
            state.openai.configured ? 'Configured' : 'Local mode',
            'Optionally stream a concise explanation of verified tool findings in the event assistant.',
          ],
        ]).map(([name, Icon, status, description], idx) => (
          <article key={name} className="ep-connector">
            <header
              style={{
                backgroundImage:
                  'linear-gradient(90deg,rgba(13,26,32,.86),rgba(13,26,32,.45)),url(/art/role-' +
                  ['03', '23', '15'][idx] +
                  '.webp)',
              }}
            >
              <Icon size={23} />
              <span>{status}</span>
              <h2>{name}</h2>
            </header>
            <div>
              <p>{description}</p>
              {name === 'Gmail' &&
                (state.gmail.connected ? (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        action('gmail-search', { query: q });
                      }}
                    >
                      <label>
                        Gmail search
                        <input
                          required
                          maxLength={256}
                          value={q}
                          onChange={(e) => query(e.target.value)}
                          placeholder="subject:venue newer_than:7d"
                        />
                      </label>
                      <button disabled={working} type="submit">
                        Search Gmail
                      </button>
                    </form>
                    {matches && (
                      <ul>
                        {matches.length ? (
                          matches.map((m, i) => (
                            <li key={i}>
                              <b>{m.subject}</b>
                              <p>
                                {m.from} · {m.date}
                              </p>
                              <p>{m.snippet}</p>
                              <button
                                type="button"
                                onClick={() => {
                                  setCopied(false);
                                  const p = d.published;
                                  setDraft({
                                    subject: 'Re: ' + m.subject,
                                    text: p
                                      ? 'Thank you for the update about ' +
                                        m.subject +
                                        '. Our current published guide lists ' +
                                        (p.facts.venue || 'the confirmed destination') +
                                        '.\n\n' +
                                        location.origin +
                                        '/guide/' +
                                        d.id
                                      : 'Thank you for the update about ' +
                                        m.subject +
                                        '. Could you confirm the event date, venue and any changes to the arrival instructions?',
                                  });
                                }}
                              >
                                Prepare local reply
                              </button>
                            </li>
                          ))
                        ) : (
                          <li>No matching messages.</li>
                        )}
                      </ul>
                    )}
                    {draft && (
                      <div className="ep-mail-draft">
                        <strong>{draft.subject}</strong>
                        <label>
                          Review reply
                          <textarea
                            rows={5}
                            value={draft.text}
                            onChange={(e) => {
                              setCopied(false);
                              setDraft({ ...draft, text: e.target.value });
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                draft.subject + '\n\n' + draft.text,
                              );
                              setCopied(true);
                            } catch {
                              fail('Clipboard unavailable. Select the reply text to copy it.');
                            }
                          }}
                        >
                          {copied ? 'Copied' : 'Copy draft'}
                        </button>
                      </div>
                    )}
                    <button disabled={working} onClick={() => action('gmail-disconnect')}>
                      Disconnect Gmail
                    </button>
                  </>
                ) : state.gmail.configured ? (
                  <button disabled={working} onClick={() => action('gmail-connect')}>
                    Connect Gmail
                  </button>
                ) : (
                  <small>Requires Google OAuth and encrypted server-side token storage.</small>
                ))}
              {name === 'WhatsApp' && (
                <small>
                  {state.whatsapp.bound
                    ? 'The signed webhook is bound to this workspace.'
                    : 'Requires a registered business number, signed webhook and a published event.'}
                </small>
              )}
              {name === 'OpenAI' && (
                <small>
                  {state.openai.configured
                    ? 'Model: ' + state.openai.model
                    : 'The local evidence workflow is available.'}
                </small>
              )}
            </div>
          </article>
        ))
      }
      {(error || issue) && (
        <p role="alert" className="warn">
          {issue || error}
        </p>
      )}
      <a
        className="ep-setup-link"
        href="https://github.com/9059Rohith/eventproof-live/blob/main/docs/ASSISTANT_INTEGRATIONS.md"
        target="_blank"
        rel="noreferrer"
      >
        <Settings2 size={15} />
        Connector setup and permissions
        <ArrowUpRight size={14} />
      </a>
    </section>
  );
}
