import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extract, compare } from '../server/evidence.js';

const notices = JSON.parse(
  await readFile(new URL('../tests/evaluation-materials.json', import.meta.url)),
);
const escape = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const inspect = (event, values) =>
  extract(
    [
      'Event: ' + event,
      ...Object.entries(values).map(([field, value]) => field + ': ' + value),
    ].join('\n'),
  );
let correctAgreements = 0,
  detected = 0,
  missed = 0,
  falseAlarms = 0,
  abstained = 0;
const cards = notices
  .map((notice) => {
    const findings = compare(
      inspect(notice.event, notice.after),
      inspect(notice.event, notice.before),
    );
    const rows = Object.entries(notice.labels)
      .map(([field, expected]) => {
        const result = findings.find((item) => item.field === field);
        const actual = result?.status || 'uncertain';
        if (actual === 'consistent' && expected === 'consistent') correctAgreements++;
        if (actual === 'conflict' && expected === 'conflict') detected++;
        if (actual !== 'conflict' && expected === 'conflict') missed++;
        if (actual === 'conflict' && expected !== 'conflict') falseAlarms++;
        if (!['consistent', 'conflict'].includes(actual)) abstained++;
        return (
          '<tr>' +
          [
            field,
            notice.before[field] ?? 'Unspecified',
            notice.after[field] ?? 'Unspecified',
            expected,
            actual,
          ]
            .map((value) => '<td>' + escape(value) + '</td>')
            .join('') +
          '</tr>'
        );
      })
      .join('');
    return (
      '<details><summary>' +
      escape(notice.event) +
      '</summary><p>' +
      escape(notice.locator) +
      ' &middot; <a href="' +
      escape(notice.url) +
      '">' +
      escape(notice.authority) +
      '</a></p><div class="scroll"><table><thead><tr><th>Field</th><th>Before</th><th>After</th><th>Publisher label</th><th>Engine result</th></tr></thead><tbody>' +
      rows +
      '</tbody></table></div></details>'
    );
  })
  .join('');
await mkdir('dist/evaluation', { recursive: true });
await writeFile(
  'dist/evaluation/index.html',
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Public notice evaluation | EventProof Live</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f6f8f2;color:#17382b;font:1rem/1.6 system-ui}main{max-width:900px;margin:auto;padding:clamp(18px,5vw,48px)}h1{font:normal clamp(2rem,5vw,3.8rem)/1.1 Georgia,serif;margin:1em 0 .4em}a{color:#125a42}summary{cursor:pointer;font-weight:650;padding:1rem 0}details{border-top:1px solid #adbdad}.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;background:white;margin-bottom:1rem}td,th{padding:.6rem;text-align:left;border-bottom:1px solid #d2ddd2}aside{background:#e4eddd;padding:1rem;border-radius:8px}p{max-width:74ch}</style><main><a href="/">EventProof Live</a><h1>What did the checker catch?</h1><p>Six public event amendments contain twelve labeled fields. Expand a notice to compare the original wording, the publisher's correction and the decision produced by this release at build time.</p><aside><strong>${detected}/6 changes detected &middot; ${correctAgreements}/6 agreements recognized</strong><br>${falseAlarms} false alarms &middot; ${missed} missed changes &middot; ${abstained} abstentions. A missed change can also be an abstention.</aside><h2>Inspect each notice</h2>${cards}<p>This diagnostic uses transcribed, named fields. The notices were available during development. Performance on new or unlabeled notices can differ.</p><p><a href="https://github.com/9059Rohith/eventproof-live/blob/main/docs/EVALUATION.md">Method, baseline and fragment results</a> &middot; <a href="/demo/">Watch the event workflow</a></p></main></html>`,
);
