import React, { useEffect, useRef, useState } from 'react';
import {
  Aperture,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Command,
  FileClock,
  Files,
  GitBranch,
  Layers,
  MapPin,
  MessageCircle,
  Network,
  Play,
  Plug,
  ScanSearch,
  Search,
  ShieldCheck,
  SquareArrowOutUpRight,
  Waypoints,
  X,
} from 'lucide-react';

/** @typedef {[string, import('lucide-react').LucideIcon, number, string]} WorkspacePage */
/** @type {[string, WorkspacePage[]][]} */
export const sections = [
  [
    'Workbench',
    [
      [
        'Evidence desk',
        Layers,
        0,
        'Compare event claims, approve corrections, and verify the published result.',
      ],
      [
        'Agent directory',
        Aperture,
        7,
        'Explore 24 specialists and inspect the evidence behind each decision.',
      ],
      [
        'Workflow studio',
        GitBranch,
        14,
        'Choose a scenario, connect its steps and follow a real practice run.',
      ],
      [
        'Assistant',
        MessageCircle,
        6,
        'Ask a question about this event and follow the agents that answer it.',
      ],
    ],
  ],
  [
    'Event operations',
    [
      ['Sources', Files, 2, 'Inspect the source material behind each claim.'],
      [
        'Sessions',
        CalendarDays,
        8,
        'Review the room, time and public guide for an individual session.',
      ],
      [
        'Agent review',
        ScanSearch,
        11,
        'Inspect saved evidence and the recommended next organizer action.',
      ],
      [
        'Operations',
        ClipboardCheck,
        18,
        'Verify public outputs, prepare publisher handoffs and review pilot evidence.',
      ],
    ],
  ],
  [
    'Workspace',
    [
      [
        'Run analytics',
        ChartNoAxesCombined,
        24,
        'Inspect measured activity and results from practice workflows.',
      ],
      ['Integrations', Plug, 22, 'Manage how event information enters and leaves the workspace.'],
      [
        'Change history',
        FileClock,
        12,
        'Trace revisions, source observations and organizer decisions.',
      ],
    ],
  ],
];
/** @type {WorkspacePage[]} */
const pages = [
  ...sections.flatMap(([, items]) => items),
  ['Check my event', ScanSearch, 1, 'Choose the two sources attendees use for this event.'],
];
export const pageSlug = (name) => name.toLowerCase().replaceAll(' ', '-');
export function currentTab() {
  const slug = location.hash.slice(1).split('/')[0];
  return (
    pages.find(([name]) => pageSlug(name) === slug)?.[0] ||
    (new URLSearchParams(location.search).has('ep_gmail') ? 'Integrations' : 'Evidence desk')
  );
}
export const artFor = (n) =>
  n ? '/art/role-' + String(n).padStart(2, '0') + '.webp' : '/art/atlas.webp';

export function Masthead({ tab, children }) {
  const [, , art, desc] = pages.find(([name]) => name === tab) || pages[0];
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    let frame = 0;
    let x = 0,
      y = 0;
    function draw() {
      frame = 0;
      if (!motion.matches) return;
      const box = el.getBoundingClientRect();
      if (box.bottom < 0) return;
      el.style.setProperty('--scroll', Math.min(24, Math.max(0, -box.top * 0.18)) + 'px');
      el.style.setProperty('--mx', x + 'px');
      el.style.setProperty('--my', y + 'px');
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const pointer = (e) => {
      if (e.pointerType === 'touch' || !motion.matches) return;
      const b = el.getBoundingClientRect();
      x = ((e.clientX - b.left) / b.width - 0.5) * 12;
      y = ((e.clientY - b.top) / b.height - 0.5) * 8;
      queue();
    };
    const leave = () => {
      x = 0;
      y = 0;
      queue();
    };
    window.addEventListener('scroll', queue, { passive: true });
    el.addEventListener('pointermove', pointer);
    el.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      el.removeEventListener('pointermove', pointer);
      el.removeEventListener('pointerleave', leave);
    };
  }, [tab]);
  return (
    <header key={tab} ref={ref} className={'atlas-hero ' + (art ? 'atlas-compact' : '')}>
      <div
        className="atlas-landscape"
        aria-hidden="true"
        style={{ backgroundImage: 'url(' + artFor(art) + ')' }}
      />
      <div className="atlas-shade" aria-hidden="true" />
      <div className="atlas-glow" aria-hidden="true" />
      {!art && (
        <div className="map-lights" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}
      <div className="atlas-content">
        <h1>{tab}</h1>
        <p>{desc}</p>
        {children}
      </div>
    </header>
  );
}
export function Sidebar({ tab, select, nav, close }) {
  const menu = useRef(null);
  useEffect(() => {
    if (!nav) return;
    const previous = document.activeElement;
    const drawer = menu.current;
    drawer.querySelector('button')?.focus();
    const trap = (e) => {
      if (e.key !== 'Tab') return;
      const buttons = Array.from(drawer.querySelectorAll('button')).filter((b) => b.offsetParent);
      if (e.shiftKey && document.activeElement === buttons[0]) {
        e.preventDefault();
        buttons.at(-1)?.focus();
      } else if (!e.shiftKey && document.activeElement === buttons.at(-1)) {
        e.preventDefault();
        buttons[0]?.focus();
      }
    };
    drawer.addEventListener('keydown', trap);
    return () => {
      drawer.removeEventListener('keydown', trap);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [nav]);

  return (
    <>
      {nav && <button className="nav-shade" aria-label="Close navigation" onClick={close} />}
      <aside
        ref={menu}
        role={nav ? 'dialog' : undefined}
        aria-modal={nav || undefined}
        aria-label={nav ? 'Workspace navigation' : undefined}
        id="workspace-navigation"
        className={nav ? 'side open' : 'side'}
      >
        <div className="brand atlas-brand">
          <img src="/mark.svg" alt="" />
          EventProof
          <button className="mobile-close" aria-label="Close menu" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <nav aria-label="Workspace sections">
          {sections.map(([group, items]) => (
            <div key={group} className="nav-group">
              <span className="nav-caption">{group}</span>
              {items.map(([name, Icon]) => (
                <button
                  key={name}
                  className={'navitem ' + (name === tab ? 'current' : '')}
                  aria-current={name === tab ? 'page' : undefined}
                  onClick={() => select(name)}
                >
                  <Icon size={17} />
                  {name}
                  {name === tab && <span className="nav-index" />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebottom">
          <ShieldCheck size={18} />
          <div>
            <b>Organizer workspace</b>
            <small>Private edit access</small>
          </div>
        </div>
      </aside>
    </>
  );
}
export function CommandMenu({ open, close, select }) {
  const ref = useRef(null);
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (open) {
      setQuery('');
      ref.current?.showModal();
    } else ref.current?.close();
  }, [open]);
  const results = pages.filter(([name, , , details]) =>
    (name + ' ' + details).toLowerCase().includes(query.trim().toLowerCase()),
  );
  function pick(name) {
    close();
    select(name);
  }
  return (
    <dialog
      className="command-menu"
      ref={ref}
      aria-label="Search workspace"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="command-head">
        <Search size={20} />
        <input
          autoFocus
          aria-label="Search workspace pages"
          placeholder="Find a workspace page…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results.length) pick(results[0][0]);
          }}
        />
        <button aria-label="Close search" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="command-results">
        {results.map(([name, Icon]) => (
          <button key={name} onClick={() => pick(name)}>
            <Icon size={17} />
            {name}
            <ChevronRight size={15} />
          </button>
        ))}
        {!results.length && <p>No matching pages.</p>}
      </div>
    </dialog>
  );
}
export function DeskRail({ d, select, runDemo }) {
  const completed = d.actionTrace?.length || 0;
  const audits = d.audits?.length || 0;
  return (
    <aside className="desk-rail" aria-label="Agent workspace tools">
      <section className="rail-feature">
        <div className="rail-art" aria-hidden="true" />
        <div>
          <span className="eyebrow">Agent workspace</span>
          <h2>Follow the agents</h2>
          <p>Run a practice case and inspect each specialist’s inputs, tools and findings.</p>
          <button onClick={runDemo}>
            Open workflow <ArrowRight size={16} />
          </button>
        </div>
      </section>
      <section className="rail-ledger">
        <div className="rail-title">
          <Network size={18} />
          <h2>Workspace activity</h2>
        </div>
        <dl>
          <div>
            <dt>Saved audits</dt>
            <dd>{audits}</dd>
          </div>
          <div>
            <dt>Action trace steps</dt>
            <dd>{completed}</dd>
          </div>
          <div>
            <dt>Event guide edition</dt>
            <dd>{d.published?.edition ?? 'Unpublished'}</dd>
          </div>
        </dl>
        <button onClick={() => select('Change history')}>
          Inspect history <ArrowUpRight size={14} />
        </button>
      </section>
      <a
        className="rail-help"
        href="https://github.com/9059Rohith/eventproof-live/blob/main/docs/OPERATOR_GUIDE.md"
        target="_blank"
        rel="noreferrer"
      >
        <BookOpen size={15} /> Operator guide <SquareArrowOutUpRight size={13} />
      </a>
    </aside>
  );
}

export function useSurfaceMotion(root) {
  useEffect(() => {
    const el = root.current;
    const policy = matchMedia(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
    );
    let target = null,
      frame = 0,
      px = 0,
      py = 0;
    function clear() {
      if (target) {
        target.style.removeProperty('--tilt-x');
        target.style.removeProperty('--tilt-y');
        target.style.removeProperty('--pull-x');
        target.style.removeProperty('--pull-y');
      }
      target = null;
    }
    function paint() {
      frame = 0;
      if (!target || !policy.matches) {
        clear();
        return;
      }
      const b = target.getBoundingClientRect(),
        x = Math.max(-1, Math.min(1, ((px - b.left) / b.width) * 2 - 1)),
        y = Math.max(-1, Math.min(1, ((py - b.top) / b.height) * 2 - 1));
      target.style.setProperty('--tilt-x', -y * 2.3 + 'deg');
      target.style.setProperty('--tilt-y', x * 2.8 + 'deg');
      target.style.setProperty('--pull-x', x * 2 + 'px');
      target.style.setProperty('--pull-y', y * 1.8 + 'px');
    }
    function move(e) {
      if (!policy.matches || e.pointerType === 'touch') return;
      const next =
        e.target instanceof Element && e.target.closest('.studio-agent-card,.mast-actions button');
      if (next !== target) clear();
      if (!next) return;
      target = next;
      px = e.clientX;
      py = e.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    }
    el.addEventListener('pointermove', move, { passive: true });
    el.addEventListener('pointerleave', clear);
    policy.addEventListener('change', clear);
    return () => {
      cancelAnimationFrame(frame);
      clear();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', clear);
      policy.removeEventListener('change', clear);
    };
  }, [root]);
}
