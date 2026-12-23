/**
 * The share card's track colours (app/src/lib/palette.ts) are a copy of the light
 * [data-track] rules in styles.css, because a canvas cannot read those properties. This
 * keeps the copy honest: change a hero colour in the CSS and this fails until the map
 * matches.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ON_HERO, ON_HERO_SOFT, paletteFor, TRACK_PALETTES } from '../app/src/lib/palette.ts';

const css = readFileSync(new URL('../app/src/styles.css', import.meta.url), 'utf8');

/** The light rules are the ones at the start of a line; the dark ones are prefixed by :root. */
function lightTrackRules(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const m of css.matchAll(/^\[data-track='([a-z-]+)'\]\s*\{([^}]*)\}/gm)) {
    const props: Record<string, string> = {};
    for (const p of m[2]!.matchAll(/(--[a-z-]+)\s*:\s*([^;]+);/g)) props[p[1]!] = p[2]!.trim().toLowerCase();
    out[m[1]!] = props;
  }
  return out;
}

/** A custom property's value in the first :root block (the light theme). */
function rootValue(name: string): string | undefined {
  const root = /^:root\s*\{([^}]*)\}/m.exec(css)?.[1] ?? '';
  return new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(root)?.[1]?.trim().toLowerCase();
}

describe('share card palette matches styles.css', () => {
  const rules = lightTrackRules();

  it('finds the five light track rules, not nothing', () => {
    expect(Object.keys(rules).sort()).toEqual(['gita', 'hanuman-chalisa', 'ramcharitmanas', 'thirukkural', 'upanishads']);
  });

  it('has exactly the tracks the CSS has', () => {
    expect(Object.keys(TRACK_PALETTES).sort()).toEqual(Object.keys(rules).sort());
  });

  it.each(Object.keys(TRACK_PALETTES))('%s: hero-a and hero-b match', (id) => {
    expect(TRACK_PALETTES[id]!.heroA.toLowerCase()).toBe(rules[id]!['--hero-a']);
    expect(TRACK_PALETTES[id]!.heroB.toLowerCase()).toBe(rules[id]!['--hero-b']);
  });

  it('on-hero and on-hero-soft match :root', () => {
    expect(ON_HERO).toBe(rootValue('--on-hero'));
    expect(ON_HERO_SOFT).toBe(rootValue('--on-hero-soft'));
  });

  it('gives no palette for an unknown id, or a prototype member', () => {
    expect(paletteFor('nope')).toBeUndefined();
    expect(paletteFor('constructor')).toBeUndefined();
    expect(paletteFor(undefined)).toBeUndefined();
    expect(paletteFor('gita')).toBe(TRACK_PALETTES['gita']);
  });
});
