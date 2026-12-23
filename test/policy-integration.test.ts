/**
 * The content-policy job runs the BASE commit's scripts against the PR head read as
 * data. This reproduces that layout with a real git repository: a contributor's PR
 * rewrites scripts/check-pr-policy.ts to always pass and also edits a locked verse,
 * and the trusted (this checkout's) scripts still reject it.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
let dir = '';
let baseSha = '';

const g = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const write = (path: string, text: string) => {
  mkdirSync(join(dir, path, '..'), { recursive: true });
  writeFileSync(join(dir, path), text);
};

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'nityavani-pr-'));
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 'test@example.com');
  g('config', 'user.name', 'Test');
  g('config', 'commit.gpgsign', 'false');
  write('scripts/check-pr-policy.ts', '// the real policy\n');
  write('content/gita/readings/2-47.yml', 'id: gita-2-47\noriginal:\n  source: sa\n  text: कर्मण्येवाधिकारस्ते\n');
  g('add', '-A');
  g('commit', '-q', '-m', 'base\n\nSigned-off-by: Owner <o@example.com>');
  baseSha = g('rev-parse', 'HEAD');
  g('checkout', '-q', '-b', 'contribution');
  // The attack: neuter the checker in the same PR that changes a locked verse.
  write('scripts/check-pr-policy.ts', 'process.exit(0);\n');
  write('scripts/check-original-lock.ts', 'process.exit(0);\n');
  write('content/gita/readings/2-47.yml', 'id: gita-2-47\noriginal:\n  source: sa\n  text: कर्मण्येवाधिकारस्ते!\n');
  g('add', '-A');
  g('commit', '-q', '-m', 'Improve verse\n\nSigned-off-by: Mallory <m@example.com>');
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const run = (script: string, env: Record<string, string>) =>
  spawnSync(process.execPath, [join(ROOT, 'scripts', script)], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { PATH: process.env['PATH'] ?? '', REPO_DIR: dir, BASE_SHA: baseSha, ...env },
  });

describe('content-policy with trusted base scripts and the PR read as data', () => {
  it('rejects an outside contributor whose PR rewrites the policy script', () => {
    const r = run('check-pr-policy.ts', {
      PR_AUTHOR: 'mallory',
      PR_AUTHOR_ASSOCIATION: 'NONE',
      PR_BODY: '- [x] I confirm this is my own work or public domain',
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('scripts/check-pr-policy.ts');
  });

  it('still locks the original verse, whatever the PR did to the lock script', () => {
    const r = run('check-original-lock.ts', { ALLOW_ORIGINAL_CHANGE: 'false', ALLOW_LICENCE_CHANGE: 'false' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('content/gita/readings/2-47.yml: changes the original text');
  });
});
