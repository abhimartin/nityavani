import { describe, expect, it } from 'vitest';
import { ContentError, parseExplanation, parseReading, parseSource, textProblems } from '../shared/content.ts';
import { abusiveTerms, termHash } from '../scripts/lib/abuse.ts';

const reading = (over: Record<string, unknown> = {}) => ({
  id: 'gita-2-47',
  track: 'gita',
  slug: '2-47',
  ref: '2.47',
  order: 1,
  original: { source: 'x', text: 'कर्मण्येवाधिकारस्ते' },
  translations: [{ source: 'y', text: 'Thy business is with the action only.' }],
  ...over,
});
const where = { track: 'gita', slug: '2-47' };

describe('textProblems: plain text only', () => {
  it.each([
    ['<script>alert(1)</script>', 'markup'],
    ['<img src=x onerror=alert(1)>', 'markup'],
    ['click javascript:alert(1)', 'markup'],
    ['bidi ‮txet', 'bidi'],
    ['zero​width', 'zero-width'],
    ['ctrl\u0007', 'control'],
    ['é', 'NFC'],
  ])('rejects %j', (text, why) => {
    expect(textProblems(text, 100).join(' ')).toMatch(new RegExp(why === 'NFC' ? 'NFC' : why === 'markup' ? 'markup' : 'zero-width|bidi|control'));
  });

  it('allows ZWJ and ZWNJ, which Indic scripts need', () => {
    expect(textProblems('क्‍ष र‌य', 100)).toEqual([]);
  });

  it('enforces length limits', () => {
    expect(textProblems('a'.repeat(11), 10)[0]).toMatch(/over the 10 limit/);
  });

  it('rejects links unless allowed, and then only from the allowlist', () => {
    expect(textProblems('see https://en.wikisource.org/wiki/X', 200)).toHaveLength(1);
    expect(textProblems('see https://en.wikisource.org/wiki/X', 200, { allowLinks: true })).toEqual([]);
    expect(textProblems('see https://evil.example/x', 200, { allowLinks: true })[0]).toMatch(/not on the allowlist/);
  });
});

describe('parseReading', () => {
  it('accepts a well-formed reading', () => {
    expect(parseReading('f', reading(), where).ref).toBe('2.47');
  });

  it('rejects an unknown field (typos do not pass silently)', () => {
    expect(() => parseReading('f', reading({ orignal: {} }), where)).toThrow(/unknown field "orignal"/);
  });

  it('requires id, slug and track to match the file location', () => {
    expect(() => parseReading('f', reading({ slug: '2-48' }), where)).toThrow(ContentError);
    expect(() => parseReading('f', reading({ id: 'gita-2-48' }), where)).toThrow(/id must be/);
  });

  it('requires original text', () => {
    expect(() => parseReading('f', reading({ original: { source: 'x' } }), where)).toThrow(/text/);
  });

  it('allows a textless placeholder translation and rejects duplicate sources', () => {
    expect(parseReading('f', reading({ translations: [{ source: 'pending' }] }), where).translations).toEqual([{ source: 'pending' }]);
    expect(() => parseReading('f', reading({ translations: [{ source: 'y', text: 'a' }, { source: 'y', text: 'b' }] }), where)).toThrow(/twice/);
  });

  it('requires a note when alignment is uncertain', () => {
    expect(() => parseReading('f', reading({ alignment: 'uncertain' }), where)).toThrow(/alignment_note/);
    expect(parseReading('f', reading({ alignment: 'uncertain', alignment_note: 'prose spans 2.46-2.47' }), where).alignment).toBe('uncertain');
  });

  it('rejects markup in a translation', () => {
    expect(() => parseReading('f', reading({ translations: [{ source: 'y', text: '<b>x</b>' }] }), where)).toThrow(/plain text/);
  });
});

describe('parseExplanation', () => {
  const exp = (over: Record<string, unknown> = {}) => ({
    reading: 'gita-2-47',
    review: 'draft',
    drafted_by: 'ai',
    cites: ['besant-1922'],
    text: 'Do the work in front of you.',
    licence: 'CC-BY-SA-4.0',
    ...over,
  });

  it('requires at least one reference', () => {
    expect(() => parseExplanation('f', exp({ cites: [] }), 'gita-2-47')).toThrow(/at least one/);
  });

  it('requires a reviewer once approved', () => {
    expect(() => parseExplanation('f', exp({ review: 'approved' }), 'gita-2-47')).toThrow(/reviewed_by/);
    expect(parseExplanation('f', exp({ review: 'approved', reviewed_by: 'Abhinav' }), 'gita-2-47').review).toBe('approved');
  });

  it('requires the CC BY-SA licence', () => {
    expect(() => parseExplanation('f', exp({ licence: 'MIT' }), 'gita-2-47')).toThrow(/CC-BY-SA/);
  });
});

describe('parseSource', () => {
  const src = (over: Record<string, unknown> = {}) => ({
    id: 'besant-1922',
    title: 'T',
    author: 'A',
    language: 'en',
    role: 'translation',
    licence: 'public-domain',
    licence_basis: 'd.1933',
    credit: 'C',
    url: 'https://en.wikisource.org/wiki/X',
    ...over,
  });

  it('rejects an unknown licence value', () => {
    expect(() => parseSource('f', src({ licence: 'probably-fine' }), 'besant-1922')).toThrow(/licence must be/);
  });

  it('requires https', () => {
    expect(() => parseSource('f', src({ url: 'http://x' }), 'besant-1922')).toThrow(/https/);
  });
});

describe('abusive-language check', () => {
  it('matches whole tokens by hash and never stores the words', () => {
    expect(abusiveTerms('a calm and kind explanation')).toEqual([]);
    expect(termHash('Shit')).toBe(termHash('shit'));
    expect(abusiveTerms('this is shit')).toHaveLength(1);
    // Substrings of ordinary words do not match.
    expect(abusiveTerms('Scunthorpe and shitake mushrooms')).toEqual([]);
  });
});

describe('check-copy: raw-HTML sinks are banned', async () => {
  const { scan } = await import('../scripts/check-copy.ts');
  it.each([
    'el.innerHTML = text;',
    '<div dangerouslySetInnerHTML={{ __html: t }} />',
    'node.insertAdjacentHTML("beforeend", t)',
    'document.write(t)',
    'eval(code)',
    'new Function(code)',
  ])('flags %s', (line) => {
    expect(scan('f.tsx', line)).toHaveLength(1);
  });

  it('ignores the words in comments and allows textContent', () => {
    expect(scan('f.ts', '// never use innerHTML here\nel.textContent = t; /* .innerHTML */')).toEqual([]);
  });

  it('flags em dashes in code but not in comments', () => {
    expect(scan('f.ts', "const s = 'a — b';")).toHaveLength(1);
    expect(scan('f.ts', '// a — b')).toEqual([]);
  });
});
