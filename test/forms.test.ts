import { describe, expect, it } from 'vitest';
import { countLabel, DEFAULT_FORM, formOf, formRef } from '../shared/forms.ts';

describe('form names: each text names its own unit', () => {
  it.each([
    ['gita', '2.47', 'Shloka', 'Shloka 2.47'],
    ['gita', '14.18', 'Shloka', 'Shloka 14.18'],
    ['upanishads', 'Isha 10', 'Shloka', 'Isha, Shloka 10'],
    ['thirukkural', 'Kural 10', 'Kural', 'Kural 10'],
    ['hanuman-chalisa', 'Chaupai 3', 'Chaupai', 'Chaupai 3'],
    ['hanuman-chalisa', 'Opening doha 1', 'Doha', 'Opening doha 1'],
    ['hanuman-chalisa', 'Closing doha', 'Doha', 'Closing doha'],
    ['ramcharitmanas', 'Sundar Kand, Doha 1', 'Doha', 'Sundar Kand, Doha 1'],
  ])('%s %s is a %s, shown as "%s"', (track, ref, form, shown) => {
    expect(formOf(track, ref)).toBe(form);
    expect(formRef(track, ref)).toBe(shown);
  });

  it('falls back to the track default when ref names no form', () => {
    expect(formRef('hanuman-chalisa', '1')).toBe('Chaupai 1');
    expect(formRef('thirukkural', '5')).toBe('Kural 5');
    expect(formRef('ramcharitmanas', 'Sundar Kand 2')).toBe('Sundar Kand, Doha 2');
  });

  it('covers all five launch tracks and says Vani for anything else', () => {
    expect(Object.keys(DEFAULT_FORM).sort()).toEqual(['gita', 'hanuman-chalisa', 'ramcharitmanas', 'thirukkural', 'upanishads']);
    expect(formRef('new-track', '3')).toBe('Vani 3');
  });

  it('counts in the text’s own unit, never "verses"', () => {
    expect(countLabel('gita', 701)).toBe('701 shlokas');
    expect(countLabel('thirukkural', 360)).toBe('360 kurals');
    expect(countLabel('hanuman-chalisa', 43)).toBe('43 chaupais and dohas');
    expect(countLabel('upanishads', 25)).toBe('25 passages');
    expect(countLabel('new-track', 2)).toBe('2 readings');
  });
});
