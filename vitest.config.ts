/**
 * Tests run in Node by default (content model, licence gate, build, calendar,
 * progress). Component tests opt into jsdom with a `// @vitest-environment jsdom`
 * comment, so pure logic is not slowed or masked by a fake DOM.
 *
 * jsdom is a dev-only supply-chain addition (A03), never shipped, covered by
 * `npm audit` in the gate and by the monthly grouped Dependabot PR. It is also used by
 * the import scripts to parse Wikisource HTML, so it is not a second HTML parser.
 */
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['test/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
