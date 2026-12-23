/**
 * Importer parsing logic, on small snippets shaped like the real pages (copied from the
 * cached downloads and trimmed). No network: these pin the page shapes each parser
 * relies on, so a change in a source's markup fails here rather than silently producing
 * misaligned verses.
 */
import { describe, expect, it } from 'vitest';
import { parseBesantDiscourse, devaToInt } from '../scripts/import/gita-besant.ts';
import { parseBharatiChapter, splitTrailingSpeaker, stripWikitext } from '../scripts/import/gita-bharati.ts';
import { alignTamil } from '../scripts/import/gita.ts';
import { dohaUnits, verseBlocks } from '../scripts/import/rcm-hindi.ts';
import { growseSegments, growseUnits } from '../scripts/import/rcm-growse.ts';
import { paramanandaVerses, romanToInt, sanskritVerses } from '../scripts/import/upanishads.ts';
import { nextChapter, parsePopeChapter, parseTamilChapter } from '../scripts/import/kural-parse.ts';
import { parseChalisa } from '../scripts/import/hanuman-chalisa.ts';
import { clean, toYaml } from '../scripts/import/write.ts';
import { parse } from 'yaml';

const besantHtml = `<div class="prp-pages-output">
<div><p>SECOND DISCOURSE.</p></div>
<div class="wst-lang" lang="sa"><div><p>सञ्जय उवाच ।</p></div><p>तं तथा कृपयाऽऽविष्टमश्रुपूर्णाकुलेक्षणम् ।</p><p>विषीदन्तमिदं वाक्यमुवाच मधुसूदनः ॥ १ ॥</p></div>
<div><p>Sanjaya said:</p></div>
<p>To him thus with pity overcome<sup class="reference">[1]</sup>, spake these words: <span class="wst-floatright">(1)</span></p>
<div class="wst-lang" lang="sa"><p>क्लैव्यं मा स्म गमः पार्थ ।</p></div>
<span class="pagenum">18</span>
<div class="wst-lang" lang="sa"><p>क्षुद्रं हृदयदौर्बल्यं त्यक्त्वोत्तिष्ठ परन्तप ॥ ३ ॥</p></div>
<p>Thou grievest for those that should not be griev<span class="pagenum ws-pagenum">19</span>ed for. <span class="wst-floatright"><span class="wst-tooltip" title="[sic] '(3)'"><span class="wst-gap"></span></span></span></p>
<div class="wst-lang" lang="sa"><p>पवनः पवतामस्मि ॥ ४ ॥</p></div>
<p>Of purifiers I am the wind. <span class="wst-floatright">(5)</span></p>
</div>`;

describe('Besant 4th edition (en.wikisource)', () => {
  const verses = parseBesantDiscourse(besantHtml);

  it('pairs each Sanskrit verse with the English up to its label, keeping the speaker line', () => {
    expect(verses[0]).toEqual({
      verse: 1,
      sanskrit: 'सञ्जय उवाच ।\nतं तथा कृपयाऽऽविष्टमश्रुपूर्णाकुलेक्षणम् ।\nविषीदन्तमिदं वाक्यमुवाच मधुसूदनः ॥ १ ॥',
      english: 'Sanjaya said:\nTo him thus with pity overcome, spake these words:',
    });
  });

  it('joins a verse split across a page and a word split by a page anchor; reads a [sic] label', () => {
    expect(verses[1]!.verse).toBe(3);
    expect(verses[1]!.sanskrit.split('\n')).toHaveLength(2);
    expect(verses[1]!.english).toBe('Thou grievest for those that should not be grieved for.');
    expect(verses[1]!.uncertain).toBeUndefined();
  });

  it('flags a label that disagrees with the verse number instead of guessing', () => {
    expect(verses[2]!.uncertain).toMatch(/verse 4 is followed by Besant's label \(5\)/);
  });

  it('reads Devanagari numerals', () => {
    expect(devaToInt('४७')).toBe(47);
  });

  // Discourse 13 on Wikisource (only that one) marks a verse up as a loose first line,
  // a paragraphbreak div, then the second line in a <p>. Reading only the <p>s dropped
  // the first half of 33 of its 35 verses, unnoticed until the drafting model flagged it.
  it('keeps a loose first line that sits outside the <p> (Discourse 13 markup)', () => {
    const [v] = parseBesantDiscourse(`<div class="prp-pages-output">
<div class="wst-lang" lang="sa" dir="ltr"> अध्यात्मज्ञाननित्यत्वं तत्त्वज्ञानार्थदर्शनम् ।<div class="paragraphbreak" style="margin-top:0.5em"></div> <p>एतज्ज्ञानमिति प्रोक्तमज्ञानं यदतोऽन्यथा ॥ १२ ॥ </p> </div>
<p>Constancy in the wisdom of the Self. <span class="wst-floatright">(12)</span></p>
</div>`);
    expect(v!.sanskrit).toBe('अध्यात्मज्ञाननित्यत्वं तत्त्वज्ञानार्थदर्शनम् ।\nएतज्ज्ञानमिति प्रोक्तमज्ञानं यदतोऽन्यथा ॥ १२ ॥');
    expect(v!.uncertain).toBeUndefined();
  });
});

describe('Bharati Tamil Gita (ta.wikisource)', () => {
  const raw = `{{header | title = x}}\n<center>'''இரண்டாம் அத்தியாயம்'''</center>\nசுருக்கம். சஞ்ஜயன் சொல்லுகிறான்:\n\n1. மதுசூதனன் சொல்லுகிறான்: ஸ்ரீ பகவான் சொல்லுகிறான்.\n\n2. இந்த முட்டுதலில் [[x|சோர்வை]] பெற்றாய்?`;

  it('splits numbered paragraphs and lifts a trailing speaker', () => {
    const ch = parseBharatiChapter(raw);
    expect(ch.intro).toBe('சஞ்ஜயன் சொல்லுகிறான்:');
    expect(ch.verses.map((v) => v.verse)).toEqual([1, 2]);
    expect(ch.verses[0]).toEqual({ verse: 1, text: 'மதுசூதனன் சொல்லுகிறான்:', trailingSpeaker: 'ஸ்ரீ பகவான் சொல்லுகிறான்.' });
    expect(ch.verses[1]!.text).toBe('இந்த முட்டுதலில் சோர்வை பெற்றாய்?');
  });

  it('never strips a paragraph down to nothing', () => {
    expect(splitTrailingSpeaker('அர்ஜுனன் சொல்லுகிறான்:')).toEqual({ text: 'அர்ஜுனன் சொல்லுகிறான்:' });
  });

  it('moves a speaker to the next verse only when Besant also opens it with a speaker', () => {
    const ch = parseBharatiChapter(raw);
    const withSpeaker = alignTamil(
      [{ verse: 1, sanskrit: '', english: 'Sanjaya said:\nx' }, { verse: 2, sanskrit: '', english: 'The Blessed Lord said:\ny' }],
      ch,
    );
    expect(withSpeaker.get(1)).toBe('சஞ்ஜயன் சொல்லுகிறான்:\nமதுசூதனன் சொல்லுகிறான்:');
    expect(withSpeaker.get(2)).toBe('ஸ்ரீ பகவான் சொல்லுகிறான்.\nஇந்த முட்டுதலில் சோர்வை பெற்றாய்?');
    const without = alignTamil([{ verse: 1, sanskrit: '', english: 'x' }, { verse: 2, sanskrit: '', english: 'y' }], ch);
    expect(without.get(1)).toBe('மதுசூதனன் சொல்லுகிறான்: ஸ்ரீ பகவான் சொல்லுகிறான்.');
  });

  it('returns nothing when the verse counts differ, so a chapter is never misaligned', () => {
    expect(alignTamil([{ verse: 1, sanskrit: '', english: 'x' }], parseBharatiChapter(raw)).size).toBe(0);
  });

  it('strips nested templates, links, bold and refs', () => {
    expect(stripWikitext("a {{x|{{y}}}} [[p|q]] '''b'''<ref>n</ref>")).toBe('a  q b');
  });
});

describe('Ramcharitmanas, Belvedere 1925 (hi.wikisource) and Growse 1883 (en.wikisource)', () => {
  const page = `<noinclude><pagequality level="3" />{{rh|७८२|रामचरित-मानस।|}}</noinclude>{{block center|<poem>{{larger|'''अतुलितबलधामं ॥३॥'''}}</poem>}}
commentary text
{{block center|<poem>{{larger|'''चौ°-जामवन्त के बचन सुहाये ।सुनि हनुमन्त हृदय अति भाये ॥'''
'''तब लगि मोहि परिखहु ॥१॥'''}}</poem>}}
{{block center|{{larger|'''जलनिधि रघुपति दूत बिचारी ॥५॥'''}}}}
{{block center|<poem>{{larger|'''दो॰—हनूमान तेहि परसा,कर पुनि कीन्ह प्रनाम।'''
'''राम-काज कीन्हे बिनु, मोहि कहाँ विश्राम ॥१॥॥'''}}</poem>}}`;

  it('takes verse blocks only, drops metre labels, and closes a unit at the doha', () => {
    const blocks = verseBlocks(page);
    expect(blocks.map((b) => b.kind)).toEqual(['other', 'chaupai', 'chaupai', 'doha']);
    expect(blocks[1]!.lines[0]).toBe('जामवन्त के बचन सुहाये । सुनि हनुमन्त हृदय अति भाये ॥');
    const units = dohaUnits(blocks);
    expect(units).toHaveLength(1);
    expect(units[0]!.doha).toBe(1);
    expect(units[0]!.text).not.toContain('अतुलित');
    expect(units[0]!.text).not.toContain('commentary');
  });

  it('cuts Growse by his own labels', () => {
    const html = `<div class="prp-pages-output"><p>Sanskrit Invocation.</p><p>I adore.</p><div><p>Chaupái.</p></div><p>On hearing<sup class="reference">[1]</sup> Jámbaván.</p><div><p>Dohá 1.</p></div><p>But Hanumán touched him.</p><div><p>Chaupái.</p></div><p>The gods saw.</p><div><p>Chhand 1.</p></div><p>Golden walls.</p><div><p>Dohá 2.</p></div><p>Your wisdom.</p></div>`;
    const units = growseUnits(growseSegments(html));
    expect([...units.keys()]).toEqual([1, 2]);
    expect(units.get(1)).toBe('On hearing Jámbaván.\nBut Hanumán touched him.');
    expect(units.get(2)).toBe('The gods saw.\nGolden walls.\nYour wisdom.');
  });
});

describe('Upanishads', () => {
  it('reads Roman numerals', () => {
    expect([1, 4, 9, 14, 18, 29].map((n) => romanToInt(['I', 'IV', 'IX', 'XIV', 'XVIII', 'XXIX'][[1, 4, 9, 14, 18, 29].indexOf(n)]!))).toEqual([1, 4, 9, 14, 18, 29]);
  });

  it('keeps only the translation paragraph under each numeral, not the commentary', () => {
    const text = `I\n\nAll this, whatsoever exists in the universe, should be covered by\nthe Lord.\n\nWe cover all things with the Lord (commentary).\n\n\nII\n\nIf one should desire to live.\n`;
    expect([...paramanandaVerses(text)]).toEqual([
      [1, 'All this, whatsoever exists in the universe, should be covered by the Lord.'],
      [2, 'If one should desire to live.'],
    ]);
  });

  it('splits Sanskrit stanzas at ॥ N ॥ and drops headings and peace chants', () => {
    const raw = `<pre>\n॥ ईशोपनिषत् ॥\n\nॐ पूर्णमदः पूर्णमिदं ॥\n\nॐ शांतिः शांतिः शांतिः ॥\n\n॥ अथ ईशोपनिषत् ॥\n\nईशा वास्यमिदँ सर्वं ।\nतेन त्यक्तेन भुञ्जीथा ॥ १ ॥\n\nअभयं [https://example.org नाचिकेतँ] शकेमहि ॥ २ ॥\n</pre>`;
    const v = sanskritVerses(raw);
    expect(v.get(1)).toBe('ईशा वास्यमिदँ सर्वं ।\nतेन त्यक्तेन भुञ्जीथा ॥ १ ॥');
    expect(v.get(2)).toBe('अभयं नाचिकेतँ शकेमहि ॥ २ ॥');
  });
});

describe('Thirukkural', () => {
  it('parses all three Pope page layouts', () => {
    const a = parsePopeChapter('<poem>Kural-1\nA, as its first of letters.\nThe Primal Deity.\nAs all letters have A.\n</poem>');
    const b = parsePopeChapter('<poem>381 - An army, people, wealth.\nWho owns them all.\n\nHe who possesses these.\n</poem>');
    const c = parsePopeChapter('<poem>\n581 \nThese two: the code.\nIn these let king.\n\nLet a king consider.\n</poem>');
    for (const [k, n] of [[a, 1], [b, 381], [c, 581]] as const) {
      expect(k).toHaveLength(1);
      expect(k[0]!.n).toBe(n);
      expect(k[0]!.couplet.split('\n')).toHaveLength(2);
      expect(k[0]!.prose).not.toBe('');
      expect(k[0]!.problem).toBeUndefined();
    }
  });

  it('flags a kural without a prose line', () => {
    expect(parsePopeChapter('Kural-5\nOne line.\nTwo line.')[0]!.problem).toMatch(/two-line couplet and a prose line/);
  });

  it('parses Tamil couplets, including one whose first line ends in பால் (kural 118)', () => {
    const html = `<div class="prp-pages-output"><p>12. நடுவு நிலைமை\n</p>\n<p>சமன்செய்து சீர்தூக்குங் கோல்போல் அமைந்தொருபால்\t\nகோடாமை சான்றோர்க் கணி.\t⁠118\nசொற்கோட்டம் இல்லது செப்பம் ஒருதலையா\t\nஉட்கோட்டம் இன்மை பெறின்.\t⁠119</p></div>`;
    const t = parseTamilChapter(html);
    expect(t.heading).toBe('12. நடுவு நிலைமை');
    expect(t.kurals).toEqual([
      { n: 118, text: 'சமன்செய்து சீர்தூக்குங் கோல்போல் அமைந்தொருபால்\nகோடாமை சான்றோர்க் கணி.' },
      { n: 119, text: 'சொற்கோட்டம் இல்லது செப்பம் ஒருதலையா\nஉட்கோட்டம் இன்மை பெறின்.' },
    ]);
  });

  it('follows the next-chapter link', () => {
    expect(nextChapter('{{header\n | next     = [[../வான் சிறப்பு/]]\n}}')).toBe('வான் சிறப்பு');
  });
});

describe('Hanuman Chalisa', () => {
  const chaupais = Array.from({ length: 40 }, (_, i) => {
    const n = String(i + 1).replace(/\d/g, (d) => '०१२३४५६७८९'[Number(d)]!);
    return `:पंक्ति ${i + 1} क ।\n:पंक्ति ${i + 1} ख ॥${n}॥\n`;
  }).join('\n');
  const wikitext = `== दोहा ==\n: ''श्रीगुरु चरण ।\n: ''बरनऊ फल चारि ।।''\n\n:''बुद्धिहीन ।\n:''हरहु कलेश विकार ।।''\n== चौपाई ==\n${chaupais}\n'''।। दोहा ।।'''\n:''पवन तनय संकट हरन ।''\n:''हृदय बसहु सुर भूप ॥''\n'''|| सियावर रामचन्द्र की जय ||'''\n`;

  it('yields 2 opening dohas, 40 numbered chaupais and the closing doha, nothing else', () => {
    const units = parseChalisa(wikitext);
    expect(units.map((u) => u.slug)).toEqual(['doha-1', 'doha-2', ...Array.from({ length: 40 }, (_, i) => String(i + 1)), 'doha-3']);
    expect(units[0]!.text).toBe('श्रीगुरु चरण ।\nबरनऊ फल चारि ॥');
    expect(units[42]!.text).toBe('पवन तनय संकट हरन ।\nहृदय बसहु सुर भूप ॥');
  });

  it('refuses a chaupai whose number is out of sequence', () => {
    expect(() => parseChalisa(wikitext.replace('॥५॥', '॥६॥'))).toThrow(/chaupai 5/);
  });
});

describe('writing', () => {
  it('serialises through YAML, so quotes and colons cannot change structure', () => {
    const text = 'He said: "go" # not a comment\n\'single\'';
    expect(parse(toYaml({ text })).text).toBe(text);
  });

  it('cleans whitespace and zero-width characters but keeps ZWJ', () => {
    expect(clean('  a​  b \r\n\n\n\nc‍ ')).toBe('a b\n\nc‍');
  });
});
