import { randomUUID, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { seedSources, observation, importUrl, safeUrl } from './sources.js';
import { compare } from './evidence.js';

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
export function publicFields(source) {
  return Object.fromEntries(
    Object.entries(source.claims)
      .filter(([, v]) => v.key && !v.ambiguous)
      .map(([k, v]) => [k, v.value]),
  );
}
export function desk(data) {
  const { owner, ...safe } = data;
  const findings = compare(data.official, data.listing, data.aliases);
  return { ...safe, findings, sourceFresh: !data.official.error && !data.listing.error };
}
function log(data, message) {
  data.revision++;
  data.history = [
    ...data.history,
    { at: new Date().toISOString(), action: message, revision: data.revision },
  ].slice(-60);
  return data;
}
function checkRevision(data, input) {
  if (input.revision !== data.revision)
    fail(409, 'This workspace changed. Reload it and review the current evidence.');
}
async function readInput(input) {
  try {
    if (input.mode === 'url') return await importUrl(input.url);
    if (!['paste', 'ocr'].includes(input.mode)) fail(400, 'Select a supported evidence type.');
    return observation(input.text, input.mode);
  } catch (e) {
    throw new Problem(422, e.message);
  }
}
export async function mutate(original, op, input) {
  const data = structuredClone(original);
  if (
    op === 'approve' &&
    data.published?.proposalId &&
    input.proposalId === data.published.proposalId
  )
    return original;
  checkRevision(data, input);
  if (op === 'source') {
    if (!['official', 'listing'].includes(input.side)) fail(400, 'Choose a source.');
    data[input.side] = await readInput(input);
    return log(
      data,
      (input.side === 'official' ? 'Organizer reference' : 'Compared listing') + ' updated',
    );
  }
  if (op === 'refresh') {
    await Promise.all(
      ['official', 'listing'].map(async (side) => {
        const previous = data[side];
        if (!previous.url) return;
        try {
          data[side] = await importUrl(safeUrl(previous.url));
        } catch (e) {
          data[side] = {
            ...previous,
            error: { at: new Date().toISOString(), message: e.message.slice(0, 220) },
          };
        }
      }),
    );
    return log(data, 'Sources rechecked; pasted evidence retained as supplied');
  }
  if (op === 'alias') {
    const x = data.official.claims.venue?.value,
      y = data.listing.claims.venue?.value;
    if (!x || !y || x === y || data.aliases.length >= 30)
      fail(422, 'Two distinct named venues are required, with up to 30 saved aliases.');
    if (data.official.claims.event?.key !== data.listing.claims.event?.key)
      fail(422, 'Confirm event identity before adding a venue alias.');
    data.aliases.push([x, y]);
    return log(data, 'Organizer confirmed venue alias');
  }
  if (op === 'propose') {
    const facts = publicFields(data.official);
    if (!facts.event || !facts.venue || !data.official.claims.date?.key || data.official.error)
      fail(
        422,
        'Provide a readable official event name, venue and full date before preparing a guide.',
      );
    const issues = compare(data.official, data.listing, data.aliases).filter(
      (f) => f.status === 'conflict',
    );
    const lines = Object.entries(facts).map(
      ([k, v]) => k.charAt(0).toUpperCase() + k.slice(1) + ': ' + v,
    );
    data.proposal = {
      id: randomUUID(),
      base: data.revision + 1,
      facts,
      dateKey: data.official.claims.date.key,
      correction: lines.join('\n'),
      impact: issues.map((f) => f.field),
      external: issues.length ? 'Request review from the listing owner' : 'Review source coverage',
    };
    return log(data, 'Correction prepared for approval');
  }
  if (op === 'approve') {
    const p = data.proposal;
    if (!p || p.id !== input.proposalId || p.base !== data.revision)
      fail(409, 'This proposal is stale. Prepare a new correction using the latest evidence.');
    data.published = {
      proposalId: p.id,
      edition: (data.published?.edition || 0) + 1,
      publishedAt: new Date().toISOString(),
      facts: p.facts,
      date: p.dateKey,
      correction: p.correction,
    };
    data.proposal = null;
    return log(data, 'Arrival guide and calendar published');
  }
  fail(404, 'Unknown workspace action.');
}
