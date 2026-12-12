import React, { useEffect, useState } from 'react';
import { getSession, request } from './client';
import { noticeBody, composeLink } from '../shared/noticeLinks.js';
import { Send, MapPin } from 'lucide-react';

export default function NoticeDesk({ d, act, seed, select }) {
  const [activity, setActivity] = useState('Event update'),
    [room, setRoom] = useState(''),
    [message, setMessage] = useState(seed || '');
  const [preview, review] = useState(false),
    [noticeId, pick] = useState(''),
    [channel, setChannel] = useState('email'),
    [to, recipients] = useState('');
  const [consent, permit] = useState(false),
    [busy, lock] = useState(false),
    [feedback, report] = useState(''),
    [status, setStatus] = useState(null);
  const list = (d.notices || []).filter((n) => n.edition === d.published?.edition),
    selected = list.find((n) => n.id === noticeId);
  const rosterKey = 'eventproof.participants.' + d.id;
  const [people,setPeople]=useState(()=>{try{return JSON.parse(localStorage.getItem(rosterKey)) || [];}catch{return [];}});
  const [email,setEmail]=useState(''),[phone,setPhone]=useState('');
  function saveParticipant(e){
    e.preventDefault();
    const next=[...people.filter(p=>p.email!==email.trim().toLowerCase()),{email:email.trim().toLowerCase(),phone:phone.trim()}];
    try{localStorage.setItem(rosterKey,JSON.stringify(next));setPeople(next);setEmail('');setPhone('');}catch{report('This browser could not save the contact.');}
  }
  const auth = () => ({ Authorization: 'Bearer ' + getSession()?.token });
  useEffect(() => {
    request('cases/' + d.id + '/alert-channels', { headers: auth() })
      .then(setStatus)
      .catch((e) => report(e.message));
  }, [d.id]);
  const body = selected
    ? noticeBody(d.published.facts, selected, location.origin + '/guide/' + d.id)
    : '';
  const addresses = [
    ...new Set(
      to
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map((v) => (channel === 'email' ? v.toLowerCase() : v)),
    ),
  ];
  const format =
    channel === 'email' ? /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/ : /^\+[1-9]\d{7,14}$/;
  async function publish() {
    lock(true);
    report('');
    try {
      const next = await act(
        'notice-publish',
        { activity, room, message, edition: d.published.edition },
        'On-site instructions published.',
      );
      if (next) {
        pick(next.notices[0].id);
        review(false);
        permit(false);
        report('Published to the attendee guide.');
      }
    } finally {
      lock(false);
    }
  }
  async function send() {
    if (!selected || !consent || !addresses.length || !status?.[channel] || busy) return;
    lock(true);
    let accepted = 0,
      other = 0,
      repeated = 0;
    try {
      for (let at = 0; at < addresses.length; at += 5) {
        const r = await request('cases/' + d.id + '/alert-send', {
          method: 'POST',
          headers: auth(),
          body: JSON.stringify({
            noticeId: selected.id,
            edition: selected.edition,
            approved: true,
            consent: true,
            channel,
            to: addresses.slice(at, at + 5),
          }),
        });
        for (const x of r.results) {
          if (x.repeated) repeated++;
          else if (x.status === 'accepted') accepted++;
          else other++;
        }
        report(
          'Provider accepted ' +
            accepted +
            ' · Already submitted ' +
            repeated +
            ' · Other or uncertain ' +
            other,
        );
      }
    } catch (e) {
      report('Accepted so far: ' + accepted + '. ' + e.message);
    } finally {
      lock(false);
      permit(false);
    }
  }
  return (
    <section className="panel notice-desk">
      <h2>
        <MapPin size={20} /> Attendee announcements
      </h2>
      <details><summary>Participant contacts ({people.length})</summary>
      <p>Saved in this organizer browser. Select a contact when preparing an alert.</p>
      <form onSubmit={saveParticipant}><label>Participant email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>International phone (optional)<input type="tel" pattern="[+][1-9][0-9]{7,14}" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
      <button>Save participant</button></form>
      <ul>{people.map(p=><li key={p.email}>{p.email} {p.phone}</li>)}</ul></details>
      {!d.published ? (
        <>
          <p>
            Publish the event’s arrival guide first. Announcements use its confirmed venue and a
            stable guest link.
          </p>
          {d.proposal ? (
            <>
              <p>
                Review the proposed event guide:{' '}
                <strong>
                  {[
                    d.proposal.facts.event,
                    d.proposal.facts.venue,
                    d.proposal.facts.date,
                    d.proposal.facts.start,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </strong>
              </p>
              <button
                disabled={busy}
                onClick={async () => {
                  lock(true);
                  try {
                    await act('approve', { proposalId: d.proposal.id }, 'Event guide published.');
                  } finally {
                    lock(false);
                  }
                }}
              >
                Approve this event guide
              </button>
            </>
          ) : (
            <button
              disabled={busy}
              onClick={async () => {
                lock(true);
                try {
                  await act('propose', {}, 'Review the event guide before publishing.');
                } finally {
                  lock(false);
                }
              }}
            >
              Prepare event guide for review
            </button>
          )}{' '}
          <button onClick={() => select('Evidence desk')}>Inspect source evidence</button>
        </>
      ) : (
        <>
          <p>
            Published venue <strong>{d.published.facts.venue || 'Unspecified'}</strong> · Edition{' '}
            {d.published.edition}. Update the approved guide first if the venue itself has moved.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              review(true);
              report('');
            }}
            onChange={() => review(false)}
          >
            <label>
              Activity
              <input
                required
                maxLength={80}
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
              />
            </label>
            <label>
              Confirmed hall or room (optional)
              <input maxLength={80} value={room} onChange={(e) => setRoom(e.target.value)} />
            </label>
            <label>
              What should attendees do?
              <textarea
                required
                maxLength={480}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <button disabled={busy || !activity.trim() || !message.trim()}>
              Preview announcement
            </button>
          </form>
          {preview && (
            <div className="notice">
              <strong>
                {activity} · {room || 'Room unconfirmed'}
              </strong>
              <p>{message}</p>
              <p>Publishing replaces the current note for this activity.</p>
              <button disabled={busy} onClick={publish}>
                Publish to attendee guide
              </button>
            </div>
          )}
          {list.length > 0 && (
            <fieldset disabled={busy}>
              <legend>Notify participants</legend>
              <label>
                Published announcement
                <select
                  value={noticeId}
                  onChange={(e) => {
                    pick(e.target.value);
                    permit(false);
                    report('');
                  }}
                >
                  <option value="">Choose an announcement</option>
                  {list.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.activity}
                    </option>
                  ))}
                </select>
              </label>
              {selected && (
                <>
                  <blockquote>
                    {[
                      d.published.facts.event,
                      d.published.facts.venue,
                      selected.activity,
                      selected.room,
                      selected.message,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    <br />
                    <a href={'/guide/' + d.id}>Open the attendee guide</a>
                  </blockquote>
                  <label>
                    Channel
                    <select
                      value={channel}
                      onChange={(e) => {
                        setChannel(e.target.value);
                        recipients('');
                        permit(false);
                        report('');
                      }}
                    >
                      {['email', 'sms', 'whatsapp'].map((c) => (
                        <option key={c} value={c}>
                          {c === 'email' ? 'Email' : c === 'sms' ? 'SMS' : 'WhatsApp'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>
                    {status
                      ? status[channel]
                        ? 'Sender configured'
                        : 'Sender setup required for this workspace'
                      : 'Checking sender configuration…'}
                  </p>
                  {people.length>0 && <label>Add saved participant<select value="" onChange={e=>{if(e.target.value){recipients([to,e.target.value].filter(Boolean).join('\n'));permit(false);}}}><option value="">Choose a contact</option>{people.map(p=><option key={p.email} disabled={channel!=='email'&&!p.phone} value={channel==='email'?p.email:p.phone}>{p.email}</option>)}</select></label>}
                  <label>
                    Registered recipients for this channel
                    <textarea
                      value={to}
                      onChange={(e) => {
                        recipients(e.target.value);
                        permit(false);
                      }}
                      placeholder={
                        channel === 'email'
                          ? 'One email address per line'
                          : 'International numbers, one per line'
                      }
                    />
                  </label>
                  <label className="notice-consent">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => permit(e.target.checked)}
                    />{' '}
                    I confirm these participants opted in to this channel and approve this message.
                  </label>
                  <details>
                    <summary>Send with my own account</summary>
                    <p>
                      Open a prefilled message for one recipient and press Send in Gmail, Messages
                      or WhatsApp. Device sharing has no automated delivery receipt.
                    </p>
                    {consent &&
                      addresses
                        .filter((v) => format.test(v) && v.length <= 254)
                        .map((v) => (
                          <p key={v}>
                            <a
                              href={composeLink(
                                channel,
                                v,
                                'Event update · ' + selected.activity,
                                body,
                              )}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Open{' '}
                              {channel === 'email'
                                ? 'Gmail'
                                : channel === 'sms'
                                  ? 'Messages'
                                  : 'WhatsApp'}{' '}
                              for {v}
                            </a>
                          </p>
                        ))}
                  </details>
                  <button
                    disabled={
                      !consent ||
                      !status?.[channel] ||
                      !addresses.length ||
                      addresses.some((v) => !format.test(v) || v.length > 254)
                    }
                    onClick={send}
                  >
                    <Send size={15} /> Send to {addresses.length}{' '}
                    {addresses.length === 1 ? 'recipient' : 'recipients'}
                  </button>
                </>
              )}
            </fieldset>
          )}
        </>
      )}
      {feedback && <p role="status">{feedback}</p>}
    </section>
  );
}
