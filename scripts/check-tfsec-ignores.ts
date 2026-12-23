/**
 * Fail when the set of suppressed tfsec rules drifts from infra/tfsec-ignores.json.
 *
 * tfsec exiting clean is not enough. An inline `#tfsec:ignore:` binds to whatever follows
 * it, so a resource written under an existing directive silently inherits a suppression
 * nobody argued for, and any line inserted between a directive and its resource silently
 * detaches it. Every directive here sits on the `resource` line for that reason, and this
 * check pins the suppressions by rule id and count, so a change is a reviewable diff of
 * the baseline, not a side effect. (Ported from the quiz repo, where both directions bit.)
 *
 * Regenerate after a reviewed change: `make tfsec-baseline`.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BASELINE = 'infra/tfsec-ignores.json';
const IGNORED = 2; // tfsec result status: 0 failed, 1 passed, 2 ignored

let raw: string;
try {
  raw = execFileSync('tfsec', ['infra/', '--format', 'json', '--include-ignored'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
} catch (e) {
  // tfsec exits non-zero when it finds something; the JSON is still on stdout.
  const out = (e as { stdout?: string }).stdout;
  if (!out) {
    console.error(`could not run tfsec: ${(e as Error).message}`);
    process.exit(2);
  }
  raw = out;
}

const results = (JSON.parse(raw) as { results?: { long_id: string; status: number }[] | null }).results ?? [];
const actual: Record<string, number> = {};
for (const r of results) if (r.status === IGNORED) actual[r.long_id] = (actual[r.long_id] ?? 0) + 1;
const expected = JSON.parse(readFileSync(BASELINE, 'utf8')) as Record<string, number>;
const drift = [...new Set([...Object.keys(expected), ...Object.keys(actual)])]
  .sort()
  .map((rule) => ({ rule, was: expected[rule] ?? 0, now: actual[rule] ?? 0 }))
  .filter((d) => d.was !== d.now);

if (drift.length === 0) {
  console.log(`tfsec ignores OK: ${Object.values(actual).reduce((a, b) => a + b, 0)} suppressions, unchanged`);
  process.exit(0);
}
console.error('tfsec suppressions drifted from the baseline:');
for (const d of drift) console.error(`  ${d.now > d.was ? 'NEW SUPPRESSION ' : 'suppression lost'} ${d.rule}: ${d.was} -> ${d.now}`);
console.error(`\nLook at the resource, not the file. If the change is intended, update ${BASELINE} in the same commit.`);
process.exit(1);
