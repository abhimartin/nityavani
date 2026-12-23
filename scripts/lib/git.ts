/**
 * The few git reads the CI checks need. execFileSync with an argument array, never a
 * shell string: a file name in a contributor's PR is attacker-controlled input, and
 * a shell would interpret it (A05 injection).
 */
import { execFileSync } from 'node:child_process';

export function git(args: string[], cwd?: string): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, cwd });
}

/** Content of `path` at `ref`, or null when it does not exist there. */
export function showAt(ref: string, path: string, cwd?: string): string | null {
  try {
    return execFileSync('git', ['show', `${ref}:${path}`], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], cwd });
  } catch {
    return null;
  }
}

export interface Change {
  status: string;
  path: string;
  /** For renames: the old path. */
  from?: string;
}

/** Files changed between the merge base of `base` and HEAD. */
export function changedFiles(base: string, cwd?: string): Change[] {
  const out = git(['diff', '--name-status', '-z', '-M', `${base}...HEAD`], cwd);
  const parts = out.split('\0').filter(Boolean);
  const changes: Change[] = [];
  for (let i = 0; i < parts.length; ) {
    const status = parts[i++]!;
    if (status.startsWith('R') || status.startsWith('C')) {
      const from = parts[i++]!;
      const path = parts[i++]!;
      changes.push({ status: status[0]!, path, from });
    } else {
      changes.push({ status: status[0]!, path: parts[i++]! });
    }
  }
  return changes;
}

export function mergeBase(base: string, cwd?: string): string {
  return git(['merge-base', base, 'HEAD'], cwd).trim();
}
