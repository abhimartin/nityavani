/**
 * Parse one chapter of Subramania Bharati's Tamil Gita translation from Tamil Wikisource
 * ("பாரதியாரின் பகவத் கீதை மொழிபெயர்ப்பு"), raw wikitext.
 *
 * Page shape: a chapter heading, Bharati's own summary paragraph, then numbered
 * paragraphs "N. text". Bharati puts the speaker of the *next* verse at the end of a
 * paragraph ("... சஞ்ஜயன் சொல்லுகிறான்:" = "Sanjaya says:"). The parser returns that
 * trailing speaker separately; the importer moves it to the start of the next verse
 * only when Besant's English for that verse also opens with a speaker, so the move is
 * confirmed by a second edition rather than guessed.
 *
 * Cleanup rules: wiki markup (bold/italic quotes, templates, links, <center>, refs) is
 * removed; whitespace collapsed; NFC. The summary paragraph is Bharati's commentary,
 * not the verse, and is not imported (only its trailing speaker, for verse 1).
 */

export interface BharatiVerse {
  verse: number;
  text: string;
  /** "X சொல்லுகிறான்:" found at the end of this paragraph, introducing the next verse. */
  trailingSpeaker?: string;
}

export function stripWikitext(s: string): string {
  let out = s.replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '');
  // Templates may nest; remove innermost first until none remain.
  for (let i = 0; i < 5 && /\{\{[^{}]*\}\}/.test(out); i++) out = out.replace(/\{\{[^{}]*\}\}/g, '');
  return out
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''|''/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '');
}

// A short clause naming a speaker, ending the paragraph: "ஸ்ரீ பகவான் சொல்லுகிறான்."
const TRAILING_SPEAKER = /(^|[.!?:;"”’)\s])\s*((?:[஀-௿]+\s*){1,3}சொல்லுகி(?:றான்|ன்றான்)\s*[:.]?)\s*$/;

export function splitTrailingSpeaker(text: string): { text: string; speaker?: string } {
  const m = text.match(TRAILING_SPEAKER);
  if (!m || m.index === undefined) return { text };
  const rest = text.slice(0, m.index + m[1]!.length).trim();
  // A paragraph that is *only* a speaker line is not a verse; never strip it to nothing.
  if (!rest) return { text };
  return { text: rest, speaker: m[2]!.trim() };
}

export function parseBharatiChapter(raw: string): { intro?: string; verses: BharatiVerse[] } {
  const body = stripWikitext(raw);
  const parts = body.split(/^\s*(\d+)\s*\.\s+/m);
  const verses: BharatiVerse[] = [];
  const intro = parts[0]!.trim();
  let introSpeaker: string | undefined;
  if (intro) introSpeaker = splitTrailingSpeaker(intro.replace(/\s+/g, ' ')).speaker;
  for (let i = 1; i < parts.length; i += 2) {
    const verse = Number(parts[i]);
    const text = parts[i + 1]!.replace(/\s+/g, ' ').trim();
    const { text: t, speaker } = splitTrailingSpeaker(text);
    const v: BharatiVerse = { verse, text: t };
    if (speaker) v.trailingSpeaker = speaker;
    verses.push(v);
  }
  return introSpeaker ? { intro: introSpeaker, verses } : { verses };
}
