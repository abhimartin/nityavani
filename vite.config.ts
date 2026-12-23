import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The app lives in app/; content data is generated into app/public/data by
 * scripts/build-content.ts before Vite runs, and copied through as static files.
 */
export default defineConfig({
  root: 'app',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Source maps: the only debugging signal from a reader's phone is a stack trace.
    sourcemap: true,
    // No inline scripts anywhere: the CSP is script-src 'self' with no hashes.
    assetsInlineLimit: 0,
  },
  server: { port: 5173 },
  preview: { port: 4173 },
});
