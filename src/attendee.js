export function attendeeUrl(id, session, origin = location.origin) {
  const link = new URL('/guide/' + encodeURIComponent(id), origin);
  if (session) link.searchParams.set('session', session);
  return link.href;
}

export function sessionQuery(session) {
  return session ? '?' + new URLSearchParams({ session }).toString() : '';
}

export function directionsQuery(facts) {
  const pin = String(facts.pin || facts.mapPin || '').trim();
  const coords = pin.match(/^([-+]?\d{1,2}(?:\.\d+)?)\s*,\s*([-+]?\d{1,3}(?:\.\d+)?)$/);
  if (coords && Math.abs(Number(coords[1])) <= 90 && Math.abs(Number(coords[2])) <= 180) return pin;
  return facts.address || [facts.venue, facts.campus].filter(Boolean).join(', ');
}

export function editionChanges(previous, next) {
  if (!previous || !next || previous.edition === next.edition) return [];
  const fields = new Set([...Object.keys(previous.facts), ...Object.keys(next.facts)]);
  return [...fields]
    .filter((key) => previous.facts[key] !== next.facts[key])
    .map((field) => ({
      field,
      from: previous.facts[field] ?? null,
      to: next.facts[field] ?? null,
    }));
}

export function recoveryDecision(id, session, guide) {
  const { facts } = guide;
  const destination = [facts.venue, facts.building, facts.entrance, facts.room]
    .filter(Boolean)
    .join(' · ');
  const needsSession = !session && Boolean(guide.publicSessions?.length);
  return {
    runId: crypto.randomUUID(),
    role: 23,
    tool: 'Read approved arrival guide',
    at: new Date().toISOString(),
    evidence: id + '/' + (session || 'event') + '/edition/' + guide.edition,
    edition: guide.edition,
    destination,
    needsSession,
    outcome: !destination
      ? 'Destination unavailable'
      : needsSession
        ? 'Choose a published session'
        : 'Approved destination available',
  };
}

export function interactionPayload({
  action,
  consent,
  organizer,
  automated,
  trusted,
  edition,
  session,
  eventId,
  visitorId,
}) {
  if (
    !consent ||
    organizer ||
    automated ||
    !trusted ||
    !['calendar', 'directions'].includes(action)
  )
    return null;
  return { action, consent: true, session: session || null, edition, eventId, visitorId };
}

export function cachedGuide(id, session) {
  try {
    const saved = JSON.parse(
      localStorage.getItem('eventproof.guide.' + id + sessionQuery(session)),
    );
    return saved?.data?.id === id &&
      (saved.data.sessionId || null) === (session || null) &&
      saved.data.facts
      ? saved
      : null;
  } catch {
    return null;
  }
}

export function saveGuide(id, session, record) {
  try {
    localStorage.setItem('eventproof.guide.' + id + sessionQuery(session), JSON.stringify(record));
  } catch {
    /* The current tab can still display the in-memory guide. */
  }
}

export function forgetGuide(id, session) {
  try {
    localStorage.removeItem('eventproof.guide.' + id + sessionQuery(session));
  } catch {}
}
