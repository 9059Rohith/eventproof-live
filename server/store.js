import { Problem } from './workflow.js';
let sql;
async function local() {
  if (!sql) {
    const { DatabaseSync } = await import('node:sqlite');
    const { mkdirSync } = await import('node:fs');
    const dir = process.env.EVENTPROOF_DATA || '.state';
    mkdirSync(dir, { recursive: true });
    sql = new DatabaseSync(dir + '/events.sqlite');
    sql.exec(
      'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL)',
    );
  }
  return sql;
}
const remote = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
export async function readCase(id) {
  if (remote()) {
    const { get } = await import('@vercel/blob');
    const r = await get('cases/' + id + '.json', {
      access: 'private',
      useCache: false,
      // Compression weakens the HTTP ETag. Request the stored representation for ifMatch.
      headers: { 'accept-encoding': 'identity' },
    });
    if (!r || r.statusCode !== 200) return null;
    return { data: JSON.parse(await new Response(r.stream).text()), tag: r.blob.etag };
  }
  if (process.env.VERCEL) throw new Error('Production store unavailable.');
  const row = (await local()).prepare('SELECT body, revision FROM cases WHERE id=?').get(id);
  return row ? { data: JSON.parse(row.body), tag: row.revision } : null;
}
export async function saveCase(data, tag) {
  const body = JSON.stringify(data);
  if (remote()) {
    const { put, BlobPreconditionFailedError } = await import('@vercel/blob');
    try {
      await put('cases/' + data.id + '.json', body, {
        access: 'private',
        contentType: 'application/json',
        addRandomSuffix: false,
        allowOverwrite: tag !== undefined,
        ...(tag !== undefined ? { ifMatch: tag } : {}),
      });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError)
        throw new Problem(409, 'A newer revision exists. Reload and retry.');
      throw e;
    }
  } else {
    if (process.env.VERCEL) throw new Error('Production store unavailable.');
    const db = await local();
    if (tag === undefined)
      db.prepare('INSERT INTO cases VALUES(?,?,?)').run(data.id, data.revision, body);
    else if (
      db
        .prepare('UPDATE cases SET revision=?,body=? WHERE id=? AND revision=?')
        .run(data.revision, body, data.id, tag).changes !== 1
    )
      throw new Problem(409, 'A newer revision exists. Reload and retry.');
  }
}
