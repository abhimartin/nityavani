/**
 * Draft plain-language explanations with the Claude Message Batches API and open PRs.
 *
 *   npm run draft-explanations -- --track gita --sample 10 --dry-run    prompts + cost, no API call
 *   npm run draft-explanations -- --track all --dry-run                 every track, per-track cost
 *   npm run draft-explanations -- --track gita --sample 10 --submit     one batch per track
 *   npm run draft-explanations -- --collect all                         write drafts, open one PR per track
 *
 * Offline by design: this is a script the owner runs, never a live feature. Batches are
 * half price and nothing waits on them. Drafts are written with `review: draft` and are
 * never built into the site; the owner edits them in the PR, sets `review: approved`
 * and `reviewed_by`, and merging is the approval.
 *
 * Spend guards: --dry-run makes no API call at all; --submit refuses (exit 3) when the
 * conservative estimate for everything it would send exceeds --budget (default $90),
 * before a client is even created, and refuses (exit 4) when any reading it would send is
 * already in an uncollected batch; --collect reports the measured usage and cost.
 *
 * Credentials: an `ant auth login` profile (preferred; no stored key), or ANTHROPIC_API_KEY
 * set for one command from the Keychain. Never written, logged or passed on; see client().
 * Bill a workspace with its own monthly spend limit in the Anthropic Console.
 *
 * Only readings with no explanation file are drafted, so an approved explanation is
 * never overwritten. Batch records (.drafts/manifest.json) and needs-manual reports
 * stay under .drafts/ (gitignored).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
// Not re-exported from the package root; the exports map serves ./core/*.
import { loadConfig } from '@anthropic-ai/sdk/core/credentials';
import { loadContent } from './lib/load.ts';
import {
  ANSWER_ALLOWANCE,
  batchRequest,
  budgetProblem,
  pendingProblem,
  CALIBRATION_MARGIN,
  calibratedOutput,
  outputPerReading,
  THINKING_ALLOWANCE,
  citableIds,
  DEFAULT_MODEL,
  draftInput,
  estimateCost,
  explanationYaml,
  modelSpec,
  needsManualLines,
  needsManualReport,
  parseEffort,
  prBody,
  processResults,
  sampleSpread,
  usageLines,
  userPrompt,
  type BatchRecord,
  type CostEstimate,
  type DraftInput,
  type Effort,
  type ResultItem,
} from './lib/drafting.ts';

/**
 * The repo root, or NITYAVANI_DRAFTING_ROOT for tests: a throwaway copy of the fixture
 * tree, so the CLI tests do not depend on the live content (they broke once every Gita
 * reading had a draft and --sample had nothing left to pick) or on this machine's
 * .drafts/manifest.json. Content, .drafts and collected files all live under it.
 */
const root = process.env['NITYAVANI_DRAFTING_ROOT'] ? resolve(process.env['NITYAVANI_DRAFTING_ROOT']) : resolve(fileURLToPath(new URL('..', import.meta.url)));
const DRAFTS = join(root, '.drafts');
const MANIFEST = join(DRAFTS, 'manifest.json');
/** Exit code for "refused by the budget guard", distinct from usage (2) and runtime (1) errors. */
const EXIT_OVER_BUDGET = 3;
const EXIT_PENDING = 4;

const { values } = parseArgs({
  options: {
    track: { type: 'string' },
    limit: { type: 'string' },
    sample: { type: 'string' },
    model: { type: 'string', default: DEFAULT_MODEL },
    effort: { type: 'string' },
    budget: { type: 'string', default: '90' },
    'dry-run': { type: 'boolean', default: false },
    submit: { type: 'boolean', default: false },
    collect: { type: 'string' },
    'no-pr': { type: 'boolean', default: false },
  },
});

function usage(message: string): never {
  console.error(message);
  process.exit(2);
}

interface TrackPlan {
  track: string;
  inputs: DraftInput[];
  est: CostEstimate;
}

function eligibleInputs(trackId: string): { all: string[]; inputs: DraftInput[] } {
  const tree = loadContent(root);
  const ids = tree.tracks.map((x) => x.track.id);
  const t = tree.tracks.find((x) => x.track.id === trackId);
  if (!t) usage(`no track "${trackId}"; tracks: ${ids.join(', ')}, or all`);
  const inputs: DraftInput[] = [];
  for (const r of t.readings) {
    if (t.explanations.has(r.id)) continue; // never overwrite a draft or an approved explanation
    const input = draftInput(r, t.track, tree.sources);
    if (input) inputs.push(input);
  }
  return { all: ids, inputs };
}

function plan(trackArg: string, model: string, effort: Effort, outputPerRequest: number | undefined): TrackPlan[] {
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  const sample = values.sample === undefined ? undefined : Number(values.sample);
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 2000)) usage('--limit must be 1..2000');
  if (sample !== undefined && (!Number.isInteger(sample) || sample < 1 || sample > 2000)) usage('--sample must be 1..2000');
  if (limit !== undefined && sample !== undefined) usage('use --limit (the first N) or --sample (N spread across the track), not both');
  const tracks = trackArg === 'all' ? loadContent(root).tracks.map((t) => t.track.id) : [trackArg];
  return tracks.map((track) => {
    let { inputs } = eligibleInputs(track);
    if (sample !== undefined) inputs = sampleSpread(inputs, sample);
    if (limit !== undefined) inputs = inputs.slice(0, limit);
    return { track, inputs, est: estimateCost(inputs.map(userPrompt), model, effort, outputPerRequest) };
  });
}

function readManifest(): BatchRecord[] {
  if (!existsSync(MANIFEST)) return [];
  // A corrupt manifest is an error, never silently reset: it is the only record of
  // which batches were paid for (A10).
  const parsed = JSON.parse(readFileSync(MANIFEST, 'utf8')) as { batches?: BatchRecord[] };
  if (!Array.isArray(parsed.batches)) throw new Error(`${MANIFEST} has no "batches" list; fix or move it before continuing`);
  return parsed.batches;
}

function writeManifest(batches: BatchRecord[]): void {
  mkdirSync(DRAFTS, { recursive: true });
  writeFileSync(MANIFEST, JSON.stringify({ batches }, null, 2) + '\n');
}

/**
 * Credentials are whatever the SDK resolves, in its order: ANTHROPIC_API_KEY, then
 * ANTHROPIC_AUTH_TOKEN, then an `ant auth login` profile (short-lived OAuth token, no
 * stored key; preferred). This check only turns "nothing found" into a usage error
 * before any request; the SDK reads the credential itself and it is never handled here.
 */
async function client(): Promise<Anthropic> {
  const env = process.env;
  if (!env['ANTHROPIC_API_KEY'] && !env['ANTHROPIC_AUTH_TOKEN']) {
    let profile: unknown = null;
    try {
      profile = await loadConfig();
    } catch (e) {
      // ANTHROPIC_PROFILE names a profile that does not exist.
      usage(`Could not load the Anthropic profile: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (profile === null) {
      usage('No Anthropic credentials found. Run `ant auth login` (preferred, no stored key), or set ANTHROPIC_API_KEY for this one command. See README "Drafting explanations".');
    }
  }
  return new Anthropic();
}

const usd = (n: number) => `$${n.toFixed(2)}`;

async function main(): Promise<void> {
  if (values.collect) return collect(values.collect);
  if (!values.track) usage('--track <id|all> is required (or --collect <batch-id|all>)');
  const model = values.model!;
  try {
    modelSpec(model);
  } catch (e) {
    usage((e as Error).message);
  }
  let effort: Effort;
  try {
    effort = parseEffort(values.effort, model);
  } catch (e) {
    usage((e as Error).message);
  }
  const budget = Number(values.budget);
  const calibration = calibratedOutput(readManifest(), model, effort);
  const plans = plan(values.track, model, effort, calibration?.perRequest);
  const total = plans.reduce((s, p) => s + p.est.usd, 0);
  const requests = plans.reduce((s, p) => s + p.inputs.length, 0);

  if (!values.submit || values['dry-run']) {
    const first = plans.find((p) => p.inputs.length)?.inputs[0];
    if (first) console.log(`--- example prompt: ${first.reading.id} ---\n${userPrompt(first)}\n`);
  }
  const outputBasis = calibration
    ? `output ${calibration.perRequest} tokens/reading = measured average of ${calibration.results} earlier results x ${CALIBRATION_MARGIN}`
    : `output ${outputPerReading(effort)} tokens/reading = ${THINKING_ALLOWANCE[effort]} thinking allowance for effort ${effort} + ${ANSWER_ALLOWANCE} answer (not yet measured; a sample run calibrates it)`;
  console.log(`Model ${model}, effort ${effort}, Batches API prices. Conservative estimate; ${outputBasis}:`);
  for (const p of plans) {
    console.log(`  ${p.track.padEnd(16)} ${String(p.inputs.length).padStart(4)} readings  ${p.est.inputTokens.toLocaleString('en-US').padStart(10)} in  ${p.est.outputTokens.toLocaleString('en-US').padStart(11)} out (incl. thinking)  ${usd(p.est.usd).padStart(8)}`);
  }
  const share = budget > 0 ? ` = ${((total / budget) * 100).toFixed(1)}% of --budget ${usd(budget)}` : '';
  console.log(`  ${'total'.padEnd(16)} ${String(requests).padStart(4)} readings  ${usd(total)}${share}`);

  if (!values.submit || values['dry-run']) {
    console.log('Dry run: nothing was sent. Add --submit (and drop --dry-run) to create the batches.');
    return;
  }
  // Budget guard before a client exists: an over-budget run can never reach the API.
  const problem = budgetProblem(total, budget);
  if (problem) {
    console.error(problem);
    process.exit(EXIT_OVER_BUDGET);
  }
  if (requests === 0) {
    console.log('Nothing to draft: every reading already has an explanation file.');
    return;
  }
  // Duplicate guard, also before a client exists: never pay twice for the same readings.
  const manifest = readManifest();
  const pending = pendingProblem(
    manifest,
    plans.flatMap((p) => p.inputs.map((i) => i.reading.id)),
  );
  if (pending) {
    console.error(pending);
    process.exit(EXIT_PENDING);
  }

  const api = await client();
  for (const p of plans) {
    if (p.inputs.length === 0) continue;
    const batch = await api.messages.batches.create({ requests: p.inputs.map((i) => batchRequest(i, model, effort)) });
    // Recorded immediately, one batch at a time: if a later track fails to submit, the
    // batches already paid for are still on file for --collect.
    manifest.push({
      batchId: batch.id,
      track: p.track,
      model,
      effort,
      submittedAt: new Date().toISOString(),
      estimateUsd: p.est.usd,
      readings: p.inputs.map((i) => i.reading.id),
      allowed: Object.fromEntries(p.inputs.map((i) => [i.reading.id, citableIds(i)])),
    });
    writeManifest(manifest);
    console.log(`Submitted ${p.track}: batch ${batch.id} (${p.inputs.length} requests, est. ${usd(p.est.usd)}).`);
  }
  console.log('Most batches finish within an hour. Collect with: npm run draft-explanations -- --collect all');
}

async function collect(target: string): Promise<void> {
  if (target !== 'all' && !/^msgbatch_[A-Za-z0-9]+$/.test(target)) usage('--collect takes a batch id (msgbatch_...) or all');
  const manifest = readManifest();
  const todo = target === 'all' ? manifest.filter((b) => !b.collectedAt) : manifest.filter((b) => b.batchId === target);
  if (todo.length === 0) {
    if (target === 'all') console.log('No uncollected batches in .drafts/manifest.json.');
    else throw new Error(`no record of ${target} in .drafts/manifest.json; was it submitted from this clone?`);
    return;
  }
  const api = await client();
  const startRef = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  let failedOutright = 0;
  const pending: string[] = [];

  for (const record of todo) {
    const status = await api.messages.batches.retrieve(record.batchId);
    if (status.processing_status !== 'ended') {
      pending.push(`${record.batchId} (${record.track}): ${status.processing_status}`);
      continue;
    }
    const items: ResultItem[] = [];
    // The SDK's result type is passed in as ResultItem: tsc checks they are compatible.
    for await (const item of await api.messages.batches.results(record.batchId)) items.push(item);
    const { drafts, needsManual, usage: used } = processResults(items, record);

    const written: string[] = [];
    for (const [id, draft] of drafts) {
      const slug = id.slice(record.track.length + 1);
      const file = join('content', record.track, 'explanations', `${slug}.yml`);
      if (existsSync(join(root, file))) {
        needsManual.push({ id, kind: 'exists', detail: `${file} already exists, not overwritten` });
        continue;
      }
      mkdirSync(join(root, 'content', record.track, 'explanations'), { recursive: true });
      writeFileSync(join(root, file), explanationYaml(id, record.model, draft));
      written.push(file);
    }
    mkdirSync(DRAFTS, { recursive: true });
    const reportFile = join(DRAFTS, `needs-manual-${record.track}-${record.batchId}.md`);
    writeFileSync(reportFile, needsManualReport(record, needsManual, used));

    console.log(`\n${record.track} (${record.batchId}): ${written.length} drafts written, ${needsManual.length} need manual attention.`);
    if (needsManual.length) console.log(`Needs manual (also in ${reportFile}):\n  ${needsManualLines(needsManual, 50).join('\n  ')}`);
    console.log(usageLines(used, record.model, record.effort).map((l) => `  ${l}`).join('\n'));
    if (written.length === 0 && needsManual.length > 0) failedOutright += 1;

    if (written.length > 0 && !values['no-pr']) openPr(record, written, startRef, prBody(record, written.length, needsManual, used));
    record.collectedAt = new Date().toISOString();
    record.measured = { billed: used.billed, output: used.output };
    writeManifest(manifest);
  }

  if (pending.length) console.log(`\nNot finished yet, collect again later:\n  ${pending.join('\n  ')}`);
  // A batch where nothing could be written is a failure, not a quiet success (A10).
  if (failedOutright) {
    console.error(`\n${failedOutright} batch(es) produced no drafts at all; see the needs-manual reports in .drafts/.`);
    process.exit(1);
  }
}

/** One branch and PR per batch (one batch per track), starting from and returning to startRef. */
function openPr(record: BatchRecord, written: string[], startRef: string, body: string): void {
  // Validate the whole tree before anything leaves the machine.
  execFileSync('node', ['scripts/validate-content.ts'], { cwd: root, stdio: 'inherit' });
  const branch = `explanations/${record.track}-${record.batchId.slice(-8).toLowerCase()}`;
  // Argument arrays, never a shell string (A05).
  const git = (...a: string[]) => execFileSync('git', a, { cwd: root, stdio: 'inherit' });
  git('checkout', '-b', branch);
  git('add', '--', ...written);
  git('commit', '-s', '-m', `AI-drafted explanations for ${record.track} (${written.length}), for review\n\nBatch ${record.batchId}, model ${record.model}, effort ${record.effort}. Every file is review: draft.`);
  git('push', '-u', 'origin', branch);
  execFileSync('gh', ['pr', 'create', '--head', branch, '--title', `Draft explanations: ${record.track} (${written.length})`, '--body', body], { cwd: root, stdio: 'inherit' });
  git('checkout', startRef);
}

main().catch((e: unknown) => {
  // Error messages only: the SDK never includes the key in them, and no request body is printed.
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
