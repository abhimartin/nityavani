/**
 * The one jsdom API the importers use. jsdom ships no types and @types/jsdom would be a
 * new dependency for a dev-only script, so the surface used is declared here instead.
 */
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string);
    readonly window: Window & typeof globalThis;
  }
}
