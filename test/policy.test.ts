import { describe, expect, it } from 'vitest';
import { lockViolations, report, type LockInput } from '../scripts/check-original-lock.ts';
import { policyProblems, type PolicyInput } from '../scripts/check-pr-policy.ts';

const yml = (original: string, extra = '') => `id: gita-2-47\noriginal:\n  source: sa\n  text: "${original}"\n${extra}`;
const P = 'content/gita/readings/2-47.yml';

describe('original text lock', () => {
  it('passes a change that leaves the original alone', () => {
    const c: LockInput = { path: P, status: 'M', base: yml('कर्म'), head: yml('कर्म', 'translations: []') };
    expect(lockViolations([c])).toEqual({ original: [], licence: [] });
  });

  it('fails a one-character change to the original', () => {
    const v = lockViolations([{ path: P, status: 'M', base: yml('कर्म'), head: yml('कर्मा') }]);
    expect(v.original).toEqual([`${P}: changes the original text or its source`]);
  });

  it('fails a deletion or a rename of an existing reading', () => {
    expect(lockViolations([{ path: P, status: 'D', base: yml('a'), head: null }]).original[0]).toMatch(/deletes/);
    expect(lockViolations([{ path: 'content/gita/readings/2-48.yml', from: P, status: 'R', base: yml('a'), head: yml('a') }]).original[0]).toMatch(/renames/);
  });

  it('does not lock a brand-new reading', () => {
    expect(lockViolations([{ path: P, status: 'A', base: null, head: yml('new') }]).original).toEqual([]);
  });

  it('treats unparseable YAML in the PR as a change', () => {
    expect(lockViolations([{ path: P, status: 'M', base: yml('a'), head: 'original: [unclosed' }]).original).toHaveLength(1);
  });

  it('locks licence changes and source deletions', () => {
    const s = (l: string) => `id: gp\nlicence: ${l}\n`;
    expect(lockViolations([{ path: 'sources/gp.yml', status: 'M', base: s('pending'), head: s('licensed') }]).licence[0]).toMatch(/pending -> licensed/);
    expect(lockViolations([{ path: 'sources/gp.yml', status: 'D', base: s('pending'), head: null }]).licence[0]).toMatch(/deletes/);
    expect(lockViolations([{ path: 'sources/gp.yml', status: 'M', base: s('pending'), head: `${s('pending')}notes: x\n` }]).licence).toEqual([]);
  });

  it('the owner label unlocks, and only the matching lock', () => {
    const v = { original: ['x'], licence: ['y'] };
    expect(report(v, { original: true, licence: false }).ok).toBe(false);
    expect(report(v, { original: true, licence: true }).ok).toBe(true);
    expect(report({ original: [], licence: [] }, { original: false, licence: false }).ok).toBe(true);
  });
});

describe('PR policy', () => {
  const ok: PolicyInput = {
    author: 'reader1',
    association: 'NONE',
    files: ['content/gita/explanations/2-47.yml'],
    commits: [{ sha: 'abc1234567', message: 'Explain 2.47\n\nSigned-off-by: Reader One <r@example.com>\n' }],
    body: '- [x] I confirm this is my own work or public domain, I license...',
  };

  it('passes a signed, ticked content-only contribution', () => {
    expect(policyProblems(ok)).toEqual([]);
  });

  it('blocks an outside contributor from touching anything outside content/', () => {
    const p = policyProblems({ ...ok, files: [...ok.files, '.github/workflows/ci.yml', 'sources/gp.yml', 'content/x'] });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('.github/workflows/ci.yml');
    expect(p[0]).toContain('sources/gp.yml');
    // A file directly in content/ (not in a track folder) is outside the allowed shape.
    expect(p[0]).toContain('content/x');
  });

  it('lets the owner change code', () => {
    expect(policyProblems({ ...ok, association: 'OWNER', files: ['app/src/App.tsx'] })).toEqual([]);
  });

  it('requires a sign-off on every commit', () => {
    const p = policyProblems({ ...ok, commits: [...ok.commits, { sha: 'def4567890', message: 'fix typo' }] });
    expect(p.join()).toContain('def4567890');
  });

  it('does not accept a sign-off buried mid-line', () => {
    expect(policyProblems({ ...ok, commits: [{ sha: 'a', message: 'text Signed-off-by: X <x@y>' }] })).toHaveLength(1);
  });

  it('requires the ticked checkbox, not the unticked template', () => {
    expect(policyProblems({ ...ok, body: '- [ ] I confirm this is my own work or public domain' })).toHaveLength(1);
  });

  it('exempts Dependabot', () => {
    expect(policyProblems({ author: 'dependabot[bot]', association: 'NONE', files: ['package.json'], commits: [{ sha: 'a', message: 'deps' }], body: '' })).toEqual([]);
  });
});
