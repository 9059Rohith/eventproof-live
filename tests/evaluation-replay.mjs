/**
 * Compare locked, organizer-annotated real amendments. Runs entirely offline.
 * node tests/evaluation-replay.mjs [baseline-ref] [candidate-ref|working]
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const material = JSON.parse(await readFile(join(root, 'tests/evaluation-materials.json'), 'utf8'));
const inputHash = createHash('sha256').update(JSON.stringify(material)).digest('hex');
const baseline = process.argv[2] || '42ecc37f6483138d12ef9953c5e7cde30ee21d0f';
const candidate = process.argv[3] || 'working';
const workspace = join(root, 'artifacts', 'evaluation');
await mkdir(workspace, { recursive: true });

function transcript(row, side, named) {
  const lines = Object.entries(row[side]).map(([field, value]) =>
    named ? field + ': ' + value : value
  );
  return ['Event: ' + row.event, ...lines].join('\n');
}

function runSet(engine, mode) {
  const totals = {
    decisions: 0, labeledConflicts: 0, labeledAgreements: 0, trueAlarms: 0,
    correctAgreements: 0, falseAlarms: 0, missedByAgreement: 0, abstentions: 0,
    abstainedConflicts: 0, missedIncludingAbstentions: 0,
  };
  const predictions = [];
  for (const row of material) {
    const named = mode === 'namedFields';
    const current = engine.extract(transcript(row, 'after', named));
    const previous = engine.extract(transcript(row, 'before', named));
    const findings = engine.compare(current, previous);
    for (const [field, expected] of Object.entries(row.labels)) {
      const value = findings.find((item) => item.field === field)?.status;
      const actual = ['conflict', 'consistent'].includes(value) ? value : 'abstained';
      const conflict = expected === 'conflict';
      totals.decisions++;
      totals[conflict ? 'labeledConflicts' : 'labeledAgreements']++;
      if (actual === 'abstained') {
        totals.abstentions++;
        if (conflict) totals.abstainedConflicts++;
      } else if (actual === 'conflict') {
        totals[conflict ? 'trueAlarms' : 'falseAlarms']++;
      } else {
        totals[conflict ? 'missedByAgreement' : 'correctAgreements']++;
      }
      predictions.push({ id: row.id, field, expected, actual });
    }
  }
  totals.missedIncludingAbstentions = totals.missedByAgreement + totals.abstainedConflicts;
  return { totals, predictions };
}

async function compareRevision(ref) {
  const dir = await mkdtemp(join(workspace, 'revision-'));
  try {
    let commit = 'working';
    if (ref !== 'working') {
      if (!/^[0-9a-f]{7,40}$/i.test(ref)) throw new Error('Use an immutable Git commit hash.');
      commit = execFileSync('git',['rev-parse','--verify',ref+'^{commit}'],{cwd:root,encoding:'utf8'}).trim();
    }
    const hash = createHash('sha256');
    for (const file of ['server/evidence.js','shared/clock.js']) {
      const source = commit === 'working'
        ? await readFile(join(root,file), 'utf8')
        : execFileSync('git',['show',commit+':'+file],{cwd:root,encoding:'utf8'});
      const body = source.replaceAll('\r\n','\n');
      hash.update(file + '\0' + body + '\0');
      const target = join(dir,file);
      await mkdir(dirname(target),{recursive:true});
      await writeFile(target,body);
    }
    const engine = await import(pathToFileURL(join(dir,'server/evidence.js')).href);
    return { revision:commit, evaluatedCodeSha256:hash.digest('hex'), namedFields:runSet(engine,'namedFields'), unlabeledFragments:runSet(engine,'unlabeledFragments') };
  } finally {
    await rm(dir,{recursive:true,force:true});
  }
}

const report = { inputSha256:inputHash, sourceNotices:material.length, baseline:await compareRevision(baseline), candidate:await compareRevision(candidate) };
await writeFile(join(workspace,'paired-results.json'),JSON.stringify(report,null,2)+'\n');
for(const [name,version] of [['baseline',report.baseline],['candidate',report.candidate]]) {
  for(const mode of ['namedFields','unlabeledFragments']) console.log(name,mode,JSON.stringify(version[mode].totals));
}
console.log('Input SHA-256',inputHash,'Candidate code SHA-256',report.candidate.evaluatedCodeSha256);
console.log('Per-field decisions: artifacts/evaluation/paired-results.json');
