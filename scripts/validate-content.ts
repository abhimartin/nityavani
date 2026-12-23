/**
 * Validate every file under content/ and sources/. Runs in CI on every PR, with no
 * secrets, so a fork's contribution gets the same checks as the owner's.
 *
 * Exits non-zero on the first structural error (with the file and field named), then
 * reports soft findings: readings flagged `alignment: uncertain`, and how many
 * explanations are still drafts. Those are not failures, they are the review queue.
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ContentError } from '../shared/content.ts';
import { loadContent } from './lib/load.ts';
import { abusiveTerms } from './lib/abuse.ts';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

try {
  const tree = loadContent(root);
  const problems: string[] = [];
  let readings = 0;
  let uncertain = 0;
  let drafts = 0;
  let approved = 0;
  for (const { track, readings: rs, explanations } of tree.tracks) {
    readings += rs.length;
    uncertain += rs.filter((r) => r.alignment === 'uncertain').length;
    for (const [id, e] of explanations) {
      if (e.review === 'draft') drafts++;
      else approved++;
      const hits = abusiveTerms(e.text);
      if (hits.length) problems.push(`content/${track.id}/explanations/${id.slice(track.id.length + 1)}.yml: abusive-language check matched ${hits.length} term(s)`);
    }
  }
  if (problems.length) {
    console.error(problems.join('\n'));
    console.error('\nThe abusive-language check is a coarse first line, not a verdict. If this is a false positive, say so in the PR and the owner will review it.');
    process.exit(1);
  }
  console.log(`content OK: ${tree.sources.size} sources, ${tree.tracks.length} tracks, ${readings} readings, ${tree.festivals.length} festival year(s)`);
  console.log(`  explanations: ${approved} approved, ${drafts} draft`);
  if (uncertain) console.log(`  ${uncertain} reading(s) flagged alignment: uncertain (shown to reviewers, not guessed)`);
} catch (e) {
  if (e instanceof ContentError) {
    console.error(`content invalid: ${e.message}`);
    process.exit(1);
  }
  throw e;
}
