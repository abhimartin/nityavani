/**
 * Contribution policy for every PR, enforced without secrets so it runs on forks.
 *
 * 1. Paths. Outside contributors may change `content/**` only. App code, workflows,
 *    infra, sources and licences are the owner's (CODEOWNERS flags them for review
 *    too, but a required review can be bypassed by the owner, and this check makes a
 *    stray workflow edit in a content PR fail loudly instead of riding along).
 * 2. DCO. Every non-merge commit carries a `Signed-off-by:` trailer, the contributor's
 *    statement that they have the right to submit it (https://developercertificate.org).
 * 3. The PR checkbox: "own work or public domain, licensed CC BY-SA, no copyrighted
 *    text" is ticked.
 *
 * Dependabot is exempt from 2 and 3 (it cannot sign or tick) and from 1 (its PRs touch
 * package files by design). The PR author login comes from GitHub's event payload,
 * which a contributor cannot set.
 *
 * Inputs arrive as environment variables set from the event payload. They are read as
 * data here, never interpolated into a shell line in the workflow (zizmor's
 * template-injection rule).
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changedFiles, git, mergeBase } from './lib/git.ts';

/** GitHub author_association values that mean "has write access here". */
const TRUSTED = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);
const BOTS = new Set(['dependabot[bot]']);

export const CHECKBOX_RE = /-\s*\[[xX]\]\s*I confirm this is my own work or public domain/;

export interface PolicyInput {
  author: string;
  association: string;
  files: string[];
  /** Full commit messages of non-merge commits. */
  commits: { sha: string; message: string }[];
  body: string;
}

export function policyProblems(p: PolicyInput): string[] {
  if (BOTS.has(p.author)) return [];
  const problems: string[] = [];
  if (!TRUSTED.has(p.association)) {
    const outside = p.files.filter((f) => !/^content\/[a-z0-9-]+\/.+/.test(f));
    if (outside.length) {
      problems.push(`Contributions may change files under content/ only. This PR also changes:\n  ${outside.join('\n  ')}`);
    }
  }
  const unsigned = p.commits.filter((c) => !/^Signed-off-by: .+ <.+>$/m.test(c.message));
  if (unsigned.length) {
    problems.push(`These commits have no Signed-off-by line (use \`git commit -s\`; see CONTRIBUTING.md):\n  ${unsigned.map((c) => c.sha.slice(0, 10)).join('\n  ')}`);
  }
  if (!CHECKBOX_RE.test(p.body)) {
    problems.push('Tick the PR template checkbox confirming the contribution is your own work or public domain, licensed CC BY-SA 4.0, with no copyrighted text.');
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // REPO_DIR: the PR head, checked out separately and only read as data (see ci.yml).
  const cwd = process.env['REPO_DIR'] || undefined;
  const base = mergeBase(process.env['BASE_SHA'] || 'origin/main', cwd);
  const shas = git(['rev-list', '--no-merges', `${base}..HEAD`], cwd).split('\n').filter(Boolean);
  const problems = policyProblems({
    author: process.env['PR_AUTHOR'] ?? '',
    association: process.env['PR_AUTHOR_ASSOCIATION'] ?? 'NONE',
    files: changedFiles(base, cwd).flatMap((c) => (c.from ? [c.from, c.path] : [c.path])),
    commits: shas.map((sha) => ({ sha, message: git(['log', '-1', '--format=%B', sha], cwd) })),
    body: process.env['PR_BODY'] ?? '',
  });
  if (problems.length) {
    console.error(problems.join('\n\n'));
    process.exit(1);
  }
  console.log(`pr-policy OK: ${shas.length} commit(s) signed off, paths and checkbox fine`);
}
