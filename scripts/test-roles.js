import { spawnSync } from 'node:child_process';
import { roleNames } from '../shared/roles.js';
const cases = {
  4: ['sessions', '04 session reader'],
  5: ['role-audit', 'role 05'],
  8: ['sessions', '08 session resolver'],
  16: ['sessions', '16 session correction drafter'],
  17: ['sessions', '17 scoped approval'],
  18: ['sessions', '18 scoped publication'],
  19: ['attendee-roles', '19 guide verifier'],
  20: ['attendee-roles', '20 calendar verifier'],
  21: ['role-audit', 'role 21'],
  22: ['operations', 'role 22'],
  23: ['attendee-roles', '23 recovery'],
  24: ['operations', 'role 24'],
};
let failures = 0;
for (let role = 1; role <= 24; role++) {
  const [file, pattern] = cases[role] || ['role-audit', 'role ' + role + ' '];
  const r = spawnSync(
    process.execPath,
    ['--test', '--test-reporter=tap', '--test-name-pattern', pattern, 'tests/' + file + '.test.js'],
    { encoding: 'utf8' },
  );
  const ok = r.status === 0 && /^ok \d+ - /m.test(r.stdout) && !/# pass 0\b/.test(r.stdout);
  if (!ok) {
    failures++;
    console.error(r.stdout, r.stderr);
  }
  console.log(
    String(role).padStart(2, '0') + ' ' + roleNames[role] + ' — ' + (ok ? 'PASS' : 'FAIL'),
  );
}
process.exitCode = failures ? 1 : 0;
