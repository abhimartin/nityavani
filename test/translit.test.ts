import { describe, expect, it } from 'vitest';
import { devanagariToIast } from '../shared/translit.ts';

describe('devanagariToIast', () => {
  it.each([
    ['जय हनुमान ज्ञान गुन सागर', 'jaya hanumāna jñāna guna sāgara'],
    ['कर्मण्येवाधिकारस्ते मा फलेषु कदाचन', 'karmaṇyevādhikāraste mā phaleṣu kadācana'],
    ['ईशा वास्यमिदं सर्वं', 'īśā vāsyamidaṃ sarvaṃ'],
    ['श्रीगुरु चरन सरोज रज', 'śrīguru carana saroja raja'],
    ['धर्मक्षेत्रे कुरुक्षेत्रे', 'dharmakṣetre kurukṣetre'],
    ['ॐ पूर्णमदः', 'oṃ pūrṇamadaḥ'],
    ['हँसि', 'ham̐si'],
    ['॥ १ ॥', '|| 1 ||'],
    ['सोऽहम्', "so'ham"],
    ['ऋषि', 'ṛṣi'],
  ])('%s -> %s', (deva, iast) => {
    expect(devanagariToIast(deva)).toBe(iast);
  });

  it('handles nukta letters precomposed and decomposed alike', () => {
    expect(devanagariToIast('ज़')).toBe('za');
    expect(devanagariToIast('ज़')).toBe('za');
    expect(devanagariToIast('पड़ा')).toBe('paṛā');
  });

  it('keeps line breaks and Latin punctuation', () => {
    expect(devanagariToIast('राम\nसीता,')).toBe('rāma\nsītā,');
  });

  it('is deterministic and idempotent on its own output', () => {
    const v = 'जय कपीस तिहुँ लोक उजागर';
    expect(devanagariToIast(v)).toBe(devanagariToIast(v));
    expect(devanagariToIast(devanagariToIast(v))).toBe(devanagariToIast(v));
  });

  it('drops ZWJ/ZWNJ, which select glyph shapes and carry no sound', () => {
    expect(devanagariToIast('क्‍ष')).toBe('kṣa');
  });
});
