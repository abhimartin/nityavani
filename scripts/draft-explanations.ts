/**
 * Draft plain-language explanations with the Claude Message Batches API and open a PR.
 *
 *   npm run draft-explanations -- --track gita --limit 60 --dry-run     prompts + cost, no API call
 *   npm run draft-explanations -- --track gita --limit 60 --submit      create a batch, print its id
 *   npm run draft-explanations -- --collect <batch-id>                  write drafts, open a PR
 *
 * Offline by design: this is a script the owner runs, never a live feature. Batches are
 * half price and nothing waits on them. Drafts are written with `review: draft` and are
 * never built into the site; the owner edits them in the PR, sets `review: approved`
 * and `reviewed_by`, and merging is the approval.
 *
 * The API key comes from ANTHROPIC_API_KEY only (see README: read it from the Keychain
 * into the environment for one command). It is never written, logged or passed on.
 * Set a monthly spend limit on the key in the Anthropic Console as well.
 *
 * Only readings with no explanation file are drafted, so an approved explanation is
 * never overwritten. Batch ids and raw results are kept under .drafts/ (gitignored).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { loadContent } from './lib/load.ts';
import { batchRequest, citableIds, DEFAULT_MODEL, draftInput, estimateCost, explanationYaml, userPrompt, validateDraft, type DraftInput } from './lib/drafting.ts';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DRAFTS = join(root, '.drafts');

const { values } = parseArgs({
  options: {
    track: { type: 'string' },
    limit: { type: 'string', default: '60' },
    model: { type: 'string', default: DEFAULT_MODEL },
    'dry-run': { type: 'boolean', default: false },
    submit: { type: 'boolean', default: false },
    collect: { type: 'string' },
    'no-pr': { type: 'boolean', default: false },
  },
});

function selectInputs(trackId: string, limit: number): DraftInput[] {
  const tree = loadContent(root);
  const t = tree.tracks.find((x) => x.track.id === trackId);
  if (!t) throw new Error(`no track "${trackId}"; tracks: ${tree.tracks.map((x) => x.track.id).join(', ')}`);
  const out: DraftInput[] = [];
  for (const r of t.readings) {
    if (out.length >= limit) break;
    if (t.explanations.has(r.id)) continue; // never overwrite a draft or an approved explanation
    const input = draftInput(r, t.track, tree.sources);
    if (input) out.push(input);
  }
  return out;
}

function client(): Anthropic {
  if (!process.env['ANTHROPIC_API_KEY']) {
    console.error('ANTHROPIC_API_KEY is not set. See README "Drafting explanations" for reading it from the Keychain.');
    process.exit(2);
  }
  // The SDK reads the key from the environment itself; it is never handled here.
  return new Anthropic();
}

async function main(): Promise<void> {
  if (values.collect) return collect(values.collect);
  if (!values.track) {
    console.error('--track is required (or --collect <batch-id>)');
    process.exit(2);
  }
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 2000) throw new Error('--limit must be 1..2000');
  const inputs = selectInputs(values.track, limit);
  const model = values.model!;
  const est = estimateCost(inputs.map(userPrompt), model);

  if (values['dry-run'] || !values.submit) {
    for (const i of inputs.slice(0, 2)) {
      console.log(`--- ${i.reading.id} ---\n${userPrompt(i)}\n`);
    }
    console.log(`${inputs.length} readings without an explanation in ${values.track} (limit ${limit}).`);
    console.log(`Model ${model}, Batches API (50% price). Estimate, deliberately high: ${est.inputTokens.toLocaleString()} input + ${est.outputTokens.toLocaleString()} output tokens = about $${est.usd.toFixed(2)}.`);
    if (!values.submit) console.log('Dry run: nothing was sent. Add --submit to create the batch.');
    return;
  }

  const batch = await client().messages.batches.create({ requests: inputs.map((i) => batchRequest(i, model)) });
  mkdirSync(DRAFTS, { recursive: true });
  writeFileSync(join(DRAFTS, `${batch.id}.json`), JSON.stringify({ track: values.track, model, readings: inputs.map((i) => i.reading.id), allowed: Object.fromEntries(inputs.map((i) => [i.reading.id, citableIds(i)])) }, null, 2));
  console.log(`Submitted batch ${batch.id} (${inputs.length} requests, est. $${est.usd.toFixed(2)}). Most finish within an hour.`);
  console.log(`Collect with: npm run draft-explanations -- --collect ${batch.id}`);
}

async function collect(batchId: string): Promise<void> {
  if (!/^msgbatch_[A-Za-z0-9]+$/.test(batchId)) throw new Error('that does not look like a batch id');
  const metaFile = join(DRAFTS, `${batchId}.json`);
  if (!existsSync(metaFile)) throw new Error(`no record of ${batchId} in .drafts/; was it submitted from this clone?`);
  const meta = JSON.parse(readFileSync(metaFile, 'utf8')) as { track: string; model: string; allowed: Record<string, string[]> };
  const api = client();
  const status = await api.messages.batches.retrieve(batchId);
  if (status.processing_status !== 'ended') {
    console.log(`Batch ${batchId} is ${status.processing_status}; try again later.`);
    return;
  }

  const written: string[] = [];
  const rejected: string[] = [];
  for await (const item of await api.messages.batches.results(batchId)) {
    const id = item.custom_id;
    const allowed = meta.allowed[id];
    if (!allowed) {
      rejected.push(`${id}: not part of this batch's record`);
      continue;
    }
    if (item.result.type !== 'succeeded') {
      rejected.push(`${id}: ${item.result.type}`);
      continue;
    }
    const msg = item.result.message;
    if (msg.stop_reason !== 'end_turn') {
      rejected.push(`${id}: stopped (${msg.stop_reason})`);
      continue;
    }
    const text = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    const draft = validateDraft(text, allowed);
    if (!draft.ok) {
      rejected.push(`${id}: ${draft.reasons.join('; ')}`);
      continue;
    }
    const slug = id.slice(meta.track.length + 1);
    const file = join('content', meta.track, 'explanations', `${slug}.yml`);
    if (existsSync(join(root, file))) {
      rejected.push(`${id}: ${file} already exists, not overwritten`);
      continue;
    }
    mkdirSync(join(root, 'content', meta.track, 'explanations'), { recursive: true });
    writeFileSync(join(root, file), explanationYaml(id, meta.model, draft));
    written.push(file);
  }
  console.log(`${written.length} drafts written, ${rejected.length} rejected.`);
  if (rejected.length) console.log(`Rejected:\n  ${rejected.join('\n  ')}`);
  if (written.length === 0 || values['no-pr']) return;

  // Validate the whole tree before anything leaves the machine.
  execFileSync('node', ['scripts/validate-content.ts'], { cwd: root, stdio: 'inherit' });
  const branch = `explanations/${meta.track}-${batchId.slice(-8).toLowerCase()}`;
  const git = (...a: string[]) => execFileSync('git', a, { cwd: root, stdio: 'inherit' });
  git('checkout', '-b', branch);
  git('add', '--', ...written);
  git('commit', '-s', '-m', `AI-drafted explanations for ${meta.track} (${written.length}), for review\n\nBatch ${batchId}, model ${meta.model}. Every file is review: draft.`);
  git('push', '-u', 'origin', branch);
  const body = [
    `${written.length} explanations drafted by ${meta.model} (batch \`${batchId}\`). **All are \`review: draft\` and none is built into the site.**`,
    '',
    'To approve one: edit it until you are happy, set `review: approved` and `reviewed_by: <your name>`. Delete any you do not want. Merging is the approval.',
    '',
    rejected.length ? `Rejected by validation (not written): ${rejected.length}. See the script output.` : 'None rejected.',
    '',
    '## Checklist',
    '',
    '- [x] I confirm this is my own work or public domain, I license my contribution under CC BY-SA 4.0 (content) or MIT (code), and it contains no copyrighted text.',
    '- [x] Every commit is signed off (`git commit -s`), certifying the [Developer Certificate of Origin](https://developercertificate.org).',
    '- [x] Plain text only: no HTML, no links except to the allowed sources listed in CONTRIBUTING.md.',
    '- [x] I have not changed an original verse, unless this PR is a correction with a printed reference above.',
  ].join('\n');
  execFileSync('gh', ['pr', 'create', '--title', `Draft explanations: ${meta.track} (${written.length})`, '--body', body], { cwd: root, stdio: 'inherit' });
}

main().catch((e: unknown) => {
  // Error messages only: the SDK never includes the key in them, and no request body is printed.
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
