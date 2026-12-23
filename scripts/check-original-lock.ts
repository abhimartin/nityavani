/**
 * The original verse text is locked. A PR that changes, removes or renames the
 * `original` of any reading that already exists on the base branch fails, as does a
 * PR that changes a source record's `licence`.
 *
 * Why: the originals are the one part of this repo every reader trusts without
 * checking, and a public repo takes PRs from anyone. A one-character change to a
 * Sanskrit verse is easy to miss in review and would be published to every reader of
 * that track. So the default is "no", enforced by a machine, and the exception is
 * explicit:
 *
 *   - label `original-text-change` on the PR  -> originals may change (a real
 *     correction against the printed source, argued in the PR);
 *   - label `licence-change`                  -> a source's licence may change
 *     (Gita Press `pending` -> `licensed` when the permission arrives).
 *
 * Labels can only be applied by people with triage access or above, which on this
 * repo is the owner alone, so a label is the owner's approval. The workflow passes the
 * label state in as a boolean (`contains(...)`), never as interpolated text.
 *
 * New readings are not locked (there is nothing to compare with); they are reviewed
 * like any other PR, and CODEOWNERS flags the readings folders.
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { changedFiles, mergeBase, showAt } from './lib/git.ts';

export interface LockInput {
  path: string;
  status: string;
  from?: string;
  base: string | null;
  head: string | null;
}

type Y = Record<string, unknown> | null;
const load = (text: string | null): Y => {
  if (text === null) return null;
  try {
    const v = parse(text) as unknown;
    return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};
const originalOf = (y: Y): string => JSON.stringify((y?.['original'] as unknown) ?? null);

const READING = /^content\/[^/]+\/readings\/[^/]+\.yml$/;
const SOURCE = /^sources\/[^/]+\.yml$/;

export interface Violations {
  original: string[];
  licence: string[];
}

/** Pure: compare base and head versions of each changed file. */
export function lockViolations(changes: LockInput[]): Violations {
  const v: Violations = { original: [], licence: [] };
  for (const c of changes) {
    const oldPath = c.from ?? c.path;
    if (READING.test(oldPath) && c.base !== null) {
      const before = load(c.base);
      if (c.status === 'D') v.original.push(`${oldPath}: deletes an existing reading`);
      else if (c.from && c.from !== c.path) v.original.push(`${c.from} -> ${c.path}: renames an existing reading`);
      else if (originalOf(before) !== originalOf(load(c.head))) v.original.push(`${c.path}: changes the original text or its source`);
    }
    if (SOURCE.test(oldPath) && c.base !== null) {
      const before = load(c.base);
      const after = c.status === 'D' ? null : load(c.head);
      if (after === null) v.licence.push(`${oldPath}: deletes a source record`);
      else if (before?.['licence'] !== after['licence']) v.licence.push(`${c.path}: licence ${String(before?.['licence'])} -> ${String(after['licence'])}`);
    }
  }
  return v;
}

export function report(v: Violations, allow: { original: boolean; licence: boolean }): { ok: boolean; lines: string[] } {
  const lines: string[] = [];
  let ok = true;
  if (v.original.length) {
    if (allow.original) lines.push(`original text changes allowed by the owner's label:\n  ${v.original.join('\n  ')}`);
    else {
      ok = false;
      lines.push(`Original verse text is locked. This PR changes it:\n  ${v.original.join('\n  ')}\n\nIf this corrects the text against the printed source, say which edition and page in the PR; the owner will review and apply the "original-text-change" label.`);
    }
  }
  if (v.licence.length) {
    if (allow.licence) lines.push(`licence changes allowed by the owner's label:\n  ${v.licence.join('\n  ')}`);
    else {
      ok = false;
      lines.push(`Licence status changes are owner-only. This PR changes:\n  ${v.licence.join('\n  ')}\n\nThe owner applies the "licence-change" label once the permission or research is on record.`);
    }
  }
  if (ok && lines.length === 0) lines.push('original-lock OK: no existing original text or source licence changed');
  return { ok, lines };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const baseRef = process.env['BASE_SHA'] || process.argv[2] || 'origin/main';
  // REPO_DIR: the PR head, checked out separately and only read as data (see ci.yml).
  const cwd = process.env['REPO_DIR'] || undefined;
  const base = mergeBase(baseRef, cwd);
  const inputs: LockInput[] = changedFiles(base, cwd).map((c) => {
    const input: LockInput = {
      path: c.path,
      status: c.status,
      base: showAt(base, c.from ?? c.path, cwd),
      head: c.status === 'D' ? null : showAt('HEAD', c.path, cwd),
    };
    if (c.from) input.from = c.from;
    return input;
  });
  const { ok, lines } = report(lockViolations(inputs), {
    original: process.env['ALLOW_ORIGINAL_CHANGE'] === 'true',
    licence: process.env['ALLOW_LICENCE_CHANGE'] === 'true',
  });
  (ok ? console.log : console.error)(lines.join('\n\n'));
  process.exit(ok ? 0 : 1);
}
