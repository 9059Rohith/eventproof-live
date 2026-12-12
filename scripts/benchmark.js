import { performance } from 'node:perf_hooks';
import { compare } from '../server/evidence.js';
import { seedSources, observation } from '../server/sources.js';
const sample = seedSources();
function measure(label, fn) {
  for (let i = 0; i < 40; i++) fn();
  const times = Array.from({ length: 500 }, () => {
    const t = performance.now();
    fn();
    return performance.now() - t;
  }).sort((a, b) => a - b);
  const quantile = (q) => Number(times[Math.ceil(times.length * q) - 1].toFixed(4));
  return {
    operation: label,
    samples: times.length,
    p50_ms: quantile(0.5),
    p95_ms: quantile(0.95),
    p99_ms: quantile(0.99),
  };
}
console.log(
  JSON.stringify(
    [
      measure('extract both source texts and compare', () =>
        compare(observation(sample.official.text), observation(sample.listing.text)),
      ),
      measure('compare stored claims', () => compare(sample.official, sample.listing)),
    ],
    null,
    2,
  ),
);
