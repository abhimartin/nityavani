/**
 * Static checks on the app source that no type checker or test would notice:
 *
 * 1. No raw-HTML sinks (A05 / XSS). `dangerouslySetInnerHTML`, `.innerHTML`,
 *    `.outerHTML`, `insertAdjacentHTML`, `document.write` and `new Function`/`eval`
 *    are banned in app/ and shared/. Scripture and contributions are rendered as React
 *    text children; this keeps it that way structurally, so a future "just render this
 *    bit of formatting" change fails CI instead of opening an XSS hole.
 * 2. No em dashes in user-facing strings (the owner's house style, as on the quiz).
 *    Comments are exempt; this check looks at string literals and JSX text only by
 *    stripping comments first.
 *
 * Test files are not scanned: they legitimately contain `<script>` payloads.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIRS = ['app/src', 'shared', 'app/public'];
const EXTS = new Set(['.ts', '.tsx', '.js', '.mjs']);

export const SINKS = /dangerouslySetInnerHTML|\.innerHTML\b|\.outerHTML\b|insertAdjacentHTML|document\.write\s*\(|\bnew Function\s*\(|\beval\s*\(/;

/** Remove // and /* *\/ comments, keeping line count. Good enough for this codebase's style. */
export function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

export function scan(file: string, src: string): string[] {
  const out: string[] = [];
  const code = stripComments(src);
  code.split('\n').forEach((line, i) => {
    if (SINKS.test(line)) out.push(`${file}:${i + 1}  raw-HTML or eval sink: ${line.trim().slice(0, 100)}`);
    if (/[—―]/.test(line)) out.push(`${file}:${i + 1}  em dash in copy: ${line.trim().slice(0, 100)}`);
  });
  return out;
}

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const full = join(dir, n);
    if (statSync(full).isDirectory()) return n === 'data' ? [] : walk(full);
    return EXTS.has(extname(n)) ? [full] : [];
  });

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let n = 0;
  const bad: string[] = [];
  for (const d of DIRS) {
    for (const f of walk(join(ROOT, d))) {
      n++;
      bad.push(...scan(relative(ROOT, f), readFileSync(f, 'utf8')));
    }
  }
  if (n < 10) {
    console.error(`check-copy scanned only ${n} files; the walker is broken, not the code.`);
    process.exit(2);
  }
  if (bad.length) {
    console.error(bad.join('\n'));
    console.error('\nRender text as React children, never as HTML. Use a comma, colon or full stop instead of an em dash.');
    process.exit(1);
  }
  console.log(`check-copy OK: ${n} files, no raw-HTML sinks, no em dashes`);
}
